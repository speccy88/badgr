import {nominalQuantizationBits,publicBenchmarkBreadth} from './quality-hints.js';
/** Quality-aware, bounded catalog exploration. Metadata only; does not grant load/download.
 * SPDX-License-Identifier: Apache-2.0
 */
import {stableHash} from './store.js';
const GIB=2**30, SHA=/^[a-f0-9]{64}$/i;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const clean=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ORDER=['lastModified','downloads'];
const MAX_CURSOR=16000;
const positive=n=>finite(n)&&n>0;
const normDate=s=>{const t=Date.parse(s??'');return Number.isFinite(t)?t:null;};
function familyFor(v){
 const explicit=typeof v.baseModel==='string'?v.baseModel:Array.isArray(v.baseModel)&&v.baseModel.length===1?v.baseModel[0]:null;
 const name=String(explicit??v.repo??v.model??v.id??'').split('/').at(-1);
 // Names are labels, not evidence of lineage. Keep known base-model revision variants
 // together, without collapsing different explicit source model generations.
 const stripped=clean(name.replace(/\.gguf$/i,'').replace(/(?:[-_.](?:gguf|q[1-8](?:[-_]\w+)*|iq[1-8](?:[-_]\w+)*|f16|bf16))(?:$|[-_.])/i,' '));
 return stripped||(clean(v.shape?.architecture)||'unknown');
}
export function artifactIdentity(v){
 const f=v?.files?.[0];
 if(v?.files?.length!==1||!f)return null;
 // A publisher SHA is a promise about the downloaded artifact, verified again before use.
 // A local filename or blob filename alone is not proof of content.
 if(SHA.test(f.sha256??'')&&(v.source==='huggingface'||f.checksumVerified===true))return 'sha256:'+f.sha256.toLowerCase();
 return null;
}
export function discoveryLanes(settings={}){
 const query=String(settings.query??'').trim();
 // Search vocabulary, never named/hand-selected models or publishers. The
 // parameter-band queries are complementary words, not compatibility assertions.
 const max=positive(settings.maxModelGiB)?settings.maxModelGiB:8;
 const sizeBands=[1,2,3,4,7,8,9,12,14,20,24,27,32,70].filter(b=>b>=Math.max(1,max*.55)&&b<=max*4.5);
 const terms=query?[query]:['','instruct','reasoning','coder','tool','chat','agent','MoE',...sizeBands.map(b=>b+'B')];
 return [...new Set(terms)].flatMap(q=>ORDER.map(sort=>({key:sort+'|'+q,query:q,sort})));
}
export function planExploration(settings={},prior=null){
 const lanes=discoveryLanes(settings);
 const maxRepos=Math.max(1,Math.min(100,Math.floor(settings.discoveryRepos??12)));
 const laneCount=Math.min(2,maxRepos,lanes.length);
 const pages=Math.max(1,Math.min(settings.discoveryPages??1,Math.floor(maxRepos/laneCount)));
 const pageSize=Math.max(1,Math.min(40,Math.floor(maxRepos/(laneCount*pages))));
 const key=stableHash({lanes:lanes.map(x=>x.key),pages,pageSize}),same=prior?.schema===1&&prior.planKey===key;
 const offset=same&&Number.isSafeInteger(prior.nextLane)?((prior.nextLane%lanes.length)+lanes.length)%lanes.length:0;
 const cursors=same?prior.cursors??{}:{};
 const selected=Array.from({length:laneCount},(_,i)=>lanes[(offset+i)%lanes.length]).map(x=>({...x,
    cursor:typeof cursors[x.key]==='string'&&cursors[x.key].length<=MAX_CURSOR?cursors[x.key]:null,maxPages:pages,pageSize}));
 return {schema:1,planKey:key,laneCount:lanes.length,selected,nextLane:(offset+laneCount)%lanes.length,
    cursors:Object.fromEntries(lanes.flatMap(({key})=>typeof cursors[key]==='string'&&cursors[key].length<=MAX_CURSOR?[[key,cursors[key]]]:[])),
    budget:{maxRepos,pageSize,pages,listingRows:laneCount*pages*pageSize}};
}
export function advanceExploration(plan,data={}){
 const cursors={...plan.cursors},visits=[];
 for(const lane of plan.selected){
  const p=data.pagination?.find(x=>x.laneKey===lane.key);
  // Do not leap over unprocessed rows or lost metadata, even if a listing cursor exists.
  const safe=p&&p.processed===true&&p.failed!==true;
  if(safe){
    if(typeof p.nextCursor==='string'&&p.nextCursor.length<=MAX_CURSOR)cursors[lane.key]=p.nextCursor;
    else delete cursors[lane.key]; // exhausted: next rotation rechecks day-zero releases
  }else if(p?.invalidCursor===true)delete cursors[lane.key];
  visits.push({key:lane.key,processed:safe===true,continued:safe&&!!p.nextCursor,reset:p?.invalidCursor===true});
 }
 return {schema:1,planKey:plan.planKey,nextLane:plan.nextLane,cursors,visits,budget:plan.budget};
}
// Exactly one vote per immutable artifact. Multiple configuration attempts
// are correlated, not independent quality samples. Only completed measured
// synthetic guard-backed tasks can inform the quality prior.
export function matchedArtifactPriors(attempts=[]){
 const byArtifact=new Map();
 for(const a of attempts){
  if(a.status!=='completed'||a.configuration?.studyKind||(a.benchmarkMode??'agent')!=='agent'||a.measured!==4||!SHA.test(a.sha256??'')||!a.archiveIds?.length||a.memorySafety?.breach!==null||a.memorySafety?.cleanup?.confirmed!==true||!finite(a.strictSuccessRate)||a.strictSuccessRate<0||a.strictSuccessRate>1)continue;
  const key=a.sha256.toLowerCase(),group=byArtifact.get(key)??[];group.push(a);byArtifact.set(key,group);
 }
 return [...byArtifact].map(([sha,rows])=>({sha,family:rows.every(r=>r.selection?.baseFamily===rows[0].selection?.baseFamily)?rows[0].selection?.baseFamily??null:null,bits:rows.every(r=>r.selection?.quantizationBits===rows[0].selection?.quantizationBits)?rows[0].selection?.quantizationBits??null:null,quality:rows.reduce((n,r)=>n+r.strictSuccessRate,0)/rows.length,heldout:rows.filter(r=>r.heldout?.comparable===true&&typeof r.heldout.workloadId==='string'&&finite(r.heldout.strictSuccessRate)&&r.heldout.strictSuccessRate>=0&&r.heldout.strictSuccessRate<=1).map(r=>({workload:r.heldout.workloadId,quality:r.heldout.strictSuccessRate})),configurations:rows.length}));
}
const quantBand=bits=>!finite(bits)?'unknown':bits<=1.5?'extreme':bits<=2.5?'very-low':bits<=3.5?'low':'standard';
function qualityPrior(rows){return rows.length?(rows.reduce((n,r)=>n+r.quality,0)-.5*rows.length)/(rows.length+3):0;}
function evidenceFor(v,fit,{now=Date.now(),attempts=[],benchmarkMode='agent',artifactPriors=null}={}){
 const baseFamily=familyFor(v),id=artifactIdentity(v);
 const bits=nominalQuantizationBits(v.quantization);
 const declared=v.totalParameters??v.shape?.totalParameters;
 const params=positive(declared)?declared:bits&&positive(v.weightBytes)?v.weightBytes*8/(bits+.35):null;
 const capacity=params?Math.log1p(params/1e9):0;
 const precision=bits?Math.min(1.1,Math.sqrt(bits/4)):.65;
 const capacityScore=capacity*precision;
 const label=clean([v.baseModel,v.repo,v.stem].filter(Boolean).join(' '));
 const evidence=[];
 let relevance=0;
 if(/\b(?:instruct|chat|assistant|agent)\b/.test(label)){relevance+=.12;evidence.push('repository/model label suggests instruction tuning (unverified)');}
 if(benchmarkMode==='agent'&&/\b(?:reasoning|reason|think|tool|function|coder|coding|agent)\b/.test(label)){relevance+=.11;evidence.push('repository/model label suggests reasoning/tool/coding relevance (unverified)');}
 if(v.toolCalling==='declared'){relevance+=.22;evidence.push('repository declares tool calling (not measured)');}
 if(v.reasoning==='declared'){relevance+=.10;evidence.push('repository declares reasoning (not measured)');}
 if(v.chatTemplate==='declared'||v.shape?.chatTemplate==='declared'){relevance+=.08;evidence.push('model metadata declares chat template');}
 const date=normDate(v.createdAt??v.modifiedAt??v.updatedAt);
 const ageDays=date===null?null:Math.max(0,(now-date)/86400000);
 const freshness=ageDays===null?.25:Math.exp(-ageDays/90);
 const popularity=Math.log10(1+Math.max(0,finite(v.downloads)?v.downloads:0));
 const popularityHint=clamp(popularity/6);
 const utilization=positive(fit?.requiredBytes)&&positive(fit?.usableBytes)?fit.requiredBytes/fit.usableBytes:null;
 // Reward use of the actual available memory pool, but do not reward crossing it.
 const nearCapacity=utilization===null?0:clamp(1-Math.abs(utilization-.88)/.88);
 const sameFamily=attempts.filter(a=>a.selection?.baseFamily===baseFamily);
 const completed=sameFamily.filter(a=>a.status==='completed');
 const failed=sameFamily.filter(a=>a.status==='failed');
 const priors=benchmarkMode==='agent'?(artifactPriors??matchedArtifactPriors(attempts)):[];
 const familyPriors=priors.filter(a=>a.family===baseFamily),quantPriors=bits===null?[]:priors.filter(a=>quantBand(a.bits)===quantBand(bits));
 const measuredFamilyHint=qualityPrior(familyPriors),measuredQuantizationHint=qualityPrior(quantPriors);
 const heldoutProtocols=new Map();
 for(const a of familyPriors){
  for(const protocol of new Set(a.heldout.map(x=>x.workload))){
   const values=a.heldout.filter(x=>x.workload===protocol),group=heldoutProtocols.get(protocol)??[];
   group.push({quality:values.reduce((n,x)=>n+x.quality,0)/values.length});heldoutProtocols.set(protocol,group);
  }
 }
 // Compare heldout only inside one exact matched workload. If different
 // protocols have equally strong support, abstain rather than cherry-pick.
 const heldoutGroups=[...heldoutProtocols.values()].sort((a,b)=>b.length-a.length);
 const heldoutGroup=heldoutGroups[0]?.length>=2&&heldoutGroups[0].length>(heldoutGroups[1]?.length??0)?heldoutGroups[0]:[];
 const heldoutHint=qualityPrior(heldoutGroup);
 const failedArtifacts=new Set(failed.map(a=>SHA.test(a.sha256??'')?a.sha256:a.selection?.artifactIdentity).filter(Boolean));
 const novelty=1/Math.sqrt(1+familyPriors.length+failedArtifacts.size*.5);
 // These are exploration heuristics, not estimated benchmark scores.
 // Near-capacity remains useful for hardware utilization, but raw size and
 // extreme precision sacrifices no longer dominate quality-seeking research.
 const precisionRisk=bits===null?.22:bits<=1.5?.95:bits<=2.5?.58:bits<=3.5?.2:0;
 const cost=positive(v.weightBytes)?Math.min(.3,.075*Math.log2(1+v.weightBytes/GIB)):0;
 const roleHint=v.toolCalling==='declared'||v.chatTemplate==='declared'||v.shape?.chatTemplate==='declared'||/\b(?:instruct|chat|assistant|agent)\b/.test(label)?'assistant-relevant':'unknown';
 const publicBreadth=benchmarkMode==='agent'?publicBenchmarkBreadth(v):null;
 if(publicBreadth?.bonus)evidence.push('publisher structured benchmark breadth (unmatched metadata only; values ignored)');
 const explorationScore=benchmarkMode==='agent'?.68*capacityScore+.38*nearCapacity+1.45*relevance+.22*freshness+.035*popularityHint+.48*novelty+1.5*measuredFamilyHint+1.2*measuredQuantizationHint+.45*heldoutHint-precisionRisk-cost+(publicBreadth?.bonus??0):capacityScore+.65*nearCapacity+relevance+.19*freshness+.08*popularityHint+.35*novelty;

 return {policy:benchmarkMode==='agent'?'quality-first-exploration-v4':'quality-first-exploration-v3',artifactIdentity:id,baseFamily,estimatedParameters:params,
   parameterSource:positive(declared)?'declared metadata':params?'estimated from artifact bytes/quantization':'unavailable',quantizationBits:bits,
   capacityScore,popularityHint,nearCapacity,utilization,ageDays,metadataRelevance:relevance,diversityHint:novelty,
   familyCompleted:familyPriors.length,familyFailed:failedArtifacts.size,measuredFamilyHint:familyPriors.length?measuredFamilyHint:null,quantizationBand:quantBand(bits),precisionRisk,acquisitionCostHint:cost,roleHint,matchedQuantizationArtifacts:quantPriors.length,measuredQuantizationHint:quantPriors.length?measuredQuantizationHint:null,matchedHeldoutArtifacts:heldoutGroup.length,heldoutFamilyHint:heldoutGroup.length?heldoutHint:null,
   explorationScore,evidence,...(publicBreadth?{publicBenchmarkBreadth:publicBreadth}:{}),warning:'Uncertain metadata priors, not a capability/quality score; only matched measured results establish model quality'};
}
export function selectionEvidence(v,fit,options){return evidenceFor(v,fit,options);}
export function rankCandidates(rows,{attempts={},scope,now=Date.now(),benchmarkMode='agent'}={}){
 const scoped=Object.values(attempts).filter(a=>a.scope===scope||a.workloadScope===scope);
 const known=new Map(scoped.filter(a=>SHA.test(a.sha256??'')).map(a=>['sha256:'+a.sha256.toLowerCase(),a]));
 const artifactPriors=benchmarkMode==='agent'?matchedArtifactPriors(scoped):[];
 const result=rows.map(c=>{
   const selection=evidenceFor(c.variant,c.fit,{now,attempts:scoped,benchmarkMode,artifactPriors});
   const existing=known.get(selection.artifactIdentity);
   selection.backoffActive=!!(existing?.retryAt&&normDate(existing.retryAt)>now);
   selection.retryAt=selection.backoffActive?existing.retryAt:null;
   // Configuration research owns retry/completion identity at the config level.
   if(c.configurations?.length)selection.backoffActive=c.configurations.every(x=>!x.eligible);
   return {...c,selection};
 });
 const capacities=result.filter(c=>c.eligible&&!c.selection.backoffActive).map(c=>c.selection.capacityScore);
 const max=Math.max(0,...capacities),min=Math.min(...capacities,max);
 for(const c of result){const relative=max>min?clamp((c.selection.capacityScore-min)/(max-min)):0;
  c.selection.relativeCapacity=relative;c.selection.explorationScore+=(benchmarkMode==='agent'?.2:.8)*relative;}
 const acquisitionPriority=c=>c.eligible?(c.acquired?.owned?2:c.acquired?.resumeBytes>0?1:0):0;
 result.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||Number(a.selection.backoffActive)-Number(b.selection.backoffActive)||acquisitionPriority(b)-acquisitionPriority(a)||
   b.selection.explorationScore-a.selection.explorationScore||b.selection.capacityScore-a.selection.capacityScore||
   Number(b.installed)-Number(a.installed)||String(a.id).localeCompare(String(b.id)));
 // Near-tied variants of the same family should not monopolize the
 // shortlist. Only within eligible, same acquisition priority, nonbackoff
 // slots and a bounded score window, prioritize another unrepresented family.
 if(benchmarkMode==='agent'){
  const families=new Set();
  for(let i=0;i<result.length;i++){
   const current=result[i];if(!current.eligible||current.selection.backoffActive)continue;
   if(families.has(current.selection.baseFamily)){
    const j=result.findIndex((c,k)=>k>i&&k<=i+8&&c.eligible&&!c.selection.backoffActive&&acquisitionPriority(c)===acquisitionPriority(current)&&!families.has(c.selection.baseFamily)&&current.selection.explorationScore-c.selection.explorationScore<=.32&&(!c.selection.artifactIdentity||c.selection.artifactIdentity!==current.selection.artifactIdentity));
    if(j>=0){const other=result.splice(j,1)[0];result.splice(i,0,other);}
   }
   families.add(result[i].selection.baseFamily);
  }
 }
 // Deduplicate *only* exact publisher-checksummed or locally verified artifact identities.
 // Keep duplicate rows visible for audit and explicit manual requests, but never acquire twice.
 const seen=new Set();
 for(const c of result){
   const identity=c.selection.artifactIdentity;
   if(!identity||!c.eligible||c.selection.backoffActive)continue;
   if(seen.has(identity)){c.eligible=false;c.reason='Duplicate immutable artifact already represented by a higher-priority candidate';}
   else seen.add(identity);
 }
 return result;
}

/** Review only. An old benchmark/other context, partial offload, or unguarded
 * telemetry is not an exact capacity calibration. Never changes fit.allowed.
 * The caller must derive identity values from verified artifact/runtime/physical
 * hardware and exact effective launch config; do not fabricate identifiers.
 */
export function exactGuardedFitReview({scope,observations=[],fit}={}){
 const reject=reason=>({status:'unavailable',reason,admissionOverride:false});
 if(!scope||!SHA.test(scope.artifactSha256??'')||!SHA.test(scope.runtimeBinarySha256??'')||
    !SHA.test(scope.hardwareFingerprint??'')||scope.runtime!=='llama.cpp-cuda'||typeof scope.runtimeVersion!=='string'||!scope.runtimeVersion.trim()||
    !scope.launchConfig||!Number.isSafeInteger(scope.launchConfig.contextTokens)||scope.launchConfig.contextTokens<1||!['f16','f32','bf16','q8_0','q4_0'].includes(scope.launchConfig.cacheTypeK)||!['f16','f32','bf16','q8_0','q4_0'].includes(scope.launchConfig.cacheTypeV)||
    !['on','off','auto'].includes(scope.launchConfig.flashAttention)||!Number.isSafeInteger(scope.launchConfig.batchSize)||scope.launchConfig.batchSize<1||
    !Number.isSafeInteger(scope.launchConfig.microbatchSize)||scope.launchConfig.microbatchSize<1)return reject('Exact artifact, binary, hardware, and effective launch context identities required');
 const scopeId=stableHash(scope),seen=new Set(),rows=[];
 for(const observation of observations){
   if(!observation?.scope||stableHash(observation.scope)!==scopeId||typeof observation.runId!=='string'||seen.has(observation.runId))continue;
   const m=observation.memorySafety;
   if(observation.completed!==true||m?.kind!=='llama.cpp-cuda'||m.breach!==null||m.cleanup?.confirmed!==true||m.residency!=='gpu-reported-full'||m.strictCudaEvidence?.state!=='verified'||
      !positive(m.peakGpuProcessBytes)||m.devicePeakBytes!==m.peakGpuProcessBytes||!positive(m.processSamples)||m.processSamples<3||
      m.swapoutDelta!==0||!positive(m.hostReserveBytes)||!positive(m.gpuReserveBytes)||!positive(m.minHostAvailableBytes)||m.minHostAvailableBytes<m.hostReserveBytes||!positive(m.minGpuFreeBytes)||m.minGpuFreeBytes<m.gpuReserveBytes||
      !positive(m.ceilingBytes)||m.devicePeakBytes>m.ceilingBytes)continue;
   seen.add(observation.runId);rows.push({runId:observation.runId,peakBytes:m.peakGpuProcessBytes,processSamples:m.processSamples,gpuReserveBytes:m.gpuReserveBytes,hostReserveBytes:m.hostReserveBytes});
 }
 if(rows.length<2)return reject('At least two independent exact full-GPU watchdog-completed observations required');
 const observedPeakBytes=Math.max(...rows.map(r=>r.peakBytes));
 // Reactive telemetry may miss between-sample peaks. Reserve an additional
 // margin without ever relaxing configured host/device reserves.
 const paddedPeakBytes=Math.ceil(observedPeakBytes+Math.max(.15*observedPeakBytes,256*2**20));
 return {status:'diagnostic-only',source:'repeated matched guarded observations',scopeId,observations:rows.length,observedPeakBytes,paddedPeakBytes,
   requiredBytes:fit?.requiredBytes??null,usableBytes:fit?.usableBytes??null,
   evidenceWithinCurrentBudget:positive(fit?.usableBytes)&&paddedPeakBytes<=fit.usableBytes,admissionOverride:false,
   warning:'Do not bypass current fit policy or strict GPU watchdog; sampled peak is a lower bound and a different launch context is not comparable'};
}
