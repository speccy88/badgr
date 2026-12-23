import {childEnvironment} from './child-environment.js';
/** Per-process measurements for a runtime child we actually own.
 * Does not confuse global GPU memory use with the benchmark's memory.
 */
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec=promisify(execFile);
export function parseLinuxRss(text){
 const m=/^VmRSS:\s+(\d+)\s+kB\s*$/m.exec(String(text));
 return m?Number(m[1])*1024:null;
}
export function parseNvidiaProcessMemory(text,pid){
 let matched=false,total=0;
 for(const line of String(text).trim().split('\n')){
  const m=/^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(line);
  if(m&&Number(m[1])===pid){matched=true;total+=Number(m[2])*1024*1024;}
 }
 return matched?total:null;
}
export async function processMetrics(pid,{platform=process.platform,readImpl=readFile,execImpl=exec,nvidiaBinary='nvidia-smi'}={}){
 if(!Number.isSafeInteger(pid)||pid<1)return {ramBytes:null,vramBytes:null,ramSource:null,vramSource:null};
 let ramBytes=null,vramBytes=null,ramSource=null,vramSource=null;
 if(platform==='linux'){
   try{ramBytes=parseLinuxRss(await readImpl('/proc/'+pid+'/status','utf8'));if(ramBytes!==null)ramSource='linux-proc-vmrss';}catch{}
 }else if(platform==='darwin'){
   try{const r=await execImpl('ps',['-o','rss=','-p',String(pid)],{timeout:2000,maxBuffer:32768,env:childEnvironment()});const kb=Number(String(r.stdout).trim());if(kb>0){ramBytes=kb*1024;ramSource='darwin-ps-rss';}}catch{}
 }
 // Apple unified memory cannot be split into per-process VRAM using nvidia-smi; leave null.
 if(platform!=='darwin'){
   try{const r=await execImpl(nvidiaBinary,['--query-compute-apps=pid,used_gpu_memory','--format=csv,noheader,nounits'],{timeout:2000,maxBuffer:1024*1024,env:childEnvironment()});
     vramBytes=parseNvidiaProcessMemory(r.stdout,pid);if(vramBytes!==null)vramSource='nvidia-smi-process-mib';
   }catch{}
 }
 return {ramBytes,vramBytes,ramSource,vramSource};
}
export const sampleOwnedRuntime=(backend,opts)=>processMetrics(backend.child?.pid,opts);
