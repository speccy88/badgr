import {exactStat,sameMetadata,canonicalPathEqual} from './file-identity.js';
// Explicit single-file HF GGUF acquisition; no code execution or implicit scheduling. Apache-2.0.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,constants} from 'node:fs';

const HUB='https://huggingface.co',GIB=2**30;
const HASH=/^[a-f0-9]{64}$/i,REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i,REPO=/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
function bounded(x,min,max,label){if(!Number.isSafeInteger(x)||x<min||x>max)throw Error('Invalid '+label);return x}
function trusted(url){return url.protocol==='https:'&&!url.username&&!url.password&&url.port===''&&(url.hostname==='huggingface.co'||url.hostname.endsWith('.huggingface.co')||url.hostname.endsWith('.hf.co'))}
async function freeBytes(dir){const s=await fs.statfs(dir);return Number(s.bavail)*Number(s.bsize)}
async function inspect(file,size,signal){
 const st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size!==size)throw Error('Existing target differs in type or size');
 const hash=createHash('sha256');let n=0,magic=Buffer.alloc(0);
 for await(const b of createReadStream(file,{signal})){if(magic.length<4)magic=Buffer.concat([magic,b.subarray(0,4-magic.length)]);n+=b.length;hash.update(b);}
 if(n!==size||magic.toString('ascii')!=='GGUF')throw Error('Artifact size or GGUF format check failed');
 return hash.digest('hex');
}
// Same exact ordinary downloader path policy, shared with non-mutating admission.
export function isOrdinarySingleFileGguf(filename){return typeof filename==='string'&&filename.length<=1000&&filename.split('/').every(s=>s&&s!=='.'&&s!=='..'&&/^[A-Za-z0-9_. -]+$/.test(s))&&filename.endsWith('.gguf')&&!/-\d{5}-of-\d{5}\.gguf$/i.test(filename);}
/** Download one explicitly selected immutable public GGUF within operator caps. No repository code,
 * Python files, split shards, auxiliary weights, network credentials or overwrites. Dry-run creates nothing.
 * A missing publisher SHA must be separately opted into; computed SHA is never called source verification. */
export async function downloadHfGguf({repo,revision,filename,sizeBytes,sha256,destinationRoot,maxDownloadBytes,maxTransferBytes=maxDownloadBytes,minDiskBytes=2*GIB,allowMissingChecksum=false,enabled=false,dryRun=true,timeoutMs=1800000,resume=false,fetchImpl=fetch,signal,assertManagedMutation}={}){
 if(typeof repo!=='string'||repo.length>200||!REPO.test(repo)||repo.includes('..')||typeof revision!=='string'||!REV.test(revision))throw Error('Immutable HF repository and revision required');
 if(!isOrdinarySingleFileGguf(filename))throw Error('Select exactly one ordinary single-file GGUF');
 bounded(sizeBytes,4,512*GIB,'expected file size');bounded(maxDownloadBytes,0,512*GIB,'download byte limit');bounded(maxTransferBytes,0,maxDownloadBytes,'transfer byte limit');bounded(minDiskBytes,0,1024*GIB,'disk reserve');bounded(timeoutMs,1000,6*3600000,'timeout');
 if(sizeBytes>maxDownloadBytes)throw Error('Artifact exceeds configured download budget');
 if(sha256!==undefined&&sha256!==null&&(typeof sha256!=='string'||!HASH.test(sha256)))throw Error('Invalid publisher SHA-256');
 if(typeof resume!=='boolean'||resume&&!sha256)throw Error('Resumable download requires an immutable publisher SHA-256');
 if(!sha256&&!allowMissingChecksum)throw Error('No publisher checksum; explicit allowMissingChecksum=true needed');
 if(typeof destinationRoot!=='string'||!path.isAbsolute(destinationRoot))throw Error('Explicit existing absolute destination root required');
 const root=await fs.realpath(destinationRoot),rootStat=await fs.stat(root);if(!rootStat.isDirectory())throw Error('Destination root must be a directory');
 const basename=filename.split('/').at(-1);
 const dir=path.join(root,repo.replace('/','--')+'@'+revision.toLowerCase(),createHash('sha256').update(filename).digest('hex').slice(0,16));
 const output=path.join(dir,basename);
 const available=await freeBytes(root);
 const plan={repo,revision:revision.toLowerCase(),filename,sizeBytes,expectedSha256:sha256?.toLowerCase()??null,output,availableBytes:available,maxDownloadBytes,maxTransferBytes,minDiskBytes,dryRun:true,requiredBytes:sizeBytes+minDiskBytes,resume};
 if(dryRun)return plan;
 if(enabled!==true)throw Error('Actual download requires explicit enabled=true');
 if(assertManagedMutation!==undefined&&typeof assertManagedMutation!=='function')throw Error('Invalid internal managed acquisition guard');
 assertManagedMutation?.();
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 if(deadline.aborted)throw Error('Download cancelled');
 // Check existing directory chain without following any symlink outside the chosen root.
 const relative=path.relative(root,dir).split(path.sep);
 let current=root;
 for(const part of relative){
  current=path.join(current,part);await fs.mkdir(current,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e});
  const st=await fs.lstat(current);if(!st.isDirectory()||st.isSymbolicLink()||!canonicalPathEqual(await fs.realpath(current),current))throw Error('Destination child is not a real local directory');
 }
 try{
  const existing=await inspect(output,sizeBytes,deadline);
  if(!sha256||existing!==sha256.toLowerCase())throw Error('Existing file cannot be accepted without matching publisher checksum; no overwrite');
  return {...plan,dryRun:false,downloadedBytes:0,resumedBytes:0,reused:true,calculatedSha256:existing,sourceChecksumVerified:true};
 }catch(e){if(e.code!=='ENOENT')throw e}
 const stage=path.join(dir,resume?'.resume-'+sha256.toLowerCase():'.partial-'+randomUUID()),lock=path.join(dir,'.download.lock');
 let lockFile,fd,reader,stageOwned=false,keepPartial=false,received=0,resumedBytes=0;
 const invalid=message=>Object.assign(new Error(message),{invalidArtifact:true});
 const cancelled=()=>Object.assign(new Error('Download cancelled or timed out'),{retryable:true});
 const hash=createHash('sha256');let bytes=0,magic=Buffer.alloc(0),nextDisk=0;
 try{
  lockFile=await fs.open(lock,'wx',0o600);
  // Resume only an exact publisher-digest-named regular file in the verified artifact directory.
  if(resume){
   try{
    const before=await exactStat(o=>fs.lstat(stage,o));
    if(!before.isFile()||before.isSymbolicLink())throw invalid('Resume path is not a regular file; refusing to follow it');
    stageOwned=true;
    if(before.size<0||before.size>sizeBytes)throw invalid('Resume prefix exceeds expected artifact size');
    fd=await fs.open(stage,constants.O_RDWR|(constants.O_NOFOLLOW??0));
    const opened=await exactStat(o=>fd.stat(o));
    if(!sameMetadata(opened,before))throw invalid('Resume prefix changed while opening');
    const chunk=Buffer.alloc(1024*1024);
    while(bytes<before.size){
     if(deadline.aborted)throw cancelled();
     const {bytesRead}=await fd.read(chunk,0,Math.min(chunk.length,before.size-bytes),bytes);
     if(!bytesRead)throw invalid('Resume prefix truncated');
     const piece=chunk.subarray(0,bytesRead);
     if(magic.length<4)magic=Buffer.concat([magic,piece.subarray(0,4-magic.length)]);
     if(magic.length===4&&magic.toString('ascii')!=='GGUF')throw invalid('Resume prefix is not GGUF');
     hash.update(piece);bytes+=bytesRead;
    }
    const after=await exactStat(o=>fd.stat(o));
    if(!sameMetadata(after,before))throw invalid('Resume prefix changed during hashing');
    // A prefix smaller than the format magic is not safe to keep between runs.
    if(bytes>0&&bytes<4)throw invalid('Resume prefix is smaller than GGUF magic');
    resumedBytes=bytes;
   }catch(e){if(e.code!=='ENOENT')throw e;}
  }
  if(!fd){fd=await fs.open(stage,'wx',0o600);stageOwned=true;}
  if(bytes<sizeBytes){
   if(sizeBytes-bytes>maxTransferBytes)throw Object.assign(new Error('Remaining bytes exceed this cycle transfer budget'),{retryable:true});
   if(await freeBytes(root)<sizeBytes-bytes+minDiskBytes)throw Object.assign(new Error('Insufficient disk headroom'),{retryable:true});
   // Pin a single immutable revision. A nonempty prefix requires a precisely honored HTTP range.
   let url=new URL(HUB+'/'+repo.split('/').map(encodeURIComponent).join('/')+'/resolve/'+revision+'/'+filename.split('/').map(encodeURIComponent).join('/'));
   let response;
   const headers={accept:'application/octet-stream','accept-encoding':'identity',...(bytes?{range:'bytes='+bytes+'-'}:{})};
   for(let i=0;i<6;i++){
    if(!trusted(url))throw invalid('Untrusted artifact redirect');
    if(deadline.aborted)throw cancelled();
    assertManagedMutation?.();response=await fetchImpl(url.href,{redirect:'manual',headers,signal:deadline});
    if(response.status>=300&&response.status<400){
     const location=response.headers.get('location');await response.body?.cancel().catch(()=>{});
     if(!location)throw invalid('Missing artifact redirect');url=new URL(location,url);response=null;continue;
    }
    break;
   }
   const expectedStatus=bytes?206:200;
   if(!response||response.status!==expectedStatus){
    const status=response?.status;await response?.body?.cancel().catch(()=>{});
    if([408,429,500,502,503,504].includes(status))throw Object.assign(new Error('Transient artifact HTTP '+status),{retryable:true});
    throw invalid(bytes?'Artifact endpoint refused exact Range (HTTP 206 required)':'Artifact endpoint did not return HTTP 200');
   }
   if(response.headers.get('content-encoding')&&!/^identity$/i.test(response.headers.get('content-encoding'))){await response.body?.cancel().catch(()=>{});throw invalid('Compressed artifact response rejected');}
   if(bytes){
    const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')??'');
    if(!range||Number(range[1])!==bytes||Number(range[2])!==sizeBytes-1||Number(range[3])!==sizeBytes){await response.body?.cancel().catch(()=>{});throw invalid('Artifact Content-Range differs from exact remaining bytes');}
   }
   const length=response.headers.get('content-length');if(length!==null&&Number(length)!==sizeBytes-bytes){await response.body?.cancel().catch(()=>{});throw invalid('Artifact content-length differs from expected size');}
   reader=response.body?.getReader();if(!reader)throw invalid('No bounded stream');
   nextDisk=bytes;
   while(true){
    if(deadline.aborted)throw cancelled();
    const {done,value}=await reader.read();if(done)break;
    received+=value.byteLength;
    if(bytes+value.byteLength>sizeBytes||received>maxTransferBytes)throw invalid('Download exceeded exact byte budget');
    const next=bytes+value.byteLength;
    if(next>=nextDisk){const remain=sizeBytes-next;if(await freeBytes(root)<minDiskBytes+remain+value.byteLength)throw Object.assign(new Error('Disk reserve crossed'),{retryable:true});nextDisk=next+32*2**20;}
    if(magic.length<4)magic=Buffer.concat([magic,Buffer.from(value.subarray(0,4-magic.length))]);
    if(magic.length===4&&magic.toString('ascii')!=='GGUF')throw invalid('Artifact is not GGUF');
    hash.update(value);
    let offset=0;while(offset<value.byteLength){const {bytesWritten}=await fd.write(value,offset,value.byteLength-offset,bytes+offset);if(!bytesWritten)throw Error('Artifact write failed');offset+=bytesWritten;}
    bytes=next;
   }
  }
  if(deadline.aborted)throw cancelled();
  if(bytes!==sizeBytes||magic.toString('ascii')!=='GGUF')throw invalid('Artifact truncated');
  const calculated=hash.digest('hex');if(sha256&&calculated!==sha256.toLowerCase())throw invalid('Publisher SHA-256 mismatch');
  await fd.sync();
  const written=await exactStat(o=>fd.stat(o)),actual=await exactStat(o=>fs.lstat(stage,o));
  if(!actual.isFile()||actual.isSymbolicLink()||written.size!==sizeBytes||!sameMetadata(actual,written))throw invalid('Staged artifact changed before publication');
  await fd.close();fd=null;
  if(deadline.aborted)throw cancelled();
  // Atomic link never overwrites output. Only a verified complete artifact is exposed.
  assertManagedMutation?.();await fs.link(stage,output);
  return {...plan,dryRun:false,downloadedBytes:received,resumedBytes,reused:false,calculatedSha256:calculated,sourceChecksumVerified:Boolean(sha256)};
 }catch(e){
  const transient=!e.invalidArtifact&&(deadline.aborted||e.retryable||['ENOSPC','EDQUOT'].includes(e.code)||e instanceof TypeError||['AbortError','TimeoutError'].includes(e.name));
  if(resume&&stageOwned&&transient){
   try{
    await fd?.sync();
    const st=await fs.lstat(stage);
    if(st.isFile()&&!st.isSymbolicLink()&&st.size>=4&&st.size<=sizeBytes){
     const check=await fs.open(stage,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
     try{const buf=Buffer.alloc(4),{bytesRead}=await check.read(buf,0,4,0);keepPartial=bytesRead===4&&buf.toString('ascii')==='GGUF';}finally{await check.close();}
    }
   }catch{/* Do not retain an unverified prefix. */}
  }
  const error=deadline.aborted&&!e.invalidArtifact?new Error('Download cancelled or timed out'):e instanceof TypeError?new Error('Artifact network/stream failure'):e;
  error.downloadedBytes=received;error.resumedBytes=resumedBytes;error.partialPreserved=keepPartial;
  throw error;
 }finally{
  await reader?.cancel().catch(()=>{});await fd?.close().catch(()=>{});
  // Never unlink a deterministic path if another process owns the download lock.
  if(lockFile&&stageOwned&&!keepPartial)await fs.unlink(stage).catch(()=>{});
  if(lockFile){await lockFile.close().catch(()=>{});await fs.unlink(lock).catch(()=>{})}
 }
}
