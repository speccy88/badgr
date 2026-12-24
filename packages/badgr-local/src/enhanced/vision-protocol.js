/** Original, deterministic image fixtures; protocol is separate from text scores.
 *  SPDX-License-Identifier: Apache-2.0
 *  No arbitrary file, remote URI, tool calls, audio/video or user imagery.
 */
import {createHash} from 'node:crypto';
import {lfm3CapabilityIdentity} from './lfm3-capability.js';

export const VISION_PROTOCOL='badgr.vision.synthetic.v1';
export const VISION_LIMITS=Object.freeze({contextTokens:4096,maxImageTokens:512,maxPixels:512*512,maxWidth:512,maxHeight:512,images:1,parallel:1,batchSize:256,microbatchSize:256,mtmdBatchMaxTokens:512,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16',maxTokens:32,temperature:0,thinking:false,seed:42871});
const repo='LiquidAI/LFM3-VL-2B-GGUF',revision='1add221a5ea6c047fcf1eaaf2d247939d7cf8849';
const pin=(role,name,bytes,sha256)=>Object.freeze({role,repo,revision,name,bytes,sha256});
export const VISION_PINS=Object.freeze({
 engineCommit:'29bf7a1b237341063bd14b40b3b372eeec218c2c',
 decoders:Object.freeze([
  pin('decoder','LFM3-VL-2B-Q4_K_M.gguf',1099627808,'56dac2e192ff0d9ab8507f4f1aeb4aed0463449bbbefaac79497f041c95f21eb'),
  pin('decoder','LFM3-VL-2B-Q5_K_M.gguf',1258663200,'613496a9437bc72b09f57cb54365a9759dd639e20ce7715470bdd7ac1cf22790')
 ]),
 projector:pin('projector','mmproj-LFM3-VL-2B-Q8_0.gguf',203031872,'c5c5b58d544a18da919172d2d0368090ea1a4a351b6feb7f8a326a264a5918ab')
});
const sha=b=>createHash('sha256').update(b).digest('hex');
const demand=(condition,message)=>{if(!condition)throw Error(message)};
const C={white:[250,250,245],black:[18,22,28],red:[209,37,40],blue:[28,99,194],green:[23,149,89],gray:[160,165,170]};
const glyphs={
 A:['01110','10001','10001','11111','10001','10001','10001'],
 B:['11110','10001','10001','11110','10001','10001','11110'],
 C:['01111','10000','10000','10000','10000','10000','01111'],
 K:['10001','10010','10100','11000','10100','10010','10001'],
 M:['10001','11011','10101','10101','10001','10001','10001'],
 R:['11110','10001','10001','11110','10100','10010','10001'],
 '2':['01110','10001','00001','00010','00100','01000','11111'],
 '4':['00010','00110','01010','10010','11111','00010','00010'],
 '7':['11111','00001','00010','00100','01000','01000','01000'],
 '9':['01110','10001','10001','01111','00001','00001','01110']
};
function canvas(w,h){
 demand(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=VISION_LIMITS.maxWidth&&h<=VISION_LIMITS.maxHeight,'Invalid fixture dimensions');
 const pixels=Buffer.alloc(w*h*3);
 const put=(x,y,c)=>{if(x<0||y<0||x>=w||y>=h)return;const o=(y*w+x)*3;pixels[o]=c[0];pixels[o+1]=c[1];pixels[o+2]=c[2]};
 const rect=(x,y,width,height,c)=>{for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++)put(i,j,c)};
 rect(0,0,w,h,C.white);
 return {w,h,pixels,rect,
   circle:(cx,cy,r,c)=>{for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++)if((x-cx)**2+(y-cy)**2<=r*r)put(x,y,c)},
   triangle:(cx,cy,r,c)=>{for(let y=cy-r;y<=cy+r;y++){const half=Math.floor((y-(cy-r))*0.55);for(let x=cx-half;x<=cx+half;x++)put(x,y,c)}},
   text:(str,x,y,s,c=C.black)=>{for(const [k,ch] of [...str].entries()){const glyph=glyphs[ch];demand(glyph,'Unknown fixture glyph');for(let j=0;j<7;j++)for(let i=0;i<5;i++)if(glyph[j][i]==='1')rect(x+(k*6+i)*s,y+j*s,s,s,c)}}
 };
}
// Canonical PNG encoder: filter zero RGB, stored (uncompressed) DEFLATE blocks,
// standard Adler-32 and CRC-32. No platform font, random seed, zlib variation,
// timestamps, metadata or external assets. Stable bytes across Node versions.
function crc32(b){let v=0xffffffff;for(const n of b){v^=n;for(let k=0;k<8;k++)v=(v>>>1)^((v&1)?0xedb88320:0)}return (v^0xffffffff)>>>0}
function zstored(b){const parts=[Buffer.from([0x78,0x01])];for(let i=0;i<b.length;i+=65535){const n=Math.min(65535,b.length-i),header=Buffer.alloc(5);header[0]=i+n===b.length?1:0;header.writeUInt16LE(n,1);header.writeUInt16LE((~n)&65535,3);parts.push(header,b.subarray(i,i+n))}let a=1,s=0;for(const v of b){a=(a+v)%65521;s=(s+a)%65521}const checksum=Buffer.alloc(4);checksum.writeUInt32BE(((s<<16)|a)>>>0);parts.push(checksum);return Buffer.concat(parts)}
function chunk(name,data){const type=Buffer.from(name),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([type,data])));return Buffer.concat([length,type,data,crc])}
function png({w,h,pixels}){const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;const raw=Buffer.alloc(h*(w*3+1));for(let y=0;y<h;y++)pixels.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zstored(raw)),chunk('IEND',Buffer.alloc(0))])}
const fixtureMap=new Map();
function add(id,pair,task,question,answer,draw){
 const c=canvas(task==='ocr'?384:320,256);draw(c);const bytes=png(c),digest=sha(bytes);
 const spec=Object.freeze({id,pair,task,question,answer,width:c.w,height:c.h,mime:'image/png',bytes:bytes.length,sha256:digest});
 fixtureMap.set(id,{spec,bytes});return spec;
}
const count=(n)=>c=>{const xy=[[60,64],[160,64],[260,64],[60,175],[160,175],[260,175]];for(const [i,[x,y]] of xy.entries())c.circle(x,y,24,[0,2,3,5].slice(0,n).includes(i)?C.red:C.blue)};
const spatial=(left)=>c=>{c.triangle(left?83:235,128,43,C.green);c.rect(left?200:48,93,70,70,C.blue)};
const ocr=(str)=>c=>{c.rect(12,65,360,126,C.white);c.text(str,29,88,13)};
const chart=(heights)=>c=>{c.rect(35,34,3,174,C.black);c.rect(35,205,254,3,C.black);for(const [i,h] of heights.entries()){let x=65+i*83;c.rect(x,205-h,44,h,[C.red,C.blue,C.green][i]);c.text('ABC'[i],x+12,218,4)}};
export const VISION_CASES=Object.freeze([
 add('count-a','count','count','How many red circles are visible? Reply with only the number.','2',count(2)),
 add('count-b','count','count','How many red circles are visible? Reply with only the number.','4',count(4)),
 add('spatial-a','spatial','spatial','Is the green triangle to the LEFT or RIGHT of the blue square? Reply only LEFT or RIGHT.','LEFT',spatial(true)),
 add('spatial-b','spatial','spatial','Is the green triangle to the LEFT or RIGHT of the blue square? Reply only LEFT or RIGHT.','RIGHT',spatial(false)),
 add('ocr-a','ocr','ocr','Read the four-character code in this image. Reply with only the exact code.','A7K2',ocr('A7K2')),
 add('ocr-b','ocr','ocr','Read the four-character code in this image. Reply with only the exact code.','M4R9',ocr('M4R9')),
 add('chart-a','chart','chart','Which letter labels the tallest bar? Reply only A, B, or C.','B',chart([65,142,96])),
 add('chart-b','chart','chart','Which letter labels the tallest bar? Reply only A, B, or C.','C',chart([96,65,142]))
]);
export const VISION_PROTOCOL_DIGEST=sha(Buffer.from(JSON.stringify({protocol:VISION_PROTOCOL,limits:VISION_LIMITS,cases:VISION_CASES})));
const publicPin=p=>Object.fromEntries(['role','repo','revision','name','bytes','sha256'].map(k=>[k,p[k]]));
function publicProvenance(p){const keys=['protocol','engineCommit','engineVersion','engineExecutableSha256','engineLibrarySha256','runtimeKind','decoderGpuVerified','projectorGpuVerified','projectorDevice','projectorHostFallback','imageInputVerified','textOutputVerified','contextTokens','maxImageTokens','parallel','watchdogArmed','modelAlias'];return {...Object.fromEntries(keys.map(k=>[k,p[k]])),decoder:publicPin(p.decoder),projector:publicPin(p.projector)}}
const safeNumbers=(v,keys)=>v&&typeof v==='object'?Object.fromEntries(keys.filter(k=>Number.isFinite(v[k])&&v[k]>=0).map(k=>[k,v[k]])):null;
function internal(id){const f=fixtureMap.get(id);demand(f,'Unknown vision fixture');return f}
export function getVisionFixture(id){const f=internal(id);return {...f.spec,imageBytes:Buffer.from(f.bytes)}}
export function validateVisionImage(id,bytes){
 const f=internal(id),b=Buffer.isBuffer(bytes)?bytes:null;
 demand(b&&b.length===f.spec.bytes&&sha(b)===f.spec.sha256&&b.equals(f.bytes),'Vision fixture bytes are not exact protocol image');
 demand(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.readUInt32BE(16)===f.spec.width&&b.readUInt32BE(20)===f.spec.height,'Invalid PNG image/dimensions');
 return true;
}
export function buildVisionRequest(id){
 const {spec,bytes}=internal(id);validateVisionImage(id,bytes);
 return {messages:[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,'+bytes.toString('base64')}},{type:'text',text:spec.question}]}],temperature:VISION_LIMITS.temperature,thinking:VISION_LIMITS.thinking,seed:VISION_LIMITS.seed,maxTokens:VISION_LIMITS.maxTokens};
}
export function visionRequestDigest(id,req=buildVisionRequest(id)){
 assertVisionRequest(id,req);return sha(Buffer.from(JSON.stringify(req)));
}
export function assertVisionRequest(id,req){
 const expected=buildVisionRequest(id);
 // Canonical shape, exact bytes/question/settings: never allow text-only or
 // remote media substitution, arbitrary image expansion, tools or video.
 demand(req&&JSON.stringify(req)===JSON.stringify(expected),'Vision request differs from exact image protocol');
 const url=req.messages[0].content[0].image_url.url;
 validateVisionImage(id,Buffer.from(url.slice('data:image/png;base64,'.length),'base64'));
 return true;
}
const exactPin=(candidate,p)=>candidate&&Object.keys(p).every(k=>candidate[k]===p[k]);
/** Call after real guarded load evidence exists. Booleans are attestation
 * fields supplied by the managed runner, not derived from model name. */
export function validateVisionProvenance(p){
 demand(p?.protocol===VISION_PROTOCOL&&p.engineCommit===VISION_PINS.engineCommit&&lfm3CapabilityIdentity({version:p.engineVersion,executableSha256:p.engineExecutableSha256,librarySha256:p.engineLibrarySha256}),'Missing exact vision engine/protocol identity');
 demand(VISION_PINS.decoders.some(d=>exactPin(p.decoder,d))&&exactPin(p.projector,VISION_PINS.projector),'Missing exact pinned decoder/projector identity');
 demand(p.runtimeKind==='llama.cpp-cuda'&&p.decoderGpuVerified===true&&p.projectorGpuVerified===true&&p.projectorDevice==='CUDA0'&&p.projectorHostFallback===false,'Missing full decoder and projector GPU proof');
 demand(p.imageInputVerified===true&&p.textOutputVerified===true,'Managed server did not positively verify modality');
 demand(p.contextTokens===VISION_LIMITS.contextTokens&&p.maxImageTokens===VISION_LIMITS.maxImageTokens&&p.parallel===VISION_LIMITS.parallel,'Vision resource bounds differ from protocol');
 demand(p.watchdogArmed===true,'Missing independent guard attestation');
 demand(typeof p.modelAlias==='string'&&p.modelAlias.length>0&&p.modelAlias.length<=256,'Missing exact managed response model identity');
 return true;
}
/** Only completed real inference cases can receive correctness. An aborted or
 * partial cohort has no complete-protocol aggregate score, even if some
 * returned answers were correct. It cannot be compared with text suites. */
export function scoreVisionResults({provenance,trials=[],aborted=false,guardPassed=false}={}){
 validateVisionProvenance(provenance);
 demand(Array.isArray(trials)&&trials.length<=VISION_CASES.length,'Invalid vision trial roster');
 const seen=new Set(),results=[];
 for(const t of trials){
  const {spec}=internal(t?.caseId);demand(!seen.has(spec.id),'Duplicate vision case');seen.add(spec.id);
  demand(t.fixtureSha256===spec.sha256&&t.requestDigest===visionRequestDigest(spec.id)&&t.mediaCount===1,'Invalid or missing exact image request evidence');
  if(t.status==='ok'){
   demand(t.actualInference===true&&t.mediaEncodingVerified===true&&Number.isSafeInteger(t.mediaEncodeBatches)&&t.mediaEncodeBatches>0&&typeof t.answer==='string'&&t.answer.trim().length>0&&t.answer.length<=1024&&t.responseModel===provenance.modelAlias&&Number.isFinite(t.elapsedMs)&&t.elapsedMs>0&&typeof t.finishReason==='string'&&t.finishReason.length>0,'Missing completed actual image inference evidence');
   const correct=t.finishReason==='stop'&&t.answer.trim().toUpperCase()===spec.answer;
   results.push({caseId:spec.id,task:spec.task,pair:spec.pair,status:'ok',mediaEncodingVerified:true,mediaEncodeBatches:t.mediaEncodeBatches,correct,answer:t.answer,fixtureSha256:spec.sha256,requestDigest:t.requestDigest,elapsedMs:t.elapsedMs,usage:safeNumbers(t.usage,["promptTokens","outputTokens","reasoningTokens"]),metrics:safeNumbers(t.metrics,["elapsedMs","ttftMs","promptMs","decodeMs","loadMs","providerMs","promptEvalTokens","outputEvalTokens","promptTokensPerSecond","generationTokensPerSecond","endToEndOutputTokensPerSecond"]),finishReason:t.finishReason});
  }else{
   demand(['guard-aborted','timeout','inference-error','protocol-error','cancelled'].includes(t.status),'Invalid vision trial status');
   results.push({caseId:spec.id,task:spec.task,pair:spec.pair,status:t.status,correct:null,fixtureSha256:spec.sha256,requestDigest:t.requestDigest});
  }
 }
 const successful=results.filter(t=>t.status==='ok'),correct=successful.filter(t=>t.correct===true).length;
 const complete=aborted===false&&guardPassed===true&&successful.length===VISION_CASES.length;
 const pairs=Object.fromEntries([...new Set(VISION_CASES.map(c=>c.pair))].map(pair=>{const r=results.filter(t=>t.pair===pair&&t.status==='ok');return [pair,r.length===2?r.every(t=>t.correct):null]}));
 return {protocol:VISION_PROTOCOL,modality:'image-to-text',separateFromText:true,protocolDigest:VISION_PROTOCOL_DIGEST,provenance:publicProvenance(provenance),plannedCases:VISION_CASES.length,attemptedCases:trials.length,completedCases:successful.length,correctCases:correct,coverage:complete?'complete':aborted?'guard-aborted':'partial',score:complete?correct/VISION_CASES.length:null,pairedContrast:pairs,elapsedMs:successful.reduce((n,t)=>n+t.elapsedMs,0),results};
}
