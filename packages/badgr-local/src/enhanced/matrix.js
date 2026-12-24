/** Benchmark matrix projections. Never compare across different evidence protocols.
 * Raw records remain in the private SQLite store; this is a bounded display projection.
 */
import { stableHash } from './store.js';
import { hardwareLabel, inferenceView, tuningView } from './dashboard/presentation.js';

const finite=x=>Number.isFinite(x)?x:null;
const num=(x)=>finite(x);
const text=(x,def='Unrecorded')=>typeof x==='string'&&x.trim()?x.slice(0,240):def;
const stat=(s,k,which='median')=>num(s?.[k]?.[which]);
const short=(x,max=1000)=>typeof x==='string'?x.slice(0,max):x;
const columns={
 strictRate:{key:'strictRate',label:'Strict success',direction:'desc',format:'percent'},
 correctTasksPerMinute:{key:'correctTasksPerMinute',label:'Correct tasks/min',direction:'desc',format:'number'},
 measured:{key:'measured',label:'Measured',direction:'desc',format:'integer'},
 generationRate:{key:'generationRate',label:'Generation tok/s',direction:'desc',format:'number'},
 promptRate:{key:'promptRate',label:'Prompt tok/s',direction:'desc',format:'number'},
 ttftMs:{key:'ttftMs',label:'First response ms',direction:'asc',format:'number'},
 latencySeconds:{key:'latencySeconds',label:'Median latency s',direction:'asc',format:'number'},
 peakRamBytes:{key:'peakRamBytes',label:'Peak RAM GiB',direction:'asc',format:'gib'},
 peakVramBytes:{key:'peakVramBytes',label:'Peak VRAM GiB',direction:'asc',format:'gib'},
 toolSuccessRate:{key:'toolSuccessRate',label:'Tool success',direction:'desc',format:'percent'},
 heldOut:{key:'heldOut',label:'Held-out score',direction:'desc',format:'number'},
 baseline:{key:'baseline',label:'Baseline held-out',direction:'desc',format:'number'},
 temperature:{key:'temperature',label:'Temperature °C',direction:'asc',format:'number'},
};
const sharedKeys=['generationRate','promptRate','ttftMs','peakRamBytes','peakVramBytes'];
const badStatus=new Set(['disabled','unsupported','infrastructure_failure','infrastructure_error','cancelled']);
function hardwareKey(h){
 if(!h||typeof h!=='object')return null;
 const cpu=typeof h.cpu==='string'?h.cpu:h.cpu?.model;
 const mem=num(h.memory?.totalBytes??h.memoryBytes);
 if(!cpu||!mem||!h.platform||!h.architecture)return null;
 return {label:h.label??h.name??null,platform:h.platform,architecture:h.architecture,cpu,cores:h.cpu?.logicalCores??null,ram:mem,unified:h.memory?.unified??null,gpus:(Array.isArray(h.gpus)?h.gpus:[]).map(g=>({name:g.name??null,vendor:g.vendor??null,bytes:g.totalBytes??null,driver:g.driverVersion??null}))};
}
function compactConfig(c){
 if(!c||typeof c!=='object')return '';
 return [['ctx',c.contextTokens??c.context],['layers',c.gpuLayers],['threads',c.threads],['batch',c.batchSize],['ubatch',c.microbatchSize],['K',c.cacheTypeK],['V',c.cacheTypeV],['FA',c.flashAttention],['reps',c.repetitions]].filter(([,v])=>v!==null&&v!==undefined).map(([k,v])=>k+' '+String(v)).join(' · ');
}
function detailTrial(r){
 const x=r.payload?.trial??r;
 return {recordId:r.id??null,caseId:text(x.id??x.caseId),category:text(x.category,'Unspecified'),seed:num(x.seed),status:text(x.status)+(x.warmup?' (warmup)':''),strictSuccess:typeof x.strictSuccess==='boolean'?x.strictSuccess:typeof x.correct==='boolean'?x.correct:null,elapsedSeconds:num(x.elapsedSeconds??(Number.isFinite(x.elapsedMs)?x.elapsedMs/1000:null)),toolCalls:num(x.stats?.toolCalls),tokens:num(x.stats?.completionTokens??x.usage?.outputTokens),generationRate:num(x.metrics?.generationTokensPerSecond),promptRate:num(x.metrics?.promptTokensPerSecond),ttftMs:num(x.metrics?.ttftMs),detail:short(x.error?.message??x.error??null,300)};
}
function exactTrialKey(t){return {id:t.id,version:t.version,seed:t.seed,fixtureHash:t.fixtureHash,budget:t.budget,mode:t.mode,category:t.category,framework:t.framework??null,frameworkVersion:t.frameworkVersion??null};}
function agentMetrics(p,trs){
 const s=p.summary??{}, measured=trs.filter(t=>!badStatus.has(t.status)&&typeof t.strictSuccess==='boolean'&&Number.isFinite(t.elapsedSeconds));
 const count=measured.length,strict=measured.filter(t=>t.strictSuccess).length,secs=measured.reduce((sum,t)=>sum+t.elapsedSeconds,0);
 const metrics={strictRate:count?strict/count:num(s.strictSuccessRate??s.strictRate),strictSuccesses:count?strict:num(s.strictSuccesses),measured:count||num(s.measured??s.trials),correctTasksPerMinute:secs>0?60*strict/secs:num(s.correctTasksPerMinute),latencySeconds:stat(s,'latencySeconds'),toolSuccessRate:num(s.toolCallSuccessRate),generationRate:stat(s,'generationTokensPerSecond'),promptRate:stat(s,'promptTokensPerSecond'),ttftMs:stat(s,'ttftMs'),peakRamBytes:stat(s,'peakRamBytes','max'),peakVramBytes:stat(s,'peakVramBytes','max')};
 const categories={};
 for(const t of trs){const k=text(t.category,'Unspecified');categories[k]??={attempted:0,measured:0,strict:0};const c=categories[k];c.attempted++;if(!badStatus.has(t.status)&&typeof t.strictSuccess==='boolean'&&Number.isFinite(t.elapsedSeconds)){c.measured++;c.strict+=Number(t.strictSuccess)}}
 for(const [k,c] of Object.entries(categories))metrics['category:'+k]=c.measured?c.strict/c.measured:null;
 return {metrics,categories};
}
function rankOrder(kind,a,b){
 const compare=(key,direction='desc')=>{const aa=a.metrics[key],bb=b.metrics[key];if(!Number.isFinite(aa)&&!Number.isFinite(bb))return 0;if(!Number.isFinite(aa))return 1;if(!Number.isFinite(bb))return -1;return direction==='asc'?aa-bb:bb-aa};
 if(kind==='agent'||kind==='endpoint-quality')return compare('strictRate')||compare('correctTasksPerMinute')||compare('latencySeconds','asc')||a.model.localeCompare(b.model)||a.id.localeCompare(b.id);
 return compare('generationRate')||compare('promptRate')||compare('ttftMs','asc')||a.model.localeCompare(b.model)||a.id.localeCompare(b.id);
}
function inferRuntime(p,runtime){return p.runtimeKind??p.profileConfig?.runtimeKind??p.backend??p.probe?.kind??runtime??null;}
function runtimeVersion(p,id){
 return p.runtimeVersion??p.hardware?.runtimes?.[id]?.version??p.probe?.version??p.mlxLmVersion??null;
}
const compactSweep=r=>({config:compactConfig(r.config),score:num(r.score),completed:num(r.result?.summary?.completed),strictRate:num(r.result?.summary?.strictSuccess?.rate),generationRate:stat(r.result?.summary,'generationTokensPerSecond'),status:r.result?.loadFailure?'load failed':r.result?.cleanupFailure?'cleanup failed':'measured'});
function rowBase(r,p,runId=p.runId??r.id){
 const config=p.profileConfig?.launchConfig??p.loadInfo?.config??p.config??p.settings;
 return {id:r.id,runId,model:text(p.model??p.requestedModel??p.servedModel,'Unrecorded model'),artifactId:short(p.artifactId??null,120),hardwareKey:hardwareKey(p.hardware)?stableHash(hardwareKey(p.hardware)):null,hardware:hardwareLabel(p.hardware),runtime:text(inferRuntime(p)),protocol:'',config:[compactConfig(config),p.profileConfig?.optimization?'n-gram '+(p.profileConfig.optimization.staticSha256?'static':'dynamic'):''].filter(Boolean).join(' · '),at:r.at??null,status:'Observed',rank:null,metrics:{},categories:{},details:[],detailsOmitted:0};
}
export function guardedLifecycleIndex(records){
 const out=new Map();
 for(const r of records)if(r.kind==='plan'&&r.payload?.kind==='scheduled-result'&&r.payload.scheduleRunId){
  out.set(r.payload.scheduleRunId,r.payload);
 }
 return out;
}
export function guardedLifecycleOK(p,index){
 if(!p?.scheduled||!Number.isFinite(p.profileConfig?.maxMemoryBytes))return true; // older/non-guarded observations retain original protocol
 const life=index.get(p.scheduleRunId);
 return Boolean(life?.completed===true&&life.memorySafety?.breach===null&&life.memorySafety?.cleanup?.confirmed===true);
}
function engineConfig(p){
 const q=p.profileConfig, o=q?.optimization;
 return q?.engineProfile||o?{engine:q.engineProfile??null,optimization:o?{mode:o.mode,kind:o.staticSha256?'static':'cold-dynamic',staticSha256:o.staticSha256??null,maxBytes:o.maxBytes}:null}:null;
}
const maxDetails=200;
function setDetails(row,list){row.details=list.slice(0,maxDetails);row.detailsOmitted=Math.max(0,list.length-maxDetails)}
/** Records may be loaded from a paged local store. inputLimit is a declared source cap, displayLimit controls rows returned. */
export function buildBenchmarkMatrix(records,{allowDemo=false,inputLimit=10000,displayLimit=2000,inputTotal=null}={}){
 if(!Array.isArray(records)||!Number.isInteger(displayLimit)||displayLimit<1||displayLimit>10000)throw Error('Invalid matrix options');
 const eligible=records.filter(r=>r?.payload&&typeof r.payload==='object'&&(allowDemo||r.payload.source!=='synthetic-demo'));
 const lifecycles=guardedLifecycleIndex(eligible),trials=new Map(),runs=new Set();
 for(const r of eligible){
  const p=r.payload;
  if((r.kind==='agent'||r.kind==='performance')&&p.runId&&p.kind==='trial'){const k=r.kind+':'+p.runId;if(!trials.has(k))trials.set(k,[]);trials.get(k).push(r)}
  else if(r.kind==='agent'||r.kind==='performance')runs.add(r.kind+':'+(p.runId??r.id));
 }
 const groups=new Map();
 function add(row,{kind,identity,rankable,protocol,reason='',hardware=row.hardware,runtime=row.runtime}){
  row.protocol=protocol;
  const key=stableHash({kind,identity,rankable});
  let g=groups.get(key);
  if(!g){g={key,kind,title:kind==='agent'?'Agent quality & throughput':kind==='inference'?'Native inference throughput':kind==='endpoint-quality'?'Endpoint quality & speed':kind==='tuning'?'Tuning observations':kind==='automation'?'Scheduled cycle observations':kind==='orphan'?'Unlinked trial observations':'Unmatched measurements',hardware,runtime,protocol,rankable,reason:reason||null,columns:[],rows:[]};groups.set(key,g)}
  g.rows.push(row);
 }
 for(const r of eligible){
  const p=r.payload;
  if(p.kind==='trial')continue;
  if(r.kind==='agent'){
   const row=rowBase(r,p), linked=trials.get('agent:'+row.runId)??[], source=linked.length?linked.map(t=>t.payload.trial).filter(Boolean):Array.isArray(p.results)?p.results:[];
   const {metrics,categories}=agentMetrics(p,source);row.metrics=metrics;row.categories=categories;row.framework=text(p.framework,'reference');row.config=[row.config,source[0]?.budget?.context?'ctx '+source[0].budget.context:'',row.framework].filter(Boolean).join(' · ');
   const runtime=inferRuntime(p), version=runtimeVersion(p,runtime);
   row.runtime=text(runtime,allowDemo?'Fictional runtime':'Endpoint runtime unrecorded');
   const hw=hardwareKey(p.hardware), summary=p.summary??{}, expected=num(summary.attempted??p.requestedCases);
   const exact=source.length>0&&source.length===expected&&source.every(t=>!badStatus.has(t.status)&&typeof t.strictSuccess==='boolean'&&Number.isFinite(t.elapsedSeconds)&&t.id&&t.version&&Number.isInteger(t.seed)&&t.fixtureHash&&t.budget);
   const signatures=source.map(exactTrialKey).map(t=>stableHash(t)).sort();
   const complete=exact&&new Set(signatures).size===signatures.length;
   const safeRun=guardedLifecycleOK(p,lifecycles);
   const rankable=Boolean(safeRun&&complete&&hw&&(allowDemo||runtime&&version)&&metrics.strictRate!==null&&metrics.correctTasksPerMinute!==null);
   const reason=!safeRun?'Guarded run has no verified successful cleanup; unranked':!complete?'Incomplete/unmatched trial evidence; no overall rank':!hw?'Hardware identity unavailable':!allowDemo&&(!runtime||!version)?'Runtime/version unrecorded; no overall rank':'';
   row.status=rankable?'Measured matched set':reason||'Observed, unmatched';
   setDetails(row,linked.length?linked.map(detailTrial):source.map(detailTrial));
   const protocol=text(p.level,'Agent suite')+' · '+row.framework+(p.frameworkVersion?' '+p.frameworkVersion:'')+(source[0]?.budget?.context?' · ctx '+source[0].budget.context:'')+' · '+(expected??source.length)+' cases'+(p.profileConfig?.engineProfile?' · '+(p.profileConfig.optimization?'n-gram '+(p.profileConfig.optimization.staticSha256?'static':'dynamic'):'standard decoding'):'');
   add(row,{kind:'agent',identity:rankable?{hw,runtime,version,framework:row.framework,frameworkVersion:p.frameworkVersion??null,level:p.level??null,signatures,launch:p.profileConfig?.launchConfig??null,engine:engineConfig(p)}:{hw,runtime,protocol,reason},rankable,protocol,reason});
  }else if(r.kind==='performance'){
   const v=inferenceView(r),row=rowBase(r,p), s=p.summary??{},linked=trials.get('performance:'+row.runId)??[];
   const native=p.kind==='native-bench'||p.kind==='llama-bench'||Array.isArray(p.tests);
   const mlx=p.kind==='native-mlx'||p.kind==='mlx-native'||p.runtimeKind==='mlx-native';
   const kind=native||mlx?'inference':'endpoint-quality';
   row.runtime=text(v?.runtime??inferRuntime(p));row.config=[v?.config||row.config,p.profileConfig?.optimization&&!(v?.config||row.config).includes('n-gram')?'n-gram '+(p.profileConfig.optimization.staticSha256?'static':'dynamic'):''].filter(Boolean).join(' · ');row.metrics={generationRate:num(v?.generationRate),promptRate:num(v?.promptRate),ttftMs:num(v?.ttft),strictRate:num(s.strictSuccess?.rate??s.strictSuccessRate),strictSuccesses:num(s.strictCorrect??s.strictSuccesses),measured:num(s.validatedCases??s.matchedTokenLengths??s.completed??p.settings?.repetitions),correctTasksPerMinute:num(s.correctTasksPerMinute),peakRamBytes:stat(s,'peakRamBytes','max')??(Number.isFinite(s.reportedPeakMemoryGB?.max)?s.reportedPeakMemoryGB.max*1e9:null),peakVramBytes:stat(s,'peakVramBytes','max')};
   const hw=hardwareKey(p.hardware), rt=inferRuntime(p,row.runtime),version=runtimeVersion(p,rt)??(native?p.tests?.find(t=>t.buildCommit)?.buildCommit:null);
   const allTrials=linked.length?linked.map(x=>x.payload.trial).filter(Boolean):Array.isArray(p.trials)?p.trials:[];
   const ts=allTrials.filter(t=>t.warmup!==true);
   const settings=p.settings??{}, dims=settings.promptTokens&&settings.generationTokens;
   const exactNative=Boolean((native||mlx)&&dims&&row.metrics.generationRate!==null&&row.metrics.promptRate!==null&&(native?(p.tests??[]).some(t=>t.test==='pp'+settings.promptTokens)&&(p.tests??[]).some(t=>t.test==='tg'+settings.generationTokens):p.summary?.matchedTokenLengths>0));
   const endpointMatched=Boolean(!native&&!mlx&&ts.length&&ts.length===s.trials&&ts.every(t=>t.caseId&&Number.isInteger(t.seed)&&!badStatus.has(t.status)&&typeof t.correct==='boolean'&&Number.isFinite(t.elapsedMs))&&row.metrics.strictRate!==null&&row.metrics.correctTasksPerMinute!==null&&p.benchmarkVersion&&(p.profileConfig?.launchConfig?.contextTokens??p.config?.contextTokens??p.loadInfo?.config?.contextTokens));
   // Inference-only automated endpoints may rank throughput solely when the workflow verified exact generated lengths.
   const autoInference=Boolean(!native&&!mlx&&p.benchmarkVersion==='automation-inference-v1'&&p.comparable===true&&p.matchedGenerationLength&&ts.length===s.trials&&ts.every(t=>t.caseId&&Number.isInteger(t.seed)&&t.status==='ok'&&t.usage?.outputTokens===p.matchedGenerationLength)&&row.metrics.generationRate!==null);
   const comparable=exactNative||endpointMatched||autoInference;
   const finalKind=autoInference?'inference':kind;
   if(p.benchmarkVersion==='automation-inference-v1'){row.metrics.measured=num(s.completed);row.metrics.strictRate=null;row.metrics.strictSuccesses=null;row.metrics.correctTasksPerMinute=null;}
   const safeRun=guardedLifecycleOK(p,lifecycles);
   const rankable=Boolean(safeRun&&comparable&&hw&&(version||allowDemo));
   const reason=!safeRun?'Guarded run has no verified successful cleanup; unranked':!comparable?'Different or incomplete measurement protocol; no overall rank':!hw?'Hardware identity unavailable':!version&&!allowDemo?'Runtime version unavailable; no overall rank':'';
   row.status=rankable?'Measured matched set':reason;
   let details=linked.length?linked.map(detailTrial):allTrials.map(detailTrial);
   if(native)details=(p.tests??[]).map(t=>({recordId:r.id,caseId:text(t.test),status:'native observed',generationRate:t.test?.startsWith('tg')?num(t.rateTokensPerSecond):null,promptRate:t.test?.startsWith('pp')?num(t.rateTokensPerSecond):null,samples:(t.samplesTokensPerSecond??[]).slice(0,30)}));
   setDetails(row,details);
   const protocol=(v?.protocol??text(p.benchmarkVersion,'Endpoint observation'))+(p.profileConfig?.engineProfile?' · '+(p.profileConfig.optimization?'n-gram '+(p.profileConfig.optimization.staticSha256?'static':'dynamic'):'standard decoding'):'');
   add(row,{kind:finalKind,identity:rankable?{hw,rt,version,protocol,settings,config:p.profileConfig?.launchConfig??p.loadInfo?.config??p.config??null,caseSeeds:ts.map(t=>({caseId:t.caseId,seed:t.seed})).filter(t=>t.caseId).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),matchedGenerationLength:p.matchedGenerationLength??null,engine:engineConfig(p)}:{hw,rt,protocol,reason},rankable,protocol,reason});
  }else if(r.kind==='tuning'){
   const v=tuningView(r),row=rowBase(r,p);row.model=v?.model??row.model;row.config=v?.config||row.config;row.runtime=v?.runtime??row.runtime;row.metrics={heldOut:num(v?.heldOut),baseline:num(v?.baseline),generationRate:stat(p.validation?.summary,'generationTokensPerSecond'),promptRate:stat(p.validation?.summary,'promptTokensPerSecond'),ttftMs:stat(p.validation?.summary,'ttftMs'),strictRate:num(p.validation?.summary?.strictSuccess?.rate),correctTasksPerMinute:num(p.validation?.summary?.correctTasksPerMinute),measured:num(p.validation?.summary?.validatedCases)};
   row.status=v?.validated?(v.improved?'Held-out improved':'Held-out not improved'):'Not validated';
   setDetails(row,(p.stages??[]).flatMap(s=>(s.reports??[]).map(t=>({stage:s.stage,...compactSweep(t)}))));
   add(row,{kind:'tuning',identity:{hw:hardwareKey(p.hardware),runtime:row.runtime,objective:p.objective??null},rankable:false,protocol:text(p.objective,'Tuning objective')+' · held-out validation',reason:'Candidate objective/launch comparisons, not a universal model ranking'});
  }else if(r.kind==='plan'&&p.kind==='automation-cycle'){
   const list=Array.isArray(p.results)?p.results:[];
   for(let i=0;i<list.length;i++){
    const c=list[i],row=rowBase(r,{model:c.model??c.id,hardware:p.hardware,runtimeKind:p.runtime,settings:p.settings});row.id=r.id+':'+i;row.modelCardArtifactId=typeof c.sha256==='string'&&/^[a-f0-9]{64}$/.test(c.sha256)?'sha256:'+c.sha256:null;row.status=text(c.status,'Unknown cycle status');row.metrics={strictRate:num(c.strictSuccessRate),correctTasksPerMinute:num(c.correctTasksPerMinute),generationRate:num(c.generationTokensPerSecond),measured:num(c.measured)};
    setDetails(row,[{recordId:r.id,status:row.status,reason:short(c.reason??null,300),archiveIds:Array.isArray(c.archiveIds)?c.archiveIds.slice(0,40):[]}]);
    add(row,{kind:'automation',identity:{runtime:p.runtime??null,benchmarkMode:p.benchmarkMode??null},rankable:false,protocol:'Scheduled '+text(p.benchmarkMode,'benchmark')+' cycle summary',reason:'Cycle summaries may reference already displayed archived runs; not counted twice or independently ranked'});
   }
  }
 }
 // Even interrupted runs without their run envelope remain inspectable, not ranked.
 for(const [key,linked] of trials){
  if(runs.has(key))continue;
  const r=linked[0],p=r.payload,row=rowBase(r,p);row.status='Incomplete; no run summary';row.metrics={measured:null};setDetails(row,linked.map(detailTrial));
  add(row,{kind:'orphan',identity:{key:key.split(':')[0]},rankable:false,protocol:'Unlinked trial records',reason:'Run summary missing; individual trials retained'});
 }
 const order={'agent':0,'endpoint-quality':1,'inference':2,'tuning':3,'automation':4,'orphan':5};
 const ordered=[...groups.values()].sort((a,b)=>Number(b.rankable)-Number(a.rankable)||(order[a.kind]??9)-(order[b.kind]??9)||b.rows.length-a.rows.length||a.key.localeCompare(b.key));
 let n=0,total=0;
 for(const g of ordered){
  total+=g.rows.length;
  if(g.rankable){g.rows.sort((a,b)=>rankOrder(g.kind,a,b));g.rows.forEach((r,i)=>r.rank=i+1)}
  else g.rows.sort((a,b)=>String(b.at??'').localeCompare(String(a.at??''))||a.model.localeCompare(b.model));
  const keys=g.kind==='agent'||g.kind==='endpoint-quality'?['strictRate','correctTasksPerMinute','measured','toolSuccessRate','latencySeconds',...sharedKeys]:g.kind==='tuning'?['heldOut','baseline','strictRate','correctTasksPerMinute','measured',...sharedKeys]:g.kind==='automation'?['strictRate','correctTasksPerMinute','measured','generationRate']:['generationRate','promptRate','ttftMs','peakRamBytes','peakVramBytes','measured'];
  const categoryKeys=[...new Set(g.rows.flatMap(r=>Object.keys(r.metrics).filter(k=>k.startsWith('category:'))))].sort().slice(0,40);
  g.columns=[...keys.map(k=>columns[k]),...categoryKeys.map(k=>({key:k,label:k.slice(9).replaceAll('_',' '),direction:'desc',format:'percent'}))].filter(Boolean);
  const original=g.rows.length;g.rows=g.rows.slice(0,Math.max(0,displayLimit-n));n+=g.rows.length;g.omittedRows=original-g.rows.length;g.totalRows=original;
 }
 const visible=ordered.filter(g=>g.rows.length);
 const overview=buildOverview(visible,{allowDemo});
 return {schema:1,demo:allowDemo,groups:visible,overview,summary:{inputRecords:eligible.length,runRows:total,displayedRows:n,omittedRows:total-n,inputLimit,displayLimit,inputTotal:Number.isInteger(inputTotal)?inputTotal:null},warning:allowDemo?'Fictional examples, not measured results.':'Rankings are conditional on matched hardware, runtime, case set and configuration. Missing values are not zero; unmatched observations remain visible.'};
}

/** Cross-suite table joins only immutable artifact identities on the same hardware.
 * Unknown identities stay distinct observations. For repeated runs, show newest
 * within each exact protocol, with an explicit run count and retained drilldown.
 */
export function buildOverview(groups,{allowDemo=false}={}){
 const profiles=new Map(),protocols=[];
 for(const g of groups){
  const primary=g.kind==='agent'||g.kind==='endpoint-quality'?['strictRate','correctTasksPerMinute','measured']:g.kind==='tuning'?['heldOut','baseline']:g.kind==='automation'?['strictRate','correctTasksPerMinute','generationRate']:['generationRate','promptRate','ttftMs'];
  const metrics=g.columns.filter(c=>primary.includes(c.key)&&g.rows.some(r=>Number.isFinite(r.metrics?.[c.key])));
  if(metrics.length)protocols.push({key:g.key,kind:g.kind,label:g.protocol,rankable:g.rankable,columns:metrics,hardware:g.hardware,runtime:g.runtime});
  for(const r of g.rows){
   const exact=typeof r.artifactId==='string'&&/^sha256:[a-f0-9]{64}$/i.test(r.artifactId)&&r.hardwareKey;
   const joined=Boolean(exact||allowDemo&&r.hardwareKey);
   const key=exact?stableHash({artifact:r.artifactId.toLowerCase(),hw:r.hardwareKey}):joined?stableHash({demoModel:r.model,hw:r.hardwareKey}):stableHash({observation:r.id,group:g.key});
   let item=profiles.get(key);
   if(!item){item={key,model:r.model,artifactId:r.artifactId,hardware:r.hardware,hardwareKey:r.hardwareKey,joined,identity:exact?'Verified artifact identity':joined?'Fictional demo identity':'Unverified identity; kept separate',observations:0,protocols:{}};profiles.set(key,item)}
   item.observations++;
   let cell=item.protocols[g.key];
   if(!cell||String(r.at??'').localeCompare(String(cell.at??''))>0){
    item.protocols[g.key]={at:r.at,id:r.id,rank:r.rank,metrics:r.metrics,config:r.config,runCount:(cell?.runCount??0)+1};
   }else cell.runCount++;
  }
 }
 const prime=protocols.find(p=>p.rankable&&(p.kind==='agent'||p.kind==='endpoint-quality'))??protocols.find(p=>p.rankable);
 const rows=[...profiles.values()].sort((a,b)=>{
  if(prime){
   const aa=a.protocols[prime.key]?.rank,bb=b.protocols[prime.key]?.rank;
   if(Number.isFinite(aa)&&Number.isFinite(bb)&&aa!==bb)return aa-bb;
   if(Number.isFinite(aa)!==Number.isFinite(bb))return Number.isFinite(aa)?-1:1;
  }
  return a.model.localeCompare(b.model)||a.key.localeCompare(b.key);
 });
 return {protocols,rows,defaultProtocol:prime?.key??null,warning:'Across suite columns are side by side, not combined. Rows join only the same immutable model artifact and hardware; latest result per protocol is displayed with repeat count. Unverified identities are never merged.'};
}
