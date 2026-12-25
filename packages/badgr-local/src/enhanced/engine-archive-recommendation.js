// SPDX-License-Identifier: Apache-2.0
// Read-only, evidence-derived archive review. No scheduler, provider, model
// acquisition, execution or publication authority.
import fs from 'node:fs/promises';
import path from 'node:path';
import {stableHash,safeId} from './store.js';
import {canonicalPathEqual,exactStat,hasExactWindowsIdentity,normalWindowsPath} from './file-identity.js';
import {inspectWindowsPrivatePaths,windowsAncestorRequests} from './windows-private-path.js';
import {listEngineArchive,listEngineStatuses} from './engine-observation-archive.js';
import {validateEngineObservation,engineMetricComparable} from './engine-observation-contract.js';
const MAX_ROWS=512,PAGE=64,MAX_PROFILE=128,MAX_PAYLOAD=16*2**20,MAX_REPLAY_ROWS=20000,MAX_REPLAY_BYTES=128*2**20;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),req=(v,msg)=>{if(!v)throw Error(msg)};
const speed='generationTokensPerSecond',latency='ttftMs',host='peakHostBytes',device='peakDeviceBytes';
const frozenAxes=xs=>Object.freeze(xs.map(x=>Object.freeze(x)));
export const ENGINE_RECOMMENDATION_OBJECTIVES=Object.freeze({
 speed:frozenAxes([{metric:speed,direction:'max'}]),
 latency:frozenAxes([{metric:latency,direction:'min'}]),
 performance:frozenAxes([{metric:speed,direction:'max'},{metric:latency,direction:'min'}]),
 'performance-host-memory':frozenAxes([{metric:speed,direction:'max'},{metric:latency,direction:'min'},{metric:host,direction:'min'}]),
 'performance-device-memory':frozenAxes([{metric:speed,direction:'max'},{metric:latency,direction:'min'},{metric:device,direction:'min'}])
});
const objectiveAxes=objective=>{req(typeof objective==='string'&&Object.hasOwn(ENGINE_RECOMMENDATION_OBJECTIVES,objective),'Unknown engine recommendation objective');return ENGINE_RECOMMENDATION_OBJECTIVES[objective].map(x=>({...x}));};
const buildKey=o=>o.engine.engineId+'@'+o.engine.buildDigest;
const quality=()=>({agentic:'not-measured-by-engine-inference-v1',general:'not-measured-by-engine-inference-v1',combinedRating:null});
const report=(objective,status,extra={})=>({schemaVersion:1,kind:'engine-archive-recommendation-v1',status,objective,axes:objectiveAxes(objective),source:'validated-input-only',archiveReplayVerified:false,launchAuthorized:false,downloadAuthorized:false,publicationAuthorized:false,quality:quality(),groups:[],informational:[],...extra});
const metricEvidence=m=>({state:m.state,value:m.value,method:m.method,samples:m.samples,reason:m.reason});
function view(o,axes){
 return {observationId:o.observationId,engine:{id:o.engine.engineId,project:o.engine.project,version:o.engine.version,buildDigest:o.engine.buildDigest,backend:o.engine.backend},artifact:{repository:o.artifact.repository,revision:o.artifact.revision,sha256:o.artifact.artifactSha256,quantization:o.artifact.quantization,format:o.artifact.format},hardwareDigest:o.hardware.identityDigest,workload:{kind:o.workload.kind,protocol:o.workload.protocol},scope:o.comparison.scope,fingerprint:o.comparison.fingerprint,outcome:{...o.outcome},recordedAt:o.recordedAt,metrics:Object.fromEntries(axes.map(({metric})=>[metric,metricEvidence(o.metrics[metric])]))};
}
function fitsAxes(o,axes){return axes.every(({metric})=>engineMetricComparable(o,o,metric));}
function dominates(a,b,axes){
 return axes.every(({metric,direction})=>direction==='max'?a.metrics[metric].value>=b.metrics[metric].value:a.metrics[metric].value<=b.metrics[metric].value)&&axes.some(({metric,direction})=>direction==='max'?a.metrics[metric].value>b.metrics[metric].value:a.metrics[metric].value<b.metrics[metric].value);
}
/** Pure verifier/reducer for already validated native observations. The
 * production entry point below obtains these only by owned archive replay.
 * This function does not assert data was physically measured. */
export function projectEngineArchiveRecommendation(observations,{objective='performance'}={}){
 const axes=objectiveAxes(objective);
 req(Array.isArray(observations)&&observations.length<=MAX_ROWS,'Bounded engine archive observations required');
 const rows=observations.map(o=>validateEngineObservation(o)).sort((a,b)=>a.observationId.localeCompare(b.observationId)),ids=new Set(),lifecycles=new Set(),eligible=new Map(),informational=[],repeated=new Map();
 for(const o of rows)if(o.outcome.state==='measured'&&o.comparison.scope==='controlled'&&o.comparison.rankEligible){const k=o.comparison.fingerprint+'@'+buildKey(o);repeated.set(k,(repeated.get(k)??0)+1);}
 for(const o of rows){
  req(!ids.has(o.observationId),'Ambiguous duplicate observation');ids.add(o.observationId);
  if(['measured','partial'].includes(o.outcome.state)){req(!lifecycles.has(o.evidence.lifecycleDigest),'Ambiguous duplicate observed lifecycle');lifecycles.add(o.evidence.lifecycleDigest);}
  const info=reason=>informational.push({...view(o,axes),reason});
  if(o.outcome.state!=='measured'){info('outcome-'+o.outcome.state);continue;}
  if(o.comparison.scope==='best-achievable'){info('best-achievable-no-verified-bounded-search-winner');continue;}
  if(o.comparison.scope!=='controlled'||o.comparison.rankEligible!==true){info('observational-not-controlled');continue;}
  if(repeated.get(o.comparison.fingerprint+'@'+buildKey(o))>1){info('repeated-build-no-reviewed-aggregation');continue;}
  if(!fitsAxes(o,axes)){info('selected-metric-unavailable-or-incomplete');continue;}
  const methods=Object.fromEntries(axes.map(({metric})=>[metric,o.metrics[metric].method])),key=stableHash({fingerprint:o.comparison.fingerprint,methods});
  if(!eligible.has(key))eligible.set(key,{fingerprint:o.comparison.fingerprint,methods,rows:[]});eligible.get(key).rows.push(o);
 }
 const groups=[];
 for(const [key,g] of [...eligible].sort(([a],[b])=>a.localeCompare(b))){
  const builds=new Map();for(const o of g.rows){const k=buildKey(o);if(!builds.has(k))builds.set(k,[]);builds.get(k).push(o);}
  const unique=[];for(const rs of builds.values()){if(rs.length===1)unique.push(rs[0]);else for(const o of rs)informational.push({...view(o,axes),reason:'repeated-build-no-reviewed-aggregation'});}
  let status='matched-controlled-pareto',frontier=[];
  if(g.rows.length>MAX_PROFILE)status='profile-bound-exceeded';
  else if(unique.length<2)status='insufficient-distinct-measured-builds';
  else if(unique.some(o=>axes.some(({metric})=>!engineMetricComparable(unique[0],o,metric))))status='comparison-unverified';
  else frontier=unique.filter(a=>!unique.some(b=>b!==a&&dominates(b,a,axes))).map(o=>o.observationId).sort();
  groups.push({comparisonKey:key,fingerprint:g.fingerprint,metricMethods:g.methods,status,observations:g.rows.length,distinctUnambiguousBuilds:unique.length,frontier,rows:unique.map(o=>view(o,axes))});
 }
 return report(objective,rows.length?'validated-observation-projection':'no-observation-input',{source:'validated-input-observations-only',observations:rows.length,groups,informational,notice:'Pareto frontiers compare one complete exact observation per distinct build within one controlled profile and identical measurement methods. A tie is not a win. No statistical significance or universal quality claim; best-achievable remains informational.'});
}
function boundedPages(load,remaining){
 const rows=[];for(let offset=0;offset<=remaining;){const limit=Math.min(PAGE,remaining-offset+1),part=load({limit,offset});req(Array.isArray(part)&&part.length<=limit,'Unbounded archive page');rows.push(...part);if(rows.length>remaining)return {saturated:true,rows:[]};if(part.length<limit)return {saturated:false,rows};offset+=part.length;}
 return {saturated:true,rows:[]};
}
/** Store-input validation only: linked records are replayed by the existing
 * exporters, not accepted as summary JSON. An injected store is not proof
 * of an actual local archive or consistent snapshot. External imports are
 * never queried. Only the actual private SQLite entry point can assert replay. */
function boundedReplayStore(store){
 let rows=0,bytes=0;
 const account=r=>{if(r){rows++;bytes+=Buffer.byteLength(JSON.stringify(r));if(rows>MAX_REPLAY_ROWS||bytes>MAX_REPLAY_BYTES)throw Error('engine-archive-replay-bound-exceeded');}return r;};
 return {get:id=>account(store.get(id)),list:args=>{const page=store.list(args);req(Array.isArray(page)&&page.length<=args.limit,'Unbounded archive list response');return page.map(account);}};
}
export function recommendEngineArchive({store,objective='performance'}={}){
 objectiveAxes(objective);
 try{
  req(store&&typeof store.list==='function'&&typeof store.get==='function','Private archive reader required');
  const bounded=boundedReplayStore(store);const finalized=boundedPages(args=>listEngineArchive({store:bounded,...args,external:false}),MAX_ROWS);
  if(finalized.saturated)return report(objective,'archive-bound-exceeded',{observations:null,minimumObservations:MAX_ROWS+1});
  const statuses=boundedPages(args=>listEngineStatuses({store:bounded,...args}),MAX_ROWS-finalized.rows.length);
  if(statuses.saturated)return report(objective,'archive-bound-exceeded',{observations:null,minimumObservations:MAX_ROWS+1});
  const result=projectEngineArchiveRecommendation([...finalized.rows,...statuses.rows],{objective});return {...result,status:result.observations?'validated-store-observations':'no-store-observations',source:'validated-store-input-only',archiveReplayVerified:false};
 }catch(e){if(e?.message==='engine-archive-replay-bound-exceeded')return report(objective,'archive-bound-exceeded',{observations:null,notice:'Bounded source evidence replay budget exceeded; no partial ranking returned.'});return report(objective,'archive-evidence-unverified',{observations:null,notice:'Archive integrity, exact native proof or unique observation linkage unavailable; no partial ranking returned.'});}
}
const MAX_NATIVE_ID=(1n<<64n)-1n;
const fullId=v=>Number.isSafeInteger(v)&&v>=0||typeof v==='string'&&/^(?:0|[1-9]\d{0,19})$/.test(v)&&BigInt(v)<=MAX_NATIVE_ID;
// Native POSIX inode/device IDs may exceed the exact range of a Number.
// Use BigInt stat for every owned archive path check. Expose only exact
// decimal identity internally; bounded numeric owner/mode/link/size are safe.
const archiveCategory=(code)=>Object.assign(new Error(code),{archiveCategory:code});
const archiveAssert=(ok,code)=>{if(!ok)throw archiveCategory(code);};
export function normalizeArchivePosixStat(st){
 const nativeId=v=>typeof v==='bigint'&&v>=0n&&v<=MAX_NATIVE_ID;
 const safeNativeNumber=v=>typeof v==='bigint'&&v>=0n&&v<=BigInt(Number.MAX_SAFE_INTEGER);
 archiveAssert(st&&nativeId(st.dev)&&nativeId(st.ino)&&st.ino!==0n&&['nlink','uid','mode','size'].every(k=>safeNativeNumber(st[k]))&&st.nlink>0n&&st.uid<=0xffffffffn&&st.mode<=0xffffffffn&&['isDirectory','isFile','isSymbolicLink'].every(k=>typeof st[k]==='function'),'archive-native-identity-unverified');
 return {dev:st.dev.toString(),ino:st.ino.toString(),nlink:Number(st.nlink),uid:Number(st.uid),mode:Number(st.mode),size:Number(st.size),isDirectory:()=>st.isDirectory(),isFile:()=>st.isFile(),isSymbolicLink:()=>st.isSymbolicLink()};
}
const archiveStat=filename=>process.platform==='win32'?exactStat(o=>fs.lstat(filename,o)):fs.lstat(filename,{bigint:true}).then(normalizeArchivePosixStat);
const archiveCategories=new Set(['archive-home-invalid','archive-path-unavailable','archive-native-identity-unverified','archive-directory-unverified','archive-directory-changed','archive-file-unverified','archive-windows-identity-unverified','archive-owner-permissions-unverified','archive-sqlite-open-failed','archive-location-changed','archive-sqlite-snapshot-failed','archive-schema-unsupported','archive-record-replay-unverified']);
const validNode=a=>!!a&&fullId(a.dev)&&fullId(a.ino)&&a.ino!==0&&a.ino!=='0'&&Number.isSafeInteger(a.nlink)&&a.nlink>0&&Number.isSafeInteger(a.uid)&&a.uid>=0&&Number.isSafeInteger(a.mode)&&a.mode>=0;
const sameNode=(a,b)=>validNode(a)&&validNode(b)&&['dev','ino','nlink','uid','mode'].every(k=>Object.hasOwn(a,k)&&Object.hasOwn(b,k)&&a[k]===b[k]);
/** Pure comparison for two closed path/identity observations. Never grants
 * archive authority, and does not claim protection from adversarial same-UID
 * replacement during a path-based SQLite open. */
export function sameEngineArchiveLocation(a,b){
 return !!a&&!!b&&typeof a.home==='string'&&typeof b.home==='string'&&typeof a.file==='string'&&typeof b.file==='string'&&canonicalPathEqual(a.home,b.home)&&canonicalPathEqual(a.file,b.file)&&sameNode(a.homeStat,b.homeStat)&&sameNode(a.before,b.before);
}
async function privateArchivePath(home){
 const nominal=path.resolve(home),rootStat=await archiveStat(nominal).catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(!rootStat)return null;
 archiveAssert(rootStat.isDirectory()&&!rootStat.isSymbolicLink(),'archive-directory-unverified');
 const actual=await fs.realpath(nominal),canonical=process.platform==='win32'?normalWindowsPath(actual):actual;archiveAssert(canonical&&sameNode(rootStat,await archiveStat(canonical)),'archive-directory-changed');
 const file=path.join(canonical,'records.sqlite'),before=await archiveStat(file).catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(!before)return null;
 archiveAssert(validNode(before)&&before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&canonicalPathEqual(await fs.realpath(file),file),'archive-file-unverified');
 if(process.platform==='win32'){archiveAssert(hasExactWindowsIdentity(before)&&hasExactWindowsIdentity(rootStat),'archive-windows-identity-unverified');const acl=await inspectWindowsPrivatePaths([...windowsAncestorRequests(file),{file,directory:false,policy:'managed'}]);archiveAssert(acl.allowed,'archive-owner-permissions-unverified');}
 else archiveAssert(typeof process.getuid==='function'&&rootStat.uid===process.getuid()&&before.uid===process.getuid()&&(rootStat.mode&0o077)===0&&(before.mode&0o077)===0,'archive-owner-permissions-unverified');
 return {file,before,home:canonical,homeStat:rootStat};
}
/** Literal SQLite read-only connection with one consistent read transaction;
 * no database creation, schema upgrade, chmod, record append or lock mutation.
 * Existing SQLite WAL read-side bookkeeping may still occur. */
export async function reviewOwnedEngineArchive({home,objective='performance'}={}){
 objectiveAxes(objective);let db,stage='archive-path-unavailable';
 try{
  archiveAssert(typeof home==='string'&&home.length>0,'archive-home-invalid');const file=await privateArchivePath(home);
  if(!file)return report(objective,'no-existing-archive',{source:'owned-local-archive-read-only',observations:0});
  stage='archive-sqlite-open-failed';const {DatabaseSync}=await import('node:sqlite');db=new DatabaseSync(file.file,{readOnly:true});
  stage='archive-location-changed';archiveAssert(sameEngineArchiveLocation(file,await privateArchivePath(home)),'archive-location-changed');
  stage='archive-sqlite-snapshot-failed';db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN;');
  archiveAssert(db.prepare('PRAGMA user_version').get().user_version===1,'archive-schema-unsupported');
  const get=db.prepare('SELECT id,kind,at,schema,CASE WHEN length(CAST(payload AS BLOB))<=? THEN payload ELSE NULL END AS payload,digest FROM records WHERE id=?');
  const decode=r=>{if(!r)return null;req(typeof r.payload==='string'&&Buffer.byteLength(r.payload)<=MAX_PAYLOAD,'Bounded archive row required');const {digest,...row}=r;row.payload=JSON.parse(row.payload);req(row.schema===1&&hex(digest)&&stableHash(row)===digest,'Archive row digest differs');return row;};
  const rosters=new Map(),ids=db.prepare("SELECT id FROM records WHERE kind='plan' AND json_extract(payload,'$.kind')=? ORDER BY at DESC,id LIMIT ?");
  const store={get:id=>decode(get.get(MAX_PAYLOAD,safeId(id))),list({kind,payloadKind,limit,offset}={}){
   req(kind==='plan'&&['engine-observation-finalization-v1','engine-observation-status-v1'].includes(payloadKind)&&Number.isSafeInteger(limit)&&limit>=1&&limit<=PAGE&&Number.isSafeInteger(offset)&&offset>=0&&offset<=MAX_ROWS,'Exact bounded engine archive query required');
   // One bounded ID-only roster per kind per read transaction, not repeated
   // full payload scans for every page. Keep a sentinel beyond the cap.
   if(!rosters.has(payloadKind))rosters.set(payloadKind,ids.all(payloadKind,MAX_ROWS+1).map(r=>r.id));
   return rosters.get(payloadKind).slice(offset,offset+limit).map(id=>store.get(id));
  }};
  const result=recommendEngineArchive({store,objective});
  stage='archive-location-changed';archiveAssert(sameEngineArchiveLocation(file,await privateArchivePath(home)),'archive-location-changed');
  const verified=['validated-store-observations','no-store-observations'].includes(result.status);
  // This is the only positive archiveReplayVerified branch. No injected
  // object/store can reach it: both readers and path checks are local.
  return {...result,status:verified?(result.observations?'reviewed-owned-observations':'no-owned-observations'):result.status,source:'owned-local-archive-read-only',archiveReplayVerified:verified,...(result.status==='archive-evidence-unverified'?{reason:'archive-record-replay-unverified'}:{})};
 }catch(e){return report(objective,'archive-evidence-unverified',{source:'owned-local-archive-read-only',observations:null,reason:archiveCategories.has(e?.archiveCategory)?e.archiveCategory:stage,notice:'Existing private read-only archive snapshot or exact evidence unavailable. No ranking returned.'});}
 finally{if(db){try{db.exec('ROLLBACK');}catch{}db.close();}}
}
