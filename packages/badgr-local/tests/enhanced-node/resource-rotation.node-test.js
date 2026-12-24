import {test} from 'node:test';import assert from 'node:assert/strict';
import {rotationEvidence,rankResourceRotation} from '../../src/enhanced/resource-rotation.js';
import {configurationScope,researchArtifactKey} from '../../src/enhanced/config-research.js';
const sha='a'.repeat(64),scope='b'.repeat(64),GIB=2**30,runtime='llama.cpp-cuda',at=Date.now(),hardware={platform:'linux',architecture:'x64',cpu:{model:'fixture'},memory:{totalBytes:8*GIB,unified:false},gpus:[{name:'gpu',vendor:'nvidia',totalBytes:8*GIB}],runtimes:{[runtime]:{version:'v1'}}};
function fixture(){
 const settings={researchMode:'balanced',binary:'llama-server',fitPolicy:'maximum-capacity',ssdMode:'off',maxMemoryGiB:8,cudaLoadMarginMiB:512,intervalHours:.25};
 const configuration={launchConfig:{contextTokens:4096},fit:{maxMemoryBytes:8*GIB,policy:settings.fitPolicy,hostReserveBytes:GIB}};
 const configScope=configurationScope(scope,{binary:settings.binary,version:'v1',fitPolicy:settings.fitPolicy,configuration}),key=researchArtifactKey(configScope,sha);
 const attempt={status:'failed',workloadScope:scope,scope:configScope,configuration,sha256:sha,resourceDeferred:true,archiveIds:['r'],finishedAt:new Date(at).toISOString()};
 const row={id:'r',kind:'plan',at:new Date(at).toISOString(),payload:{kind:'scheduled-result',scheduled:true,completed:false,stage:'memory-stabilization',automationIdentity:key,artifactId:'sha256:'+sha,reportIds:[],memorySafety:null,hardware,resourceDeferral:{category:'prelaunch-host-loading-headroom',runtimeStarted:false},stabilization:{status:'deferred'},hostLoading:{cacheBytes:0,loaderMarginBytes:512*2**20,hostReserveBytes:GIB}}};
 return {attempt,key,row,hardware,runtime,settings,scope,now:at+16*60000};
}
test('verified archive cooldown is bounded, expires, and due artifact yields to alternatives without changing eligibility',()=>{
 const f=fixture(),e=rotationEvidence(f);assert(e.active);assert.equal(e.measured,false);assert.equal(e.runtimeStarted,false);
 f.now=at+31*60000;const due=rotationEvidence(f);assert(due&&!due.active);const a={id:'owned',eligible:true,resourceRotation:due},b={id:'new',eligible:true};assert.deepEqual(rankResourceRotation([a,b]),[b,a]);assert.equal(a.eligible,true);
 f.now=at+61*60000;assert.equal(rotationEvidence(f),null);
});
test('mismatched safety/configuration/history, nonempty reports or actual runtime start cannot activate rotation',()=>{
 for(const mutate of [f=>f.settings.maxMemoryGiB=7,f=>f.settings.cudaLoadMarginMiB=1024,f=>f.settings.binary='different',f=>f.row.payload.reportIds=['x'],f=>f.row.payload.resourceDeferral.runtimeStarted=true,f=>f.row.payload.memorySafety={processSamples:1},f=>f.row.payload.stabilization.status='stable',f=>f.attempt.archiveIds=[],f=>f.attempt.workloadScope='other',f=>f.row.payload.artifactId='sha256:'+'c'.repeat(64),f=>f.row.payload.hardware={...hardware,cpu:{model:'other'}}]){const f=fixture();mutate(f);assert.equal(rotationEvidence(f),null);}
});

test('verified no-child deferral yields only to never-tried admitted configurations and remains retryable',async()=>{
 const {selectConfiguration}=await import('../../src/enhanced/config-research.js'),{verifiedResourceDeferral}=await import('../../src/enhanced/resource-rotation.js');
 const f=fixture(),base={...f.attempt.configuration,id:'baseline',eligible:true},alt={...base,id:'batch',launchConfig:{contextTokens:4096,batchSize:256}},blocked={...alt,id:'blocked',eligible:false,launchConfig:{contextTokens:4096,batchSize:512}};
 f.attempt.retryAt=new Date(at+15*60000).toISOString();
 const attempts={[f.key]:f.attempt},store={get:id=>id===f.row.id?f.row:null,findLatestScheduledAutomation:key=>key===f.key?f.row:null},args={configurations:[base,blocked,alt],baseScope:scope,artifactSha:sha,settings:f.settings,hardware,runtime,attempts,store,verifiedOwned:true,now:at+31*60000};
 const proof=(attempt,key)=>verifiedResourceDeferral({attempt,key,store,hardware,runtime,settings:f.settings,scope,now:args.now});
 const select=extra=>selectConfiguration({...args,verifiedNoChildRetry:proof,...extra});
 assert.equal(select({verifiedNoChildRetry:null}).configuration.id,'baseline'); // regression against former order
 const choice=select();assert.equal(choice.configuration.id,'batch');assert.equal(choice.configurationPreference.archiveId,f.row.id);assert.equal(choice.configurationPreference.measured,false);
 assert.equal(select({manual:true}).key,f.key);assert.equal(select({force:true}).key,f.key);assert.equal(select({verifiedResume:true}).key,f.key);assert.equal(select({settings:{...f.settings,researchKnobs:'taguchi'}}).key,f.key);
 assert.equal(select({configurations:[base,blocked]}).key,f.key);
 attempts[choice.key]={status:'completed'};assert.equal(select().key,f.key);
 attempts[choice.key]={status:'failed',reason:'guard rejection'};assert.equal(select().key,f.key);
 delete attempts[choice.key];args.now=at+91*60000;
 assert.equal(rotationEvidence({...f,now:args.now}),null);assert.equal(select().configuration.id,'batch'); // old exact no-child evidence retains scheduling value, not cooldown
 const latest=store.findLatestScheduledAutomation;
 // An exact orphan archive is prior work even if the attempt was never saved.
 for(const orphan of [{completed:false,stage:'load'},{completed:false,stage:'performance',reportIds:[]},{completed:true}]){
  store.findLatestScheduledAutomation=key=>key===choice.key?{id:'alternate-orphan',kind:'plan',payload:{kind:'scheduled-result',automationIdentity:key,...orphan}}:latest(key);
  assert.equal(select().key,f.key);assert.equal(select().configurationPreference,undefined);
  const other={...alt,id:'fresh',launchConfig:{contextTokens:4096,batchSize:128}};
  assert.equal(select({configurations:[base,alt,other]}).configuration.id,'fresh');
 }
 store.findLatestScheduledAutomation=key=>{if(key===choice.key)throw Error('archive unavailable');return latest(key)};
 assert.equal(select().key,f.key);
 store.findLatestScheduledAutomation=key=>key===choice.key?undefined:latest(key);assert.equal(select().key,f.key);
 store.findLatestScheduledAutomation=()=>({...f.row,id:'new-unlinked'});assert.equal(select().key,f.key);store.findLatestScheduledAutomation=latest;
 f.row.payload.reportIds=['unverified'];assert.equal(select().key,f.key);
});
