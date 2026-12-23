import {childEnvironment} from './child-environment.js';
/**
 * Standardized llama-bench pp512 and tg128, using a local installed binary.
 * No chat prompt length approximation, no synthetic speed result.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { BackendError, inspectExecutable } from './runtime.js';
import { describe } from './tune.js';
const exec=promisify(execFile);
const has=(help,flag)=>new RegExp('(?:^|[\\s,])'+flag+'(?=[\\s,=]|$)','m').test(help);
function bounded(name,x,min,max){if(!Number.isInteger(x)||x<min||x>max)throw new BackendError('invalid_config',name+' out of bounds.');return String(x);}
export function translateBenchRows(rows,{promptTokens=512,generationTokens=128}={}){
  if(!Array.isArray(rows))throw new BackendError('protocol_error','llama-bench output was not a JSON result array.');
  return rows.filter(r=>(r.n_prompt===promptTokens&&r.n_gen===0)||(r.n_prompt===0&&r.n_gen===generationTokens)).map(r=>{
    const samples=Array.isArray(r.samples_ts)?r.samples_ts.filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0):[];
    const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
    return {test:r.n_prompt>0?'pp'+r.n_prompt:'tg'+r.n_gen,rateTokensPerSecond:finite(r.avg_ts),stdTokensPerSecond:finite(r.stddev_ts),samplesTokensPerSecond:samples,statistics:describe(samples),contextTokens:r.n_prompt||r.n_gen,buildCommit:r.build_commit??null,backend:r.backends??null,reportedGpu:r.gpu_info??null,requestedGpuLayers:r.n_gpu_layers??null,actualResidency:'unknown',source:'llama-bench JSON'};
  });
}
export async function runLlamaBench({
  binary='llama-bench',modelPath,backend='auto',gpuLayers,threads,batchSize,microbatchSize,flashAttention,cacheTypeK,cacheTypeV,
  promptTokens=512,generationTokens=128,repetitions=3,timeoutMs=180000,signal,
  execImpl=exec,helpText
}={}){
  if(!modelPath||!path.isAbsolute(modelPath)||!(await stat(modelPath).catch(()=>null))?.isFile())throw new BackendError('not_installed','llama-bench requires an existing absolute local model file.');
  const help=helpText??await inspectExecutable(binary,{execImpl});
  const args=['-m',modelPath,'-p',bounded('promptTokens',promptTokens,1,131072),'-n',bounded('generationTokens',generationTokens,1,131072),'-r',bounded('repetitions',repetitions,1,20),'-o','json'];
  for(const [flag,key,value,min,max] of [['-ngl','gpuLayers',backend==='cpu'?0:gpuLayers,0,10000],['-t','threads',threads,1,2048],['-b','batchSize',batchSize,1,2**20],['-ub','microbatchSize',microbatchSize,1,2**20]]){
    if(value===undefined)continue;
    if(!has(help,flag))throw new BackendError('unsupported_parameter','Installed llama-bench does not advertise '+flag+'.');
    args.push(flag,bounded(key,value,min,max));
  }
  if(backend==='cpu'){
    // Zero GPU layers alone is insufficient because llama.cpp may still offload KV
    // or operators. Fail closed on a build that cannot disable all GPU offloads.
    for(const [flag,value] of [['-dev','none'],['-nkvo','1'],['-nopo','1']]){
      if(!has(help,flag))throw new BackendError('unsupported_parameter','Strict CPU baseline requires '+flag+'; hidden GPU compute could contaminate results.');
      args.push(flag,value);
    }
  }
  if(flashAttention!==undefined){
    if(!has(help,'-fa')||!['0','1','auto','on','off'].includes(String(flashAttention)))throw new BackendError('unsupported_parameter','Unsupported native flash attention option.');
    // llama-bench commonly uses numeric 0/1, but newer builds accept on/off/auto.
    const line=help.split('\n').find(l=>has(l,'-fa'))??'';
    if(/on\|off|off\|on|auto/i.test(line))args.push('-fa',({0:'off',1:'on'})[String(flashAttention)]??String(flashAttention));
    else {const v=({on:'1',off:'0'})[String(flashAttention)]??String(flashAttention);if(v==='auto')throw new BackendError('unsupported_parameter','Installed llama-bench does not advertise flash-attn auto.');args.push('-fa',v);}
  }
  for(const [flag,val] of [['-ctk',cacheTypeK],['-ctv',cacheTypeV]]){
    if(val===undefined)continue;
    if(!has(help,flag)||!['f32','f16','bf16','q8_0','q5_1','q5_0','q4_1','q4_0','iq4_nl'].includes(val))throw new BackendError('unsupported_parameter','Unsupported native KV cache option '+flag+'.');
    args.push(flag,val);
  }
  let result;
  try{result=await execImpl(binary,args,{timeout:Number(bounded('timeoutMs',timeoutMs,1000,600000)),signal,maxBuffer:16*1024*1024,windowsHide:true,env:childEnvironment()});}
  catch(e){throw new BackendError(e.killed||e.name==='AbortError'?'timeout':'benchmark_failed','Native llama-bench exited without a successful result.');}
  let rows;try{rows=JSON.parse(result.stdout);}catch{throw new BackendError('protocol_error','llama-bench did not produce valid JSON.');}
  const tests=translateBenchRows(rows,{promptTokens,generationTokens});
  if(!tests.some(t=>t.test==='pp'+promptTokens)||!tests.some(t=>t.test==='tg'+generationTokens))throw new BackendError('protocol_error','Native output did not include both matched prompt processing and generation benchmarks.');
  return {schemaVersion:1,kind:'llama-bench',settings:{backend,gpuLayers:backend==='cpu'?0:gpuLayers??null,threads:threads??null,batchSize:batchSize??null,microbatchSize:microbatchSize??null,flashAttention:flashAttention??null,cacheTypeK:cacheTypeK??null,cacheTypeV:cacheTypeV??null,cpuOffloadsDisabled:backend==='cpu',promptTokens,generationTokens,repetitions},tests,status:'ok'};
}
