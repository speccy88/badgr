import {childEnvironment} from './child-environment.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { BackendError } from './runtime.js';
import { describe } from './tune.js';
const exec=promisify(execFile);
export async function runMlxNative({
 python='python3',modelPath,promptTokens=512,generationTokens=128,repetitions=3,warmups=1,seed=42,
 maxKvSize,kvBits,prefillStepSize,timeoutMs=180000,signal,execImpl=exec
}={}){
 if(!modelPath||!path.isAbsolute(modelPath)||!(await stat(modelPath).catch(()=>null))?.isDirectory())throw new BackendError('not_installed','MLX requires an existing absolute local model directory.');
 const args=[fileURLToPath(new URL('./mlx-native.py',import.meta.url)),'--model',modelPath,'--prompt-tokens',String(promptTokens),'--generation-tokens',String(generationTokens),'--repetitions',String(repetitions),'--warmups',String(warmups),'--seed',String(seed)];
 for(const [key,val] of [['--max-kv-size',maxKvSize],['--kv-bits',kvBits],['--prefill-step-size',prefillStepSize]])if(val!==undefined)args.push(key,String(val));
 let result;
 try{result=await execImpl(python,args,{timeout:timeoutMs,signal,maxBuffer:16*1024*1024,env:{...childEnvironment(),HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1'},windowsHide:true});}
 catch(e){throw new BackendError(e.killed||e.name==='AbortError'?'timeout':'benchmark_failed','MLX native harness failed. Run the explicit local script to inspect runtime diagnostics.');}
 let data;try{const line=String(result.stdout).trim().split('\n').at(-1);data=JSON.parse(line);}catch{throw new BackendError('protocol_error','MLX native harness produced no valid JSON.');}
 if(data?.kind!=='mlx-native'||!Array.isArray(data.trials))throw new BackendError('protocol_error','Unexpected MLX native schema.');
 const measured=data.trials.filter(t=>!t.warmup),matched=measured.filter(t=>t.matchedTokenLengths);
 return {...data,summary:{completed:measured.length,matchedTokenLengths:matched.length,promptTokensPerSecond:describe(matched.map(t=>t.promptTokensPerSecond)),generationTokensPerSecond:describe(matched.map(t=>t.generationTokensPerSecond)),reportedPeakMemoryGB:describe(measured.map(t=>t.mlxReportedPeakMemoryGB)),ttftMs:describe(measured.map(t=>t.ttftMs))}};
}
