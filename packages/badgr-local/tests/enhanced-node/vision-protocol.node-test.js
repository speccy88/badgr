import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {VISION_PROTOCOL,VISION_LIMITS,VISION_PINS,VISION_CASES,getVisionFixture,validateVisionImage,buildVisionRequest,assertVisionRequest,visionRequestDigest,validateVisionProvenance,scoreVisionResults} from '../../src/enhanced/vision-protocol.js';
const digest=b=>createHash('sha256').update(b).digest('hex');
const known=[
 '03557cddc3e128beb19a4184ab07a5801b1b5d92ffacaa4a42abb54bb16075fc','2489c35c4cb36e0ec747b93905bb36ffe614633316c764c708a7ac24a29bba98',
 '74e0f6bf1e11bcc6e876d8088a45139282c8b9493dd8192313a8f017b53fa8af','7144637c9a1d8277e08022dc91d3ab5d87dab0d33d584525c8e58607e4311cf8',
 '91469b008619f7ea2450469b44733b6fbdceac5ff6cead5c7402437a7e5e3ac5','2c2d552de7e9b0efd180ba33dc9208851436d781c01c83e20e02854446114487',
 '06d71f07071c9365600721d816f1755f96ad4b76f7f05e5d9f38656f57715995','f4dd10607321746beb704e5ea80d738e3a9cdcd9e49ed77e2218d9cc75a92b2a'
];
function decode(f){
 const b=f.imageBytes;assert.equal(b.readUInt32BE(16),f.width);assert.equal(b.readUInt32BE(20),f.height);
 const parts=[];let i=8;while(i<b.length){const n=b.readUInt32BE(i),type=b.toString('ascii',i+4,i+8);if(type==='IDAT')parts.push(b.subarray(i+8,i+8+n));i+=12+n}
 const raw=inflateSync(Buffer.concat(parts));assert.equal(raw.length,f.height*(1+f.width*3));
 for(let y=0;y<f.height;y++)assert.equal(raw[y*(1+f.width*3)],0);
 return (x,y)=>[...raw.subarray(y*(f.width*3+1)+1+x*3,y*(f.width*3+1)+4+x*3)];
}
const provenance={protocol:VISION_PROTOCOL,engineCommit:VISION_PINS.engineCommit,engineVersion:'1.2.0-dev (build 13688, commit 29bf7a1b2)',engineExecutableSha256:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',engineLibrarySha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858',decoder:VISION_PINS.decoders[0],projector:VISION_PINS.projector,runtimeKind:'llama.cpp-cuda',decoderGpuVerified:true,projectorGpuVerified:true,projectorDevice:'CUDA0',projectorHostFallback:false,imageInputVerified:true,textOutputVerified:true,contextTokens:VISION_LIMITS.contextTokens,maxImageTokens:VISION_LIMITS.maxImageTokens,parallel:1,watchdogArmed:true,modelAlias:'test-exact-vision'};
const trial=c=>({caseId:c.id,fixtureSha256:c.sha256,requestDigest:visionRequestDigest(c.id),mediaCount:1,status:'ok',actualInference:true,mediaEncodingVerified:true,mediaEncodeBatches:1,responseModel:provenance.modelAlias,answer:c.answer,elapsedMs:100,finishReason:'stop',usage:{promptTokens:100,outputTokens:1}});
test('eight canonical PNGs have fixed digests, real RGB raster and bounded dimensions',()=>{
 assert.deepEqual(VISION_CASES.map(c=>c.sha256),known);
 for(const c of VISION_CASES){const f=getVisionFixture(c.id);assert.equal(f.bytes,f.imageBytes.length);assert.equal(digest(f.imageBytes),c.sha256);assert.ok(validateVisionImage(c.id,f.imageBytes));assert.ok(c.width<=512&&c.height<=512);decode(f)}
});
test('matched prompts have different images and correct contrasting pixel facts',()=>{
 for(let i=0;i<VISION_CASES.length;i+=2){const [a,b]=VISION_CASES.slice(i,i+2);assert.equal(a.question,b.question);assert.notEqual(a.sha256,b.sha256);assert.notEqual(a.answer,b.answer)}
 const red=[209,37,40],blue=[28,99,194],green=[23,149,89];
 assert.deepEqual(decode(getVisionFixture('count-a'))(60,64),red);assert.deepEqual(decode(getVisionFixture('count-a'))(60,175),blue);
 assert.deepEqual(decode(getVisionFixture('count-b'))(60,175),red);assert.deepEqual(decode(getVisionFixture('spatial-a'))(83,128),green);
 assert.deepEqual(decode(getVisionFixture('spatial-b'))(235,128),green);
 assert.deepEqual(decode(getVisionFixture('chart-a'))(165,80),blue);assert.deepEqual(decode(getVisionFixture('chart-b'))(250,80),green);
});
test('requests use one real data PNG and exact prompt/settings; reject remote, text fallback, mutation',()=>{
 const req=buildVisionRequest('count-a');assert.ok(assertVisionRequest('count-a',req));
 const url=req.messages[0].content[0].image_url.url;assert.ok(url.startsWith('data:image/png;base64,'));assert.ok(validateVisionImage('count-a',Buffer.from(url.split(',')[1],'base64')));
 assert.equal(req.messages[0].content.length,2);
 const bad=structuredClone(req);bad.messages[0].content[0].image_url.url='https://example.com/img.png';assert.throws(()=>assertVisionRequest('count-a',bad));
 assert.throws(()=>assertVisionRequest('count-a',{...req,messages:[{role:'user',content:'How many red circles are visible?'}]}));
 assert.throws(()=>assertVisionRequest('count-a',buildVisionRequest('count-b')));assert.throws(()=>assertVisionRequest('count-a',{...req,tools:[]}));
 const modified=getVisionFixture('count-a').imageBytes;modified[30]^=1;assert.throws(()=>validateVisionImage('count-a',modified));
 assert.throws(()=>validateVisionImage('count-a',Buffer.from('not png')));
});
test('provenance requires correct revision+decoder+projector, image modality and both full GPU proofs',()=>{
 assert.ok(validateVisionProvenance(provenance));
 for(const bad of [{...provenance,projector:null},{...provenance,projector:{...provenance.projector,sha256:'0'.repeat(64)}},{...provenance,projectorGpuVerified:false},{...provenance,imageInputVerified:false},{...provenance,decoderGpuVerified:false},{...provenance,projectorHostFallback:true},{...provenance,watchdogArmed:false},{...provenance,maxImageTokens:1024},{...provenance,engineCommit:'other'}])assert.throws(()=>validateVisionProvenance(bad));
});
test('complete true vision cohort is scored separately; pair contrast distinguishes same answer guessing',()=>{
 const tx=VISION_CASES.map(trial);tx[1]={...tx[1],answer:'2'};const r=scoreVisionResults({provenance,trials:tx,guardPassed:true});
 assert.equal(r.modality,'image-to-text');assert.equal(r.separateFromText,true);assert.equal(r.coverage,'complete');assert.equal(r.score,7/8);assert.equal(r.pairedContrast.count,false);assert.equal(r.pairedContrast.ocr,true);
});
test('partial/guard-aborted cohorts cannot gain full aggregate score',()=>{
 const tx=VISION_CASES.map(trial);
 assert.equal(scoreVisionResults({provenance,trials:tx.slice(0,2),guardPassed:true}).score,null);assert.equal(scoreVisionResults({provenance,trials:tx,guardPassed:false}).score,null);assert.equal(scoreVisionResults({provenance,trials:tx,aborted:true,guardPassed:false}).score,null);
 tx[1]={...tx[1],status:'guard-aborted',actualInference:false};const r=scoreVisionResults({provenance,trials:tx,aborted:true});assert.equal(r.score,null);assert.equal(r.results[1].correct,null);assert.equal(r.completedCases,7);
 assert.throws(()=>scoreVisionResults({provenance,trials:[{...tx[0],actualInference:false}],guardPassed:true}));assert.throws(()=>scoreVisionResults({provenance,trials:[{...tx[0],mediaCount:0}],guardPassed:true}));assert.throws(()=>scoreVisionResults({provenance,trials:[{...tx[0],responseModel:'unrelated'}],guardPassed:true}));assert.throws(()=>scoreVisionResults({provenance,trials:[tx[0],tx[0]],guardPassed:true}));
});
test('public scorecard strips unrecognized path/token and raw metadata fields',()=>{
 const p={...provenance,apiKey:'no-disclosure',projector:{...provenance.projector,path:'/private/path'}};
 const t={...trial(VISION_CASES[0]),usage:{outputTokens:1,secret:'no-disclosure'},metrics:{ttftMs:10,path:'/private/path'}};
 const r=scoreVisionResults({provenance:p,trials:[t]});
 const raw=JSON.stringify(r);assert.ok(!raw.includes('no-disclosure'));assert.ok(!raw.includes('/private/path'));assert.equal(r.results[0].usage.outputTokens,1);assert.equal(r.results[0].metrics.ttftMs,10);assert.match(r.protocolDigest,/^[0-9a-f]{64}$/);
});
