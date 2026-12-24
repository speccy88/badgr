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
