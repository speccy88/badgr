// SPDX-License-Identifier: Apache-2.0
// Exact Badgr hosted build, no capability inferred from a version prefix.
import fs from 'node:fs/promises';
import path from 'node:path';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {DORY2_SOURCE_COMMIT,DORY2_Q4_PIN,DORY2_DEFAULT_TEST,validateDory2Launch,dory2ArtifactPin,dory2EffectiveOverrideEvidence} from './dory2-planning.js';
import {strictCudaResidency} from './engine-profile.js';
import {exactStat,sameMetadata} from './file-identity.js';

const RELEASE=Object.freeze({version:'1.1.0-dev (build 1, commit c7a2009)',sourceCommit:DORY2_SOURCE_COMMIT,archiveSha256:'6244d57900eedbdde9a99a5585217bf0e406289cf60a9c5176072a47d8c200f5',executableSha256:'4d716d4d98433e255eb41f85056aeb4542746b585537c961732059cf8e512049',executableBytes:30872});
const LIBRARIES=Object.freeze([
 ['libllama-server-impl.so','libllama-server-impl.so',4894632,'3743076b4b002db41940caafbfb9d57c75fc9e6a0e4563dd61599d9f88974226'],
 ['libllama-common.so.1','libllama-common.so.1.1.0',7035040,'956c303342d5bcf241d4ca5c7a3028cb940363e778368a66f911644a5e3f6a7b'],
 ['libmtmd.so.1','libmtmd.so.1.1.0',3085744,'ab48b033bba7a3f248d34224c31bc46ca05cf207fa21af163379eb5b4d4a6175'],
 ['libllama.so.1','libllama.so.1.1.0',6207768,'92b0cd3e4b737917c8b25d876ec100acb6385c6dd84e1bb468ea11453cddd545'],
 ['libggml.so.1','libggml.so.1.1.1',56208,'821002f401511ad04d3517165c7315cd66dd4d7e399bc89006b21643fc31e0eb'],
 ['libggml-base.so.1','libggml-base.so.1.1.1',967520,'1685eb2f4d91141758d06f2671e89f96ff9faad3cdd594bae6270b76d8422482'],
 ['libggml-cpu.so.1','libggml-cpu.so.1.1.1',1390368,'8c82c01b6d0eb02dad003209f579ef74f71b10d2ade7ccd78b76aa8fd514f1cd'],
 ['libggml-cuda.so.1','libggml-cuda.so.1.1.1',53091464,'a8a7bd7e4cb8dfa65bc8ea04e5c257eb732f78a00628ebbf2f92b47aad9bf38e']
].map(x=>Object.freeze(x)));
const CUDA_DEPENDENCIES=['libcuda.so.1','libcudart.so.12','libcublas.so.12','libcublasLt.so.12'];
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const manifestDigest=digest(LIBRARIES);
export function dory2CapabilityIdentity({version,executableSha256,libraryManifestDigest}={}){
 if(version!==RELEASE.version||executableSha256!==RELEASE.executableSha256||libraryManifestDigest!==manifestDigest)return null;
 return {schema:1,architecture:'dory2',runtime:'llama.cpp-cuda',platform:'linux',...RELEASE,libraryManifestDigest,engineLibraries:LIBRARIES.length,source:'verified-badgr-build-3330559-sm75-avx1'};
}
export function dory2ExpectedBuild(){return {version:RELEASE.version,executableSha256:RELEASE.executableSha256,libraryManifestDigest:manifestDigest,libraries:LIBRARIES.map(x=>[...x])};}
export function verifiedDory2Capability(e){const p=dory2CapabilityIdentity(e);return p!==null&&Object.keys(p).length===Object.keys(e??{}).length&&Object.entries(p).every(([k,v])=>e[k]===v);}
export function exactDory2InitialConfig(config){
 try{const c=validateDory2Launch(config);return c.doryLoops===DORY2_DEFAULT_TEST.doryLoops&&c.doryKvMode===DORY2_DEFAULT_TEST.doryKvMode;}catch{return false;}
}
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs&&a.mode===b.mode&&a.nlink===b.nlink;
async function exactNativeFile(file,bytes,sha256,signal){
 const real=await fs.realpath(file),before=await fs.lstat(real);
 if(!before.isFile()||before.isSymbolicLink()||before.size!==bytes||(before.mode&0o022)!==0)throw Error('Unverified native file');
 const fd=await fs.open(real,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const st=await fd.stat();if(!same(st,before))throw Error('Native file changed');
  const buf=Buffer.alloc(1024*1024),h=createHash('sha256');let offset=0;
  while(offset<st.size){signal.throwIfAborted();const r=await fd.read(buf,0,Math.min(buf.length,st.size-offset),offset);if(!r.bytesRead)throw Error('Native file truncated');h.update(buf.subarray(0,r.bytesRead));offset+=r.bytesRead;}
  if(h.digest('hex')!==sha256||!same(await fd.stat(),st)||!same(await fs.lstat(real),st)||await fs.realpath(file)!==real)throw Error('Native file digest or identity changed');
  return {file,real,st};
 }finally{await fd.close();}
}
function resolvedDependency(text,soname){
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x.startsWith(soname+' =>'));
 if(lines.length!==1)return null;return /^\S+ => (\/[^\r\n]+?)\s+\(0x[0-9a-f]+\)$/i.exec(lines[0])?.[1]??null;
}
/** Verify exact actual ldd-resolved compiled engine closure. CUDA
 * component and driver libraries are platform dependencies, required to
 * resolve; device availability and physical residency are separately tested. */
export async function detectDory2Capability({binary,version,platform,architecture,cuda,exec,signal}={}){
 if(platform!=='linux'||architecture!=='x64'||cuda!==true||version!==RELEASE.version||!path.isAbsolute(binary??'')||typeof exec!=='function')return null;
 try{
  const deadline=AbortSignal.any([AbortSignal.timeout(15000),...(signal?[signal]:[])]);
  const exe=await exactNativeFile(binary,RELEASE.executableBytes,RELEASE.executableSha256,deadline);
  const deps=String(await exec('ldd',[exe.real]));deadline.throwIfAborted();
  if(deps.length>65536||/=>\s+not found/i.test(deps))return null;
  const dir=path.dirname(exe.real),proofs=[exe];
  for(const [soname,name,bytes,sha] of LIBRARIES){
   const resolved=resolvedDependency(deps,soname);if(!resolved)return null;
   const verified=await exactNativeFile(resolved,bytes,sha,deadline);
   if(verified.real!==path.join(dir,name))return null;
   proofs.push(verified);
  }
  for(const soname of CUDA_DEPENDENCIES){
   const resolved=resolvedDependency(deps,soname);if(!resolved)return null;
   const real=await fs.realpath(resolved),st=await fs.lstat(real);
   if(!st.isFile()||st.isSymbolicLink()||(st.mode&0o022)!==0)return null;
  }
  // Earlier libraries cannot be substituted while a later digest is read.
  for(const p of proofs)if(await fs.realpath(p.file)!==p.real||!same(await fs.lstat(p.real),p.st))return null;
  deadline.throwIfAborted();
  return dory2CapabilityIdentity({version,executableSha256:RELEASE.executableSha256,libraryManifestDigest:manifestDigest});
 }catch{return null;}
}
const receipts=new WeakMap();
/** Only the scheduler's post-full-SHA path creates this opaque in-process
 * receipt. JSON/CLI options cannot spoof it; never persist this object. */
export function issueDory2VerifiedArtifactReceipt(info,c,computedSha256){
 if(computedSha256!==DORY2_Q4_PIN.sha256||!dory2ArtifactPin({artifactSha:c?.sha256,revision:c?.revision,weightBytes:info?.size})||!path.isAbsolute(info?.actual??''))return null;
 const receipt=Object.freeze({});receipts.set(receipt,{info:{...info},sha256:c.sha256,revision:c.revision});return receipt;
}
export async function revalidateDory2ArtifactReceipt(receipt,file){
 const r=receipt&&receipts.get(receipt);if(!r||file!==r.info.actual)return false;
 try{const actual=await fs.realpath(file),st=await exactStat(o=>fs.stat(file,o));return actual===file&&st.isFile()&&sameMetadata(st,r.info)&&r.sha256===DORY2_Q4_PIN.sha256&&r.revision===DORY2_Q4_PIN.revision;}catch{return false;}
}
export function dory2NativeLoadEvidence(log,config){
 const text=String(log??''),residency=strictCudaResidency(text);
 if(!exactDory2InitialConfig(config))return {state:'rejected',reason:'Unsupported Dory2 initial loop/cache configuration'};
 const overrides=dory2EffectiveOverrideEvidence(text,config);
 const rows=[...text.matchAll(/(?:^|\s)([A-Za-z0-9_-]+)\s+RS\s+buffer\s+size\s*=\s*(\d+(?:\.\d+)?)\s+MiB/gi)];
 if(residency.state==='rejected'||rows.some(m=>Number(m[2])>0&&!/^CUDA\d+$/i.test(m[1])))return {state:'rejected',reason:residency.state==='rejected'?residency.reason:'Dory2 recurrent state allocated outside CUDA'};
 if(!overrides.verified||residency.state!=='verified'||!rows.some(m=>Number(m[2])>0&&/^CUDA\d+$/i.test(m[1])))return {state:'unknown',reason:'Awaiting exact applied loop/cache and full CUDA model/KV/RS evidence'};
 return {state:'verified',reason:'Exact applied Dory2 loops/cache and full CUDA model/KV/recurrent-state allocation observed',...overrides,reportedCudaRecurrentStateBuffer:true};
}
