import test from 'node:test';
import assert from 'node:assert/strict';
import {stableHash as hash} from '../../src/enhanced/store.js';
import {completeEngineObservation} from '../../src/enhanced/engine-observation-contract.js';
import {reserveEngineObservation,appendEngineStatus} from '../../src/enhanced/engine-observation-archive.js';
import {projectEngineArchiveRecommendation,recommendEngineArchive,ENGINE_RECOMMENDATION_OBJECTIVES,sameEngineArchiveLocation,normalizeArchivePosixStat,reviewOwnedEngineArchive} from '../../src/enhanced/engine-archive-recommendation.js';
import {syntheticEngineObservation,identity,rev,sampleMeasurement} from './fixtures/engine-observation.mjs';
const rehash=o=>{const {observationId,...payload}=o;return completeEngineObservation(payload);};
function row(build,speed,ttft,{memory=2**30,method='native-decode-counter-v1',...opts}={}){
 const o=syntheticEngineObservation({buildDigest:hash('build-'+build),speed,method,...opts});
 if(o.outcome.state==='measured'||o.outcome.state==='partial'){
  o.evidence.lifecycleDigest=hash(['lifecycle',build,speed,ttft,memory,opts]);
  if(ttft!==null)o.metrics.ttftMs=sampleMeasurement(ttft,'native-first-token-v1',o.outcome.measuredCases);
  if(memory!==null)o.metrics.peakDeviceBytes=sampleMeasurement(memory,'guarded-device-high-water-v1',1);
 }
 return rehash(o);
}
const recommend=(rows,objective='performance')=>projectEngineArchiveRecommendation(rows,{objective});
test('synthetic exact controlled observations: Pareto dominance, tradeoffs and ties without winner or composite quality',()=>{
 const a=row('A',20,20),b=row('B',15,25),c=row('C',25,30),tie=row('D',20,20);
 const r=recommend([a,b,c,tie]);assert.equal(r.groups.length,1);const g=r.groups[0];assert.equal(g.status,'matched-controlled-pareto');assert.equal(g.distinctUnambiguousBuilds,4);
 assert.deepEqual(g.frontier,[a.observationId,c.observationId,tie.observationId].sort());assert.equal(r.archiveReplayVerified,false);assert.equal(r.source,'validated-input-observations-only');assert.equal(r.quality.combinedRating,null);assert.equal(r.quality.agentic,'not-measured-by-engine-inference-v1');assert.equal(r.launchAuthorized,false);assert.equal(r.publicationAuthorized,false);
 const memory=row('E',20,20,{memory:3*2**30});assert.deepEqual(recommend([a,memory],'performance-device-memory').groups[0].frontier,[a.observationId]);
 assert.equal(Object.isFrozen(ENGINE_RECOMMENDATION_OBJECTIVES.performance[0]),true);
});
test('exact profile and method groups separate; absent TTFT does not use first content or zero',()=>{
 const a=row('A',20,20),b=row('B',18,19,{method:'wall-clock-output-rate-v1'}),c=row('C',25,null),d=row('D',30,21,{name:'different'}),incomplete=row('E',25,20);
 incomplete.metrics.ttftMs.samples=1;const r=recommend([a,b,c,d,rehash(incomplete)]);
 assert.equal(r.groups.length,3);assert.ok(r.groups.every(g=>g.status==='insufficient-distinct-measured-builds'&&g.frontier.length===0));assert.equal(r.informational.length,2);assert.ok(r.informational.every(o=>o.reason==='selected-metric-unavailable-or-incomplete'));assert.equal(r.informational.find(o=>o.engine.buildDigest===c.engine.buildDigest).metrics.ttftMs.value,null);
});
test('best-achievable and observational, failed/partial/unsupported/untested never become numerical ranking',()=>{
 const budget={objective:'generation-rate',maxMemoryBytes:8*2**30,maxWallMs:60000,minStrictCorrectFraction:null,searchPolicyDigest:hash('policy'),candidateSetDigest:hash('set')};
 const a=row('best',99,1,{scope:'best-achievable',budget}),b=row('observational',90,2,{scope:'observational'}),p=row('partial',100,1,{kind:'partial'}),f=row('failed',0,null,{kind:'failed'}),u=row('unsupported',0,null,{kind:'unsupported'}),n=row('untested',0,null,{kind:'untested'});
 const result=recommend([a,b,p,f,u,n]);assert.deepEqual(result.groups,[]);assert.deepEqual(new Set(result.informational.map(x=>x.reason)),new Set(['best-achievable-no-verified-bounded-search-winner','observational-not-controlled','outcome-partial','outcome-failed','outcome-unsupported','outcome-untested']));
 for(const x of result.informational.filter(x=>['failed','unsupported','untested'].includes(x.outcome.state)))assert.equal(x.metrics.generationTokensPerSecond.value,null);
 assert.throws(()=>recommend([a],'agentic'));assert.throws(()=>recommend([b],'general'));
});
test('duplicate lifecycle, report, and repeated build are not cherry-picked',()=>{
 const a=row('A',20,20),again=row('A',21,20),b=row('B',19,21),r=recommend([a,again,b]);assert.equal(r.groups[0].status,'insufficient-distinct-measured-builds');assert.deepEqual(r.groups[0].frontier,[]);assert.equal(r.informational.filter(x=>x.reason==='repeated-build-no-reviewed-aggregation').length,2);
 assert.throws(()=>recommend([a,a]),/duplicate observation/);const bad=structuredClone(b);bad.evidence.lifecycleDigest=a.evidence.lifecycleDigest;assert.throws(()=>recommend([a,rehash(bad)]),/duplicate observed lifecycle/);
});
test('bounded archive status pagination uses existing reservation replay; saturation denies all partial rankings',()=>{
 const records=new Map(),store={get:id=>records.get(id)??null,add:r=>{if(records.has(r.id))return false;records.set(r.id,r);return true;},list:({kind,payloadKind,limit,offset=0})=>[...records.values()].filter(r=>r.kind===kind&&r.payload.kind===payloadKind).sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id)).slice(offset,offset+limit)};
 const files=[{path:'packages/fixture.js',sha256:hash('source'),gitBlob:rev}],sourceProof={protocol:'verified-git-closure-v1',commit:rev,files,closureDigest:hash(files)};
 function add(i){const id=identity({name:'fixture-'+i});id.workload.runnerSourceDigest=sourceProof.closureDigest;const receipt=reserveEngineObservation({store,identity:id,comparison:{scope:'controlled',budget:null},sourceProof,scope:{scheduleRunId:'r-'+i,automationIdentity:'a-'+i}});appendEngineStatus({store,reservation:receipt});}
 for(let i=0;i<65;i++)add(i);const first=recommendEngineArchive({store,objective:'speed'});assert.equal(first.observations,65);assert.equal(first.archiveReplayVerified,false);assert.equal(first.source,'validated-store-input-only');assert.equal(first.informational.length,65);assert.ok(first.informational.every(r=>r.outcome.state==='untested'&&r.metrics.generationTokensPerSecond.value===null));assert.deepEqual(first.groups,[]);
 for(let i=65;i<512;i++)add(i);assert.equal(recommendEngineArchive({store,objective:'speed'}).observations,512);add(512);const overflow=recommendEngineArchive({store,objective:'speed'});assert.equal(overflow.status,'archive-bound-exceeded');assert.equal(overflow.minimumObservations,513);assert.deepEqual(overflow.groups,[]);assert.deepEqual(overflow.informational,[]);assert.equal(overflow.archiveReplayVerified,false);
});

test('oversized exact comparison group never performs unbounded pairwise ranking',()=>{
 const rows=Array.from({length:129},(_,i)=>row('bounded-'+i,20+i,20+i));const g=recommend(rows).groups[0];assert.equal(g.status,'profile-bound-exceeded');assert.equal(g.observations,129);assert.deepEqual(g.frontier,[]);
});

test('late archive home or DB parent/file identity change cannot preserve read-only location proof',()=>{
 const drive=process.platform==='win32'?'C:\\fixture':'/fixture',file=process.platform==='win32'?drive+'\\records.sqlite':drive+'/records.sqlite',s={dev:1,ino:2,nlink:1,uid:1000,mode:0o40700},a={home:drive,file,homeStat:s,before:{...s,ino:3,mode:0o100600}};
 assert.equal(sameEngineArchiveLocation(a,structuredClone(a)),true);
 for(const key of ['homeStat','before'])for(const [field,value] of Object.entries({dev:2,ino:9,nlink:2,uid:1001,mode:0o777}))assert.equal(sameEngineArchiveLocation(a,{...a,[key]:{...a[key],[field]:value}}),false);
 assert.equal(sameEngineArchiveLocation(a,{...a,home:drive+'-replacement'}),false);assert.equal(sameEngineArchiveLocation(a,null),false);assert.equal(sameEngineArchiveLocation(a,{...a,before:{}}),false);const malformed={...a,before:{...a.before,ino:undefined}};assert.equal(sameEngineArchiveLocation(malformed,malformed),false);
});
test('native POSIX BigInt dev/inode comparisons never collapse adjacent large identity values or accept lossy input',()=>{
 const raw={dev:9007199254740992n,ino:9007199254740993n,nlink:1n,uid:1000n,mode:0o100600n,size:4096n,isDirectory:()=>false,isFile:()=>true,isSymbolicLink:()=>false};
 const home=process.platform==='win32'?'C:\\fixture':'/fixture',file=process.platform==='win32'?home+'\\records.sqlite':home+'/records.sqlite';
 const a={home,file,homeStat:normalizeArchivePosixStat({...raw,ino:9007199254740995n,mode:0o40700n,isDirectory:()=>true,isFile:()=>false}),before:normalizeArchivePosixStat(raw)};
 assert.equal(a.before.dev,'9007199254740992');assert.equal(a.before.ino,'9007199254740993');assert.equal(sameEngineArchiveLocation(a,{...a,before:normalizeArchivePosixStat(raw)}),true);
 for(const key of ['dev','ino'])assert.equal(sameEngineArchiveLocation(a,{...a,before:normalizeArchivePosixStat({...raw,[key]:raw[key]+1n})}),false);
 for(const patch of [{ino:Number(raw.ino)},{dev:-1n},{ino:0n},{ino:1n<<64n},{uid:1n<<53n},{mode:1n<<32n},{nlink:0n},{size:1n<<53n}])assert.throws(()=>normalizeArchivePosixStat({...raw,...patch}),/archive-native-identity-unverified/);
 const unsafe={...a,before:{...a.before,ino:Number(raw.ino)}};assert.equal(sameEngineArchiveLocation(unsafe,unsafe),false);
});
test('actual POSIX private archive rejects symlinks and permissive owner modes with closed diagnostic only',{skip:process.platform==='win32'},async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),{openStore}=await import('../../src/enhanced/store.js');const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'badgr-recommend-private-'))),home=path.join(root,'secret-home'),alias=path.join(root,'secret-alias'),db=path.join(home,'records.sqlite');
 try{const store=await openStore(home);store.close();const clean=await reviewOwnedEngineArchive({home});assert.equal(clean.archiveReplayVerified,true,'Owned empty archive refusal category: '+(clean.reason??'none'));assert.equal(clean.status,'no-owned-observations');
  const refusal=async(target,reason)=>{const r=await reviewOwnedEngineArchive({home:target});assert.equal(r.status,'archive-evidence-unverified');assert.equal(r.reason,reason);assert.equal(r.archiveReplayVerified,false);assert.deepEqual(r.groups,[]);assert.doesNotMatch(JSON.stringify(r),/secret-home|secret-alias|records\.sqlite/);};
  await fs.symlink(home,alias);await refusal(alias,'archive-directory-unverified');
  await fs.chmod(home,0o755);await refusal(home,'archive-owner-permissions-unverified');await fs.chmod(home,0o700);
  await fs.chmod(db,0o644);await refusal(home,'archive-owner-permissions-unverified');await fs.chmod(db,0o600);
  const linked=path.join(root,'duplicate.sqlite');await fs.link(db,linked);await refusal(home,'archive-file-unverified');await fs.unlink(linked);
  const other=path.join(root,'other.sqlite');await fs.rename(db,other);await fs.symlink(other,db);await refusal(home,'archive-file-unverified');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
