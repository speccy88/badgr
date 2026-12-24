import {detectDory2Capability} from './dory2-capability.js';
import {detectLfm3Capability} from './lfm3-capability.js';
import {childEnvironment} from './child-environment.js';
import os from 'node:os';
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
const MIB=2**20;
const num=v=>{const s=String(v??'').trim();const n=Number(s);return s&&Number.isFinite(n)?n:null;};
const safe=async fn=>{try{return await fn();}catch{return null;}};
const execDefault=(file,args)=>new Promise((resolve,reject)=>execFile(file,args,{timeout:5000,maxBuffer:2**20,windowsHide:true,env:childEnvironment()},(err,out,stderr)=>err?reject(err):resolve(String(out)+'\n'+String(stderr))));
export function parseNvidia(csv){
 return String(csv??'').trim().split('\n').filter(Boolean).map(l=>{
 const [name,total,used,free,driver,temp,power,gen,width,pstate]=l.split(',').map(x=>x.trim());
 return {name,vendor:'nvidia',totalBytes:num(total)===null?null:num(total)*MIB,usedBytes:num(used)===null?null:num(used)*MIB,freeBytes:num(free)===null?null:num(free)*MIB,driverVersion:driver||null,temperatureC:num(temp),powerW:num(power),pcieGeneration:num(gen),pcieWidth:num(width),performanceState:pstate||null,source:'nvidia-smi',unified:false};
 });
}
export function parseLinuxMem(s){
 const entries=Object.fromEntries([...String(s).matchAll(/^([A-Za-z_()]+):\s+(\d+)\s+kB$/gm)].map(m=>[m[1],Number(m[2])*1024]));
 return {totalBytes:entries.MemTotal??null,availableBytes:entries.MemAvailable??null,swapTotalBytes:entries.SwapTotal??null,swapFreeBytes:entries.SwapFree??null};
}
export function parseMacVm(s){
 const size=Number(/page size of (\d+) bytes/.exec(String(s))?.[1]);if(!size)return null;
 // Conservative reclaimable count. Purgeable may overlap inactive; do not add twice.
 const val=k=>Number(new RegExp('^'+k+':\\s+(\\d+)','m').exec(s)?.[1]??0);
 return (val('Pages free')+val('Pages inactive')+val('Pages speculative'))*size;
}
/** Parse only the actual device-list section, never initialization log messages. */
export function parseLlamaDevices(output){
 if(typeof output!=='string')return null;
 const lines=output.split(/\r?\n/),start=lines.findIndex(l=>/^\s*Available devices\s*:\s*$/i.test(l));
 if(start<0)return null;
 const detected={cuda:false,metal:false,vulkan:false,rocm:false};
 for(const line of lines.slice(start+1)){
  const label=/^\s*([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line);
  if(!label)break;
  const name=label[1];
  if(/^CUDA\d*$/i.test(name))detected.cuda=true;
  else if(/^(?:MTL|Metal)\d*$/i.test(name))detected.metal=true;
  else if(/^Vulkan\d*$/i.test(name))detected.vulkan=true;
  else if(/^(?:HIP|ROCm)\d*$/i.test(name))detected.rocm=true;
 }
 return detected;
}
export function parseLlamaVersion(output){
 if(typeof output!=='string')return null;
 return /^\s*(?:llama(?:\.cpp|-server)?\s+)?version\s*:?\s+(\d[^\r\n]*)$/im.exec(output)?.[1]?.trim().slice(0,180)??null;
}
export async function detectHardware({exec=execDefault,osModule=os,readFile=(p)=>fs.readFile(p,'utf8'),diskPath='.',statfs=fs.statfs,llamaBinary=process.env.BADGR_LLAMA_SERVER??'llama-server'}={}){
 const platform=osModule.platform(),architecture=osModule.arch(),cpus=osModule.cpus();
 const unity=platform==='darwin'&&architecture==='arm64';
 const fallback={totalBytes:osModule.totalmem()??null,availableBytes:osModule.freemem()??null};
 let memory={...fallback,unified:unity,source:'os.freemem (free, not reclaimable)'};
 let cpu={model:cpus[0]?.model??null,architecture,logicalCores:cpus.length||null,physicalCores:null,instructionSets:null,source:'node:os'};
 if(platform==='linux'){
   const mem=await safe(()=>readFile('/proc/meminfo'));if(mem){const x=parseLinuxMem(mem);memory={...memory,...x,source:'/proc/meminfo'};}
   const raw=await safe(()=>exec('lscpu',['-J']));if(raw){const json=await safe(async()=>JSON.parse(raw));const list=json?.lscpu??[];const m=Object.fromEntries(list.map(x=>[x.field.replace(/:$/,''),x.data]));
      cpu={...cpu,physicalCores:numberOrNull(m['Core(s) per socket'])*numberOrNull(m['Socket(s)'])||null,instructionSets:(m.Flags??m.Features)?.split(/\s+/)??null,source:'lscpu'};}
 }else if(platform==='darwin'){
   const vm=await safe(()=>exec('vm_stat',[]));if(vm){memory.availableBytes=parseMacVm(vm);memory.source='vm_stat (conservative reclaimable)';}
   const cores=await safe(()=>exec('sysctl',['-n','hw.physicalcpu']));cpu.physicalCores=num(cores);
   const chip=await safe(()=>exec('sysctl',['-n','machdep.cpu.brand_string']));if(chip)cpu.model=chip.trim();
   const features=await safe(()=>exec('sysctl',['-n','machdep.cpu.features']));cpu.instructionSets=features?.trim().split(/\s+/)??null;
 }
 const query='name,memory.total,memory.used,memory.free,driver_version,temperature.gpu,power.draw,pcie.link.gen.current,pcie.link.width.current,pstate';
 const nvidia=await safe(()=>exec('nvidia-smi',['--query-gpu='+query,'--format=csv,noheader,nounits']));
 let gpus=nvidia?parseNvidia(nvidia):[];
 if(unity){
    const raw=await safe(()=>exec('system_profiler',['SPDisplaysDataType','-json']));
    const found=raw?await safe(async()=>JSON.parse(raw).SPDisplaysDataType):null;
    gpus.push(...(Array.isArray(found)?found:[]).map(x=>({name:x.sppci_model??x._name??'Apple GPU',vendor:'apple',unified:true,cores:num(x.sppci_cores),totalBytes:null,freeBytes:null,source:'system_profiler'})));
    if(!gpus.some(g=>g.vendor==='apple'))gpus.push({name:'Apple Silicon GPU',vendor:'apple',unified:true,totalBytes:null,freeBytes:null,source:'platform detection'});
 }else if(platform==='linux'){
    const pci=await safe(()=>exec('lspci',['-nn']));for(const line of String(pci??'').split('\n').filter(l=>/VGA compatible controller|3D controller|Display controller/i.test(l))){
      const vendor=/\[1002:/i.test(line)?'amd':/\[8086:/i.test(line)?'intel':/\[10de:/i.test(line)?'nvidia':'unknown';
      if(gpus.some(g=>g.vendor===vendor)&&vendor==='nvidia')continue;
      gpus.push({name:line.slice(line.indexOf(':')+1).trim(),vendor,totalBytes:null,freeBytes:null,unified:null,source:'lspci (memory unverified)'});
    }
 }
 const stat=await safe(()=>statfs(diskPath));const disk={freeBytes:stat?Number(stat.bavail)*Number(stat.bsize):null,source:'statfs'};
 const probe=async(command,args)=>{const out=await safe(()=>exec(command,args));return {available:out!==null,version:out?.split('\n')?.[0]?.slice(0,180)??null,source:'command probe',cpu:false,hybrid:false,tensorSplit:false};};
 const llamaVersion=await safe(()=>exec(llamaBinary,['--version']));const llama={available:llamaVersion!==null,version:parseLlamaVersion(llamaVersion),source:'command probe',cpu:false,hybrid:false,tensorSplit:false};const devices=llama.available?await safe(()=>exec(llamaBinary,['--list-devices'])):null;const deviceEvidence=devices?.slice(0,4096)??null;const availableDevices=parseLlamaDevices(devices);const ollama=await probe('ollama',['--version']);
 const lfm3Proof=await detectLfm3Capability({binary:llamaBinary,version:llama.version,platform,architecture,cuda:availableDevices?.cuda,exec});
 const dory2Proof=await detectDory2Capability({binary:llamaBinary,version:llama.version,platform,architecture,cuda:availableDevices?.cuda,exec});
 const mlx=unity?await probe('mlx_lm.generate',['--help']):{available:false,source:'platform unsupported'};
 // Installed llama-server alone does not prove acceleration or a supported model architecture.
 const runtimes={'llama.cpp':{...llama,cpu:true},'llama.cpp-cpu':{...llama,cpu:true},
    'llama.cpp-cuda':{...llama,available:availableDevices?.cuda??null,hybrid:true,deviceEvidence,...(lfm3Proof?{lfm3ArchitectureEvidence:lfm3Proof}:{}),...(dory2Proof?{dory2ArchitectureEvidence:dory2Proof}:{})},'llama.cpp-metal':{...llama,available:availableDevices?.metal??null,unified:unity,hybrid:false,deviceEvidence},
    'llama.cpp-vulkan':{...llama,available:availableDevices?.vulkan??null,hybrid:true,deviceEvidence},'llama.cpp-rocm':{...llama,available:availableDevices?.rocm??null,hybrid:true,deviceEvidence},mlx:{...mlx,unified:unity},'mlx-lm':{...mlx,unified:unity},ollama:{...ollama,cpu:true}};
 return {profileVersion:1,source:'detected',timestamp:new Date().toISOString(),platform,release:osModule.release(),architecture,cpu,memory,gpus,disk,runtimes,
  missing:['measured memory bandwidth','measured PCIe bandwidth','measured storage throughput','thermal throttling','architecture support until runtime capability/launch test']};
}
function numberOrNull(n){return num(n);}
