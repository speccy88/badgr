// Admission evidence is separate from benchmark attempts. None of these
// records are scores, model residency proof, or permission to remove files.
import {stableHash} from './store.js';
import {DISK_RESERVE_BYTES} from './acquisition-policy.js';
const MIB=2**20, HASH=/^[a-f0-9]{64}$/i, REV=/^[a-f0-9]{40,64}$/i;
const finite=n=>Number.isSafeInteger(n)&&n>=0;
const SHAPE=['architecture','layers','hiddenSize','attentionHeads','kvHeads','keyHeadDim','valueHeadDim','keyHeadDimSwa','valueHeadDimSwa','contextLength','vocabSize','slidingWindow','slidingWindowPattern','layerTypes','experts','activeExperts','metadataComplete'];
const compactShape=s=>Object.fromEntries(SHAPE.filter(k=>s?.[k]!=null).map(k=>[k,s[k]]));
export const ADMISSION_LIMIT=1024;
export function materialKeyFor(candidate,{runtime,version,settings}={}){
 const cfg=candidate.researchChoice?.configuration??candidate.researchChoice;
 return stableHash({shape:compactShape(candidate.variant?.shape),runtime,version,fitPolicy:settings?.fitPolicy,cap:settings?.maxMemoryGiB,context:cfg?.contextTokens??settings?.contextTokens??null,config:cfg?.launchConfig??null});
}
export function observationFor(candidate,{scope,runtime,version,settings,evictedVerified=false}={}){
 const c=candidate,v=c.variant??{};
 if((!c.acquired?.owned&&!evictedVerified)||c.installed||!HASH.test(c.sha256??'')||v.source!=='huggingface'||v.private===true||v.gated===true||!REV.test(v.revision??'')||v.files?.length!==1||v.files[0].sha256!==c.sha256||!finite(c.bytes)||c.bytes!==v.weightBytes)return null;
 let category=null;
 if(c.modelRole?.standaloneEligible===false)category='static-standalone-role-incompatible';
 else if(c.acquired?.ownedHeader?.reason==='pinned-header-shape-conflict')category='static-metadata-conflict';
 else if(c.acquired?.ownedHeader&&c.acquired.ownedHeader.status!=='complete')category='metadata-incomplete';
 else if(c.fit?.staticMemoryCeiling)category='static-memory-policy';
 else if(!c.eligible&&c.fit?.allowed===false&&finite(c.fit.requiredBytes)&&finite(c.fit.usableBytes)&&c.fit.requiredBytes>c.fit.usableBytes)category='memory-headroom';
 const cfg=c.researchChoice?.configuration??c.researchChoice;
 const required=c.fit?.requiredBytes,usable=c.fit?.usableBytes;
 const context=cfg?.contextTokens??settings?.contextTokens??null;
 return {schema:1,sha256:c.sha256,revision:v.revision,source:evictedVerified?'verified-evicted-descriptor-review-only':'exact-owned-observation',scope:scope??null,architecture:v.shape?.architecture??null,
  materialKey:materialKeyFor(c,{runtime,version,settings}),
  shapeKey:stableHash(compactShape(v.shape)),completeHeader:v.shape?.metadataComplete===true&&['gguf-header','gguf-owned-header'].includes(v.shape?.metadataSource),
  category,eligible:c.eligible===true&&category===null,requiredBytes:finite(required)?required:null,usableBytes:finite(usable)?usable:null,
  marginBytes:finite(required)&&finite(usable)?usable-required:null,measured:false,runtimeStarted:false};
}
const validPrior=p=>p?.schema===1&&HASH.test(p.sha256??'')&&['blocked','observing','readmitted'].includes(p.state)&&p.blocked?.schema===1&&p.blocked.sha256===p.sha256&&typeof p.blocked.category==='string'&&HASH.test(p.blocked.materialKey??'')&&p.last?.schema===1&&p.last.sha256===p.sha256&&Number.isSafeInteger(p.lastAt)&&Object.hasOwn(p,'positive');
const marginRequired=o=>Math.max(128*MIB,Math.ceil((o.requiredBytes??0)*.02));
/** Only previously blocked, exact-owned, unmeasured pre-dispatch items.
 * Pass a unique cycle identifier and actual clock once per execution cycle;
 * preview calls never persist and cannot create a second observation.
 */
export function advanceAdmission(prior,o,{at,cycleId,minimumIntervalMs=10000,maxIntervalMs=48*3600000}={}){
 if(!o)return {allow:true,next:prior??null,reason:'not-exact-owned'};
 if(!Number.isSafeInteger(at)||at<0||typeof cycleId!=='string'||!cycleId||!Number.isSafeInteger(minimumIntervalMs)||minimumIntervalMs<10000)throw Error('Invalid admission observation clock');
 if(prior&&!validPrior(prior))return {allow:false,next:prior,reason:'invalid-prior-admission-evidence'};
 if(!o.eligible){
  if(!o.category)return {allow:false,next:prior?{...prior,state:'blocked',last:o,lastAt:at,lastCycle:cycleId,positive:null}:null,reason:'ordinary-gates-not-admitted'};
  const blocker=prior?.blocked?.category===o.category&&prior.blocked.materialKey===o.materialKey?prior.blocked:o;
  const next={schema:1,sha256:o.sha256,state:'blocked',blocked:blocker,last:o,lastAt:at,lastCycle:cycleId,positive:null};
  return {allow:false,next,reason:o.category};
 }
 if(!prior)return {allow:true,next:null,reason:'no-prior-static-block'};
 if(prior.sha256!==o.sha256||prior.blocked.revision!==o.revision)return {allow:false,next:prior,reason:'immutable-admission-identity-mismatch'};
 const changed=o.materialKey!==prior.blocked.materialKey;
 const headroomImproved=Number.isFinite(o.marginBytes)&&Number.isFinite(prior.blocked.marginBytes)&&o.marginBytes-prior.blocked.marginBytes>=128*MIB;
 const metadataReconciled=!['static-metadata-conflict','metadata-incomplete'].includes(prior.blocked.category)||(o.completeHeader&&o.shapeKey!==prior.blocked.shapeKey);
 if(!o.completeHeader||!metadataReconciled||(!changed&&!headroomImproved)||!Number.isFinite(o.marginBytes)||o.marginBytes<marginRequired(o)){
  return {allow:false,next:{...prior,state:'blocked',last:o,lastAt:at,lastCycle:cycleId,positive:null},reason:'await-material-evidence-and-hysteresis'};
 }
 if(prior.state==='readmitted'&&prior.last?.materialKey===o.materialKey&&Number.isFinite(prior.lastAt)&&at>=prior.lastAt&&at-prior.lastAt<=maxIntervalMs)return {allow:true,next:{...prior,last:o,lastAt:at,lastCycle:cycleId},reason:'previously-confirmed-admission-still-meets-hysteresis'};
 const positive=prior.positive;
 if(positive&&positive.materialKey===o.materialKey&&positive.cycleId!==cycleId&&at-positive.at>=minimumIntervalMs&&at-positive.at<=maxIntervalMs){
  return {allow:true,next:{...prior,state:'readmitted',last:o,lastAt:at,lastCycle:cycleId,positive},reason:'material-change-and-two-separated-headroom-observations'};
 }
 // Preserve first positive observation during duplicate/too-close samples.
 const first=positive&&positive.materialKey===o.materialKey&&at>=positive.at&&at-positive.at<=maxIntervalMs?positive:{materialKey:o.materialKey,cycleId,at,marginBytes:o.marginBytes};
 return {allow:false,next:{...prior,state:'observing',last:o,lastAt:at,lastCycle:cycleId,positive:first},reason:'await-independent-headroom-observation'};
}
/** Read-only recommendations, never simulated reclaimed capacity. Protect
 * every previously benchmarked, active/staged, and pending acquisition.
 * A parking destination / separate opt-in policy must be validated elsewhere.
 */
export function planCachePressure({candidates=[],attempts={},owned={},freeBytes,pending,protectedShas=[]}={}){
 const known=finite(freeBytes),reserved=pending?.reservedRemainingBytes??0,availableBytes=known&&finite(reserved)?Math.max(0,freeBytes-DISK_RESERVE_BYTES-reserved):null;
 const protection=new Set(protectedShas),prior=new Set(Object.values(attempts).filter(x=>['running','acquiring','completed','failed'].includes(x.status)).map(x=>x.sha256));
 const blockedDownloads=candidates.filter(c=>!c.installed&&!c.acquired?.owned&&finite(c.bytes)&&(/disk|incomplete-download/i.test(c.reason??'')||c.acquisition?.allowed===false)).length;
 const seen=new Set(),rows=[];
 for(const c of candidates){
  const o=owned[c.sha256];if(seen.has(c.sha256)||!c.acquired?.owned||!o||o.deletedAt||o.sha256!==c.sha256||o.size!==c.bytes)continue;
  seen.add(c.sha256);
  const protect=protection.has(c.sha256)||prior.has(c.sha256)||c.eligible||c.acquired?.backoff;
  const eligibleForReview=!protect&&availableBytes!==null&&blockedDownloads>0&&c.admissionEvidence?.category&&c.admissionEvidence.eligible===false;
  rows.push({artifactId:'sha256:'+c.sha256,bytes:c.bytes,disposition:protect?'retain-protected':eligibleForReview?'review-parking-or-explicit-reacquisition-policy':'retain',category:c.admissionEvidence?.category??null,nonMeasuredRecommendation:true,permissionToRemove:false});
 }
 return {schema:1,policy:'default-retain',availableBytes,blockedDownloads,estimatedReclaimedBytes:0,actionTaken:false,rows:rows.slice(0,ADMISSION_LIMIT)};
}
