/** Reproducible actual trials. Unsupported metrics are null, not zero or estimates. */
import { performance } from 'node:perf_hooks';
import { BackendError, createBackend } from './runtime.js';
import { sampleOwnedRuntime } from './process-metrics.js';
const finite = x=>typeof x==='number'&&Number.isFinite(x);
const valid = xs=>xs.filter(finite);
export function percentile(xs,p){
  const v=valid(xs).sort((a,b)=>a-b);if(!v.length)return null;
  if(!finite(p)||p<0||p>1)throw new RangeError('percentile p must be in [0,1]');
  const i=(v.length-1)*p,j=Math.floor(i),f=i-j;
  return v[j]+(v[Math.ceil(i)]-v[j])*f;
}
export function describe(xs){
  const v=valid(xs);if(!v.length)return {n:0,mean:null,median:null,sd:null,p50:null,p90:null,p95:null,min:null,max:null};
  const mean=v.reduce((a,b)=>a+b,0)/v.length;
  return {n:v.length,mean,median:percentile(v,.5),sd:v.length>1?Math.sqrt(v.reduce((s,x)=>s+(x-mean)**2,0)/(v.length-1)):null,p50:percentile(v,.5),p90:percentile(v,.9),p95:percentile(v,.95),min:Math.min(...v),max:Math.max(...v)};
}
export function wilson(success,n,z=1.95996398454){
  if(!Number.isInteger(n)||n<0||!Number.isInteger(success)||success<0||success>n||!finite(z)||z<=0)throw new RangeError('Invalid success count or z.');
  if(n===0)return {rate:null,low:null,high:null};
  const p=success/n,div=1+z*z/n,center=(p+z*z/(2*n))/div,margin=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/div;
  return {rate:p,low:Math.max(0,center-margin),high:Math.min(1,center+margin)};
}
/** Exact two-sided McNemar conditional binomial test; paired outcomes only. */
export function mcnemar(a,b){
  if(a.length!==b.length||a.some(x=>typeof x!=='boolean')||b.some(x=>typeof x!=='boolean'))throw new RangeError('Need matched boolean arrays.');
  let onlyA=0,onlyB=0;
  for(let i=0;i<a.length;i++){if(a[i]&&!b[i])onlyA++;if(b[i]&&!a[i])onlyB++;}
  const n=onlyA+onlyB,k=Math.min(onlyA,onlyB);
  if(!n)return {nDiscordant:0,onlyA,onlyB,p:1};
  // Sum using log-PMF recurrence to avoid underflow for moderately large n.
  let logp=-n*Math.LN2,logSum=logp;
  for(let i=1;i<=k;i++){logp+=Math.log(n-i+1)-Math.log(i);const m=Math.max(logSum,logp);logSum=m+Math.log(Math.exp(logSum-m)+Math.exp(logp-m));}
  return {nDiscordant:n,onlyA,onlyB,p:Math.min(1,2*Math.exp(logSum))};
}
export function holm(pValues){
  if(pValues.some(p=>!finite(p)||p<0||p>1))throw new RangeError('Expected p-values in [0,1].');
  const sorted=pValues.map((p,i)=>({p,i})).sort((a,b)=>a.p-b.p);
  const out=Array(pValues.length);let prior=0;
  sorted.forEach(({p,i},k)=>{prior=Math.max(prior, Math.min(1,p*(sorted.length-k)));out[i]=prior;});return out;
}
const seed32=(seed)=>Math.trunc(seed)>>>0;
function random(seed){let s=seed32(seed)||1;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/2**32;};}
export function shuffled(xs,seed){const r=random(seed),a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const DEFAULT_PROMPTS=Object.freeze([
  {id:'short-math',messages:[{role:'user',content:'Compute 17 × 23. Return the integer only.'}],validate:r=>r.text.trim()==='391'},
  {id:'strict-json',messages:[{role:'user',content:'Return only a JSON object with the property count set to the integer 8.'}],validate:r=>{try{const v=JSON.parse(r.text);return v.count===8&&Object.keys(v).length===1;}catch{return false;}}},
  {id:'bilingual',messages:[{role:'user',content:'Quel est le résultat de 144 / 12 ? Réponds seulement avec le nombre.'}],validate:r=>r.text.trim()==='12'}
]);
const HELD_OUT=Object.freeze([
  {id:'heldout-math',messages:[{role:'user',content:'Subtract 23 from 101. Output only the resulting integer.'}],validate:r=>r.text.trim()==='78'},
  {id:'heldout-json',messages:[{role:'user',content:'Return only a JSON object with one property active equal to boolean false.'}],validate:r=>{try{const v=JSON.parse(r.text);return v.active===false&&Object.keys(v).length===1;}catch{return false;}}}
]);
function boundedInt(value,name,min,max){if(!Number.isInteger(value)||value<min||value>max)throw new BackendError('invalid_config',name+' must be in ['+min+', '+max+'].');return value;}
const messageSummary=e=>({code:e?.code??'unknown_error',message:e instanceof BackendError?e.message:'Unexpected runtime infrastructure error.'});
function summarize(trials){
  const success=trials.filter(t=>t.status==='ok'),failedModel=trials.filter(t=>t.status==='model_error');
  const validTrials=trials.filter(t=>t.status==='ok'||t.status==='model_error');
  const scored=validTrials.filter(t=>typeof t.correct==='boolean');
  const correct=scored.filter(t=>t.correct).length;
  const elapsed=scored.reduce((s,t)=>s+t.elapsedMs,0);
  return {
    trials:trials.length,completed:success.length,modelErrors:failedModel.length,infrastructureFailures:trials.length-validTrials.length,
    validatedCases:scored.length,strictCorrect:correct,strictSuccess:wilson(correct,scored.length),
    correctTasksPerMinute:elapsed>0 ? 60000*correct/elapsed : null,
    generationTokensPerSecond:describe(success.map(t=>t.metrics?.generationTokensPerSecond)),
    promptTokensPerSecond:describe(success.map(t=>t.metrics?.promptTokensPerSecond)),
    endToEndOutputTokensPerSecond:describe(success.map(t=>t.metrics?.endToEndOutputTokensPerSecond)),
    ttftMs:describe(success.map(t=>t.metrics?.ttftMs)),
    elapsedMs:describe(validTrials.map(t=>t.elapsedMs)),
    peakRamBytes:describe(success.map(t=>t.memory?.peakRamBytes)),
    peakVramBytes:describe(success.map(t=>t.memory?.peakVramBytes)),
    residency:[...new Set(success.map(t=>t.residency).filter(Boolean))]
  };
}
export {DEFAULT_PROMPTS, HELD_OUT, summarize as summarizeTrials};
/** A platform-specific sampler may be injected; never sample unverified remote process IDs. */
function peakSampler(sample,delay=250) {
  let peakRamBytes=null,peakVramBytes=null,ramSource=null,vramSource=null,task;
  if(!sample)return {stop:async()=>({peakRamBytes,peakVramBytes,ramSource,vramSource})};
  const take=()=>{if(task)return;task=Promise.resolve().then(sample).then(v=>{
    for(const [k,val] of [['ram',v?.ramBytes],['vram',v?.vramBytes]]){
      if(!finite(val)||val<0)continue;
      if(k==='ram'){peakRamBytes=Math.max(peakRamBytes??0,val);ramSource=v?.ramSource??'caller-supplied';}
      else {peakVramBytes=Math.max(peakVramBytes??0,val);vramSource=v?.vramSource??'caller-supplied';}
    }
  }).catch(()=>{}).finally(()=>{task=null;});};
  take();const timer=setInterval(take,delay);timer.unref?.();
  return {async stop(){clearInterval(timer);await task;take();await task;return {peakRamBytes,peakVramBytes,ramSource,vramSource};}};
}
export async function benchmarkBackend(backend,{
  prompts=DEFAULT_PROMPTS,repetitions=3,warmups=1,seed=42,maxTokens=128,timeoutMs=120000,signal,
  config={},load=true,unload=true,sample,onTrial,requestSettings={temperature:0.2,top_p:0.95}
}={}){
  boundedInt(repetitions,'repetitions',1,30);boundedInt(warmups,'warmups',0,10);boundedInt(seed,'seed',0,2147483647);
  boundedInt(maxTokens,'maxTokens',1,131072);boundedInt(timeoutMs,'timeoutMs',100,600000);
  if(!Array.isArray(prompts)||prompts.length===0||prompts.length>1000)throw new BackendError('invalid_config','Expected 1–1000 benchmark prompts.');
  if(new Set(prompts.map(p=>p.id)).size!==prompts.length)throw new BackendError('invalid_config','Prompt IDs must be unique.');
  const trials=[],warmupResults=[],start=performance.now();
  let loadInfo=null,probe=null,loadFailure=null,cleanupFailure=null;
  const run=async (p,rep,warmup)=>{
    if(signal?.aborted)throw new BackendError('cancelled','Benchmark was cancelled.');
    const t=performance.now(),peak=peakSampler(sample??(backend.child?.pid?()=>sampleOwnedRuntime(backend):null));
    let row;
    // Seed derived from case identity and repetition, independent of order/candidate.
    const trialSeed=(seed+rep*100003+[...p.id].reduce((a,c)=>(a*31+c.codePointAt(0))>>>0,0))%2147483647;
    try{
      const result=await backend.generate({...requestSettings,messages:p.messages,tools:p.tools,toolChoice:p.toolChoice,maxTokens,timeoutMs,seed:trialSeed,signal,config:backend.kind==='ollama'?config:undefined});
      let correct=null;
      if(!warmup&&p.validate){try{correct=!!(await p.validate(result));}catch(e){throw new BackendError('validator_error','Benchmark validator raised an exception.');}}
      let stats=null;try{stats=await backend.stats();}catch{}
      row={caseId:p.id,repetition:rep,seed:trialSeed,warmup,status:'ok',correct,usage:result.usage,metrics:result.metrics,residency:stats?.residency??result.residency??'unknown',finishReason:result.finishReason};
    }catch(e){
      // Failure taxonomy: explicit runtime/model/protocol output failures and model timeouts are counted.
      const modelError=['inference_error','protocol_error','timeout','resource_limit'].includes(e?.code)&&!signal?.aborted;
      row={caseId:p.id,repetition:rep,seed:trialSeed,warmup,status:modelError?'model_error':'infrastructure_error',correct:!warmup&&p.validate&&modelError?false:null,error:messageSummary(e)};
    }
    row.elapsedMs=performance.now()-t;row.memory=await peak.stop();
    if(onTrial)await onTrial(row);
    return row;
  };
  try{
    probe=await backend.probe();
    const supported=probe.tunable??[];
    for(const k of Object.keys(config))if(!supported.includes(k))throw new BackendError('unsupported_parameter','Backend cannot tune '+k+'.');
    if(load) loadInfo=await backend.load(backend.model,config,{signal});
    if(backend.kind==='ollama'&&Object.keys(config).length&&loadInfo?.preexisting)throw new BackendError('resource_busy','The existing Ollama process already hosts this model. Tuning could reload it, so no trials were run.');
    for(let i=0;i<warmups;i++)warmupResults.push(await run(prompts[i%prompts.length],i,true));
    for(let rep=0;rep<repetitions;rep++) for(const p of shuffled(prompts,seed+rep))trials.push(await run(p,rep,false));
  }catch(e){loadFailure=messageSummary(e);}
  finally{if(unload)try{await backend.unload();}catch(e){cleanupFailure=messageSummary(e);}}
  return {schemaVersion:1,benchmarkVersion:'runtime-smoke-v1',kind:backend.kind,model:backend.model,config,settings:{...requestSettings,maxTokens,timeoutMs,repetitions,warmups,seed},startedAt:new Date(Date.now()-(performance.now()-start)).toISOString(),elapsedMs:performance.now()-start,loadInfo,loadFailure,cleanupFailure,probe,warmupResults,trials,summary:summarize(trials)};
}

const objectives = Object.freeze({
  'generation-speed':s=>s.generationTokensPerSecond.median,
  'ttft':s=>s.ttftMs.median===null?null:-s.ttftMs.median,
  'correct-tasks-per-minute':s=>s.correctTasksPerMinute,
  'strict-success':s=>s.strictSuccess.rate,
  'min-ram':s=>s.peakRamBytes.max===null?null:-s.peakRamBytes.max,
  'min-vram':s=>s.peakVramBytes.max===null?null:-s.peakVramBytes.max,
});
function candidateList(grid,max){
  const keys=Object.keys(grid??{});let candidates=[{}];
  for(const key of keys){
    const values=grid[key];
    if(!Array.isArray(values)||!values.length)throw new BackendError('invalid_config','Each grid key must contain nonempty values.');
    if(candidates.length*values.length>max)throw new BackendError('resource_limit','Grid exceeds candidate cap; explicitly narrow the requested range.');
    candidates=candidates.flatMap(c=>values.map(v=>({...c,[key]:v})));
  }
  return candidates;
}
function rank(result,objective){
  if(result.loadFailure||result.cleanupFailure||result.summary.infrastructureFailures||!result.summary.completed||result.summary.modelErrors)return null;
  return objectives[objective](result.summary);
}
/** Bounded successive halving, exact matched prompts, fresh adapter for each stage.
 * External endpoints cannot tune process flags; unsupported grids fail before inference.
 */
export async function tuneBackend({
  backendOptions,backendFactory=(config)=>createBackend({...backendOptions,config}),
  grid,objective='generation-speed',maxCandidates=16,repetitions=3,maxStages=4,
  prompts=DEFAULT_PROMPTS,heldOut=HELD_OUT,maxTokens=128,timeoutMs=120000,
  seed=42,signal,onTrial,sampleForBackend, maxRunMs=1800000
}={}){
  if(!objectives[objective])throw new BackendError('unsupported_objective','No measured scorer for '+objective+'.');
  boundedInt(maxCandidates,'maxCandidates',1,32);boundedInt(repetitions,'repetitions',1,10);boundedInt(maxStages,'maxStages',1,6);
  boundedInt(maxRunMs,'maxRunMs',1000,86400000);
  if(!Array.isArray(heldOut)||heldOut.length===0)throw new BackendError('invalid_config','Held-out prompts are required.');
  if(heldOut.some(h=>prompts.some(p=>p.id===h.id)))throw new BackendError('invalid_config','Held-out IDs must not overlap tuning cases.');
  const list=candidateList(grid,maxCandidates),firstBackend=backendFactory(list[0]);
  const probe=await firstBackend.probe();
  for(const k of Object.keys(grid??{}))if(!(probe.tunable??[]).includes(k))throw new BackendError('unsupported_parameter','Unsupported tuning key: '+k);
  if(firstBackend.kind==='ollama'&&!probe.unloadAuthorized)throw new BackendError('invalid_config','Ollama tuning requires allowUnload=true for models loaded by this benchmark only.');
  const boundedSignal=signal?AbortSignal.any([signal,AbortSignal.timeout(maxRunMs)]):AbortSignal.timeout(maxRunMs);
  const stages=[];let candidates=list.map((config,id)=>({config,id})),finalists=[];
  for(let stage=0;stage<maxStages&&candidates.length;stage++){
    const rounds=Math.min(repetitions,Math.max(1,2**stage));
    const reports=[];
    for(const candidate of shuffled(candidates,seed+stage)){
      if(boundedSignal.aborted)break;
      const backend=backendFactory(candidate.config);
      const result=await benchmarkBackend(backend,{config:candidate.config,prompts,repetitions:rounds,warmups:1,maxTokens,timeoutMs,seed,signal:boundedSignal,onTrial,sample:sampleForBackend?.(backend)});
      reports.push({...candidate,result,score:rank(result,objective)});
    }
    reports.sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity)||a.id-b.id);
    stages.push({stage,rounds,reports});
    finalists=reports.filter(r=>r.score!==null);
    if(boundedSignal.aborted||finalists.length<=1||stage===maxStages-1||rounds>=repetitions)break;
    candidates=finalists.slice(0,Math.ceil(finalists.length/2)).map(({id,config})=>({id,config}));
  }
  const best=finalists[0]??null;
  let validation=null,baselineValidation=null;
  const validateConfig=(config)=>{const backend=backendFactory(config);return benchmarkBackend(backend,{config,prompts:heldOut,repetitions,warmups:0,maxTokens,timeoutMs,seed:seed+1234,signal:boundedSignal,onTrial,sample:sampleForBackend?.(backend)});};
  if(best&&!boundedSignal.aborted){
    validation=await validateConfig(best.config);
    if(best.id===0)baselineValidation=validation;
    else if(!boundedSignal.aborted)baselineValidation=await validateConfig(list[0]);
  }
  const v=validation?rank(validation,objective):null,b=baselineValidation?rank(baselineValidation,objective):null;
  return {schemaVersion:1,objective,stages,cancelled:boundedSignal.aborted,recommendation:best?{config:best.config,score:best.score,measured:true,validation:validation?.summary??null,heldOutValidated:!!validation&&!validation.loadFailure&&!validation.cleanupFailure&&validation.summary.infrastructureFailures===0&&validation.summary.modelErrors===0,heldOutStrictSuccess:validation?.summary.strictSuccess??null,heldOutObjectiveScore:v,baselineObjectiveScore:b,heldOutImproved:v!==null&&b!==null?v>b:null}:null,validation,baselineValidation};
}
