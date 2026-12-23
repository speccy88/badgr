// Explicit single-file HF GGUF acquisition; no code execution or implicit scheduling. Apache-2.0.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';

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
/** Download one explicitly selected immutable public GGUF within operator caps. No repository code,
 * Python files, split shards, auxiliary weights, network credentials or overwrites. Dry-run creates nothing.
 * A missing publisher SHA must be separately opted into; computed SHA is never called source verification. */
export async function downloadHfGguf({repo,revision,filename,sizeBytes,sha256,destinationRoot,maxDownloadBytes,minDiskBytes=2*GIB,allowMissingChecksum=false,enabled=false,dryRun=true,timeoutMs=1800000,fetchImpl=fetch,signal}={}){
 if(typeof repo!=='string'||repo.length>200||!REPO.test(repo)||repo.includes('..')||typeof revision!=='string'||!REV.test(revision))throw Error('Immutable HF repository and revision required');
 if(typeof filename!=='string'||filename.length>1000||!filename.split('/').every(s=>s&&s!=='.'&&s!=='..'&&/^[A-Za-z0-9_. -]+$/.test(s))||!filename.endsWith('.gguf')||/-\d{5}-of-\d{5}\.gguf$/i.test(filename))throw Error('Select exactly one ordinary single-file GGUF');
 bounded(sizeBytes,4,512*GIB,'expected file size');bounded(maxDownloadBytes,0,512*GIB,'download byte limit');bounded(minDiskBytes,0,1024*GIB,'disk reserve');bounded(timeoutMs,1000,6*3600000,'timeout');
 if(sizeBytes>maxDownloadBytes)throw Error('Artifact exceeds configured download budget');
 if(sha256!==undefined&&sha256!==null&&(typeof sha256!=='string'||!HASH.test(sha256)))throw Error('Invalid publisher SHA-256');
 if(!sha256&&!allowMissingChecksum)throw Error('No publisher checksum; explicit allowMissingChecksum=true needed');
 if(typeof destinationRoot!=='string'||!path.isAbsolute(destinationRoot))throw Error('Explicit existing absolute destination root required');
 const root=await fs.realpath(destinationRoot),rootStat=await fs.stat(root);if(!rootStat.isDirectory())throw Error('Destination root must be a directory');
 const basename=filename.split('/').at(-1);
 const dir=path.join(root,repo.replace('/','--')+'@'+revision.toLowerCase(),createHash('sha256').update(filename).digest('hex').slice(0,16));
 const output=path.join(dir,basename);
 const available=await freeBytes(root);
 const plan={repo,revision:revision.toLowerCase(),filename,sizeBytes,expectedSha256:sha256?.toLowerCase()??null,output,availableBytes:available,maxDownloadBytes,minDiskBytes,dryRun:true,requiredBytes:sizeBytes+minDiskBytes};
 if(dryRun)return plan;
 if(enabled!==true)throw Error('Actual download requires explicit enabled=true');
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 if(deadline.aborted)throw Error('Download cancelled');
 // Check existing directory chain without following any symlink outside the chosen root.
 const relative=path.relative(root,dir).split(path.sep);
 let current=root;
 for(const part of relative){
  current=path.join(current,part);await fs.mkdir(current,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e});
  const st=await fs.lstat(current);if(!st.isDirectory()||st.isSymbolicLink()||await fs.realpath(current)!==current)throw Error('Destination child is not a real local directory');
 }
 try{
  const existing=await inspect(output,sizeBytes,deadline);
  if(!sha256||existing!==sha256.toLowerCase())throw Error('Existing file cannot be accepted without matching publisher checksum; no overwrite');
  return {...plan,dryRun:false,downloadedBytes:0,reused:true,calculatedSha256:existing,sourceChecksumVerified:true};
 }catch(e){if(e.code!=='ENOENT')throw e}
 if(available<sizeBytes+minDiskBytes||await freeBytes(root)<sizeBytes+minDiskBytes)throw Error('Insufficient disk headroom');
 const stage=path.join(dir,'.partial-'+randomUUID()),lock=path.join(dir,'.download.lock');
 let lockFile,fd,reader;
 try{
  lockFile=await fs.open(lock,'wx',0o600);
  // One exact immutable revision, only HTTP 200 and an allowlisted redirect chain.
  let url=new URL(HUB+'/'+repo.split('/').map(encodeURIComponent).join('/')+'/resolve/'+revision+'/'+filename.split('/').map(encodeURIComponent).join('/'));
  let response;
  for(let i=0;i<6;i++){
   if(!trusted(url))throw Error('Untrusted artifact redirect');
   response=await fetchImpl(url.href,{redirect:'manual',headers:{accept:'application/octet-stream','accept-encoding':'identity'},signal:deadline});
   if(response.status>=300&&response.status<400){
    const location=response.headers.get('location');await response.body?.cancel().catch(()=>{});
    if(!location)throw Error('Missing artifact redirect');url=new URL(location,url);response=null;continue;
   }
   break;
  }
  if(!response||response.status!==200){await response?.body?.cancel().catch(()=>{});throw Error('Artifact endpoint did not return HTTP 200')}
  if(response.headers.get('content-encoding')&&!/^identity$/i.test(response.headers.get('content-encoding'))){await response.body?.cancel().catch(()=>{});throw Error('Compressed artifact response rejected')}
  const length=response.headers.get('content-length');if(length!==null&&Number(length)!==sizeBytes){await response.body?.cancel().catch(()=>{});throw Error('Artifact content-length differs from expected size')}
  reader=response.body?.getReader();if(!reader)throw Error('No bounded stream');
  fd=await fs.open(stage,'wx',0o600);
  let bytes=0,magic=Buffer.alloc(0),nextDisk=0;
  const hash=createHash('sha256');
  while(true){
   if(deadline.aborted)throw Error('Download cancelled');
   const {done,value}=await reader.read();if(done)break;
   bytes+=value.byteLength;
   if(bytes>sizeBytes||bytes>maxDownloadBytes)throw Error('Download exceeded exact byte budget');
   if(bytes>=nextDisk){const remain=sizeBytes-bytes;if(await freeBytes(root)<minDiskBytes+remain+value.byteLength)throw Error('Disk reserve crossed');nextDisk=bytes+32*2**20}
   if(magic.length<4)magic=Buffer.concat([magic,Buffer.from(value.subarray(0,4-magic.length))]);if(magic.length===4&&magic.toString('ascii')!=='GGUF')throw Error('Artifact is not GGUF');
   hash.update(value);let offset=0;while(offset<value.byteLength){const {bytesWritten}=await fd.write(value,offset,value.byteLength-offset,null);if(!bytesWritten)throw Error('Artifact write failed');offset+=bytesWritten}
  }
  if(bytes!==sizeBytes||magic.toString('ascii')!=='GGUF')throw Error('Artifact truncated');
  const calculated=hash.digest('hex');if(sha256&&calculated!==sha256.toLowerCase())throw Error('Publisher SHA-256 mismatch');
  await fd.sync();await fd.close();fd=null;
  if(deadline.aborted)throw Error('Download cancelled');
  // link is atomic and never overwrites an existing target.
  await fs.link(stage,output);
  return {...plan,dryRun:false,downloadedBytes:bytes,reused:false,calculatedSha256:calculated,sourceChecksumVerified:Boolean(sha256)};
 }catch(e){if(deadline.aborted)throw Error('Download cancelled or timed out');if(e instanceof TypeError)throw Error('Artifact network/stream failure');throw e}
 finally{
  await reader?.cancel().catch(()=>{});await fd?.close().catch(()=>{});await fs.unlink(stage).catch(()=>{});
  if(lockFile){await lockFile.close().catch(()=>{});await fs.unlink(lock).catch(()=>{})}
 }
}
