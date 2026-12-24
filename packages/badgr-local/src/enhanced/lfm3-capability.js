// SPDX-License-Identifier: Apache-2.0
// Narrow, independently verified official Linux CUDA b13688 artifact. A
// version string or generic llama.cpp transport alone is not architecture proof.
import fs from 'node:fs/promises';
import path from 'node:path';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
const RELEASE=Object.freeze({
 version:'1.2.0-dev (build 13688, commit 29bf7a1b2)',
 executableSha256:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',
 librarySha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858',
 releaseArchiveSha256:'8a8ba7d0211699e321e2e6c1d2e2faa330a3fe3cbd2144200315b4bebd6b6a78'
});
const pins=Object.freeze({
 '3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4':{repo:'LiquidAI/LFM3-1.7B-GGUF',revision:'cd0c74c575b5c416f3011b5b4c298077f26ca8c2',name:'LFM3-1.7B-Q4_K_M.gguf',weightBytes:1099627808,contextLength:262144,modality:'text'},
 '56dac2e192ff0d9ab8507f4f1aeb4aed0463449bbbefaac79497f041c95f21eb':{repo:'LiquidAI/LFM3-VL-2B-GGUF',revision:'1add221a5ea6c047fcf1eaaf2d247939d7cf8849',name:'LFM3-VL-2B-Q4_K_M.gguf',weightBytes:1099627808,contextLength:128000,modality:'text-only-decoder'}
});
export function lfm3ArtifactModality(sha,revision){const p=pins[sha];return p&&p.revision===revision?p.modality:null;}
export function pinnedLfm3Artifact(model){
 const sha=model?.artifactSha??model?.files?.[0]?.sha256,p=pins[sha];
 if(!p||model.revision!==p.revision||model.weightBytes!==p.weightBytes||model.shape?.contextLength!==p.contextLength||model.files&&(!Array.isArray(model.files)||model.files.length!==1||model.files[0].path!==p.name||model.files[0].sizeBytes!==p.weightBytes)||model.repo!==undefined&&model.repo!==p.repo)return null;
 return {sha256:sha,...p};
}
export function lfm3CapabilityIdentity({version,executableSha256,librarySha256}={}){
 if(version!==RELEASE.version||executableSha256!==RELEASE.executableSha256||librarySha256!==RELEASE.librarySha256)return null;
 return {schema:1,architecture:'lfm3',runtime:'llama.cpp-cuda',platform:'linux',...RELEASE,source:'verified-official-b13688-linux-x64-cuda12.8'};
}
export function verifiedLfm3Capability(e){const p=lfm3CapabilityIdentity(e);return p!==null&&Object.keys(p).length===Object.keys(e??{}).length&&Object.entries(p).every(([k,v])=>e[k]===v);}
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs&&a.mode===b.mode;
async function hashRegular(file,max,signal){
 const real=await fs.realpath(file),before=await fs.lstat(real);
 if(!before.isFile()||before.isSymbolicLink()||before.size<=0||before.size>max||(before.mode&0o022)!==0)throw Error('Unverified native file');
 const fd=await fs.open(real,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const st=await fd.stat();if(!same(st,before))throw Error('Native file changed');
  const buf=Buffer.alloc(1024*1024),h=createHash('sha256');let offset=0;
  while(offset<st.size){signal.throwIfAborted();const r=await fd.read(buf,0,Math.min(buf.length,st.size-offset),offset);if(!r.bytesRead)throw Error('Native file truncated');h.update(buf.subarray(0,r.bytesRead));offset+=r.bytesRead;}
  if(!same(await fd.stat(),st)||!same(await fs.lstat(real),st)||await fs.realpath(file)!==real)throw Error('Native file changed');
  return {real,st,sha256:h.digest('hex')};
 }finally{await fd.close();}
}
// ldd is invoked only after the configured executable matches the official
// release digest, and actual resolved libllama must match the official digest.
export async function detectLfm3Capability({binary,version,platform,architecture,cuda,exec}){
 if(platform!=='linux'||architecture!=='x64'||cuda!==true||version!==RELEASE.version||!path.isAbsolute(binary)||typeof exec!=='function')return null;
 try{
  const signal=AbortSignal.timeout(10000),exe=await hashRegular(binary,64*2**20,signal);
  if(exe.sha256!==RELEASE.executableSha256)return null;
  const deps=String(await exec('ldd',[exe.real]));
  const matches=[...deps.matchAll(/^\s*libllama\.so\.1\s+=>\s+(\/[^\r\n]+?)\s+\(0x[0-9a-f]+\)\s*$/gim)];
  if(matches.length!==1)return null;
  const lib=await hashRegular(matches[0][1],128*2**20,signal);
  if(path.dirname(lib.real)!==path.dirname(exe.real)||!same(await fs.lstat(exe.real),exe.st)||await fs.realpath(binary)!==exe.real)return null;
  signal.throwIfAborted();return lfm3CapabilityIdentity({version,executableSha256:exe.sha256,librarySha256:lib.sha256});
 }catch{return null;}
}
