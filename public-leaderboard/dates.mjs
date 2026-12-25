// Optional independently reviewed metadata. Never mutate contribution payloads or digests.
import fs from 'node:fs/promises';
const SHA=/^[a-f0-9]{64}$/,REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const require=(ok,msg)=>{if(!ok)throw Error('Invalid date metadata: '+msg)};
export const modelDateKey=m=>m.repository+'@'+m.revision;
export const artifactDateKey=m=>modelDateKey(m)+'@'+m.artifactSha256;
export const observationDateKey=(id,protocol)=>id+'@'+protocol;
const validRepo=x=>typeof x==='string'&&REPO.test(x)&&!x.includes('..');
export function canonicalRecordedAt(value){
 if(typeof value!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return null;
 const t=new Date(value);if(!Number.isFinite(t.getTime()))return null;
 const iso=t.toISOString();return iso===(value.length===20?value.replace('Z','.000Z'):value)?iso:null;
}
function day(value){return typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&canonicalRecordedAt(value+'T00:00:00.000Z')!==null;}
function publisherUrl(value){
 if(typeof value!=='string'||value.length>400||!/^https:\/\/[a-z][a-z0-9.-]+\/[A-Za-z0-9._/-]+$/i.test(value)||value.includes('..'))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&!u.hostname.endsWith('.local')&&u.hostname!=='localhost'&&/\.[a-z]{2,}$/.test(u.hostname)&&!/(?:\/Users\/|\/home\/|\/private\/|\/secrets?\/|(?:sk-|gh[pousr]_|AKIA))/i.test(u.pathname);}catch{return false;}
}
export function emptyDateMetadata(){return {schemaVersion:1,releases:[],tests:[]};}
export function validateDateMetadata(data,contributions){
 require(exact(data,['schemaVersion','releases','tests'])&&data.schemaVersion===1&&Array.isArray(data.releases)&&Array.isArray(data.tests),'closed schema');
 require(data.releases.length<=10000&&data.tests.length<=100000,'bounded records');
 const artifactsByRevision=new Map();for(const c of contributions){const key=modelDateKey(c.model);if(!artifactsByRevision.has(key))artifactsByRevision.set(key,new Set());artifactsByRevision.get(key).add(c.model.artifactSha256);}
 const models=new Set(artifactsByRevision.keys()),observations=new Map(contributions.flatMap(c=>c.results.map(r=>[observationDateKey(c.contributionId,r.protocolSha256),{c,r}]))),releases=new Map(),tests=new Set();
 for(const d of data.releases){
  require(exact(d,['repository','revision','model','releaseDate','sourceUrl','evidence'])&&validRepo(d.repository)&&REV.test(d.revision??'')&&validRepo(d.model)&&day(d.releaseDate)&&publisherUrl(d.sourceUrl)&&d.evidence==='publisher-release-announcement','publisher release');
  const key=modelDateKey(d);require(models.has(key)&&!releases.has(key),'unknown or duplicate model revision');releases.set(key,d);
 }
 for(const d of data.tests){
  require(exact(d,['contributionId','protocolSha256','recordedAt','evidence'])&&typeof d.contributionId==='string'&&SHA.test(d.contributionId)&&typeof d.protocolSha256==='string'&&SHA.test(d.protocolSha256)&&canonicalRecordedAt(d.recordedAt)===d.recordedAt,'test timestamp');
  const key=observationDateKey(d.contributionId,d.protocolSha256),match=observations.get(key);require(match&&!tests.has(key),'unknown or duplicate observation');
  require(d.evidence===(['coverage-resume-v1','agentic-rating-v1'].includes(match.r.protocol.suite)?'guarded-coverage-batch-record-at':'guarded-run-record-at'),'timestamp provenance');
  const release=releases.get(modelDateKey(match.c.model));require(!release||artifactsByRevision.get(modelDateKey(match.c.model)).size!==1||release.releaseDate<=d.recordedAt.slice(0,10),'test precedes release');
  tests.add(key);
 }
 return data;
}
export async function loadDateMetadata(file,contributions){
 let stat;try{stat=await fs.lstat(file)}catch(e){if(e.code==='ENOENT')return emptyDateMetadata();throw e;}
 require(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=32*1024*1024,'regular bounded file');
 const raw=await fs.readFile(file,'utf8');let value;try{value=JSON.parse(raw)}catch{throw Error('Malformed date metadata JSON');}
 require(raw===JSON.stringify(value,null,2)+'\n','canonical JSON required');
 return validateDateMetadata(value,contributions);
}

// Exact artifact metadata is separate from immutable contribution/result bytes.
export function validateArtifactDates(data,contributions,legacy){
 require(exact(data,['schemaVersion','artifacts'])&&data.schemaVersion===1&&Array.isArray(data.artifacts)&&data.artifacts.length<=10000,'artifact metadata schema');
 const models=new Set(contributions.map(c=>artifactDateKey(c.model))),legacyRows=new Map(legacy.releases.map(x=>[modelDateKey(x),x])),times=new Map(legacy.tests.map(x=>[observationDateKey(x.contributionId,x.protocolSha256),x.recordedAt])),earliest=new Map(),seen=new Set();
 for(const c of contributions)for(const r of c.results){const t=times.get(observationDateKey(c.contributionId,r.protocolSha256)),k=artifactDateKey(c.model);if(t&&(!earliest.has(k)||earliest.get(k)>t))earliest.set(k,t);}
 for(const d of data.artifacts){
  require(exact(d,['repository','revision','artifactSha256','model','releaseDate','sourceUrl','evidence'])&&validRepo(d.repository)&&REV.test(d.revision??'')&&SHA.test(d.artifactSha256??'')&&validRepo(d.model)&&publisherUrl(d.sourceUrl),'artifact identity');
  const key=artifactDateKey(d);
  require(models.has(key)&&!seen.has(key),'unknown or duplicate artifact');seen.add(key);
  if(d.evidence==='legacy-reviewed-publisher-release-link'){
   const old=legacyRows.get(modelDateKey(d));require(old&&old.model===d.model&&old.releaseDate===d.releaseDate&&old.sourceUrl===d.sourceUrl,'legacy review mismatch');
  }else if(d.evidence==='publisher-release-announcement'){require(day(d.releaseDate),'artifact publisher release');}
  else if(d.evidence==='pinned-artifact-model-identity'){require(d.releaseDate===null&&d.sourceUrl.startsWith('https://huggingface.co/'+d.repository+'/resolve/'+d.revision+'/'),'exact pinned identity source');}
  else require(false,'artifact provenance');
  require(d.releaseDate===null||day(d.releaseDate)&&(!earliest.has(key)||d.releaseDate<=earliest.get(key).slice(0,10)),'artifact test precedes release');
 }
 return data;
}
export async function loadArtifactDates(file,contributions,legacy){
 let stat;try{stat=await fs.lstat(file)}catch(e){if(e.code==='ENOENT')return {schemaVersion:1,artifacts:[]};throw e;}
 require(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=8*1024*1024,'regular bounded artifact metadata');
 const raw=await fs.readFile(file,'utf8');let value;try{value=JSON.parse(raw)}catch{throw Error('Malformed artifact date metadata JSON');}
 require(raw===JSON.stringify(value,null,2)+'\n','canonical artifact JSON required');
 return validateArtifactDates(value,contributions,legacy);
}
