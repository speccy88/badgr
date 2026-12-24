// Bounded native launch-configuration research. No raw command strings, installs, or offload.
import {DORY2_DEFAULT_TEST,DORY2_TEST_CONTEXT,dory2OverrideArgs} from './dory2-planning.js';
import {planContextSampling} from './context-sampling-research.js';
import {stableHash} from './store.js';
import {evaluateFitPolicy} from './fit-policy.js';
import {buildLaunchArgs,supportedLaunchKnobs} from './runtime.js';
const GIB=2**30,HASH=/^[a-f0-9]{64}$/i;
export const RESEARCH_MODES=Object.freeze(['off','balanced']);
export const RESEARCH_KNOBS=Object.freeze(['all','cache','flash','batch','context','taguchi']);
export function baseLaunchConfig(runtime,settings){
 return {gpuLayers:runtime==='llama.cpp-cpu'?0:settings.fitPolicy==='maximum-capacity'?10000:99};
}
function advertisedValue(help,flag,value){
 // Match the installed flag's own help block, including wrapping, until the next option.
 const lines=String(help??'').split(/\r?\n/);
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const target=new RegExp('(?:^|[\\s,])'+escape(flag)+'(?=[\\s,=]|$)');
 const token=new RegExp('(?:^|[^A-Za-z0-9_])'+escape(value)+'(?=$|[^A-Za-z0-9_])','i');
 for(let i=0;i<lines.length;i++){
  if(!target.test(lines[i]))continue;
  const block=[lines[i]];
  for(let j=i+1;j<Math.min(lines.length,i+12);j++){
   if(/^\s*-{1,2}[A-Za-z]/.test(lines[j]))break;
   block.push(lines[j]);
  }
  if(token.test(block.join(' ')))return true;
 }
 return false;
}
/** Exact backend argument identity. Engine + version + selected binary + native
 * settings recorded separately; same workload scope remains available for matched comparison. */
export function configurationScope(baseScope,{engineId='llama.cpp',binary,version,fitPolicy,configuration}={}){
 return stableHash({schema:'configuration-research-v1',baseScope,engineId,binary:binary??null,version:version??null,fitPolicy:fitPolicy??null,launchConfig:configuration?.launchConfig??{},...(configuration?.studyIdentity?{studyIdentity:configuration.studyIdentity}:{})});
}
export function researchArtifactKey(scope,sha){if(!HASH.test(sha??''))throw Error('Immutable artifact SHA-256 required');return stableHash({scope,sha:sha.toLowerCase()});}
export function planConfigurations({model,hardware,runtime,help='',settings,baseConfig=baseLaunchConfig(runtime,settings)}={}){
 if(!settings||typeof settings!=='object')throw Error('Research settings required');
 const mode=settings.researchMode??'off',knobs=settings.researchKnobs??'all',max=settings.maxResearchConfigs??4;
 if(!RESEARCH_MODES.includes(mode)||!RESEARCH_KNOBS.includes(knobs)||!Number.isInteger(max)||max<1||max>12)throw Error('Invalid bounded configuration research settings');
 if((model?.shape??model)?.architecture==='dory2'){
  const launchConfig={...baseConfig,gpuLayers:10000,...DORY2_DEFAULT_TEST,cacheTypeK:'f16',cacheTypeV:'f16'};
  const fit=evaluateFitPolicy(model,hardware,{runtime,contextTokens:settings.contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor(settings.maxMemoryGiB*GIB),...DORY2_DEFAULT_TEST});
  // One explicit configuration identity; never generate generic cache/loop
  // variants. Ordinary research-off automation remains unsupported.
  let advertised=false;try{dory2OverrideArgs(launchConfig,help);advertised=/(?:^|[\s,])(?:--parallel|-np)(?=[\s,=]|$)/m.test(help);}catch{}
  const eligible=mode==='balanced'&&settings.contextTokens===DORY2_TEST_CONTEXT&&settings.fitPolicy==='maximum-capacity'&&settings.ssdMode!=='ngram-cache'&&settings.ssdMode!=='ngram-dynamic'&&fit.allowed&&advertised;
  return [{id:'dory2-two-loop-last-loop',label:'Dory2 two loops / last-loop attention',baseline:true,launchConfig,changes:['doryLoops','doryKvMode','cacheTypeK','cacheTypeV'],fit,eligible,reason:eligible?null:'Requires verified Dory2 native runtime, balanced maximum-capacity single guarded configuration and advertised overrides/one slot'}];
 }
 if(mode==='balanced'&&['context','taguchi'].includes(knobs))return planContextSampling({model,hardware,runtime,settings:{...settings,maxStudyTrials:max},baseLaunchConfig:baseConfig,kind:knobs==='context'?'context':'sampling',prior:settings.studyHistory??[],baseScope:settings.studyBaseScope??null,includeTerminal:true});
 const baseline={id:'baseline',label:'Baseline',baseline:true,launchConfig:{...baseConfig},changes:[]};
 const plans=[baseline];
 const knownVersion=typeof hardware?.runtimes?.[runtime]?.version==='string'&&hardware.runtimes[runtime].version.trim().length>0;
 const available=new Set(supportedLaunchKnobs('llama.cpp',String(help??'')));
 const add=(id,label,changes)=>{const launchConfig={...baseConfig,...changes};try{buildLaunchArgs('llama.cpp',help,launchConfig);}catch{return;}if(plans.some(p=>stableHash(p.launchConfig)===stableHash(launchConfig)))return;plans.push({id,label,baseline:false,launchConfig,changes:Object.keys(changes)});};
 if(mode==='balanced'&&knownVersion&&help&&runtime?.startsWith('llama.cpp-')){
  const flash=available.has('flashAttention')&&runtime!=='llama.cpp-cpu';
  const canKV=q=>available.has('cacheTypeK')&&available.has('cacheTypeV')&&advertisedValue(help,'--cache-type-k',q)&&advertisedValue(help,'--cache-type-v',q);
  if(knobs==='all'||knobs==='flash'){if(flash)add('flash-on','Flash attention enabled',{flashAttention:'on'});}
  if(knobs==='all'||knobs==='cache'){
   // Quantized V cache support varies; only consider explicitly advertised native
   // cache types plus flash-attention on. Actual launch + watchdog decides.
   if(flash&&canKV('q8_0'))add('kv-q8','Q8_0 K/V cache + flash attention',{cacheTypeK:'q8_0',cacheTypeV:'q8_0',flashAttention:'on'});
   if(flash&&canKV('q4_0'))add('kv-q4','Q4_0 K/V cache + flash attention',{cacheTypeK:'q4_0',cacheTypeV:'q4_0',flashAttention:'on'});
  }
  if(knobs==='all'||knobs==='batch'){
   if(available.has('batchSize')&&available.has('microbatchSize')){
    add('batch-256-128','Batch 256 / microbatch 128',{batchSize:256,microbatchSize:128});
    add('batch-512-256','Batch 512 / microbatch 256',{batchSize:512,microbatchSize:256});
   }
  }
  // In balanced mode interleave optimizer families rather than spend all trials on KV.
  if(knobs==='all')plans.sort((a,b)=>['baseline','kv-q8','batch-256-128','flash-on','kv-q4','batch-512-256'].indexOf(a.id)-['baseline','kv-q8','batch-256-128','flash-on','kv-q4','batch-512-256'].indexOf(b.id));
 }
 return plans.slice(0,mode==='off'?1:max).map(plan=>{
  const c=plan.launchConfig;
  const fit=evaluateFitPolicy(model,hardware,{runtime,contextTokens:settings.contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor(settings.maxMemoryGiB*GIB),cacheTypeK:c.cacheTypeK??'f16',cacheTypeV:c.cacheTypeV??'f16',microbatch:c.microbatchSize??512});
  return {...plan,fit,eligible:fit.allowed,reason:fit.allowed?null:fit.reason};
 });
}
function legacyBaselineMatch(entry,configuration,store,settings,runtime){
 if(!entry||entry.status!=='completed'||!configuration.baseline)return false;
 // Old state keys predate explicit configuration identity. Reuse a verified
 // baseline only if the linked archive actually records the same launch settings.
 if(!store?.get||!entry.archiveIds?.length)return false;
 const observed=entry.archiveIds.map(id=>store.get(id)).find(r=>['agent','performance'].includes(r?.kind)&&r.payload.kind==='run'&&r.payload.profileConfig?.launchConfig);
 const actual=observed?.payload.profileConfig?.launchConfig;
 if(!actual)return false;
 const expected={...configuration.launchConfig,contextTokens:settings.contextTokens};
 if(stableHash(actual)!==stableHash(expected))return false;
 const actualKind=observed.payload.profileConfig.runtimeKind??observed.payload.runtimeKind;
 return actualKind===runtime;
}
/** Exactly one additional owned CUDA attempt after a cleanly terminated,
 * scoreless run whose only archived violation was global host swap-outs.
 * No inference, launch or scheduler guard is disabled by this evidence. */
export function globalSwapOnlyRetry(entry,store,key,artifactSha){
 if(entry?.status!=='failed'||entry.attempt!==1||entry.sha256!==artifactSha||store?.findCompletedAutomation?.(key))return false;
 const row=store?.findLatestScheduledAutomation?.(key),p=row?.payload,m=p?.memorySafety;
 const n=x=>Number.isSafeInteger(x)&&x>=0;
 const incompletePerformance=Array.isArray(p?.reportIds)&&p.reportIds.length<=1&&p.reportIds.every(id=>{
  const r=store?.get?.(id),x=r?.payload;
  // A single aborted 3-trial performance run may contain an isolated
  // observation. Never retry any completed performance protocol or agent score.
  return r?.kind==='performance'&&x?.kind==='run'&&x.automationIdentity===key&&x.artifactId==='sha256:'+artifactSha&&x.scheduleRunId===p.scheduleRunId&&Number.isSafeInteger(x.summary?.completed)&&x.summary.completed>=0&&x.summary.completed<3&&x.comparable!==true;
 });
 return !!(p&&p.automationIdentity===key&&p.artifactId==='sha256:'+artifactSha&&p.completed===false&&p.stage==='performance'&&
  incompletePerformance&&m?.kind==='llama.cpp-cuda'&&m.breach?.code==='host_swap_pressure'&&m.breach?.phase==='inference'&&
  m.residency==='gpu-reported-full'&&m.strictCudaEvidence?.state==='verified'&&m.peakSwapBytes===0&&
  n(m.swapoutDelta)&&m.swapoutDelta>0&&m.processSamples>0&&m.killRequested===true&&m.killAccepted===true&&
  m.cleanup?.attempted===true&&m.cleanup.confirmed===true&&n(m.devicePeakBytes)&&n(m.peakRssBytes)&&n(m.ceilingBytes)&&
  m.devicePeakBytes<=m.ceilingBytes&&m.peakRssBytes<=m.ceilingBytes&&n(m.minHostAvailableBytes)&&n(m.hostReserveBytes)&&
  m.minHostAvailableBytes>=m.hostReserveBytes&&n(m.minGpuFreeBytes)&&n(m.gpuReserveBytes)&&m.minGpuFreeBytes>=m.gpuReserveBytes);
}
/** For an immutable artifact, completed attempts are never retried. Research also
 * avoids failed identical configuration work automatically; explicitly interrupted
 * manual resume is still independently checked at acquisition by automation. */
export function selectConfiguration({configurations,baseScope,artifactSha,settings,hardware,runtime,attempts={},store,manual=false,force=false,verifiedResume=false,verifiedOwned=false,now=Date.now()}={}){
 if(!Array.isArray(configurations))return null;
 const options=configurations.filter(c=>c.eligible);
 const research=settings.researchMode==='balanced';
 for(const configuration of options){
  const scope=research?configurationScope(baseScope,{binary:settings.binary,version:hardware?.runtimes?.[runtime]?.version??null,fitPolicy:settings.fitPolicy,configuration}):baseScope;
  if(!HASH.test(artifactSha??''))return {configuration,scope,key:null};
  const key=researchArtifactKey(scope,artifactSha);
  const entry=attempts[key];
  if(entry?.status==='completed'||store?.findCompletedAutomation?.(key))continue;
  if(research&&configuration.baseline&&legacyBaselineMatch(attempts[researchArtifactKey(baseScope,artifactSha)],configuration,store,settings,runtime))continue;
  let retryKind=null;
  if(research&&entry){
   const due=!entry.retryAt||Date.parse(entry.retryAt)<=now;
   const resuming=entry.status==='failed'&&(entry.partialPreserved===true||entry.pendingVariant||/cancel|timeout|interrupt|network|stream|transient/i.test(entry.reason??''))&&verifiedResume&&(manual&&force||due);
   const deferred=entry.status==='failed'&&entry.resourceDeferred===true&&verifiedOwned&&due;
   const globalSwap=verifiedOwned&&due&&globalSwapOnlyRetry(entry,store,key,artifactSha);
   if(!resuming&&!deferred&&!globalSwap)continue;
   retryKind=globalSwap?'global-swap-only-second-attempt':deferred?'prelaunch-resource-deferral':resuming?'exact-resume':null;
  }
  return {configuration,scope,key,...(retryKind?{retryKind}:{})};
 }
 return null;
}
/** Terminality is not the same as having no due selection. In particular,
 * future backoff, prelaunch deferral, and the bounded global-swap retry remain
 * pending. A terminal failure needs archived owned-child cleanup evidence. */
export function assessTerminalResearchGroup({configurations,planVerified,baseScope,artifactSha,settings,hardware,runtime,attempts={},store,now=Date.now(),allowTerminalFailures=false,ownedDescriptor=null}={}){
 const rows=[],proofs=[],failureEvidence=[],supersededTransfers=[];
 const output=(terminal,reason)=>({terminal,reason,configurations:rows,guardedCompleted:proofs.length,archiveIds:[...proofs,...failureEvidence.map(x=>x.archiveId),...supersededTransfers.flatMap(x=>[x.partialCycleId,x.resumedCycleId].filter(Boolean))],failureEvidence,supersededTransfers});
 if(!planVerified||!Array.isArray(configurations)||!configurations.length||!HASH.test(artifactSha??'')||settings?.researchMode!=='balanced'||!store?.findCompletedAutomation||!store?.findLatestScheduledAutomation||!store?.listScheduledAutomation)return output(false,'configuration-plan-or-archive-unverified');
 const sameArtifact=Object.values(attempts).filter(a=>a.sha256===artifactSha);
 if(sameArtifact.some(a=>['running','acquiring'].includes(a.status)))return output(false,'owned-artifact-job-active');
 function validArchive(row,key,completed){
  const p=row?.payload;
  return !!(p&&p.automationIdentity===key&&p.artifactId==='sha256:'+artifactSha&&p.completed===completed&&p.memorySafety?.cleanup?.attempted===true&&p.memorySafety.cleanup.confirmed===true);
 }
 function exactDescriptor(a,b){
  return !!(a&&b&&a.source==='huggingface'&&b.source==='huggingface'&&a.repo===b.repo&&a.revision===b.revision&&a.weightBytes===b.weightBytes&&a.files?.length===1&&b.files?.length===1&&a.files[0].path===b.files[0].path&&a.files[0].sha256===artifactSha&&b.files[0].sha256===artifactSha);
 }
 function supersededTransfer(key,a){
  // A previously interrupted transfer is not a failed runtime. The exact
  // complete owned descriptor supersedes it; deletion will still rehash
  // the owned file and require exact inode identity before unlink.
  if(a.status!=='failed'||a.sha256!==artifactSha||store.listScheduledAutomation(key).length!==0)return false;
  if(a.partialPreserved===true&&exactDescriptor(a.pendingVariant,ownedDescriptor))return true;
  // Legacy v1 state persisted only the failed transfer reason and base-scope
  // key, not its partial descriptor. Recover only an exact joined two-cycle
  // proof; do not interpret a generic missing lifecycle as successful cleanup.
  if(key!==researchArtifactKey(baseScope,artifactSha)||a.scope!==baseScope||a.configuration!=null||a.archiveIds!=null||a.partialPreserved!=null||a.pendingVariant!=null||a.resourceDeferred!=null||a.reason!=='Download cancelled or timed out'||!ownedDescriptor||ownedDescriptor.private||ownedDescriptor.gated||!(/^[a-f0-9]{40,64}$/i.test(ownedDescriptor.revision??''))||ownedDescriptor.files?.length!==1||ownedDescriptor.files[0].sizeBytes!==ownedDescriptor.weightBytes||!store.list||!store.get)return false;
  const ended=Date.parse(a.finishedAt),due=Date.parse(a.retryAt);
  if(!Number.isFinite(ended)||!Number.isFinite(due)||now<due||!Number.isSafeInteger(ownedDescriptor.weightBytes)||ownedDescriptor.weightBytes<=0||typeof a.id!=='string')return false;
  const existing=supersededTransfers.find(x=>x.attemptKey===key);
  if(existing)return true;
  const cycles=store.list({kind:'plan',payloadKind:'automation-cycle',limit:1000});
  const catalogMatches=cycle=>{
   const catalog=typeof cycle.catalogId==='string'?store.get(cycle.catalogId):null;
   return catalog?.kind==='catalog'&&catalog.payload?.automationCatalog===true&&Array.isArray(catalog.payload.variants)&&catalog.payload.variants.some(v=>v.id===a.id&&!v.private&&!v.gated&&v.files?.[0]?.sizeBytes===ownedDescriptor.weightBytes&&exactDescriptor(v,ownedDescriptor));
  };
  for(const old of cycles){
   const cycle=old.payload,finish=Date.parse(cycle?.finishedAt),start=Date.parse(cycle?.startedAt);
   if(cycle.runtime!==runtime||cycle.benchmarkMode!==settings.benchmarkMode||!Number.isFinite(finish)||!Number.isFinite(start)||start>ended||finish<ended||finish-ended>60000||!catalogMatches(cycle)||!Array.isArray(cycle.results))continue;
   const r=cycle.results.find(r=>r.id===a.id&&r.status==='failed'&&r.reason===a.reason&&r.partialPreserved===true&&r.configuration==null&&r.archiveIds==null&&(r.sha256==null||r.sha256===artifactSha)&&r.resumedBytes===0&&Number.isSafeInteger(r.downloadedBytes)&&r.downloadedBytes>0&&r.downloadedBytes<ownedDescriptor.weightBytes);
   if(!r)continue;
   for(const newer of cycles){
    const n=newer.payload,nStart=Date.parse(n?.startedAt),nEnd=Date.parse(n?.finishedAt);
    if(n.runtime!==runtime||n.benchmarkMode!==settings.benchmarkMode||!Number.isFinite(nStart)||!Number.isFinite(nEnd)||nStart<finish||nEnd<nStart||!Array.isArray(n.results))continue;
    for(const resumed of n.results){
     if(resumed.id!==a.id||!['failed','completed'].includes(resumed.status)||resumed.resumedBytes!==r.downloadedBytes||!Number.isSafeInteger(resumed.downloadedBytes)||resumed.downloadedBytes<=0||resumed.resumedBytes+resumed.downloadedBytes!==ownedDescriptor.weightBytes||resumed.acquisition?.allowed!==true||resumed.acquisition.transferBytes!==resumed.downloadedBytes||resumed.workloadScope!==baseScope||!resumed.configuration?.id||!Array.isArray(resumed.archiveIds)||!resumed.archiveIds.length||(resumed.sha256!=null&&resumed.sha256!==artifactSha))continue;
     const lifecycle=store.get(resumed.archiveIds[0]),p=lifecycle?.payload,identity=p?.automationIdentity,attempt=attempts[identity];
     if(lifecycle?.kind!=='plan'||p?.kind!=='scheduled-result'||identity===key||attempt?.sha256!==artifactSha||attempt.workloadScope!==baseScope||attempt.configuration?.id!==resumed.configuration.id||!attempt.archiveIds?.includes(lifecycle.id)||!['failed','completed'].includes(attempt.status)||!validArchive(lifecycle,identity,resumed.status==='completed'))continue;
     const lifecycleAt=Date.parse(lifecycle.at);
     if(!Number.isFinite(lifecycleAt)||lifecycleAt<nStart||lifecycleAt>nEnd)continue;
     supersededTransfers.push({attemptKey:key,partialCycleId:old.id,resumedCycleId:newer.id,partialCatalogId:cycle.catalogId,resumedCatalogId:n.catalogId??null,resumedCatalogMatches:catalogMatches(n),verifiedLifecycleId:lifecycle.id,partialBytes:r.downloadedBytes,completedBytes:ownedDescriptor.weightBytes,reason:'legacy-base-scope-transfer-proven-superseded'});
     return true;
    }
   }
  }
  return false;
 }
 const categories=new Set(['telemetry_unavailable','telemetry_stale','host_swap_pressure','host_swap','host_reserve','gpu_reserve','memory_ceiling','host_memory_ceiling','gpu_residency_unverified','host_memory_pressure','process_disappeared','process_identity_changed','ownership_unverified','ssd_telemetry_unavailable','ssd_cache_ceiling','ssd_identity_unverified']);
 const stages=new Set(['artifact-verification','memory-stabilization','memory-prelaunch','load','performance','quick','standard-heldout','inference-only']);
 function actualFailedLifecycles(key,cfgId){
  const all=store.listScheduledAutomation(key);if(all.length>100)return false;
  for(const row of all){
   const p=row.payload;
   if(p.automationIdentity!==key||p.artifactId!=='sha256:'+artifactSha)return false;
   if(p.completed===true)continue;
   // Explicit passive deferral proves no child was launched. Do not demand a
   // fictitious kill confirmation for an operation that never created one.
   if(p.resourceDeferral?.runtimeStarted===false&&Array.isArray(p.reportIds)&&p.reportIds.length===0&&(!p.memorySafety||p.memorySafety.processSamples===0&&!p.memorySafety.killRequested))continue;
   if(!validArchive(row,key,false))return false;
   if(!failureEvidence.some(x=>x.archiveId===row.id))failureEvidence.push({archiveId:row.id,configurationId:cfgId,category:categories.has(p.memorySafety.breach?.code)?p.memorySafety.breach.code:'runtime-failure',stage:stages.has(p.stage)?p.stage:'unknown',cleanupConfirmed:true,completed:false});
  }
  return true;
 }
 function guardedScore(row,cfg){
  const p=row.payload,m=p.memorySafety;if(m.breach!==null||!Array.isArray(p.reportIds)||!p.reportIds.length)return false;
  return p.reportIds.some(id=>{
   const record=store.get(id),r=record?.payload;
   if(!r||r.automationIdentity!==p.automationIdentity||r.artifactId!==p.artifactId||r.scheduleRunId!==p.scheduleRunId )return false;
   if(cfg?.studyKind){
    if(record.kind!=='plan'||r.kind!=='scheduled-study'||r.matched!==true||r.studyIdentity!==cfg.studyIdentity||r.workload!==cfg.workload)return false;
    if(cfg.studyKind==='context')return r.report?.contextEvidence?.verified===true&&r.report?.completed===true;
    return r.repetitions===2&&r.report?.summary?.measured===8&&r.report?.summary?.attempted===8&&Number.isFinite(r.strictSuccessRate)&&Number.isFinite(r.correctTasksPerMinute);
   }
   if(r.kind!=='run')return false;
   if(settings.benchmarkMode==='inference')return record.kind==='performance'&&r.comparable===true&&r.summary?.completed===3&&Number.isFinite(r.summary.generationTokensPerSecond?.median)&&r.summary.generationTokensPerSecond.median>0;
   return record.kind==='agent'&&r.level==='quick'&&r.summary?.measured===4&&r.summary?.attempted===4&&Number.isFinite(r.summary.strictSuccessRate)&&r.summary.strictSuccessRate>=0&&r.summary.strictSuccessRate<=1&&Number.isFinite(r.summary.correctTasksPerMinute)&&r.summary.correctTasksPerMinute>=0&&!r.summary.infrastructureFailures&&!r.summary.disabled&&!r.summary.cancelled;
  });
 }
 // Any pending retry in this workload remains outstanding even when a user
 // reduces the number of planned native configurations.
 for(const [key,a] of Object.entries(attempts).filter(([,a])=>a.sha256===artifactSha&&(a.scope===baseScope||a.workloadScope===baseScope))){
  if(supersededTransfer(key,a))continue;
  if(a.status==='failed'&&(a.partialPreserved===true||a.resourceDeferred===true||a.retryAt&&(!Number.isFinite(Date.parse(a.retryAt))||Date.parse(a.retryAt)>now)))return output(false,'pending-retry-or-deferral');
 }
 for(const cfg of configurations){
  const scope=configurationScope(baseScope,{binary:settings.binary,version:hardware?.runtimes?.[runtime]?.version??null,fitPolicy:settings.fitPolicy,configuration:cfg});
  let key=researchArtifactKey(scope,artifactSha),entry=attempts[key],completed=store.findCompletedAutomation(key);
  if(!entry&&!completed&&cfg.baseline){
   const legacyKey=researchArtifactKey(baseScope,artifactSha),legacy=attempts[legacyKey];
   if(legacyBaselineMatch(legacy,cfg,store,settings,runtime)){key=legacyKey;entry=legacy;completed=store.findCompletedAutomation(key);}
  }
  if(completed){
   if(!validArchive(completed,key,true)||!guardedScore(completed,cfg)||!actualFailedLifecycles(key,cfg.id))return output(false,'completed-guarded-score-unverified');
   proofs.push(completed.id);rows.push({id:cfg.id,status:'guarded-completed',archiveId:completed.id});continue;
  }
  if(!entry){
   // A measured group's other supported configuration may permanently exceed
   // the explicit operator ceiling. Dynamic headroom/metadata failure is not
   // proof that the remaining configuration is exhausted.
   const m=cfg.fit?.staticMemoryCeiling,ceiling=Math.floor(settings.maxMemoryGiB*GIB);
   const exactOwned=ownedDescriptor?.source==='huggingface'&&ownedDescriptor?.private!==true&&ownedDescriptor?.gated!==true&&/^[a-f0-9]{40,64}$/i.test(ownedDescriptor.revision??'')&&ownedDescriptor.files?.length===1&&ownedDescriptor.files[0].sha256===artifactSha&&ownedDescriptor.files[0].sizeBytes===ownedDescriptor.weightBytes;
   if(!cfg.eligible&&exactOwned&&m?.schema===1&&m.category==='static-policy-denied-under-current-cap'&&m.physicalImpossibilityProven===false&&m.scope==='current-configured-fit-policy-only'&&m.metadataComplete===true&&['gguf-header','gguf-owned-header'].includes(m.metadataSource)&&m.estimateSource==='deterministic-fit-estimate'&&Number.isSafeInteger(ceiling)&&ceiling>0&&m.maxMemoryBytes===ceiling&&cfg.fit.maxMemoryBytes===ceiling&&Number.isSafeInteger(m.requiredBytes)&&m.requiredBytes===cfg.fit.requiredBytes&&m.requiredBytes>ceiling&&m.estimatedTotalBytes===cfg.fit.estimate?.totalBytes&&cfg.fit.estimate?.weightsBytes===ownedDescriptor.weightBytes&&m.contextTokens===(cfg.contextTokens??settings.contextTokens)&&m.policy===settings.fitPolicy){
    rows.push({id:cfg.id,status:'outside-explicit-memory-ceiling',measured:false,reason:'Complete-header estimate exceeds configured policy ceiling; static policy nonexecution, not proven physical impossibility or measured failure',staticMemoryCeiling:m,artifactSha});continue;
   }
   return output(false,cfg.eligible?'untested-supported-configuration':'temporarily-ineligible-configuration');
  }
  if(entry.status!=='failed')return output(false,'configuration-state-unverified');
  if(globalSwapOnlyRetry(entry,store,key,artifactSha))return output(false,'bounded-global-swap-retry-pending');
  const failed=store.findLatestScheduledAutomation(key);
  if(!validArchive(failed,key,false)||!actualFailedLifecycles(key,cfg.id))return output(false,'failed-runtime-cleanup-unconfirmed');
  rows.push({id:cfg.id,status:'terminal-failure',archiveId:failed.id});
 }
 // Prior exact-scope failed work outside the current plan must also be
 // demonstrably terminal, otherwise a reduced max-config setting could erase
 // a model whose interrupted job still needs review.
 for(const [key,a] of Object.entries(attempts)){
  if(a.sha256!==artifactSha||a.status!=='failed'||!(a.scope===baseScope||a.workloadScope===baseScope)||supersededTransfer(key,a))continue;
  if(globalSwapOnlyRetry(a,store,key,artifactSha))return output(false,'bounded-global-swap-retry-pending');
  if(!validArchive(store.findLatestScheduledAutomation(key),key,false)||!actualFailedLifecycles(key,a.configuration?.id??'prior-exact-configuration'))return output(false,'failed-runtime-cleanup-unconfirmed');
 }
 if(!proofs.length){
  if(allowTerminalFailures===true&&settings.retention==='delete-after-test'&&failureEvidence.length>0)return output(true,'all-supported-configurations-terminal-no-score');
  return output(false,'no-completed-guarded-benchmark');
 }
 return output(true,'all-supported-configurations-terminal');
}
/** Same quick workload/hardware/context scope; compare quality first, speed second.
 * No held-out/historical suite mixing or ranking unobserved outcomes. */
export function bestResearchResult(attempts,baseScope,benchmarkMode){
 const rows=Object.values(attempts).filter(a=>a.status==='completed'&&!a.configuration?.studyKind&&(a.workloadScope===baseScope||a.scope===baseScope)&&(a.benchmarkMode??'agent')===benchmarkMode);
 return rows.filter(a=>benchmarkMode==='inference'?a.comparable===true&&Number.isFinite(a.generationTokensPerSecond):Number.isFinite(a.strictSuccessRate)&&Number.isFinite(a.correctTasksPerMinute))
  .sort((a,b)=>benchmarkMode==='inference'?b.generationTokensPerSecond-a.generationTokensPerSecond||String(a.id).localeCompare(String(b.id)):b.strictSuccessRate-a.strictSuccessRate||b.correctTasksPerMinute-a.correctTasksPerMinute||String(a.id).localeCompare(String(b.id)))[0]??null;
}
export function bestHeldoutResearchResult(attempts,baseScope){
 const rows=Object.values(attempts).filter(a=>a.status==='completed'&&!a.configuration?.studyKind&&(a.workloadScope===baseScope||a.scope===baseScope)&&a.heldout?.comparable===true&&Number.isFinite(a.heldout.strictSuccessRate)&&Number.isFinite(a.heldout.correctTasksPerMinute));
 const groups=new Map();
 for(const a of rows){const key=a.heldout.workloadId;if(!key)continue;const g=groups.get(key)??[];g.push(a);groups.set(key,g);}
 return [...groups.entries()].map(([workloadId,values])=>({workloadId,matchedCases:values[0].heldout.measured,candidates:values.length,comparative:values.length>1,best:values.sort((a,b)=>b.heldout.strictSuccessRate-a.heldout.strictSuccessRate||b.heldout.correctTasksPerMinute-a.heldout.correctTasksPerMinute||String(a.id).localeCompare(String(b.id)))[0]}));
}
