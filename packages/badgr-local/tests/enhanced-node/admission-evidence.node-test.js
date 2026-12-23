import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observationFor,advanceAdmission,planCachePressure} from '../../src/enhanced/admission-evidence.js';
const MiB=2**20,GiB=2**30,sha='a'.repeat(64),revision='b'.repeat(40);
const shape={architecture:'llama',layers:4,hiddenSize:256,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:8192,vocabSize:256,metadataComplete:true,metadataSource:'gguf-owned-header'};
const candidate=(options={})=>({id:'fixture',sha256:sha,bytes:GiB,eligible:false,fit:{allowed:false,requiredBytes:2*GiB,usableBytes:2*GiB-MiB},acquired:{owned:true},variant:{source:'huggingface',revision,weightBytes:GiB,files:[{sha256:sha}],shape},...options});
const opts={scope:'fixture-scope',runtime:'llama.cpp-cuda',version:'1.0',settings:{fitPolicy:'maximum-capacity',maxMemoryGiB:8,contextTokens:4096}};
const obs=(c,options=opts)=>observationFor(c,options);
const at=(n,id)=>({at:n,cycleId:id});
test('No new benchmark score; owned exact blocked record requires material improvement plus independent margin observations',()=>{
 const o=obs(candidate());
 assert.equal(o.category,'memory-headroom');assert.equal(o.measured,false);assert.equal(o.runtimeStarted,false);
 const a=advanceAdmission(null,o,at(0,'a'));assert.equal(a.next.state,'blocked');assert.equal(a.allow,false);
 const barely=obs(candidate({eligible:true,fit:{allowed:true,requiredBytes:2*GiB,usableBytes:2*GiB+MiB}}));
 assert.equal(advanceAdmission(a.next,barely,at(100000,'b')).reason,'await-material-evidence-and-hysteresis');
 const better=obs(candidate({eligible:true,fit:{allowed:true,requiredBytes:2*GiB,usableBytes:3*GiB}}));
 const b=advanceAdmission(a.next,better,at(100000,'b'));assert.equal(b.next.state,'observing');assert.equal(b.allow,false);
 assert.equal(advanceAdmission(b.next,better,at(120000,'b')).allow,false); // same cycle
 assert.equal(advanceAdmission(b.next,better,at(105000,'c')).allow,false); // too soon
 const gateClosed=advanceAdmission(b.next,{...better,eligible:false},at(110000,'d'));assert.equal(gateClosed.next.positive,null);assert.equal(advanceAdmission(gateClosed.next,better,at(120000,'c')).allow,false);
 const c=advanceAdmission(b.next,better,at(120000,'c'));assert.equal(c.allow,true);assert.equal(c.next.state,'readmitted');
 assert.equal(advanceAdmission(c.next,o,at(130000,'d')).next.state,'blocked');
});
test('Metadata completion must actually change shape, not provenance label, and stale/malformed observations cannot re-admit',()=>{
 const block=obs(candidate({acquired:{owned:true,ownedHeader:{reason:'pinned-header-shape-conflict'}}}));
 const a=advanceAdmission(null,block,at(0,'a')).next;
 const next=candidate({eligible:true,fit:{allowed:true,requiredBytes:2*GiB,usableBytes:4*GiB}});
 const labelOnly=obs({...next,variant:{...next.variant,shape:{...shape,metadataSource:'gguf-header'}}});
 assert.equal(advanceAdmission(a,labelOnly,at(100000,'b')).allow,false);
 const fixed=obs({...next,variant:{...next.variant,shape:{...shape,keyHeadDim:128}}});
 const pending=advanceAdmission(a,fixed,at(100000,'b')).next;
 assert.equal(advanceAdmission(pending,fixed,at(100000+49*3600000,'c')).allow,false);
 assert.equal(advanceAdmission({},fixed,at(120000,'c')).reason,'invalid-prior-admission-evidence');
 assert.equal(advanceAdmission({...pending,sha256:'c'.repeat(64)},fixed,at(120000,'c')).allow,false);
 assert.equal(advanceAdmission(pending,{...fixed,revision:'e'.repeat(40)},at(120000,'c')).allow,false);
});
test('Evidence excludes non-owned or mismatched source and cache planner never claims reclaimed bytes or removal authority',()=>{
 assert.equal(obs(candidate({acquired:{owned:false}})),null);
 assert.equal(obs(candidate({installed:true})),null);
 const c=candidate();c.admissionEvidence=obs(c);
 const existing={[sha]:{sha256:sha,size:c.bytes}};
 const misses=[{sha256:'c'.repeat(64),bytes:4*GiB,eligible:false,reason:'Outside guarded disk headroom'}];
 const review=planCachePressure({candidates:[c,...misses],owned:existing,freeBytes:3*GiB,pending:{reservedRemainingBytes:MiB}});
 assert.equal(review.availableBytes,GiB-MiB);assert.equal(review.estimatedReclaimedBytes,0);assert.equal(review.actionTaken,false);
 assert.equal(review.rows[0].disposition,'review-parking-or-explicit-reacquisition-policy');assert.equal(review.rows[0].permissionToRemove,false);
 for(const options of [{protectedShas:[sha]},{attempts:{x:{sha256:sha,status:'running'}}},{attempts:{x:{sha256:sha,status:'completed'}}},{attempts:{x:{sha256:sha,status:'failed'}}}]){
  assert.equal(planCachePressure({candidates:[c,...misses],owned:existing,freeBytes:3*GiB,...options}).rows[0].disposition,'retain-protected');
 }
 const unknown=planCachePressure({candidates:[c,...misses],owned:existing,freeBytes:null});assert.equal(unknown.availableBytes,null);assert.equal(unknown.rows[0].disposition,'retain');
});
