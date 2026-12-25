// SPDX-License-Identifier: Apache-2.0
// Native Apple Silicon external-volume guard. No mounts, installs, writes,
// model downloads or user-file mutation. No fixture injection into production.
import fs from 'node:fs/promises';
import {constants as F} from 'node:fs';
import {posix as path} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
import {parseMacExternalVolumeInfo,validateMacExternalPin} from './mac-engine-review-evidence.js';
import {BackendError} from './runtime.js';
const exec=promisify(execFile),G=2**30;
const fail=m=>{throw new BackendError('resource_limit',m)},req=(x,m)=>{if(!x)fail(m)};
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&typeof process.getuid==='function'&&process.getuid()>0;
const canonical=p=>typeof p==='string'&&path.isAbsolute(p)&&path.normalize(p)===p&&!p.endsWith('/')&&!/[\\\u0000-\u001f\u007f]/.test(p);
const inside=(root,p)=>canonical(p)&&p.startsWith(root+'/');
const snapshot=s=>({dev:s.dev,ino:s.ino,uid:s.uid,mode:s.mode,directory:s.isDirectory(),symlink:s.isSymbolicLink()});
const same=(a,b)=>a&&b&&['dev','ino','uid','mode','directory','symlink'].every(k=>a[k]===b[k]);
const exactStat=p=>fs.lstat(p,{bigint:true});
export const MLX_VOLUME_POLICY=Object.freeze({uuidIntervalMs:2000,uuidDeadlineMs:3000,maxUuidAgeMs:5000,minDiskBytes:4*G});
/** Pure read-only fixture validation. All native observations in production
 * originate from the real held descriptor and named paths, never fixture data. */
export function validateMlxDirectoryIdentity({expected,named,held,uid,privateRoot=false,device=null,allowRootOwner=false,canonicalPath=true}={}){
 const valid=x=>x&&typeof x.dev==='bigint'&&x.dev>=0n&&typeof x.ino==='bigint'&&x.ino>0n&&typeof x.uid==='bigint'&&typeof x.mode==='bigint'&&x.directory===true&&x.symlink===false&&(x.uid===uid||allowRootOwner&&x.uid===0n)&&(x.mode&(privateRoot?0o077n:0o022n))===0n&&(device===null||x.dev===device);
 req(typeof uid==='bigint'&&uid>0n&&canonicalPath===true&&valid(expected)&&valid(named)&&valid(held)&&same(expected,named)&&same(expected,held),'External directory identity, owner, mode or device changed');
 return true;
}
export function verifyMlxVolumeFreshness({lastVerifiedMs,nowMs,failed=false}={}){
 req(!failed&&Number.isFinite(lastVerifiedMs)&&Number.isFinite(nowMs)&&nowMs>=lastVerifiedMs&&nowMs-lastVerifiedMs<=MLX_VOLUME_POLICY.maxUuidAgeMs,'External mount UUID verification stale or failed');
 return true;
}
/** Bound the complete asynchronous UUID check, including filesystem
 * observations. Late success is never accepted; no caller changes the native
 * 3s cap. The task receives the actual cancellation signal. */
export async function boundedMlxUuidCheck(task,{signal}={}){
 const started=performance.now(),stop=AbortSignal.any([AbortSignal.timeout(MLX_VOLUME_POLICY.uuidDeadlineMs),...(signal?[signal]:[])]);
 stop.throwIfAborted();let abort;
 const cancelled=new Promise((_,reject)=>{abort=()=>reject(new BackendError('resource_limit','External mount UUID check timed out or cancelled'));stop.addEventListener('abort',abort,{once:true});if(stop.aborted)abort();});
 try{const value=await Promise.race([Promise.resolve().then(()=>{stop.throwIfAborted();return task(stop)}),cancelled]);stop.throwIfAborted();req(performance.now()-started<=MLX_VOLUME_POLICY.uuidDeadlineMs,'External mount UUID check late success');return value;}finally{stop.removeEventListener('abort',abort);}
}
export class MlxExternalVolume {
 constructor(root,uuid){
  req(native(),'Native unprivileged Apple Silicon required for external volume proof');
  this.pin=validateMacExternalPin({root,uuid});this.root=this.pin.root;this.uuid=this.pin.uuid;this.uid=BigInt(process.getuid());this.rootFd=null;this.storageFd=null;this.lastVerifiedMs=null;this.fullChecks=0;this.failure=null;this.inFlight=null;this.timer=null;this.onFailure=null;
 }
 invalidate(message='External volume proof failed'){
  if(!this.failure){this.failure=message;try{this.onFailure?.(message);}catch{}}
 }
 async namedAnchor(p,fd,expected,{privateRoot=false,device=null,allowRootOwner=false}={}){
  const named=snapshot(await exactStat(p)),held=snapshot(await fd.stat({bigint:true}));
  validateMlxDirectoryIdentity({expected,named,held,uid:this.uid,privateRoot,device,allowRootOwner,canonicalPath:await fs.realpath(p)===p});
  return named;
 }
 async openAnchor(p,{privateRoot=false,device=null,allowRootOwner=false}={}){
  req(canonical(p)&&await fs.realpath(p)===p,'External canonical directory required');const before=snapshot(await exactStat(p));
  req(typeof F.O_DIRECTORY==='number'&&typeof F.O_NOFOLLOW==='number','Native nofollow directory handle unavailable');
  const fd=await fs.open(p,F.O_RDONLY|F.O_DIRECTORY|F.O_NOFOLLOW|(F.O_NONBLOCK??0));
  try{await this.namedAnchor(p,fd,before,{privateRoot,device,allowRootOwner});return {fd,before};}catch(e){await fd.close();throw e;}
 }
 async bindStorageRoot(p,signal){
  signal?.throwIfAborted();req(inside(this.root,p)&&this.rootFd,'External storage root required');
  if(this.storageFd){req(this.storageRoot===p,'External storage root changed');await this.fastVerify(signal);return;}
  const anchor=await this.openAnchor(p,{privateRoot:true,device:this.dev});this.storageRoot=p;this.storageFd=anchor.fd;this.storageProof=anchor.before;
  await this.fastVerify(signal);
 }
 async fastVerify(signal,{allowStale=false}={}){
  try{
   signal?.throwIfAborted();req(!this.failure&&this.rootFd&&this.rootProof,'Held external volume proof unavailable');
   const parent=await exactStat('/Volumes');req(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.dev!==this.dev,'External mount replaced by internal path');
   await this.namedAnchor(this.root,this.rootFd,this.rootProof,{device:this.dev,allowRootOwner:true});
   if(this.storageFd){await this.namedAnchor(this.storageRoot,this.storageFd,this.storageProof,{privateRoot:true,device:this.dev});const st=await fs.statfs(this.storageRoot);req(Number(st.bavail)*Number(st.bsize)>=MLX_VOLUME_POLICY.minDiskBytes,'External storage reserve lost');}
   if(!allowStale)verifyMlxVolumeFreshness({lastVerifiedMs:this.lastVerifiedMs,nowMs:performance.now(),failed:!!this.failure});
   signal?.throwIfAborted();return this;
  }catch(e){if(!signal?.aborted)this.invalidate();throw e;}
 }
 async directory(p,{expected=null,privateRoot=false}={}){
  req(inside(this.root,p)&&this.rootFd,'External canonical directory required');const a=await this.openAnchor(p,{device:this.dev,privateRoot});try{if(expected)await this.namedAnchor(p,a.fd,expected,{device:this.dev,privateRoot});return a.before;}finally{await a.fd.close();}
 }
 async verify(signal){
  signal?.throwIfAborted();req(!this.failure,'External volume proof previously failed');
  if(this.inFlight){await this.inFlight;signal?.throwIfAborted();return this.fastVerify(signal);}
  const running=(async()=>{try{const result=await boundedMlxUuidCheck(async stop=>{
    if(!this.rootFd){const anchor=await this.openAnchor(this.root,{allowRootOwner:true});if(stop.aborted||this.failure){await anchor.fd.close();stop.throwIfAborted();fail('External volume proof previously failed');}this.rootFd=anchor.fd;this.rootProof=anchor.before;this.dev=anchor.before.dev;}
    await this.fastVerify(stop,{allowStale:true});
    const tool='/usr/sbin/diskutil',ts=await fs.lstat(tool);req(ts.isFile()&&!ts.isSymbolicLink()&&ts.uid===0&&(ts.mode&0o022)===0&&await fs.realpath(tool)===tool,'Native diskutil unavailable');
    const r=await exec(tool,['info','-plist',this.root],{timeout:MLX_VOLUME_POLICY.uuidDeadlineMs,maxBuffer:65536,signal:stop,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
    parseMacExternalVolumeInfo(String(r.stdout),this.pin);await this.fastVerify(stop,{allowStale:true});stop.throwIfAborted();
    req(!this.failure,'External volume proof previously failed');return this;
  },{signal});this.lastVerifiedMs=performance.now();this.fullChecks++;return result;}catch(e){if(!signal?.aborted)this.invalidate(/timed out|late success/i.test(String(e?.message))?'External mount UUID verification deadline exceeded':'Exact external mount UUID or ownership proof unavailable');throw new BackendError('resource_limit','Exact external mount UUID, ownership or deadline proof unavailable');}})();
  this.inFlight=running;try{return await running;}finally{if(this.inFlight===running)this.inFlight=null;}
 }
 startPeriodic({signal,onFailure}={}){
  req(!this.timer&&typeof onFailure==='function'&&!this.failure,'External periodic proof unavailable');this.onFailure=onFailure;
  const tick=()=>{if(signal?.aborted||this.failure)return;void this.verify(signal).catch(()=>{if(!signal?.aborted)this.invalidate();});};
  this.timer=setInterval(tick,MLX_VOLUME_POLICY.uuidIntervalMs);this.timer.unref?.();
 }
 async stopPeriodic(){clearInterval(this.timer);this.timer=null;this.onFailure=null;try{await this.inFlight;}catch{}}
 async close(){await this.stopPeriodic();const storage=this.storageFd,root=this.rootFd;this.storageFd=null;this.rootFd=null;this.storageProof=null;this.rootProof=null;this.lastVerifiedMs=null;try{await storage?.close();}finally{await root?.close();}}
 status(){return {schemaVersion:1,heldRoot:!!this.rootFd,heldStorage:!!this.storageFd,fullUuidChecks:this.fullChecks,uuidFresh:this.lastVerifiedMs!==null&&!this.failure&&performance.now()-this.lastVerifiedMs<=MLX_VOLUME_POLICY.maxUuidAgeMs,failed:!!this.failure};}
}
