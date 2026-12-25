// SPDX-License-Identifier: Apache-2.0
// Explicit review-only build of this repository's own Mach-O SDK probe.
// No model process, engine load, helper execution, install or launch authority.
import fs from 'node:fs/promises';
import {constants as F} from 'node:fs';
import {posix as path} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {stableHash} from './store.js';
import {inspectMacExternalVolume,validateMacExternalPin} from './mac-engine-review-evidence.js';
import {verifyRunnerSource,validSourceProof} from './coverage-finalization.js';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
const exec=promisify(execFile),G=2**30,M=2**20;
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&typeof process.getuid==='function'&&process.getuid()>0;
const req=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),canonical=x=>typeof x==='string'&&path.isAbsolute(x)&&path.normalize(x)===x&&!x.endsWith('/')&&!/[\\\u0000-\u001f\u007f]/.test(x);
const inside=(a,b)=>canonical(b)&&b.startsWith(a+'/');
const reviewedBuilds=new WeakMap(),helperLeases=new WeakMap();
const SOURCE_REL='packages/badgr-local/src/enhanced/native/darwin-runtime-probe.c';
const SOURCE=fileURLToPath(new URL('./native/darwin-runtime-probe.c',import.meta.url));
const env={PATH:'/usr/bin:/bin',LC_ALL:'C'};
const digest=x=>createHash('sha256').update(x).digest('hex');
const metadata=s=>({dev:s.dev,ino:s.ino,uid:s.uid,mode:s.mode,regular:s.isFile(),directory:s.isDirectory(),symlink:s.isSymbolicLink(),nlink:s.nlink});
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
export function sameDarwinHelperDirectoryIdentity(original,current){return !!original&&!!current&&['dev','ino','uid','mode','regular','directory','symlink'].every(k=>Object.hasOwn(original,k)&&Object.hasOwn(current,k)&&original[k]===current[k])&&original.directory===true&&original.symlink===false;}
const directoryIdentity=s=>{const {nlink,...identity}=metadata(s);return identity;};
const fileMetadata=s=>({...metadata(s),size:s.size,mtimeNs:s.mtimeNs,ctimeNs:s.ctimeNs});
const HEADER_NAMES=['usr/include/libproc.h','usr/include/sys/proc_info.h','usr/include/mach/vm_prot.h'];
const COMPILE_FLAGS=['-arch','arm64','-std=c11','-Wall','-Wextra','-Werror','-O2'];
/** Pure Mach-O inspection, not execution, signing or full dependency proof. */
export function inspectArm64HelperMachOHeader(bytes,fileSize){
 req(Buffer.isBuffer(bytes)&&bytes.length>=32&&Number.isSafeInteger(fileSize)&&fileSize>=32&&fileSize<=16*M,'Invalid bounded Mach-O helper');
 req(bytes.readUInt32LE(0)===0xfeedfacf&&bytes.readUInt32LE(4)===0x0100000c&&bytes.readUInt32LE(12)===2,'Expected thin arm64 Mach-O executable');
 const commands=bytes.readUInt32LE(16),commandBytes=bytes.readUInt32LE(20);req(commands>0&&commands<=4096&&commandBytes>=commands*8&&32+commandBytes<=fileSize,'Invalid bounded Mach-O command roster');
 return Object.freeze({format:'mach-o-64',architecture:'arm64',fileType:'executable',loadCommands:commands,loadCommandBytes:commandBytes,nativeAdmission:false});
}
async function safeTool(p){
 req(canonical(p)&&await fs.realpath(p)===p,'Native system tool path unverified');const s=await fs.lstat(p);
 req(s.isFile()&&!s.isSymbolicLink()&&s.uid===0&&(s.mode&0o022)===0&&(s.mode&0o111)!==0,'Native system tool owner or mode unverified');
 return p;
}
async function exactDirectory(p,device,uid,privateRoot,rootOwner=false){
 req(canonical(p)&&await fs.realpath(p)===p&&typeof F.O_DIRECTORY==='number'&&typeof F.O_NOFOLLOW==='number','Noncanonical or unsupported external build directory');
 const fd=await fs.open(p,F.O_RDONLY|F.O_DIRECTORY|F.O_NOFOLLOW|(F.O_NONBLOCK??0));
 try{const n=directoryIdentity(await fs.lstat(p,{bigint:true})),h=directoryIdentity(await fd.stat({bigint:true}));req(same(n,h)&&h.directory&&!h.symlink&&h.dev===device&&h.ino>0n&&(h.uid===uid||rootOwner&&h.uid===0n)&&(h.mode&(privateRoot?0o077n:0o022n))===0n,'External build directory identity or ownership unverified');return {p,fd,identity:h};}catch(e){await fd.close();throw e;}
}
async function recheck(a,signal){
 signal?.throwIfAborted();const named=directoryIdentity(await fs.lstat(a.p,{bigint:true})),held=directoryIdentity(await a.fd.stat({bigint:true}));
 req(same(a.identity,named)&&same(a.identity,held)&&await fs.realpath(a.p)===a.p,'Held external build directory changed');signal?.throwIfAborted();
}
async function toolchain(sourceProof,signal,buildEnv=env){
 const source=await lockedHash(SOURCE,{signal,maxBytes:256*1024,returnProof:true});req(sourceProof.files.some(x=>x.path===SOURCE_REL&&x.sha256===source.sha256),'Helper source differs from current clean Git closure');
 const xcrun=await safeTool('/usr/bin/xcrun'),q=async args=>{const r=await exec(xcrun,['--sdk','macosx',...args],{env:buildEnv,timeout:5000,maxBuffer:128*1024,signal});req(!String(r.stderr).trim(),'Native SDK tool query unavailable');return String(r.stdout).trim();};
 const clang=await safeTool(await fs.realpath(await q(['--find','clang']))),sdk=await fs.realpath(await q(['--show-sdk-path']));
 const sdkStat=await fs.lstat(sdk);req(canonical(sdk)&&sdkStat.isDirectory()&&!sdkStat.isSymbolicLink()&&sdkStat.uid===0&&(sdkStat.mode&0o022)===0,'Native macOS SDK path unavailable');
 const sdkVersion=await q(['--show-sdk-version']),sdkBuild=await q(['--show-sdk-build-version']);req(/^\d+(?:\.\d+){1,3}$/.test(sdkVersion)&&/^[0-9A-Za-z.-]{1,40}$/.test(sdkBuild),'Exact SDK version/build unavailable');
 const compiler=await lockedHash(clang,{signal,maxBytes:512*M,returnProof:true});const version=await exec(clang,['--version'],{env:buildEnv,timeout:5000,maxBuffer:128*1024,signal});req(/^Apple clang version /m.test(String(version.stdout)),'Expected native Apple clang compiler');
 const headers=[];for(const relative of HEADER_NAMES){const f=await fs.realpath(path.join(sdk,relative));req(inside(sdk,f),'SDK direct header escaped selected SDK');const proof=await lockedHash(f,{signal,maxBytes:4*M,returnProof:true});req(proof.stat.uid===0n&&(proof.stat.mode&0o022n)===0n,'SDK header owner/mode unverified');headers.push({relative,proof});}
 return {source,compiler,sdk,sdkVersion,sdkBuild,compilerVersionDigest:digest(String(version.stdout)),headers};
}
const buildSummary=(s,t,volume)=>({schemaVersion:1,kind:'darwin-helper-review-build-v1',sourceCommit:s.commit,sourceClosureDigest:s.closureDigest,sourceProofDigest:stableHash(s),helperSourceSha256:t.source.sha256,compilerSha256:t.compiler.sha256,compilerVersionDigest:t.compilerVersionDigest,sdkVersion:t.sdkVersion,sdkBuild:t.sdkBuild,directHeaders:t.headers.map(x=>({relative:x.relative,sha256:x.proof.sha256})),flags:COMPILE_FLAGS.slice(),externalVolumeDigest:stableHash(volume),approvedNative:false,comparisonEligible:false,completeToolchainAttestation:false,modelExecuted:false,helperExecuted:false});
/** No native build unless actual Darwin arm64, explicit build consent,
 * independently verified clean source and exact owner-enabled external volume.
 * Output only in a new private directory under the selected existing home. */
export async function reviewDarwinHelperBuild({home,volumeRoot,volumeUuid,build=false,authorize=false,signal}={}){
 req(native(),'Native unprivileged Darwin arm64 required; no build on this host');
 req(build!==true||authorize===true,'Explicit helper build authorization required');
 const pin=validateMacExternalPin({root:volumeRoot,uuid:volumeUuid});
 req(inside(pin.root,home)&&await fs.realpath(home)===home,'Exact existing external private helper build home required');
 const stop=AbortSignal.any([AbortSignal.timeout(120000),...(signal?[signal]:[])]),uid=BigInt(process.getuid()),volume=await inspectMacExternalVolume(pin,{signal:stop}),device=BigInt(volume.dev);
 let root,owner,dir;
 try{
  root=await exactDirectory(pin.root,device,uid,false,true);owner=await exactDirectory(home,device,uid,true);
  const free=await fs.statfs(home);req(Number(free.bavail)*Number(free.bsize)>=4*G,'External helper build reserve below 4 GiB');
  const sourceProof=await verifyRunnerSource({signal:stop});req(validSourceProof(sourceProof),'Exact current clean Git source closure required');
  const check=async()=>{await recheck(root,stop);await recheck(owner,stop);if(dir)await recheck(dir,stop);req(stableHash(await inspectMacExternalVolume(pin,{signal:stop}))===stableHash(volume),'External build volume changed');stop.throwIfAborted();};
  await check();
  // Read-only preview never creates a directory or invokes the compiler.
  if(!build)return {schemaVersion:1,status:'review-only',sourceCommit:sourceProof.commit,sourceClosureDigest:sourceProof.closureDigest,externalVolumeDigest:stableHash(volume),helperSourceAvailable:sourceProof.files.some(x=>x.path===SOURCE_REL&&hex(x.sha256)),compileFlags:COMPILE_FLAGS.slice(),approvedNative:false,modelExecuted:false,helperExecuted:false,buildPerformed:false};
  const base=path.join(home,'darwin-helper-'+randomUUID());await fs.mkdir(base,{mode:0o700});dir=await exactDirectory(base,device,uid,true);await check();
  const buildEnv={...env,HOME:base,TMPDIR:base,TMP:base,TEMP:base,XDG_CACHE_HOME:base,CLANG_MODULE_CACHE_PATH:base};
  const t=await toolchain(sourceProof,stop,buildEnv);await check();await verifyHashProofs([t.source,t.compiler,...t.headers.map(x=>x.proof)],stop);
  const output=path.join(base,'darwin-runtime-probe');req(await fs.lstat(output).then(()=>false,e=>e.code==='ENOENT'),'Unexpected helper output already exists');
  await exec(t.compiler.file,[...COMPILE_FLAGS,'-isysroot',t.sdk,SOURCE,'-o',output],{env:buildEnv,cwd:base,timeout:30000,maxBuffer:2*M,signal:stop});
  await check();await verifyHashProofs([t.source,t.compiler,...t.headers.map(x=>x.proof)],stop);
  const st=await fs.lstat(output,{bigint:true});req(st.isFile()&&!st.isSymbolicLink()&&st.dev===device&&st.uid===uid&&st.nlink===1n&&(st.mode&0o022n)===0n&&st.size>0n&&st.size<=16n*BigInt(M),'Exact owned helper output unavailable');
  const handle=await fs.open(output,F.O_RDONLY|F.O_NOFOLLOW|(F.O_NONBLOCK??0));let macho;
  try{const before=fileMetadata(await handle.stat({bigint:true}));req(same(before,fileMetadata(st)),'Helper output changed before inspection');const b=Buffer.alloc(32),r=await handle.read(b,0,b.length,0);req(r.bytesRead===32,'Helper executable header incomplete');macho=inspectArm64HelperMachOHeader(b,Number(st.size));req(same(before,fileMetadata(await handle.stat({bigint:true})))&&same(before,fileMetadata(await fs.lstat(output,{bigint:true}))),'Helper output changed during inspection');}finally{await handle.close();}
  const binary=await lockedHash(output,{signal:stop,maxBytes:16*M,returnProof:true});req(same(fileMetadata(st),fileMetadata(binary.stat)),'Helper output changed after inspection');await check();await verifyHashProofs([binary,t.source,t.compiler,...t.headers.map(x=>x.proof)],stop);
  req(stableHash(await verifyRunnerSource({signal:stop}))===stableHash(sourceProof),'Current source changed during helper build');
  const receipt={...buildSummary(sourceProof,t,volume),binarySha256:binary.sha256,binaryBytes:Number(binary.stat.size),binaryFormat:macho,relativeOutput:path.basename(output),buildId:path.basename(base),buildPerformed:true,recordedAt:new Date().toISOString()};
  const receiptPath=path.join(base,'build-review.json'),encoded=Buffer.from(JSON.stringify(receipt,null,2)+'\n');
  req(encoded.length<=64*1024,'Bounded helper receipt exceeded');
  const fh=await fs.open(receiptPath,F.O_RDWR|F.O_CREAT|F.O_EXCL|F.O_NOFOLLOW,0o600);
  try{
   await fh.writeFile(encoded);await fh.sync();const initial=await fh.stat({bigint:true});
   req(initial.isFile()&&initial.dev===device&&initial.uid===uid&&initial.nlink===1n&&(initial.mode&0o077n)===0n&&initial.size===BigInt(encoded.length),'Helper receipt ownership unverified');
   const identity=fileMetadata(initial);await check();await verifyHashProofs([binary],stop);
   const readback=Buffer.alloc(encoded.length),r=await fh.read(readback,0,readback.length,0);req(r.bytesRead===encoded.length&&readback.equals(encoded),'Helper build review receipt readback differs');
   req(same(identity,fileMetadata(await fh.stat({bigint:true})))&&same(identity,fileMetadata(await fs.lstat(receiptPath,{bigint:true})))&&await fs.realpath(receiptPath)===receiptPath,'Helper review receipt changed');
   await dir.fd.sync();await check();stop.throwIfAborted();
  }finally{await fh.close();}
  const result=Object.freeze({schemaVersion:1,status:'built-review-only',receiptPath,binaryPath:output,receiptDigest:stableHash(receipt),...receipt});
  reviewedBuilds.set(result,{pin,volume,home,base,output,binary,sourceProof,rootIdentity:root.identity,homeIdentity:owner.identity,baseIdentity:dir.identity,claimed:false});
  return result;
 }finally{try{await dir?.fd.close();}finally{try{await owner?.fd.close();}finally{await root?.fd.close();}}}
}

/** In-process proof of this actual native compiler invocation only.
 * A JSON receipt, copied object or arbitrary path/hash cannot cause a helper
 * execution in the dormant guarded witness. Durable authorization is separate. */
export function claimDarwinHelperBuildWitness(result){
 const proof=reviewedBuilds.get(result);req(proof&&native()&&!proof.claimed,'Exact unclaimed actual in-process Darwin helper build required');
 const lease=Object.freeze({});proof.claimed=true;helperLeases.set(lease,proof);return lease;
}
/** Compare the actual resolver's private categorical snapshots. A second
 * resolution still independently revalidates source, volume and owned dirs.
 * Synthetic callers cannot create a lease with these values. */
export function sameDarwinHelperLeaseCheckpoints(a,b){
 return !!a&&!!b&&canonical(a.helper)&&a.helper===b.helper&&['helperSha256','sourceProofDigest','volumeDigest','directoryDigest'].every(k=>hex(a[k])&&a[k]===b[k]);
}
export async function resolveDarwinHelperBuildWitness(lease,{signal}={}){
 const proof=helperLeases.get(lease);req(proof&&native(),'Exact actual in-process Darwin helper lease required');
 const stop=AbortSignal.any([AbortSignal.timeout(30000),...(signal?[signal]:[])]),uid=BigInt(process.getuid()),device=BigInt(proof.volume.dev);
 let root,home,base;
 try{
  root=await exactDirectory(proof.pin.root,device,uid,false,true);home=await exactDirectory(proof.home,device,uid,true);base=await exactDirectory(proof.base,device,uid,true);
  req(sameDarwinHelperDirectoryIdentity(proof.rootIdentity,root.identity)&&sameDarwinHelperDirectoryIdentity(proof.homeIdentity,home.identity)&&sameDarwinHelperDirectoryIdentity(proof.baseIdentity,base.identity),'Review helper directory identity replaced');
  req(stableHash(await inspectMacExternalVolume(proof.pin,{signal:stop}))===stableHash(proof.volume),'Review helper external volume changed');
  req(stableHash(await verifyRunnerSource({signal:stop}))===stableHash(proof.sourceProof),'Review helper source closure changed');
  const binary=await lockedHash(proof.output,{signal:stop,maxBytes:16*M,returnProof:true});
  req(binary.sha256===proof.binary.sha256&&same(fileMetadata(binary.stat),fileMetadata(proof.binary.stat))&&await fs.realpath(proof.output)===proof.output,'Review helper binary identity changed');
  await recheck(root,stop);await recheck(home,stop);await recheck(base,stop);await verifyHashProofs([binary],stop);
  req(stableHash(await inspectMacExternalVolume(proof.pin,{signal:stop}))===stableHash(proof.volume),'Review helper external volume changed');stop.throwIfAborted();
  const identityDigest=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,typeof v==='bigint'?String(v):v]));
  return Object.freeze({helper:proof.output,helperSha256:binary.sha256,sourceProofDigest:stableHash(proof.sourceProof),volumeDigest:stableHash(proof.volume),directoryDigest:stableHash([root.identity,home.identity,base.identity].map(identityDigest))});
 }finally{try{await base?.fd.close();}finally{try{await home?.fd.close();}finally{await root?.fd.close();}}}
}
