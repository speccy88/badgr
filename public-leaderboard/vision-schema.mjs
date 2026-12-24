/** Public schema validation only; image observations are never text contributions. */
import {createHash} from 'node:crypto';
const HEX=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const need=(v,msg)=>{if(!v)throw Error('Vision observation: '+msg)};
const uniqueKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');
const n=(v,min,max,integer=false)=>Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isSafeInteger(v));
const protocol='badgr.vision.synthetic.v1',digest='0bc3c2b8d7eb67846e40e321fa367b93c7829959c0dd8671e4069ba3345d24a9';
const fixtures=Object.freeze({
 'count-a':'03557cddc3e128beb19a4184ab07a5801b1b5d92ffacaa4a42abb54bb16075fc','count-b':'2489c35c4cb36e0ec747b93905bb36ffe614633316c764c708a7ac24a29bba98',
 'spatial-a':'74e0f6bf1e11bcc6e876d8088a45139282c8b9493dd8192313a8f017b53fa8af','spatial-b':'7144637c9a1d8277e08022dc91d3ab5d87dab0d33d584525c8e58607e4311cf8',
 'ocr-a':'91469b008619f7ea2450469b44733b6fbdceac5ff6cead5c7402437a7e5e3ac5','ocr-b':'2c2d552de7e9b0efd180ba33dc9208851436d781c01c83e20e02854446114487',
 'chart-a':'06d71f07071c9365600721d816f1755f96ad4b76f7f05e5d9f38656f57715995','chart-b':'f4dd10607321746beb704e5ea80d738e3a9cdcd9e49ed77e2218d9cc75a92b2a'
});
const requestDigests=Object.freeze({
 'count-a':'d50ce44424bcbf54a88304449667ee259464d2564409937f28d6d94ccb923a05','count-b':'d091fc58e87ac88d6e037730efc81b71660dc1b48c1970f97025f34fa4437df0',
 'spatial-a':'d60f967813fe2b78f9f600808ff2a6ad6bd4a90e98d3a4ac22ddfce23bc09024','spatial-b':'4767734e6a30585dcd7cc33c1244c029fef9b1c6c820e576d3996d74aa84f9fd',
 'ocr-a':'a7a28eca371f3302394312a0e5a02b547801878a0f05c4a85da66a89a08a5d65','ocr-b':'6a3e0129e392310d3b4770a68613c278d3fa2425c40851e88b0cec212aac7e93',
 'chart-a':'455bfb40fd08f6a7975bab34d51984bd1b8e51ded44de1e58d5ac3afa05d7e57','chart-b':'a7d3f415214aa0620d2e9a24c4be464d9a89d8d56936c42fa8a4ccfa0ff57ca9'
});
const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
export function visionObservationDigest(row){return createHash('sha256').update(JSON.stringify(canonical(row))).digest('hex')}
function pin(p,role,name,bytes,sha){return uniqueKeys(p,['role','repo','revision','name','bytes','sha256'])&&p.role===role&&p.repo==='LiquidAI/LFM3-VL-2B-GGUF'&&p.revision==='1add221a5ea6c047fcf1eaaf2d247939d7cf8849'&&p.name===name&&p.bytes===bytes&&p.sha256===sha}
const usageKeys=['promptTokens','outputTokens','reasoningTokens'],metricKeys=['elapsedMs','ttftMs','promptMs','decodeMs','loadMs','providerMs','promptEvalTokens','outputEvalTokens','promptTokensPerSecond','generationTokensPerSecond','endToEndOutputTokensPerSecond'];
const nums=(v,keys)=>v===null||v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k)&&n(v[k],0,1e9));
export function validateVisionObservation(row,{filename}={}){
 need(uniqueKeys(row,['schemaVersion','kind','modality','separateFromText','protocol','protocolDigest','observedAt','badgrCommit','sourceDigest','scorecardDigest','lifecycleDigest','hardware','runtime','artifacts','guard','score','cases']),'unexpected schema keys');
 need(row.schemaVersion===1&&row.kind==='vision-observation'&&row.modality==='image-to-text'&&row.separateFromText===true&&row.protocol===protocol&&row.protocolDigest===digest,'wrong protocol or modality');
 need(typeof row.observedAt==='string'&&Number.isFinite(Date.parse(row.observedAt))&&new Date(row.observedAt).toISOString()===row.observedAt&&COMMIT.test(row.badgrCommit)&&[row.sourceDigest,row.scorecardDigest,row.lifecycleDigest].every(x=>HEX.test(x)),'invalid provenance');
 const h=row.hardware;need(uniqueKeys(h,['gpu','vramBytes'])&&typeof h.gpu==='string'&&/^[A-Za-z0-9 ._()-]{3,100}$/.test(h.gpu)&&n(h.vramBytes,1,2**46,true),'invalid hardware');
 const r=row.runtime;need(uniqueKeys(r,['kind','commit','version','executableSha256','librarySha256','contextTokens','maxImageTokens','parallel'])&&r.kind==='llama.cpp-cuda'&&r.commit==='29bf7a1b237341063bd14b40b3b372eeec218c2c'&&r.version==='1.2.0-dev (build 13688, commit 29bf7a1b2)'&&r.executableSha256==='0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614'&&r.librarySha256==='c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858'&&r.contextTokens===4096&&r.maxImageTokens===512&&r.parallel===1,'unverified runtime identity or bounds');
 const a=row.artifacts;need(uniqueKeys(a,['decoder','projector'])&&pin(a.decoder,'decoder','LFM3-VL-2B-Q4_K_M.gguf',1099627808,'56dac2e192ff0d9ab8507f4f1aeb4aed0463449bbbefaac79497f041c95f21eb')&&pin(a.projector,'projector','mmproj-LFM3-VL-2B-Q8_0.gguf',203031872,'c5c5b58d544a18da919172d2d0368090ea1a4a351b6feb7f8a326a264a5918ab'),'missing exact pinned artifact pair');
 const g=row.guard;need(uniqueKeys(g,['ceilingBytes','devicePeakBytes','peakRssBytes','peakSwapBytes','swapoutDelta','processSamples','minGpuFreeBytes','minHostAvailableBytes'])&&n(g.ceilingBytes,1,8*2**30,true)&&n(g.devicePeakBytes,1,Math.min(g.ceilingBytes,h.vramBytes),true)&&n(g.peakRssBytes,1,g.ceilingBytes,true)&&g.peakSwapBytes===0&&g.swapoutDelta===0&&n(g.processSamples,3,1e7,true)&&n(g.minGpuFreeBytes,768*2**20,h.vramBytes,true)&&n(g.minHostAvailableBytes,2*2**30,2**46,true),'missing complete no-spill memory proof');
 need(Array.isArray(row.cases)&&row.cases.length===Object.keys(fixtures).length,'incomplete fixture roster');
 const seen=new Set();let count=0,elapsed=0;const pairs={count:true,spatial:true,ocr:true,chart:true};
 for(const c of row.cases){need(uniqueKeys(c,['caseId','task','fixtureSha256','requestDigest','correct','mediaEncodingVerified','mediaEncodeBatches','elapsedMs','usage','metrics'])&&Object.hasOwn(fixtures,c.caseId)&&!seen.has(c.caseId)&&c.fixtureSha256===fixtures[c.caseId]&&c.task===c.caseId.split('-')[0]&&c.requestDigest===requestDigests[c.caseId]&&typeof c.correct==='boolean'&&c.mediaEncodingVerified===true&&n(c.mediaEncodeBatches,1,1024,true)&&n(c.elapsedMs,.001,1e8)&&nums(c.usage,usageKeys)&&nums(c.metrics,metricKeys),'invalid image fixture observation');seen.add(c.caseId);count+=Number(c.correct);elapsed+=c.elapsedMs;pairs[c.task]&&=c.correct}
 const s=row.score;need(uniqueKeys(s,['correct','completed','planned','fraction','pairedContrast','elapsedMs'])&&s.completed===8&&s.planned===8&&s.correct===count&&s.fraction===count/8&&uniqueKeys(s.pairedContrast,Object.keys(pairs))&&Object.entries(pairs).every(([k,v])=>s.pairedContrast[k]===v)&&Math.abs(s.elapsedMs-elapsed)<=1e-6,'score/paired results mismatch');
 if(filename!==undefined)need(filename===visionObservationDigest(row)+'.json','noncanonical digest filename');
 return true;
}
