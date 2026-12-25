import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {stableHash,envelope,openStore} from '../../src/enhanced/store.js';
import {scopeFor} from '../../src/enhanced/automation.js';
import {scheduledInferenceWorkloadDescriptor} from '../../src/enhanced/scheduled-workflow.js';
import {benchmarkManagedEngine} from '../../src/enhanced/engine-platform.js';
import {reconstructEngineResearchPreview,previewOwnedEngineResearch,validateEngineResearchReviewTicket,ENGINE_RESEARCH_OPT_IN} from '../../src/enhanced/engine-research-admission.js';
const G=2**30, H=x=>stableHash(x),now=1700000000000;
function fixture(home='/private-work'){
 const targetPath=home.startsWith('/Volumes/')?path.posix:path;
 const files=[{path:'src/a.js',sha256:H('file'),gitBlob:'b'.repeat(40)}];
 const source={protocol:'verified-git-closure-v1',commit:'a'.repeat(40),files,closureDigest:H(files)};
 const pin={engineId:'llama.cpp',backend:'cuda',binary:targetPath.join(home,'native','llama-server'),sha256:H('native')};
 const settings={enabled:true,benchmarkMode:'inference',fitPolicy:'safe-fit',ssdMode:'off',runtime:'llama.cpp-cuda',binary:pin.binary,maxCandidates:1,maxModelGiB:8,minModelGiB:0,maxMemoryGiB:8,contextTokens:2048,maxRunMinutes:15,maxJobMinutes:10,query:'',researchMode:'off'};
 const hardware={source:'detected',platform:'linux',architecture:'x64',cpu:{model:'Intel Core i7'},memory:{totalBytes:8*G,availableBytes:6*G,unified:false},gpus:[{vendor:'nvidia',name:'NVIDIA RTX 2060 SUPER',totalBytes:8*G,freeBytes:7*G,unified:false}],disk:{freeBytes:10*G},runtimes:{'llama.cpp-cuda':{available:true,version:'1.2.3',hybrid:true}}};
 const cap=values=>({state:'verified',values,evidence:['native-advertisement']});
 const engine={engineId:'llama.cpp',adapterKind:'managed',availability:'probe-verified',admission:{state:'unverified'},identity:{version:'1.2.3',executableDigest:pin.sha256,probeDigest:H('probe')},capabilities:{formats:cap(['gguf']),backends:cap(['cuda']),optimizations:cap(['contextTokens','gpuLayers'])}};
 const sha=H('artifact'),file=targetPath.join(home,'managed-models','model','model.gguf'),shape={metadataComplete:true,metadataSource:'gguf-header',architecture:'llama',layers:4,hiddenSize:256,attentionHeads:4,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:8192,vocabSize:256,totalParameters:1000000,quantization:'Q4_K_M'};
 const v={id:'variant',source:'huggingface',repo:'publisher/model',revision:'c'.repeat(40),format:'gguf',complete:true,weightBytes:2*G,quantization:'Q4_K_M',shape,files:[{path:'model.gguf',sizeBytes:2*G,sha256:sha}]};
 const proof={sha256:sha,path:file,dev:1,ino:2,size:2*G,mtimeMs:100,regular:true,symlink:false,singleLink:true,header:shape};
 const owned={sha256:sha,file,dev:1,ino:2,size:2*G,mtimeMs:100,sourceVariant:v};
 const state={schema:1,attempts:{},owned:{[sha]:owned}};
 const policy=envelope('plan',{kind:ENGINE_RESEARCH_OPT_IN,schema:1,enabled:true,cutoffAt:now+15*60000,sourceDigest:H(source),pin,lane:'already-owned-inference-baseline'});
 const catalog=envelope('catalog',{automationCatalog:true,discoveryQuery:'',variants:[v]});
 return {home,now,settings,source,policy,hardware,engine,state,catalog,localProof:proof,descriptor:scheduledInferenceWorkloadDescriptor()};
}
test('exact current archive and local evidence yields only a linked review',()=>{const x=fixture(),p=reconstructEngineResearchPreview(x);assert.equal(p.status,'exact-owned-review',p.reason);assert.equal(p.launchAuthorized,false);assert.equal(p.candidate.workload.kind,'inference');assert.equal(p.candidate.workload.cacheState,'runtime-warmed');assert.equal(p.reservationDigest,H(p.reservation));assert.equal(p.reservation.catalog.digest,H(x.catalog));assert.equal(p.reservation.candidateIdentity,p.identity.key);assert.equal(p.reservation.selectionDigest,H(p.selection));assert.equal(p.reservation.sourceDigest,H(x.source));assert.equal(p.selection.limits.maxMemoryBytes,8*G);assert.equal(p.reservation.ordinaryScope,scopeFor(x.hardware,x.settings.runtime,x.settings));});
test('existing real scheduler bridge dry-run never executes even with exact synthetic preview',async()=>{const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-research-review-'));try{const p=reconstructEngineResearchPreview(fixture(home));assert.equal(p.status,'exact-owned-review',p.reason);const out=await benchmarkManagedEngine(p.selection,{home,dryRun:true});assert.equal(out.workflow.dryRun,true);assert.equal(out.workflow.executed,0);assert.equal(out.prepared.config.fitPolicy,'safe-fit');assert.equal(out.prepared.config.candidates[0].sha256,p.identity.artifactSha256);await assert.rejects(benchmarkManagedEngine(p.selection,{home,dryRun:false,execute:true}),/preview-only/);assert.deepEqual(await fs.readdir(home),[]);}finally{await fs.rm(home,{recursive:true,force:true});}});
test('default absent explicit policy is no-op and injected store ignored',async()=>{const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-research-empty-'));try{const realHome=await fs.realpath(home);const store=await openStore(realHome);store.close();let calls=0;const injected={list(){calls++;throw Error('must not be called')}};const r=await previewOwnedEngineResearch({store:injected,home:realHome});assert.equal(r.status,'unverified');assert.match(r.reason,(process.platform==='linux'||process.platform==='darwin'&&process.arch==='arm64')?/opt-in/:/supported-native/);assert.equal(calls,0);assert.equal(r.launchAuthorized,false);await assert.rejects(validateEngineResearchReviewTicket({},{}),/exact-code-owned/);}finally{await fs.rm(home,{recursive:true,force:true});}});
test('fails closed on source, cutoff, unsupported fit mode, native proof and unknown local hold',()=>{for(const edit of [x=>x.source.commit='e'.repeat(40),x=>x.policy.payload.cutoffAt=now+10,x=>x.settings.fitPolicy='maximum-capacity',x=>x.engine.identity.version='other',x=>x.engine.availability='not-observed',x=>x.hardware.gpus[0].freeBytes=G,x=>x.state.coverageCompletion={active:{}},x=>x.state.domainReacquisitions={a:{phase:'unresolved'}},x=>x.state.attempts={a:{status:'running'}},x=>x.descriptor={...x.descriptor,repetitions:2}]){const x=fixture();edit(x);const r=reconstructEngineResearchPreview(x);assert.equal(r.status,'unverified',r.reason);assert.equal(r.launchAuthorized,false);}});
test('no retrospective association or local identity/shape substitution',()=>{for(const edit of [x=>x.localProof.ino=3,x=>x.localProof.header={...x.localProof.header,architecture:'other'},x=>x.localProof.header={...x.localProof.header,metadataComplete:false},x=>x.localProof.singleLink=false,x=>x.catalog.payload.discoveryQuery='other',x=>x.state.owned[x.localProof.sha256].deletedAt='retired',x=>x.state.attempts={a:{status:'completed',sha256:x.localProof.sha256,workloadScope:scopeFor(x.hardware,x.settings.runtime,x.settings)}}]){const x=fixture();edit(x);assert.equal(reconstructEngineResearchPreview(x).status,'unverified');}});

test('Apple unified maximum-capacity review preserves actual saved policy and cap, never substitutes safe-fit',()=>{
 const x=fixture('/Volumes/Synthetic SSD/private/state');
 x.settings.runtime='llama.cpp-metal';x.settings.fitPolicy='maximum-capacity';x.settings.researchMode='balanced';x.settings.researchKnobs='all';
 x.policy.payload.pin.backend='metal';x.policy.payload.externalVolume={root:'/Volumes/Synthetic SSD',uuid:'12345678-1234-1234-1234-123456789ABC'};
 x.engine.capabilities.backends.values=['metal'];
 x.hardware.platform='darwin';x.hardware.architecture='arm64';x.hardware.cpu.model='Apple M2';x.hardware.memory={totalBytes:16*G,availableBytes:10*G,unified:true,source:'vm_stat (conservative reclaimable)'};
 x.hardware.gpus=[{vendor:'apple',name:'Apple M2 GPU',totalBytes:null,freeBytes:null,unified:true}];x.hardware.runtimes={'llama.cpp-metal':{available:true,version:'1.2.3',unified:true}};
 x.volume={...x.policy.payload.externalVolume,external:true,ownershipEnabled:true,dev:1,ino:77};
 x.localProof.ownerDirectoryVerified=true;x.localProof.volumeDigest=H(x.volume);
 const r=reconstructEngineResearchPreview(x);
 assert.equal(r.status,'exact-owned-review',r.reason);
 assert.equal(r.selection.fitPolicy,'maximum-capacity');assert.equal(r.fit.policy,'maximum-capacity');assert.equal(r.selection.limits.maxMemoryBytes,8*G);assert.equal(r.selection.limits.minRamBytes,G);
 assert.equal(r.mappedRuntimeEvidence,'unavailable');assert.equal(r.launchAuthorized,false);assert.equal(r.reservation.externalVolumeDigest,H(x.volume));
 for(const edit of [y=>y.volume=undefined,y=>y.volume.ownershipEnabled=false,y=>y.hardware.memory.unified=false,y=>y.hardware.memory.availableBytes=G,y=>y.localProof.volumeDigest='bad',y=>y.localProof.header={...y.localProof.header,metadataComplete:false}]){const y=structuredClone(x);edit(y);assert.equal(reconstructEngineResearchPreview(y).status,'unverified');}
});
test('settled exact configuration excluded, different source, engine or workload does not blacklist SHA',()=>{const x=fixture(),p=reconstructEngineResearchPreview(x);assert.equal(p.status,'exact-owned-review');
 const scope={artifactSha256:p.reservation.artifactSha256,engineProbeDigest:p.reservation.engineProbeDigest,hardwareDigest:p.reservation.hardwareDigest,sourceDigest:p.reservation.sourceDigest,workloadDigest:p.reservation.workloadDigest,configurationDigest:H({contextTokens:x.settings.contextTokens,gpuLayers:10000})};
 assert.equal(reconstructEngineResearchPreview({...x,settledScopes:[scope]}).status,'unverified');
 for(const k of ['engineProbeDigest','sourceDigest','hardwareDigest','configurationDigest','workloadDigest'])assert.equal(reconstructEngineResearchPreview({...x,settledScopes:[{...scope,[k]:H('different')}]}).status,'exact-owned-review');
});
