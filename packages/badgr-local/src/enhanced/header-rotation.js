// SPDX-License-Identifier: Apache-2.0
// Metadata-only bounded queue. A complete prefix is not a weight checksum or a fit verdict.
import {stableHash} from './store.js';
import {isOrdinarySingleFileGguf} from './hf-download.js';
import {fromGguf} from './gguf.js';
import {comparePinnedShape} from './resumable-header.js';
import {nominalQuantizationBits} from './quality-hints.js';
import {validateModelArchitectureEvidence} from './architecture-evidence.js';
import {artifactOnlyGguf,headerOnlyArchitectureEvidence,headerEvidenceMatchesArtifact} from './artifact-metadata-scope.js';
const MIB=2**20, LIMIT=128*MIB, MAX_ENTRIES=512, MAX_CACHE_BYTES=2*MIB, TTL=30*86400000, ERROR_RETRY=3600000;
const PREFIXES=[4,8,16,32,64].map(x=>x*MIB),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const safeRepo=v=>typeof v==='string'&&/^[\w.-]+\/[\w.-]+$/.test(v)&&!v.includes('..')&&v.length<=180;
const safeFile=v=>typeof v==='string'&&v.length<=512&&!v.startsWith('/')&&!v.includes('\\')&&!v.split('/').some(x=>!x||x==='.'||x==='..')&&/\.gguf$/i.test(v)&&!/-\d{5}-of-\d{5}\.gguf$/i.test(v)&&!/(?:^|[-_.\/])(?:mmproj|projector|adapter|lora|controlvector|imatrix|importance-matrix|tokenizer|vocab|mtp|draft|dspark|dflash|embed|reranker)(?:[-_.\/]|$)/i.test(v);
export function pinnedHeaderDescriptor(v){const f=v?.files?.[0];if(v?.source!=='huggingface'||v.format!=='gguf'||v.complete!==true||v.gated===true||v.private===true||v.split===true||v.files?.length!==1||!safeRepo(v.repo)||!(/^[a-f0-9]{40,64}$/i.test(v.revision??''))||!safeFile(f?.path)||!isOrdinarySingleFileGguf(f?.path)||!Number.isSafeInteger(v.weightBytes)||v.weightBytes<=PREFIXES[0]||f.sizeBytes!==v.weightBytes||!(/^[a-f0-9]{64}$/i.test(f.sha256??''))||v.stem!==f.path||v.id!==v.repo+'@'+v.revision+':'+v.stem)return null;return {repo:v.repo,revision:v.revision,filename:f.path,sha256:f.sha256.toLowerCase(),bytes:v.weightBytes};}
const key=d=>stableHash(d),validDesc=d=>d&&safeRepo(d.repo)&&/^[a-f0-9]{40,64}$/i.test(d.revision??'')&&safeFile(d.filename)&&hex(d.sha256)&&Number.isSafeInteger(d.bytes)&&d.bytes>PREFIXES[0];
const shapeKeys=a=>Object.keys(fromGguf({kv:{'general.architecture':a},complete:true})).sort().join(',');
const primitive=v=>v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=512||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER;
function boundedShape(s){return s&&typeof s==='object'&&!Array.isArray(s)&&s.metadataSource==='gguf-header'&&s.metadataComplete===true&&typeof s.architecture==='string'&&/^[\w.-]{1,100}$/.test(s.architecture)&&Object.keys(s).sort().join(',')===shapeKeys(s.architecture)&&Object.values(s).every(v=>primitive(v)||Array.isArray(v)&&v.length<=4096&&v.every(primitive))&&Buffer.byteLength(JSON.stringify(s))<=8192;}
function validateEntry(e,now){return e&&validDesc(e.descriptor)&&e.key===key(e.descriptor)&&Number.isSafeInteger(e.at)&&e.at>=0&&e.at<=now&&now-e.at<TTL&&PREFIXES.includes(e.prefixBytes)&&e.prefixBytes<e.descriptor.bytes&&['complete','truncated','error','conflict'].includes(e.status)&&typeof e.reason==='string'&&e.reason.length<=100&&(e.status==='complete'?boundedShape(e.shape)&&e.shapeDigest===stableHash(e.shape):e.shape===null&&e.shapeDigest===null);}
function readCache(previous,now){if(previous==null)return {entries:new Map(),invalid:false};try{if(previous.schema!==1||!Array.isArray(previous.entries)||previous.entries.length>MAX_ENTRIES||Buffer.byteLength(JSON.stringify(previous.entries))>MAX_CACHE_BYTES||new Set(previous.entries.map(e=>e.key)).size!==previous.entries.length)return {entries:new Map(),invalid:true};const entries=new Map();for(const e of previous.entries){if(e?.at<=now&&now-e.at>=TTL)continue;if(!validateEntry(e,now))return {entries:new Map(),invalid:true};entries.set(e.key,e);}return {entries,invalid:false};}catch{return {entries:new Map(),invalid:true};}}
const errReason=e=>/publisher metadata differs/.test(e?.message??'')?'publisher-mismatch':/Range request|truncated GGUF range|response exceeds bound/.test(e?.message??'')?'range-invalid':/redirect/.test(e?.message??'')?'redirect-invalid':/timeout|abort|deadline/i.test((e?.name??'')+' '+(e?.message??''))?'deadline-or-cancel':'probe-error';
function matchingArchitecture(v,e,digest=null){const d=pinnedHeaderDescriptor(v);return d&&validateModelArchitectureEvidence(e)&&e.repository===d.repo&&e.revision===d.revision&&e.artifactSha256===d.sha256&&(digest===null||digest===stableHash(e))&&headerEvidenceMatchesArtifact(e,d,{requireHeaderDigest:artifactOnlyGguf(v)})&&(!artifactOnlyGguf(v)||headerOnlyArchitectureEvidence(e))?e:null;}
function applyShape(v,s){const conflicts=comparePinnedShape(v.shape??{},s);if(conflicts.length)return {...presentationSafe(v),modelLineage:null,headerProbe:{status:'conflict',reason:'pinned-shape-conflict',conflicts}};
 // Shape is the exact bounded header, never an inherited catalogue count.
 // Reattach only separately validated artifact metadata below.
 const {modelArchitectureEvidence,...base}=v;return {...presentationSafe(base),shape:{...s},totalParameters:null,activeParameters:null,headerProbe:{status:'complete',reason:'exact-immutable-prefix'}};}
function attachArchitecture(v,e){if(!e)return v;const exact=e.parameterScope==='artifact-header'||e.parameterScope==='repository-revision'&&v.repositoryMetadataScope==='repository-revision';return {...v,modelArchitectureEvidence:e,totalParameters:exact?e.totalParameters:null,activeParameters:exact?e.activeParameters:null};}
function presentationSafe(v){
 if(!artifactOnlyGguf(v))return v;
 const {modelArchitectureEvidence,...base}=v;
 const previous=v.shape?.metadataComplete===true&&v.shape?.metadataSource==='gguf-header'?v.shape:null;
 const shape=previous?Object.fromEntries(Object.entries(previous).filter(([k])=>!['totalParameters','activeParameters'].includes(k))):{metadataSource:'repository-metadata-ambiguous',metadataComplete:false};
 const e=matchingArchitecture(v,modelArchitectureEvidence);
 return attachArchitecture({...base,shape,totalParameters:null,activeParameters:null,baseModel:null,modelLineage:null,publicEvaluationHints:[],pipeline:null,toolCalling:null,reasoning:null,multimodal:null,chatTemplate:null},e);
}

function candidateOrder(rows,target){
 const dist=v=>Math.abs(Math.log(v.descriptor.bytes/target));const standard=v=>nominalQuantizationBits(v.variant.quantization)>=4&&nominalQuantizationBits(v.variant.quantization)<=8;
 const groups=new Map();for(const r of rows){const g=groups.get(r.descriptor.repo)??[];g.push(r);groups.set(r.descriptor.repo,g);}
 const tiers=[[],[],[]];for(const g of groups.values()){
  g.sort((a,b)=>dist(a)-dist(b)||a.key.localeCompare(b.key));const near=g.shift();tiers[0].push(near);const i=g.findIndex(r=>standard(r)&&r.descriptor.bytes<=target);if(i>=0)tiers[1].push(g.splice(i,1)[0]);tiers[2].push(...g);
 }
 for(const t of tiers)t.sort((a,b)=>Number(standard(b))-Number(standard(a))||dist(a)-dist(b)||a.key.localeCompare(b.key));
 // Alternate near-cap and distinct standard per repo where possible; rotation
 // is across uncached candidates, not re-probing the same head each cycle.
 const out=[];for(let i=0;i<Math.max(tiers[0].length,tiers[1].length);i++){if(tiers[0][i])out.push(tiers[0][i]);if(tiers[1][i])out.push(tiers[1][i]);}return out.concat(tiers[2]);
}
export async function enrichRotatingHeaders(variants,{previous=null,previousVariants=[],headerTargetBytes,headerCeilingBytes,budgetBytes=LIMIT,now=Date.now(),excludeShas=[],signal,probe}={}){
 if(!Array.isArray(variants)||variants.length>20000||!Number.isSafeInteger(budgetBytes)||budgetBytes<0||budgetBytes>LIMIT||!Number.isSafeInteger(now)||now<0||typeof probe!=='function')throw Error('Invalid bounded metadata rotation options');
 const {entries,invalid}=readCache(previous,now),out=variants.map(presentationSafe),counts={eligible:0,cacheComplete:0,complete:0,truncated:0,error:0,conflict:0,skippedMeasured:0,unprobed:0,carried:0,cacheInvalid:Number(invalid)},excluded=new Set(excludeShas.filter(hex));
 const requested=[],seen=new Set(),queue=[],reasonCounts={};const ceiling=Number.isFinite(headerCeilingBytes)&&headerCeilingBytes>0?headerCeilingBytes:0,target=Number.isFinite(headerTargetBytes)&&headerTargetBytes>0?headerTargetBytes:ceiling;
 for(let i=0;i<variants.length;i++){
  const v=variants[i],d=pinnedHeaderDescriptor(v);if(!d||d.bytes>ceiling)continue;
  const k=key(d);if(seen.has(k))continue;seen.add(k);counts.eligible++;
  const prior=entries.get(k);
  if(prior?.status==='complete'){out[i]=applyShape(v,prior.shape);if(out[i].headerProbe.status==='complete'){counts.cacheComplete++;const cached=prior.modelArchitectureEvidence;const e=hex(prior.modelArchitectureEvidenceDigest)&&(prior.metadataScopePolicy===2||headerOnlyArchitectureEvidence(cached))?matchingArchitecture(v,cached,prior.modelArchitectureEvidenceDigest):null;if(e)out[i]=attachArchitecture(out[i],e);}else counts.conflict++;continue;}
  if(excluded.has(d.sha256)){counts.skippedMeasured++;continue;}
  if(prior?.status==='conflict'&&!(prior.reason==='pinned-shape-conflict'&&prior.metadataScopePolicy!==2&&v.repositoryMetadataScope==='artifact-only'&&v.shape?.metadataComplete!==true)){out[i]={...presentationSafe(v),modelLineage:null,headerProbe:{status:'conflict',reason:prior.reason}};counts.conflict++;continue;}
  if(prior?.status==='error'&&now-prior.at<ERROR_RETRY)continue;
  if(prior?.status==='truncated'&&prior.prefixBytes===PREFIXES.at(-1))continue;
  const next=prior?.status==='truncated'?PREFIXES[PREFIXES.indexOf(prior.prefixBytes)+1]:d.bytes>PREFIXES[1]?PREFIXES[1]:PREFIXES[0];
  if(!next||next>=d.bytes)continue;
  queue.push({variant:v,descriptor:d,key:k,index:i,next,growth:prior?.status==='truncated',at:prior?.at??0});
 }
 // A new search lane may omit the repo whose previous prefix was truncated.
 // Carry a bounded roster of that exact previous public descriptor only; no
 // acquisition/fit acceptance until fresh pinned complete prefix succeeds.
 if(Array.isArray(previousVariants)&&previousVariants.length<=2000){
  const carries=[];
  for(const v of previousVariants){const d=pinnedHeaderDescriptor(v);if(!d||d.bytes>ceiling||excluded.has(d.sha256))continue;const k=key(d),prior=entries.get(k);if(seen.has(k)||prior?.status!=='truncated')continue;const next=PREFIXES[PREFIXES.indexOf(prior.prefixBytes)+1];if(!next||next>=d.bytes)continue;carries.push({variant:v,descriptor:d,key:k,next,growth:true,at:prior.at});seen.add(k);}
  carries.sort((a,b)=>a.at-b.at||a.next-b.next||a.key.localeCompare(b.key));
  for(const r of carries.slice(0,32)){const variant={...r.variant,metadataCarry:true,headerProbe:{status:'pending',reason:'previous-exact-header-incomplete'}};const index=out.length;out.push(presentationSafe(variant));queue.push({...r,variant,index});counts.carried++;}
 }
 let spent=0;
 async function run(r){if(signal?.aborted||r.next>budgetBytes-spent)return false;spent+=r.next;requested.push({key:r.key,prefixBytes:r.next});let status='error',reason='probe-error',shape=null,modelArchitectureEvidence=null;
  try{const header=await probe(r.variant,r.next);if(signal?.aborted)throw signal.reason;if(header?.bytesRead!==r.next)throw Error('Strict metadata prefix length mismatch');
   if(header.complete===true){shape=fromGguf(header);if(!boundedShape(shape))throw Error('Invalid complete metadata shape');const update=applyShape(r.variant,shape);if(update.headerProbe.status==='conflict'){status='conflict';reason='pinned-shape-conflict';shape=null;out[r.index]=update;}else{status='complete';reason='exact-immutable-prefix';modelArchitectureEvidence=matchingArchitecture(r.variant,header.modelArchitectureEvidence);out[r.index]=attachArchitecture(update,modelArchitectureEvidence);}}
   else if(header.complete===false&&header.warning==='GGUF metadata outside bounded header'){status='truncated';reason='bounded-header-truncated';}
   else reason='metadata-invalid';
  }catch(e){shape=null;status='error';reason=errReason(e);if(reason==='publisher-mismatch'){status='conflict';out[r.index]={...presentationSafe(r.variant),modelLineage:null,headerProbe:{status:'conflict',reason}};}}
  entries.set(r.key,{key:r.key,descriptor:r.descriptor,metadataScopePolicy:2,at:now,prefixBytes:r.next,status,reason,shape,shapeDigest:shape?stableHash(shape):null,...(modelArchitectureEvidence?{modelArchitectureEvidence,modelArchitectureEvidenceDigest:stableHash(modelArchitectureEvidence)}:{})});counts[status]++;reasonCounts[reason]=(reasonCounts[reason]??0)+1;return true;
 }
 // Reserve up to half the cycle for one oldest proven truncation. A 64 MiB
 // prefix never consumes the entire cycle, and new variants always get a turn.
 const growth=queue.filter(r=>r.growth).sort((a,b)=>a.at-b.at||a.next-b.next||a.key.localeCompare(b.key));
 const first=growth.find(r=>r.next<=budgetBytes/2);if(first)await run(first);
 for(const r of candidateOrder(queue.filter(r=>!r.growth),target||1)){if(signal?.aborted)break;await run(r);}
 for(const r of growth){if(r===first||signal?.aborted)continue;await run(r);}
 counts.unprobed=queue.length-requested.length;
 const compact=[...entries.values()].sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key)).slice(0,MAX_ENTRIES);while(Buffer.byteLength(JSON.stringify(compact))>MAX_CACHE_BYTES)compact.pop();
 return {variants:out,receipt:{schema:1,entries:compact,counts,reasonCounts,requestedBytes:spent,budgetBytes,requested,measured:false,runtimeStarted:false}};
}
