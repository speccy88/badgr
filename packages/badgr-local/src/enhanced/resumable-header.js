// Read-only bounded GGUF metadata recovery from a known immutable acquisition.
// The partial remains unverified publisher data until final full SHA-256.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {downloadHfGguf} from './hf-download.js';
import {parseGgufBuffer,fromGguf} from './gguf.js';
import {inspectWindowsPrivatePaths,windowsAncestorRequests} from './windows-private-path.js';
import {exactStat,hasExactWindowsIdentity,metadataIdentity,sameMetadata,sameFullMetadata,canonicalPathEqual,normalWindowsPath} from './file-identity.js';
const MIB=2**20,MAX=64*MIB;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const fields=['architecture','layers','hiddenSize','attentionHeads','kvHeads','keyHeadDim','valueHeadDim','keyHeadDimSwa','valueHeadDimSwa','contextLength','vocabSize','slidingWindow','slidingWindowPattern','shortconvCacheLength','doryInputLayers','doryRecurrentLayers','doryOutputLayers','doryDefaultLoops','doryLayerPattern','doryDefaultKvMode','doryMaxLoops','dorySsmConvKernel','dorySsmInnerSize','dorySsmStateSize','dorySsmTimeStepRank','dorySsmGroupCount','dorySsmHouseholderCount','experts','activeExperts'];
const same=sameFullMetadata;
const win=process.platform==='win32';
const canonicalEqual=canonicalPathEqual;
const stableWindowsIdentity=hasExactWindowsIdentity;
const lstat=p=>exactStat(options=>fs.lstat(p,options));
const handleStat=h=>exactStat(options=>h.stat(options));
const safeFile=(st,uid,max)=>st.isFile()&&!st.isSymbolicLink()&&(win?stableWindowsIdentity(st):st.uid===uid)&&st.nlink===1&&st.size>=4&&st.size<=max;
const safeDirectory=(st,uid)=>st.isDirectory()&&!st.isSymbolicLink()&&(win?stableWindowsIdentity(st):st.uid===uid&&(st.mode&0o022)===0);
const noFollow=constants.O_NOFOLLOW??0;
const blocked=(reason)=>Object.assign(new Error(reason),{prefixBlockReason:reason});
function result(status,reason,other={}){return {status,reason,publisherShaVerified:false,provisional:true,...other};}
async function locate(variant,managed,owned=null){
 if(!win&&(typeof process.getuid!=='function'||!constants.O_NOFOLLOW))throw Error('No secure no-follow prefix inspection on this platform');
 const uid=win?null:process.getuid(),f=variant.files?.[0],sha=f?.sha256;
 if(variant.source!=='huggingface'||variant.gated===true||variant.private===true||variant.format!=='gguf'||variant.complete!==true||variant.files?.length!==1||!positive(variant.weightBytes)||f.sizeBytes!==variant.weightBytes||!(/^[a-f0-9]{64}$/i.test(sha??'')))throw Error('Not an exact public immutable single-file GGUF descriptor');
 const managedStat=await lstat(managed).catch(()=>{throw blocked('prefix-root-native-identity-unavailable')});
 if(!safeDirectory(managedStat,uid))throw blocked('prefix-root-identity-unverified');
 const realRoot=await fs.realpath(managed),root=win?normalWindowsPath(realRoot):realRoot;if(!root)throw blocked('prefix-root-canonical-drive-path-unverified');
 const aclPaths=win?[...windowsAncestorRequests(root),{file:root,directory:true,policy:'managed'}]:[];
 const plan=await downloadHfGguf({repo:variant.repo,revision:variant.revision,filename:f.path,sizeBytes:variant.weightBytes,sha256:sha,destinationRoot:managed,maxDownloadBytes:variant.weightBytes,minDiskBytes:0,resume:true,dryRun:true});
 const output=win?normalWindowsPath(plan.output):plan.output;if(!root||!output)throw blocked('prefix-canonical-drive-path-unverified');
 const directory=path.dirname(output),target=owned?output:path.join(directory,'.resume-'+sha.toLowerCase()),relative=path.relative(root,directory);
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Error('Prefix outside managed root');
 let current=root;
 for(const child of relative.split(path.sep)){
  current=path.join(current,child);
  const st=await lstat(current).catch(()=>{throw blocked('prefix-parent-native-identity-unavailable')});
  if(!safeDirectory(st,uid))throw blocked('prefix-parent-stat-unverified');
  if(!canonicalEqual(await fs.realpath(current),current))throw blocked('prefix-parent-canonical-path-unverified');
  if(win)aclPaths.push({file:current,directory:true,policy:'managed'});
 }
 try{await fs.lstat(path.join(directory,'.download.lock'));throw Error('Partial acquisition is active or locked');}catch(e){if(e.code!=='ENOENT')throw e;}
 const stat=await lstat(target).catch(()=>{throw blocked('prefix-file-native-identity-unavailable')});
 if(!safeFile(stat,uid,variant.weightBytes))throw blocked('prefix-file-stat-unverified');
 if(!canonicalEqual(await fs.realpath(target),target))throw blocked('prefix-file-canonical-path-unverified');
 if(win){const acl=await inspectWindowsPrivatePaths([...aclPaths,{file:target,directory:false,policy:'managed'}]);if(!acl.allowed)throw blocked(acl.reason);}
 if(owned&&(owned.deletedAt||!canonicalEqual(owned.file,target)||owned.sha256!==sha.toLowerCase()||owned.size!==variant.weightBytes||!sameMetadata(stat,owned)))throw Error('Full artifact does not match exact recorded ownership');
 return {target,stat,uid};
}
function identity(st){return {...metadataIdentity(st),ctimeMs:st.ctimeMs,...(st.ctimeNs!==undefined?{ctimeNs:st.ctimeNs}:{})};}
/** Return only structurally verified prefix length; never invent an owned
 * prefix from a path outside the immutable acquisition descriptor. */
export async function inspectResumablePrefixBytes(variant,managed){
 let h;
 try{
  const found=await locate(variant,managed);
  h=await fs.open(found.target,constants.O_RDONLY|noFollow);
  const st=await handleStat(h);if(!safeFile(st,found.uid,variant.weightBytes)||!same(st,found.stat))return 0;
  const b=Buffer.alloc(4),read=await h.read(b,0,4,0);
  const after=await locate(variant,managed);
  return read.bytesRead===4&&b.toString('ascii')==='GGUF'&&same(await handleStat(h),st)&&same(after.stat,st)?st.size:0;
 }catch{return 0;}
 finally{await h?.close().catch(()=>{});}
}
/** Before network acquisition, confirm the provisional source is still the same
 * exact owned regular inode. No unrelated paths or model content are opened. */
export async function revalidateResumableHeaderSource(variant,managed,observed){
 try{const found=await locate(variant,managed);return !!observed&&same(found.stat,observed);}
 catch{return false;}
}
// Compare exact shape semantics, not storage representation. Older catalogue
// entries from Gemma4 HF config stored head_dim (SWA) under the unsuffixed
// names. Only reinterpret that legacy pair when the exact header explicitly
// supplies both matching SWA lengths. A header-derived pin is never rewritten.
export function comparePinnedShape(pin={},header={}){
 // discovery.js also explicitly labels a retrieved immutable base config
 // base-model-config@<SHA>; it has the same legacy fromConfig semantics.
 // Never recognize an arbitrary/prefix-only provenance label or a complete
 // GGUF-derived pin as legacy configuration metadata.
 const configSource=pin.metadataSource==='model-config'||(typeof pin.metadataSource==='string'&&/^base-model-config@(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(pin.metadataSource));
 const oldGemma4=configSource&&pin.metadataComplete!==true&&header.metadataComplete===true&&/^gemma4(?:_text)?$/.test(pin.architecture??'')&&header.architecture==='gemma4'&&!pin.headDimensionSemantics&&pin.keyHeadDimSwa==null&&pin.valueHeadDimSwa==null;
 const legacy=oldGemma4&&positive(pin.keyHeadDim)&&positive(pin.valueHeadDim)&&pin.keyHeadDim===header.keyHeadDimSwa&&pin.valueHeadDim===header.valueHeadDimSwa;
 const normalized=legacy?{...pin,keyHeadDim:null,valueHeadDim:null,keyHeadDimSwa:pin.keyHeadDim,valueHeadDimSwa:pin.valueHeadDim}:pin;
 const equal=(a,b,key)=>{
  if(key==='architecture'&&/^gemma4(?:_text)?$/.test(a)&&/^gemma4(?:_text)?$/.test(b))return true;
  if(key==='slidingWindowPattern'&&Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>[0,1,false,true].includes(x)&&[0,1,false,true].includes(b[i])&&Number(x)===Number(b[i]));
  if(key==='kvHeads'||key==='attentionHeads'||key==='keyHeadDim'||key==='valueHeadDim'){
   if(Array.isArray(a)&&!Array.isArray(b))return a.length===header.layers&&a.every(x=>x===b);
   if(Array.isArray(b)&&!Array.isArray(a))return b.length===header.layers&&b.every(x=>x===a);
  }
  return JSON.stringify(a)===JSON.stringify(b);
 };
 const conflicts=fields.filter(k=>normalized[k]!=null&&(header[k]!=null?!equal(normalized[k],header[k],k):(['keyHeadDimSwa','valueHeadDimSwa','shortconvCacheLength'].includes(k)||k.startsWith('dory'))));
 // Explicit full/SWA layer types are also a shape pin when both are known.
 if(Array.isArray(normalized.layerTypes)&&Array.isArray(header.slidingWindowPattern)&&normalized.layerTypes.length===header.layers&&normalized.layerTypes.every(t=>t==='full'||t==='sliding')&&!equal(normalized.layerTypes.map(t=>t==='sliding'),header.slidingWindowPattern,'slidingWindowPattern')&&!conflicts.includes('slidingWindowPattern'))conflicts.push('slidingWindowPattern');
 if(normalized.architecture==='lfm3'&&Array.isArray(normalized.layerTypes)&&!equal(normalized.layerTypes,header.layerTypes,'layerTypes'))conflicts.push('layerTypes');
 return conflicts;
}

async function inspectHeader(variant,managed,{maxBytes=MAX,owned=null}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<24||maxBytes>MAX)throw Error('Invalid prefix header read budget');
 let handle;
 try{
  const found=await locate(variant,managed,owned);
  handle=await fs.open(found.target,constants.O_RDONLY|noFollow);
  const opened=await handleStat(handle);
  if(!safeFile(opened,found.uid,variant.weightBytes)||!same(opened,found.stat))return result('blocked','prefix-identity-changed');
  if(opened.size<24)return result('incomplete','prefix-header-truncated',{bytesRead:opened.size});
  const limit=Math.min(opened.size,maxBytes),sizes=[4*MIB,16*MIB,MAX].map(n=>Math.min(n,limit)).filter((x,i,a)=>a.indexOf(x)===i);
  let parsed=null,bytesRead=0,buffer=Buffer.alloc(0);
  for(const size of sizes){
   // Grow only to the needed bounded size; reuse already read prefix bytes.
   const next=Buffer.alloc(size);buffer.copy(next);buffer=next;
   while(bytesRead<size){const r=await handle.read(buffer,bytesRead,size-bytesRead,bytesRead);if(!r.bytesRead)break;bytesRead+=r.bytesRead;}
   if(bytesRead!==size)return result('blocked','prefix-read-truncated');
   try{parsed=parseGgufBuffer(buffer);}
   catch{return result('blocked','invalid-gguf-header',{bytesRead});}
   if(parsed.complete)break;
   if(!/outside bounded header/.test(parsed.warning??''))return result('blocked','invalid-gguf-header',{bytesRead});
  }
  const after=await handleStat(handle),pathAfter=await locate(variant,managed,owned);
  if(!same(after,opened)||!same(pathAfter.stat,opened))return result('blocked','prefix-identity-changed');
  if(!parsed?.complete)return result('incomplete','bounded-header-incomplete',{bytesRead,prefixBytes:opened.size});
  if(parsed.tensors<1||Number(parsed.kv['split.count']??1)!==1)return result('blocked','not-single-file-gguf',{bytesRead});
  const shape=fromGguf(parsed);
  if(typeof shape.architecture!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(shape.architecture)||!positive(shape.layers)||!positive(shape.contextLength)||!positive(shape.vocabSize))return result('incomplete','required-header-shape-unavailable',{bytesRead});
  const conflicts=comparePinnedShape(variant.shape,shape);
  if(conflicts.length)return result('blocked','pinned-header-shape-conflict',{bytesRead,conflicts});
  return result('complete',null,{bytesRead,prefixBytes:opened.size,identity:identity(opened),shape:{...shape,metadataSource:owned?'gguf-owned-header':'gguf-resumable-prefix',metadataComplete:true,metadataTrust:owned?'prior-owned-inode-fit-only-publisher-revalidation-required':'provisional-unverified-prefix'}});
 }catch(e){return result('blocked',e?.prefixBlockReason??'prefix-not-owned-canonical-regular-file');}
 finally{await handle?.close().catch(()=>{});}
}

export function inspectResumableHeader(variant,managed,options={}){return inspectHeader(variant,managed,options);}
export function inspectOwnedGgufHeader(variant,managed,entry,options={}){return inspectHeader(variant,managed,{...options,owned:entry});}
export async function revalidateOwnedGgufHeaderSource(variant,managed,entry,observed){
 try{const found=await locate(variant,managed,entry);return !!observed&&same(found.stat,observed);}
 catch{return false;}
}
