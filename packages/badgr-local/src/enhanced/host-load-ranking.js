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
 const evidence={policy:'host-load-ranking-v1',identityQuality:'local-owned-artifact-publisher-sha + exact archive key + detected hardware/version + configured binary path and launch scope (not executable hash)',status:'insufficient-matched-evidence',observations:[],successfulMaxBytes:null,repeatedPressureMinBytes:null,exploration:false,admissionOverride:false};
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
   const globalSwap=m.breach?.code==='host_swap_pressure'&&positive(m.swapoutDelta);
   if(a.status==='failed'&&p.completed===false&&p.stage==='load'&&m.breach?.phase==='loading'&&m.residency!=='gpu-reported-full'&&m.killRequested===true&&m.killAccepted===true&&Array.isArray(p.reportIds)&&p.reportIds.length===0&&(hostTimeout||globalSwap))outcome=hostTimeout?'pre-residency-host-telemetry-deadline':'pre-residency-global-swap';
   if(!outcome)continue;
   seen.add(row.id);evidence.observations.push({archiveId:row.id,artifactId:p.artifactId,configurationId:a.configuration.id??null,scope:expected,bytes:owned.size,family:family(v),outcome});
  }
 }
 const success=evidence.observations.filter(o=>o.outcome==='guarded-load-success');
 const pressure=evidence.observations.filter(o=>o.outcome!=='guarded-load-success');
 const byArtifact=new Map();
 for(const o of pressure){const key=o.artifactId;const s=byArtifact.get(key)??new Set();s.add(o.scope);byArtifact.set(key,s);}
 const repeated=pressure.filter(o=>byArtifact.get(o.artifactId)?.size>=2);
 if(success.length&&repeated.length){
  evidence.status='matched-guarded-operating-envelope';
  evidence.successfulMaxBytes=Math.max(...success.map(o=>o.bytes));
  evidence.repeatedPressureMinBytes=Math.min(...repeated.map(o=>o.bytes));
  // One discovery opportunity per four qualifying lifecycle observations.
  // Exploration is a ranking lane, not a quota bypass or a guaranteed run.
  evidence.exploration=evidence.observations.length%4===3;
 }
 return evidence;
}
export function applyHostLoadRanking(candidates,evidence,fitPolicy){
 if(evidence?.status!=='matched-guarded-operating-envelope')return candidates;
 const hi=evidence.successfulMaxBytes,pressure=evidence.repeatedPressureMinBytes;
 for(const c of candidates){
  if(!fresh(c)||!positive(c.bytes??c.variant?.weightBytes))continue;
  const bytes=c.bytes??c.variant.weightBytes,artifact=c.selection.artifactIdentity,f=family(c.variant);
  const failed=evidence.observations.filter(o=>o.outcome!=='guarded-load-success'&&o.artifactId===artifact);
  const related=evidence.observations.filter(o=>o.outcome!=='guarded-load-success'&&f&&o.family===f);
  // Only a measured pressure gap informs size preferences. No monotonic
  // assumption if an equally large artifact already succeeded.
  const gap=pressure>hi;
  let tier=0,reason='unconstrained-capacity-prior';
  if(failed.length>=2){tier=3;reason='repeated-exact-artifact-load-pressure';}
  else if(gap){
   if(bytes>=pressure){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?0:2;reason=tier===0?'bounded-capacity-exploration':'above-demonstrated-load-envelope';}
   else if(bytes>=hi*.70&&bytes<=hi*1.15){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?1:0;reason='near-guarded-success-envelope';}
   else if(bytes>hi*1.15){tier=evidence.exploration&&fitPolicy==='maximum-capacity'?0:1;reason='intermediate-size-exploration';}
   else{tier=1;reason='smaller-than-demonstrated-envelope';}
  }
  if(related.length>=2&&tier<3&&bytes>=pressure*.85){tier=Math.min(3,tier+1);reason+=';related-family-pressure-hint';}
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
