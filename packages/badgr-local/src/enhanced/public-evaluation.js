/** Bounded, explicitly unmatched public benchmark hints from HF structured metadata.
 * See https://huggingface.co/docs/hub/model-cards#evaluation-results
 * No card prose, URL, arbitrary fields, verification token or numeric claims inferred. */
const REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
const REV=/^[a-f0-9]{40,64}$/i;
const safeRepo=x=>typeof x==='string'&&REPO.test(x)&&!x.includes('..');
const known=new Map(Object.entries({
 'mmlu':'mmlu','cais/mmlu':'mmlu','mmlu-pro':'mmlu-pro','tiger-lab/mmlu-pro':'mmlu-pro',
 'gpqa':'gpqa','idavidrein/gpqa':'gpqa','gsm8k':'gsm8k','openai/gsm8k':'gsm8k',
 'humaneval':'humaneval','openai/openai_humaneval':'humaneval','mbpp':'mbpp','google-research-datasets/mbpp':'mbpp',
 'ifeval':'ifeval','google/ifeval':'ifeval','bfcl':'bfcl','gorilla-llm/berkeley-function-calling-leaderboard':'bfcl',
 'swe-bench/swe-bench_verified':'swe-bench-verified','tau-bench':'tau-bench','cais/hle':'hle','math':'math','hendrycks/competition_math':'math',
 'ai2_arc':'arc','allenai/ai2_arc':'arc','hellaswag':'hellaswag','rowan/hellaswag':'hellaswag','winogrande':'winogrande','allenai/winogrande':'winogrande'}));
const benchmark=x=>typeof x==='string'?known.get(x.toLowerCase()):undefined;
const knownMetrics=new Set(['accuracy','acc','acc_norm','pass@1','pass@5','pass@10','pass_at_1','exact_match','strict_accuracy','strict_acc','instruction_level_strict_accuracy','prompt_level_strict_accuracy','success_rate','score','reported-score']);
const metric=x=>typeof x==='string'&&knownMetrics.has(x.toLowerCase())?x.toLowerCase():undefined;
const config=x=>typeof x==='string'&&/^(?:default|test|validation|train|all|main|diamond|gpqa_diamond|arc_challenge|arc_easy|challenge|easy|strict|loose|tools|no-tools|chain-of-thought|0-shot|zero-shot|5-shot|few-shot|aggregate)$/i.test(x)?x.toLowerCase():undefined;
const score=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=100?x:undefined;
const CAP=4;
export function singlePublicBase(value){const v=Array.isArray(value)&&value.length===1?value[0]:value;return safeRepo(v)?v:undefined;}
export function sanitizePublicEvaluations(rows,{repo,revision,baseModel}={}){
 if(!safeRepo(repo)||!Array.isArray(rows))return [];
 const out=[],used=new Set();
 for(const x of rows.slice(0,48)){
  if(!x||!safeRepo(x.repo)||!REV.test(x.revision??'')||!['repository','declared-base'].includes(x.subject)||!['hf-model-index','hf-eval-results'].includes(x.source))continue;
  if(x.subject==='repository'&&(x.repo!==repo||!REV.test(revision??'')||x.revision.toLowerCase()!==revision.toLowerCase())||x.subject==='declared-base'&&(!safeRepo(baseModel)||x.repo!==baseModel||x.repo===repo))continue;
  if(![...known.values()].includes(x.benchmark)||!metric(x.metric)||score(x.value)===undefined)continue;
  const row={repo:x.repo,revision:x.revision.toLowerCase(),subject:x.subject,source:x.source,benchmark:x.benchmark,metric:metric(x.metric),value:x.value,scale:'as-reported-unknown',config:config(x.config)??null,split:config(x.split)??null,datasetRevision:REV.test(x.datasetRevision??'')?x.datasetRevision.toLowerCase():null,matchedLocal:false};
  // Prefer breadth rather than repeated numbers from multiple reports.
  const key=[row.subject,row.benchmark,row.metric,row.config,row.split].join('|');if(used.has(key))continue;used.add(key);out.push(row);if(out.length>=CAP)break;
 }
 return out;
}
export function publicEvaluationHints(info,{repo,subject='repository'}={}){
 if(!info||info.gated||info.private||!safeRepo(repo)||!REV.test(info.sha??''))return [];
 if((info.id??info.modelId)!==repo)return []; // require returned repository identity
 const common={repo,revision:info.sha,subject}; const rows=[];
 const entries=Array.isArray(info['model-index'])&&info['model-index'].length?info['model-index']:Array.isArray(info.cardData?.['model-index'])?info.cardData['model-index']:[];
 for(const entry of entries.slice(0,4))for(const result of (Array.isArray(entry?.results)?entry.results:[]).slice(0,40)){
  const bench=benchmark(result?.dataset?.type);if(!bench||result?.task?.type!=='text-generation')continue;
  for(const m of (Array.isArray(result.metrics)?result.metrics:[]).slice(0,6)){
   if(!metric(m?.type)||score(m?.value)===undefined)continue;
   rows.push({...common,source:'hf-model-index',benchmark:bench,metric:m.type,value:m.value,config:result.dataset.config,split:result.dataset.split,datasetRevision:result.dataset.revision});
   if(rows.length>=CAP)break;
  }
  if(rows.length>=CAP)break;
 }
 // The API can include already parsed structured eval-results. Do not fetch URLs
 // cited by the submitter; verification claims are deliberately not forwarded.
 for(const result of (Array.isArray(info.evalResults)?info.evalResults:[]).slice(0,40)){
  if(rows.length>=CAP)break;
  const bench=benchmark(result?.datasetId);if(!bench||score(result.value)===undefined)continue;
  // The documented EvalResultEntry has a benchmark task ID, not a metric type.
  // Never call its score accuracy unless that metric is explicitly available.
  rows.push({...common,source:'hf-eval-results',benchmark:bench,metric:'reported-score',value:result.value,config:result.taskId,datasetRevision:result.datasetRevision});
 }
 return sanitizePublicEvaluations(rows,{repo:subject==='repository'?repo:'base-model-placeholder/model',revision:info.sha,baseModel:subject==='declared-base'?repo:null});
}

/** Explicit model-centric expansion, exactly the pinned candidate revision.
 * Fixed origin, no credentials, no external source links, no retry or weight reads. */
export async function fetchPinnedPublicEvaluations(repo,revision,{signal,fetchImpl=fetch}={}){
 if(!safeRepo(repo)||!REV.test(revision??'')||signal?.aborted)return [];
 const target=new URL('https://huggingface.co/api/models/'+repo.split('/').map(encodeURIComponent).join('/')+'/revision/'+revision);
 for(const field of ['sha','private','gated','evalResults'])target.searchParams.append('expand[]',field);
 let reader;
 try{
  const deadline=AbortSignal.timeout(2500),cancel=signal?AbortSignal.any([signal,deadline]):deadline;
  const response=await fetchImpl(target.href,{headers:{accept:'application/json'},redirect:'error',signal:cancel});
  if(!response.ok||cancel.aborted||response.url&&(new URL(response.url).origin!==target.origin||new URL(response.url).pathname!==target.pathname)||Number(response.headers?.get('content-length'))>262144){await response.body?.cancel().catch(()=>{});return [];}
  reader=response.body?.getReader();if(!reader)return [];const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)return [];chunks.push(Buffer.from(value));}
  if(cancel.aborted)return [];const info=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(info.sha!==revision||info.private!==false||info.gated!==false)return [];
  return publicEvaluationHints(info,{repo});
 }catch{return [];}finally{await reader?.cancel().catch(()=>{});}
}
