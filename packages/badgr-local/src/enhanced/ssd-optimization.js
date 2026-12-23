import {childEnvironment} from './child-environment.js';
// Private per-run n-gram cache staging and process-local disk write cap.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),MIB=2**20;
const reserve=256*MIB;
const WRAPPER='import os,resource,sys; n=int(sys.argv[1]); resource.setrlimit(resource.RLIMIT_FSIZE,(n,n)); os.execvpe(sys.argv[2],sys.argv[2:],os.environ)';
const inside=(root,file)=>{const r=path.relative(root,file);return r&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r);};
async function freeBytes(dir){const s=await fs.statfs(dir);return Number(s.bavail)*Number(s.bsize);}
async function ownedRoot(directory){
 if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('Optimization requires an absolute local cache directory');
 const parent=await fs.realpath(path.dirname(directory)),root=path.join(parent,path.basename(directory));
 await fs.mkdir(root,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 const s=await fs.lstat(root);
 if(!s.isDirectory()||s.isSymbolicLink()||await fs.realpath(root)!==root)throw Error('Optimization directory must be a real directory, never a symlink');
 return root;
}
async function copyStatic(source,target,limit){
 if(typeof source!=='string'||!path.isAbsolute(source))throw Error('Choose an absolute local n-gram cache file from the same model/tokenizer');
 const st=await fs.lstat(source);
 if(!st.isFile()||st.isSymbolicLink()||!st.size||st.size>limit)throw Error('Static n-gram cache is not a bounded regular file or exceeds SSD cap');
 const input=await fs.open(source,constants.O_RDONLY|(constants.O_NOFOLLOW??0));let output;
 try{
  const checked=await input.stat();
  if(checked.ino!==st.ino||checked.dev!==st.dev||checked.size!==st.size||checked.mtimeMs!==st.mtimeMs)throw Error('Static cache changed while opening');
  output=await fs.open(target,'wx',0o600);const hash=createHash('sha256'),buf=Buffer.alloc(MIB);let pos=0;
  while(pos<st.size){const {bytesRead}=await input.read(buf,0,Math.min(MIB,st.size-pos),pos);if(!bytesRead)throw Error('Static cache truncated');hash.update(buf.subarray(0,bytesRead));let off=0;while(off<bytesRead){const {bytesWritten}=await output.write(buf,off,bytesRead-off,pos+off);if(!bytesWritten)throw Error('Static cache write failed');off+=bytesWritten;}pos+=bytesRead;if(pos>limit)throw Error('Static cache crossed cap');}
  const after=await input.stat();if(after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino||after.dev!==st.dev)throw Error('Static cache changed while copying');
  await output.sync();return {sha256:hash.digest('hex'),size:st.size};
 }finally{await output?.close().catch(()=>{});await input.close();}
}
/** opt-in owned scratch cache, no cross-run cache reuse. Dynamic mode requires a proven
 * process-local RLIMIT_FSIZE wrapper; the only allowed write target is one dynamic cache. */
export async function prepareSsdOptimization(options,capabilities,{execImpl=exec}={}){
 if(options?.mode!=='ngram-cache')return null;
 const max=options.maxBytes;
 if(!Number.isSafeInteger(max)||max<4096||max>128*2**30)throw Error('SSD byte cap must be 4 KiB–128 GiB');
 if(options.retain!==undefined&&options.retain!==false)throw Error('Cache retention not supported; per-run staging is removed after verified stop');
 const staticMode=typeof options.staticCachePath==='string'&&options.staticCachePath.length>0;
 if(options.staticSha256!==undefined&&(!staticMode||typeof options.staticSha256!=='string'||!(/^[a-f0-9]{64}$/i.test(options.staticSha256))))throw Error('Invalid expected static n-gram SHA-256');
 if(options.staticCachePath!==undefined&&typeof options.staticCachePath!=='string')throw Error('Invalid static cache file');
 const support=capabilities?.optimizations?.ngramCache;
 if(!staticMode&&/(?:^|\s)8680(?:\s|$)|15f786e/i.test(String(capabilities?.version??'')))throw Error('Installed llama.cpp build 8680 (15f786e65) does not implement dynamic n-gram persistence; select static lookup or no optimization');
 if(staticMode?!support?.static:!support?.dynamic)throw Error('Installed engine does not advertise requested ngram-cache flags');
 if(!staticMode){
  // Pinned llama.cpp 15f786e65 (build 8680) aborts on an absent lookup file and
  // explicitly disables both save flags. A valid empty file cannot manufacture
  // missing persistence support. Static-only lookup has an independent path.
  if(process.platform==='win32')throw Error('Dynamic n-gram cache requires a verified POSIX per-file byte cap; unsupported on Windows');
  try{const r=await execImpl('python3',['-I','-S','-c','import resource; assert hasattr(resource, "RLIMIT_FSIZE"); print("bounded-file")'],{timeout:5000,maxBuffer:4096,env:childEnvironment()});if(!String(r.stdout??'').includes('bounded-file'))throw Error('Cap probe did not return expected evidence');}
  catch{throw Error('Dynamic n-gram cache requires installed python3 with resource.RLIMIT_FSIZE; no automatic installation');}
 }
 const root=await ownedRoot(options.directory);
 if(await freeBytes(root)<max+reserve)throw Error('Insufficient SSD headroom for explicit cache cap and reserve');
 const lockPath=path.join(root,'.badgr-ssd.lock');let lock;
 try{lock=await fs.open(lockPath,'wx',0o600);}catch{throw Error('SSD staging is already locked; inspect previous owned run before retrying');}
 let dir,identity;try{if((await fs.readdir(root)).some(n=>n.startsWith('.badgr-owned-')))throw Error('An earlier owned stage remains; inspect it before retrying');dir=await fs.mkdtemp(path.join(root,'.badgr-owned-'));identity=await fs.lstat(dir);}catch(e){await lock.close();await fs.unlink(lockPath).catch(()=>{});throw e;}
 const filename=staticMode?'static.ngram':'dynamic.ngram',target=path.join(dir,filename);
 let source=null,peak=0,last=null,closed=false,alarm=null,timer=null,inFlight=null;
 try{
  if(staticMode){source=await copyStatic(options.staticCachePath,target,max);if(options.staticSha256&&source.sha256!==options.staticSha256.toLowerCase())throw Error('Static cache SHA-256 mismatch');}
  else{
   // common_ngram_cache_save writes one raw record per map entry with no header;
   // load accepts EOF after zero complete records. An exclusive, zero-byte
   // regular file is the canonical serialized empty map, not an invented sentinel.
   const empty=await fs.open(target,'wx',0o600);try{await empty.sync();}finally{await empty.close();}
  }
 }
 catch(e){await fs.rm(dir,{recursive:true,force:true});await lock.close();await fs.unlink(lockPath).catch(()=>{});throw e;}
 const sample=async()=>{
  if(closed)return last;
  if(await fs.realpath(dir)!==dir||!inside(root,dir))throw Error('Owned optimization directory changed');
  const names=await fs.readdir(dir);if(names.some(n=>n!==filename))throw Error('Unexpected output in bounded optimization stage');
  if(!names.includes(filename))throw Error('Expected owned n-gram cache file missing');
  let bytes=0;
  if(names.includes(filename)){const st=await fs.lstat(target);if(!st.isFile()||st.isSymbolicLink())throw Error('Optimization cache changed into nonregular file');bytes=st.size;}
  const free=await freeBytes(root);
  peak=Math.max(peak,bytes);
  last={mode:staticMode?'ssd-sourced-static-ngram':'cold-dynamic-ngram-persistence',maxBytes:max,bytes,peakBytes:peak,freeBytes:free,sourceSha256:source?.sha256??null,cacheInputBytes:source?.size??0,hardFileCap:!staticMode,ramResidentLookup:true,retained:false,valid:true,persistedBytes:staticMode?null:bytes,persistenceObserved:staticMode?null:bytes>0};
  if(bytes>max||free<reserve){last.valid=false;throw Error('SSD optimization byte cap or free-space reserve crossed');}
  return last;
 };
 const stopMonitor=async()=>{clearInterval(timer);timer=null;await inFlight?.catch(()=>{});};
 const startMonitor=onLimit=>{timer=setInterval(()=>{if(inFlight||closed||alarm)return;inFlight=sample().catch(e=>{alarm=e.message;onLimit(e.message);}).finally(()=>{inFlight=null;});},500);timer.unref?.();};
 const close=async()=>{if(closed)return last;await stopMonitor();try{await sample();}catch(e){alarm??=e.message;}
  closed=true;
  // Cleanup only the exact private directory we created. Never remove the configured root or input.
  const st=await fs.lstat(dir).catch(()=>null);
  let cleaned=false;try{if(st?.isDirectory()&&!st.isSymbolicLink()&&st.ino===identity.ino&&st.dev===identity.dev&&await fs.realpath(dir)===dir&&inside(root,dir)){await fs.rm(dir,{recursive:true,force:true});cleaned=true;}else alarm??='Owned cache directory changed; preserved for inspection';}catch(e){alarm??='Failed to remove owned cache stage';}
  await lock.close().catch(()=>{});if(cleaned)await fs.unlink(lockPath).catch(()=>{});
  last={...last,valid:!alarm&&cleaned,reason:alarm,cleaned,...(!staticMode?{persistenceObserved:!!last?.persistedBytes,persistenceReason:last?.persistedBytes?'Nonempty cache file observed after process shutdown':'No dynamic cache bytes were persisted; SSD persistence was not demonstrated'}:{})};return last;};
 try{await sample();}catch(e){await close();throw e;}
 return {args:['--spec-type','ngram-cache',staticMode?'--lookup-cache-static':'--lookup-cache-dynamic',target],
  wrap(binary,args){return staticMode?{binary,args}:{binary:'python3',args:['-I','-S','-c',WRAPPER,String(max),binary,...args]};},
  sample,startMonitor,close,info:()=>last,alarm:()=>alarm,cwd:dir};
}
