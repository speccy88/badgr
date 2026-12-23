// Local archive-backed discovery preference only. Never modifies admission,
// hardware limits, native arguments, retry policy, or a benchmark score.
import {configurationScope,researchArtifactKey} from './config-research.js';
const SHA=/^[a-f0-9]{64}$/;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const positive=x=>finite(x)&&x>0;
const clean=x=>typeof x==='string'?x.toLowerCase():null;
const family=v=>clean(typeof v?.baseModel==='string'?v.baseModel:Array.isArray(v?.baseModel)&&v.baseModel.length===1?v.baseModel[0]:v?.repo);
const fresh=c=>c.eligible&& !c.selection?.backoffActive&&!c.installed&&!c.acquired?.owned&&!c.acquired?.resumeBytes;
export function hostLoadEvidence({state,store,hardware,runtime,scope,settings,scopeFor,now=Date.now()}={}){
 const evidence={policy:'host-load-ranking-v2',identityQuality:'local-owned-artifact-publisher-sha + exact archive key + detected hardware/version + configured binary path and launch scope (not executable hash)',status:'insufficient-matched-evidence',observations:[],counts:{guardedSuccess:0,telemetryDeadline:0,confirmedGlobalSwap:0,corroboratedArtifacts:0,corroboratedConfigurations:0},corroboratedArtifacts:[],successfulMaxBytes:null,repeatedPressureMinBytes:null,exploration:false,admissionOverride:false,crossArtifactPressure:null};
 const version=hardware?.runtimes?.[runtime]?.version;
 if(runtime!=='llama.cpp-cuda'||hardware.platform!=='linux'||settings?.researchMode!=='balanced'||typeof version!=='string'||!version.trim()||!store?.listScheduledAutomation||!scopeFor)return evidence;
 const seen=new Set();
 const entries=Object.entries(state.attempts??{}).filter(([,a])=>a.workloadScope===scope&&['completed','failed'].includes(a.status)&&SHA.test(a.sha256??'')&&a.configuration?.launchConfig&&finite(Date.parse(a.finishedAt))&&Date.parse(a.finishedAt)<=now&&now-Date.parse(a.finishedAt)<=30*86400000).sort(([,a],[,b])=>Date.parse(b.finishedAt)-Date.parse(a.finishedAt)).slice(0,128);
 for(const [key,a] of entries){
  const owned=state.owned?.[a.sha256],v=owned?.sourceVariant,f=v?.files?.[0];
  if(!owned||owned.sha256!==a.sha256||v?.source!=='huggingface'||v.private||v.gated||!(/^[a-f0-9]{40}$/i.test(v.revision??''))||v.files?.length!==1||clean(f.sha256)!==a.sha256||!positive(owned.size)||v.weightBytes!==owned.size||f.sizeBytes!==owned.size)continue;
  const expected=configurationScope(scope,{binary:settings.binary,version,fitPolicy:settings.fitPolicy,configuration:a.configuration});
  if(a.scope!==expected||key!==researchArtifactKey(expected,a.sha256))continue;
  for(const row of store.listScheduledAutomation(key).slice(0,8)){
   const p=row?.payload,m=p?.memorySafety;
   if(!row?.id||!finite(Date.parse(row.at))||Date.parse(row.at)>now||now-Date.parse(row.at)>30*86400000||seen.has(row.id)||!a.archiveIds?.includes(row.id)||p?.kind!=='scheduled-result'||p.automationIdentity!==key||p.artifactId!=='sha256:'+a.sha256||p.benchmarkMode!==settings.benchmarkMode||!p.hardware||scopeFor(p.hardware)!==scope||m?.kind!==runtime||m.ceilingBytes!==Math.floor(settings.maxMemoryGiB*2**30)||m.cleanup?.attempted!==true||m.cleanup.confirmed!==true||!positive(m.processSamples)||m.peakSwapBytes!==0)continue;
   let outcome=null;
   if(a.status==='completed'&&p.completed===true&&Array.isArray(p.reportIds)&&p.reportIds.length>0&&m.breach===null&&m.residency==='gpu-reported-full'&&m.strictCudaEvidence?.state==='verified'&&m.swapoutDelta===0&&positive(m.peakGpuProcessBytes)&&m.devicePeakBytes===m.peakGpuProcessBytes&&m.devicePeakBytes<=m.ceilingBytes&&positive(m.minHostAvailableBytes)&&positive(m.hostReserveBytes)&&m.minHostAvailableBytes>=m.hostReserveBytes&&positive(m.minGpuFreeBytes)&&positive(m.gpuReserveBytes)&&m.minGpuFreeBytes>=m.gpuReserveBytes&&p.engineEvidence?.version===version&&p.engineEvidence?.variantLabel===settings.binary)outcome='guarded-load-success';
   const d=m.telemetryDiagnostics?.lastFailedSample;
   const hostTimeout=m.breach?.code==='telemetry_unavailable'&&d?.phase==='loading'&&finite(d.sampleElapsedMs)&&finite(d.sampleDeadlineMs)&&d.sampleElapsedMs>d.sampleDeadlineMs&&(d.pendingSources?.includes('linux-host-memory')||d.failedSources?.includes('linux-host-memory'));
   const globalSwap=m.breach?.code==='host_swap_pressure'&&Number.isSafeInteger(m.baselineSwapouts)&&m.baselineSwapouts>=0&&Number.isSafeInteger(m.swapoutDelta)&&m.swapoutDelta>0;
   if(a.status==='failed'&&p.completed===false&&p.stage==='load'&&m.breach?.phase==='loading'&&m.residency!=='gpu-reported-full'&&m.killRequested===true&&m.killAccepted===true&&Array.isArray(p.reportIds)&&p.reportIds.length===0&&(hostTimeout||globalSwap))outcome=hostTimeout?'pre-residency-host-telemetry-deadline':'pre-residency-global-swap';
   if(!outcome)continue;
   const stable=p.stabilization;
   const stablePrelaunch=stable?.status==='stable'&&Number.isSafeInteger(stable.samples)&&stable.samples>=2&&positive(stable.stableWindowMs)&&stable.swapCounterChanges===0&&positive(stable.minHostAvailableBytes)&&positive(stable.minGpuFreeBytes);
   const loadingCounters=outcome==='pre-residency-global-swap'&&stablePrelaunch&&positive(m.minHostAvailableBytes)&&positive(m.peakRssBytes)&&positive(m.peakGpuProcessBytes)?{
    prelaunchStableSamples:stable.samples,prelaunchStableWindowMs:stable.stableWindowMs,prelaunchMinHostAvailableBytes:stable.minHostAvailableBytes,prelaunchMinGpuFreeBytes:stable.minGpuFreeBytes,
    loadingMinHostAvailableBytes:m.minHostAvailableBytes,peakHostRssBytes:m.peakRssBytes,peakGpuProcessBytes:m.peakGpuProcessBytes,
    ownSwapBytes:m.peakSwapBytes,globalSwapoutDeltaPages:m.swapoutDelta,processSamples:m.processSamples,ownedCleanupConfirmed:true
   }:null;
   seen.add(row.id);evidence.observations.push({archiveId:row.id,artifactId:p.artifactId,configurationId:a.configuration.id??null,scope:expected,bytes:owned.size,family:family(v),outcome,...(loadingCounters?{loadingCounters}:{})});
  }
 }
 const success=evidence.observations.filter(o=>o.outcome==='guarded-load-success');
 const deadlines=evidence.observations.filter(o=>o.outcome==='pre-residency-host-telemetry-deadline');
 const swaps=evidence.observations.filter(o=>o.outcome==='pre-residency-global-swap');
 evidence.counts={guardedSuccess:success.length,telemetryDeadline:deadlines.length,confirmedGlobalSwap:swaps.length,corroboratedArtifacts:0,corroboratedConfigurations:0};
 // Deadlines are evidence of unavailable telemetry, never of RAM exhaustion.
 // Only a *separate observed guard swap breach* on the exact same artifact,
 // plus repeated distinct matched configurations, permits a weak local prior.
 // Nothing inferred from post-timeout counters or a different artifact.
 const cross=swaps.filter(o=>o.loadingCounters);
 const distinctCross=[...new Map(cross.map(o=>[o.artifactId,o])).values()];
 if(distinctCross.length>=2)evidence.crossArtifactPressure={schema:1,category:'matched-distinct-artifact-global-swap-loading-risk',evidenceQuality:'local-association-not-causal-memory-proof',minimumPressureWeightBytes:Math.min(...distinctCross.map(o=>o.bytes)),distinctArtifacts:distinctCross.length,successfulMaxWeightBytes:success.length?Math.max(...success.map(o=>o.bytes)):null,observations:distinctCross.map(o=>({archiveId:o.archiveId,artifactId:o.artifactId,bytes:o.bytes,...o.loadingCounters})),admissionOverride:false,permanentExclusion:false};
 const byArtifact=new Map();
 for(const o of [...deadlines,...swaps]){
  const group=byArtifact.get(o.artifactId)??{artifactId:o.artifactId,bytes:o.bytes,family:o.family,deadlineScopes:new Set(),swapScopes:new Set()};
  (o.outcome==='pre-residency-global-swap'?group.swapScopes:group.deadlineScopes).add(o.scope);byArtifact.set(o.artifactId,group);
 }
 for(const group of byArtifact.values()){
  const scopes=new Set([...group.deadlineScopes,...group.swapScopes]);
  if(!group.swapScopes.size||scopes.size<2)continue;
  evidence.corroboratedArtifacts.push({artifactId:group.artifactId,bytes:group.bytes,family:group.family,distinctConfigurations:scopes.size,confirmedGlobalSwapConfigurations:group.swapScopes.size,telemetryDeadlineConfigurations:group.deadlineScopes.size});
 }
 evidence.counts.corroboratedArtifacts=evidence.corroboratedArtifacts.length;
 evidence.counts.corroboratedConfigurations=evidence.corroboratedArtifacts.reduce((sum,x)=>sum+x.distinctConfigurations,0);
 if(success.length&&evidence.corroboratedArtifacts.length){
  evidence.status='matched-guarded-operating-envelope';
  evidence.evidenceQuality='weak-local-corroboration-not-causal-memory-proof';
  evidence.successfulMaxBytes=Math.max(...success.map(o=>o.bytes));
  evidence.repeatedPressureMinBytes=Math.min(...evidence.corroboratedArtifacts.map(o=>o.bytes));
  // One discovery opportunity per four qualifying lifecycle observations.
  // Uncorroborated deadlines do not affect this cadence.
  evidence.exploration=(success.length+evidence.counts.corroboratedConfigurations)%4===3;
 }else if(evidence.crossArtifactPressure)evidence.status='matched-distinct-artifact-loading-risk';
 else if(deadlines.length&&!swaps.length)evidence.status='telemetry-deadlines-diagnostic-only';
 return evidence;
}
export function applyHostLoadRanking(candidates,evidence,fitPolicy){
 if(evidence?.status!=='matched-guarded-operating-envelope'&&!evidence?.crossArtifactPressure)return candidates;
 const hi=evidence.successfulMaxBytes,pressure=evidence.repeatedPressureMinBytes;
 for(const c of candidates){
  if(!fresh(c)||!positive(c.bytes??c.variant?.weightBytes))continue;
  const bytes=c.bytes??c.variant.weightBytes,artifact=c.selection.artifactIdentity,f=family(c.variant);
  const failed=evidence.corroboratedArtifacts.find(o=>o.artifactId===artifact);
  const related=evidence.corroboratedArtifacts.some(o=>f&&o.family===f);
  // Only a measured pressure gap informs size preferences. No monotonic
  // assumption if an equally large artifact already succeeded.
  const gap=positive(pressure)&&positive(hi)&&pressure>hi;
  let tier=0,reason='unconstrained-capacity-prior';
  if(failed){tier=3;reason='repeated-exact-artifact-loading-failures-with-confirmed-global-swap';}
  else if(gap){
   if(bytes>=pressure){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?0:2;reason=tier===0?'bounded-capacity-exploration':'above-demonstrated-load-envelope';}
   else if(bytes>=hi*.70&&bytes<=hi*1.15){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?1:0;reason='near-guarded-success-envelope';}
   else if(bytes>hi*1.15){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?0:1;reason='intermediate-size-exploration';}
   else{tier=1;reason='smaller-than-demonstrated-envelope';}
  }
  if(related&&tier<3&&bytes>=pressure*.85){tier=Math.min(3,tier+1);reason+=';related-family-corroborated-loading-hint';}
  const cross=evidence.crossArtifactPressure;
  if(cross&&bytes>=cross.minimumPressureWeightBytes*.85&&(!positive(cross.successfulMaxWeightBytes)||bytes>cross.successfulMaxWeightBytes)){
   tier=Math.max(tier,2);reason+=';near-confirmed-distinct-artifact-global-swap-loading-risk';
  }
  c.selection.hostLoad={tier,reason,admissionOverride:false};
 }
 return preserveHostLoadOrder(candidates);
}
// Stable, within fresh-candidate slots only: manual selection and acquired
// progress are unchanged. Advisors can reorder within a lane, not erase it.
export function preserveHostLoadOrder(candidates){
 const ranked=candidates.filter(c=>fresh(c)&&c.selection?.hostLoad).sort((a,b)=>a.selection.hostLoad.tier-b.selection.hostLoad.tier);
 let i=0;return candidates.map(c=>fresh(c)&&c.selection?.hostLoad?ranked[i++]:c);
}
