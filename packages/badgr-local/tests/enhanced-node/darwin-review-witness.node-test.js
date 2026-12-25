import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from '../../src/enhanced/runtime.js';
import {createDarwinReviewWitness,validateDarwinReviewLimits,equalDarwinReviewMappings,summarizeDarwinReviewWitness} from '../../src/enhanced/darwin-review-witness.js';
import {isManagedDarwinMetalAdapter} from '../../src/enhanced/darwin-runtime-proof.js';
const G=2**30,M=2**20,h='a'.repeat(64);
test('selected guard ceiling is hardware-independent and conservative reserves never lowered',()=>{
 assert.equal(validateDarwinReviewLimits({maxMemoryBytes:32*G,minRamBytes:3*G,minVramBytes:768*M}).maxMemoryBytes,32*G);
 for(const x of [{maxMemoryBytes:8*G,minRamBytes:G,minVramBytes:768*M},{maxMemoryBytes:8*G,minRamBytes:2*G,minVramBytes:256*M},{minRamBytes:2*G,minVramBytes:768*M}])assert.throws(()=>validateDarwinReviewLimits(x),/Exact selected/);
});
test('actual Metal factory kind normalized and borrowed endpoints/caller reports cannot issue witness',()=>{
 const b=createBackend({kind:'llama.cpp-metal',modelPath:'/tmp/not-used.gguf',model:'synthetic',binary:'/tmp/no-engine'});
 assert.equal(b.kind,'llama.cpp');assert.equal(b.acceleration,'metal');assert.equal(b.child,null);assert.equal(isManagedDarwinMetalAdapter(b),true);assert.equal(isManagedDarwinMetalAdapter(createBackend({kind:'llama.cpp-cpu',modelPath:'/tmp/no-model',model:'synthetic'})),false);assert.equal(isManagedDarwinMetalAdapter(createBackend({kind:'openai',model:'synthetic'})),false);
 assert.throws(()=>summarizeDarwinReviewWitness({was:'post',report:{breach:null}}),/Exact completed/);
 assert.throws(()=>createDarwinReviewWitness({backend:createBackend({kind:'openai',model:'synthetic'}),limits:{maxMemoryBytes:8*G,minRamBytes:2*G,minVramBytes:768*M}}),/Native unprivileged|Fresh actual/);
 if(process.platform!=='darwin'||process.arch!=='arm64')assert.throws(()=>createDarwinReviewWitness({backend:b,limits:{maxMemoryBytes:8*G,minRamBytes:2*G,minVramBytes:768*M}}),/Native unprivileged/);
});
test('private ready/post mapping comparison denies changed version, engine, mapping, helper and fake native admission',()=>{
 const p={status:'observed-engine-file-scope-only',approvedNative:false,comparisonEligible:false,completeNativeAttestation:false,runtimeVersion:'demo',processIdentityDigest:h,mappingDigest:h,engineMappingDigest:h,helperSha256:h,engineBuildDigest:h,engineFiles:[{name:'owned-executable',sha256:h,bytes:32}]};
 assert.equal(equalDarwinReviewMappings(p,structuredClone(p)),true);const incomplete={...p};delete incomplete.processIdentityDigest;assert.equal(equalDarwinReviewMappings(p,incomplete),false);
 for(const [k,v] of Object.entries({runtimeVersion:'changed',processIdentityDigest:'c'.repeat(64),mappingDigest:'b'.repeat(64),engineMappingDigest:'b'.repeat(64),helperSha256:'b'.repeat(64),engineBuildDigest:'b'.repeat(64),approvedNative:true,comparisonEligible:true,completeNativeAttestation:true,engineFiles:[]}))assert.equal(equalDarwinReviewMappings(p,{...p,[k]:v}),false,k);
});
