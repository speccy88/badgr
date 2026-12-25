// Read-only, bounded inventory. Executable names and package metadata are hints,
// not launch permission, binary identity verification or measured capabilities.
import fs from 'node:fs/promises';
import {constants as FS} from 'node:fs';
import path from 'node:path';
import {engineRegistry} from './engine-profile.js';

const names=Object.freeze({
 'llama.cpp':{executables:['llama-server','llama-bench']},
 'mlx-lm':{executables:['mlx_lm.server','mlx_lm'],packages:['mlx-lm']},
 ollama:{executables:['ollama']},
 splash:{executables:['splash']},
 sushi:{executables:['sushi']},
 colibri:{executables:['coli','colibri']},
 omlx:{executables:['omlx'],packages:['omlx']},
 'mlx-dspark':{packages:['mlx-dspark']},
 exllamav3:{packages:['exllamav3']},
 vllm:{executables:['vllm'],packages:['vllm']},
 sglang:{packages:['sglang']},
});
const MAX_PATH_DIRS=64,MAX_METADATA_ROOTS=4,MAX_ENTRIES=4096,MAX_METADATA=65536;
const normalize=s=>s.toLowerCase().replace(/[-_.]+/g,'-');
const versionSafe=s=>typeof s==='string'&&/^[0-9][0-9A-Za-z.+!_-]{0,63}$/.test(s);
const absoluteUnique=(items,cap)=>[...new Set(items.filter(x=>typeof x==='string'&&path.isAbsolute(x)))].slice(0,cap);
async function executableHint(dir,name,platform){
 for(const suffix of platform==='win32'?['.exe']:['']){
  try{const p=path.join(dir,name+suffix);if(!(await fs.stat(p)).isFile())continue;
   if(platform!=='win32')await fs.access(p,FS.X_OK);return true;
  }catch{}
 }
 return false;
}
async function metadataHint(dir,entry,allowed){
 // Dist-info can be malformed or a different similarly named package.
 // Never import it or execute entry points. Read only a small regular METADATA.
 if(!entry.isDirectory()||!entry.name.endsWith('.dist-info'))return null;
 const base=entry.name.slice(0,-10),split=base.lastIndexOf('-');
 if(split<1||!allowed.has(normalize(base.slice(0,split))))return null;
 const p=path.join(dir,entry.name,'METADATA');let handle;
 try{
  const original=await fs.lstat(p);if(!original.isFile()||original.size>MAX_METADATA)return null;
  handle=await fs.open(p,FS.O_RDONLY|(FS.O_NOFOLLOW??0)|(FS.O_NONBLOCK??0));
  const st=await handle.stat();if(!st.isFile()||st.size>MAX_METADATA||st.ino!==original.ino||st.dev!==original.dev)return null;
  const buffer=Buffer.alloc(MAX_METADATA+1),{bytesRead}=await handle.read(buffer,0,buffer.length,0);
  if(bytesRead>MAX_METADATA)return null;
  const header=buffer.subarray(0,bytesRead).toString('utf8').split(/\r?\n\r?\n/,1)[0];
  const packageNames=[...header.matchAll(/^Name: ([^\r\n]+)\r?$/gm)].map(m=>normalize(m[1].trim()));
  const versions=[...header.matchAll(/^Version: ([^\r\n]+)\r?$/gm)].map(m=>m[1].trim());
  if(packageNames.length!==1||versions.length!==1||!allowed.has(packageNames[0])||packageNames[0]!==normalize(base.slice(0,split))||!versionSafe(versions[0])||versions[0]!==base.slice(split+1))return null;
  return {package:packageNames[0],version:versions[0],source:'local-dist-info-metadata'};
 }catch{return null;}finally{await handle?.close();}
}
/** No subprocesses, endpoint requests, model reads, downloads, imports or writes. */
export async function inventoryEngineInstallations({pathValue=process.env.PATH??'',platform=process.platform,sitePackages=[],declarations=[]}={}){
 if(!Array.isArray(sitePackages)||sitePackages.length>MAX_METADATA_ROOTS||sitePackages.some(p=>typeof p!=='string'||!path.isAbsolute(p)))throw Error('Select at most four absolute site-packages directories');
 if(!Array.isArray(declarations)||declarations.length>128)throw Error('Invalid bounded engine declaration hints');
 const hints={...names},additional={};
 const safeName=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(x)&&!x.includes('..');
 for(const d of declarations){
  if(!d||typeof d.id!=='string'||!/^[a-z][a-z0-9.-]{0,63}$/.test(d.id)||Object.hasOwn(additional,d.id))throw Error('Invalid engine declaration hint ID');
  const safePackage=x=>safeName(x)||typeof x==='string'&&/^@[A-Za-z0-9][A-Za-z0-9._-]{0,39}\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(x)&&!x.includes('..');
  if(!Array.isArray(d.executables)||d.executables.length>16||d.executables.some(x=>!safeName(x))||!Array.isArray(d.packages)||d.packages.length>16||d.packages.some(x=>!safePackage(x)))throw Error('Invalid read-only engine declaration hint');
  const old=hints[d.id]??{};hints[d.id]={executables:[...new Set([...(old.executables??[]),...d.executables])],packages:[...new Set([...(old.packages??[]),...d.packages.filter(safeName).map(normalize)])]};additional[d.id]={managed:false,source:null};
 }
 const dirs=absoluteUnique(String(pathValue).split(path.delimiter),MAX_PATH_DIRS);
 const roots=absoluteUnique(sitePackages,MAX_METADATA_ROOTS);
 const packagesAllowed=new Set(Object.values(hints).flatMap(x=>x.packages??[]));
 const packages=[],scan={pathDirectories:dirs.length,metadataRoots:roots.length,unreadableRoots:0,metadataTruncated:false,pathTruncated:absoluteUnique(String(pathValue).split(path.delimiter),MAX_PATH_DIRS+1).length>MAX_PATH_DIRS};
 for(const root of roots){
  let n=0;
  try{
   const handle=await fs.opendir(root);
   for await(const entry of handle){if(++n>MAX_ENTRIES){scan.metadataTruncated=true;break;}
    const hint=await metadataHint(root,entry,packagesAllowed);
    if(hint&&!packages.some(x=>x.package===hint.package&&x.version===hint.version))packages.push(hint);
   }
  }catch{scan.unreadableRoots++;}
 }
 const {registered,roadmap}=engineRegistry(),engines=[];
 for(const [id,description] of Object.entries({...additional,...registered,...roadmap})){
  const spec=hints[id]??{},hits=[];
  for(const executable of spec.executables??[]){let count=0;for(const dir of dirs){if(await executableHint(dir,executable,platform))count++;}
   if(count)hits.push({name:executable,count,source:'path-executable-name-only'});}
  const matched=packages.filter(p=>spec.packages?.includes(p.package)).sort((a,b)=>a.version.localeCompare(b.version));
  engines.push({id,adapter:description.managed?'managed-adapter-exists':registered[id]?'attached-protocol-only':'no-managed-adapter',
   status:hits.length||matched.length?'installation-hint':'not-observed',executableHints:hits,packageMetadata:matched,
   version:matched.length===1?matched[0].version:null,versionEvidence:matched.length===1?'package-metadata-only':matched.length>1?'multiple-package-versions':'unknown',
   modelCompatibility:'unverified',toolCalling:'unverified',residency:'unverified',source:description.source});
 }
 return {schemaVersion:1,scan,engines,notice:'Installation hints are not runtime verification. No binaries or packages were executed. No model/engine compatibility or benchmarks established.'};
}
/** Finite comparison slate only. It cannot yield command lines or admission. */
export function engineResearchMatrix(installed=null){
 const advertised=installed?.id==='llama.cpp'?installed.optimizations:null;
 const profile=(id,storage,state,reason)=>({id,storage,state,reason,launchAuthorized:false,fitVerified:false});
 return [
 profile('llama.gguf-resident','local weights, GPU/unified resident','guard-required','Managed adapter; current hardware, artifact, configuration and actual residency must pass ordinary preflight/watchdog'),
 profile('llama.ngram-static','SSD-sourced lookup, RAM index',advertised?.ngramCache?.static?'advertised-needs-validation':advertised?'not-advertised':'probe-required','Same tokenizer and exact input digest; memory watchdog and explicit storage cap remain required'),
 profile('llama.ngram-dynamic','capped SSD persistence, RAM index',advertised?.ngramCache?.dynamic?'advertised-needs-validation':advertised?'not-advertised-or-blocked':'probe-required','Explicit opt-in, supported runtime and hard file-size cap required; no inferred benefit'),
 profile('llama.prompt-cache-disk','disk KV/prompt cache','policy-blocked','Transient quota overshoot is not allowed'),
 profile('mlx.resident','Apple unified memory','guard-required','Managed manual MLX adapter exists; package and artifact must be supported; no automatic benchmark admission'),
 profile('splash.dflash2','paired target and draft weights','adapter-unavailable','Requires exact supported Apple hardware and paired artifacts plus validated native measurement'),
 profile('sushi.engram','model-specific table or expert streaming','adapter-unavailable','Need explicit model table format, SSD/RAM budgets and separate watchdog'),
 profile('colibri.tiered','GPU/RAM/NVMe expert weights','policy-blocked','Explicit weight tiers conflict with strict discrete GPU residency; no managed adapter'),
 profile('omlx.ssd-kv','persistent KV cache','adapter-unavailable','Requires hard quota, eviction and cold/warm policy'),
 profile('mlx-dspark.draft','paired target and draft weights','adapter-unavailable','Need precise paired artifacts, architecture and memory budgets'),
 profile('exllamav3.exl3','EXL3 packed weights','adapter-unavailable','Requires GPU compute capability, verified residency and native loader'),
 profile('vllm.sglang.serving','managed runtime-specific cache','adapter-unavailable','Generic attached HTTP transport is not managed launch or engine-specific safety evidence'),
 ];
}
