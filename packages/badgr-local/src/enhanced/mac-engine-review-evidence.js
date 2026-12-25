// SPDX-License-Identifier: Apache-2.0
// Private metadata-only Apple Silicon external-volume proof. No model launch,
// filesystem mutation, arbitrary command, credential lookup or cleanup.
import fs from 'node:fs/promises';
import {constants as F} from 'node:fs';
import {posix as path} from 'node:path'; // Darwin proof paths are always POSIX, including portable review fixtures.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {stableHash} from './store.js';
import {exactStat,metadataIdentity,sameMetadata,sameFullMetadata} from './file-identity.js';
import {downloadHfGguf,isOrdinarySingleFileGguf} from './hf-download.js';
import {fromGguf,readBoundedGgufMetadata} from './gguf.js';
import {comparePinnedShape} from './resumable-header.js';
const exec=promisify(execFile),G=2**30,M=2**20;
const req=(v,m)=>{if(!v)throw Error(m)},hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),uuid=v=>typeof v==='string'&&/^[A-Fa-f0-9]{8}-(?:[A-Fa-f0-9]{4}-){3}[A-Fa-f0-9]{12}$/.test(v),canonical=v=>typeof v==='string'&&path.isAbsolute(v)&&path.normalize(v)===v&&!v.endsWith('/')&&!/[\\\u0000-\u001f\u007f]/.test(v),inside=(root,p)=>canonical(p)&&p.startsWith(root+path.sep);
const equal=(a,b)=>stableHash(a??null)===stableHash(b??null);
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&Number.isInteger(process.getuid?.())&&process.getuid()>0;
const shape=(p,fields)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).sort().join(',')===fields.split(',').sort().join(',');
export function validateMacExternalPin(pin){req(shape(pin,'root,uuid')&&canonical(pin.root)&&path.dirname(pin.root)==='/Volumes'&&uuid(pin.uuid),'exact-external-volume-pin-required');return {...pin,uuid:pin.uuid.toUpperCase()};}
/** Strict small subset of diskutil plist, not a general XML parser. Exact
 * unique cells only, no external entities or nested-value interpretation. */
export function parseMacExternalVolumeInfo(xml,pin0){
 const pin=validateMacExternalPin(pin0);
 req(typeof xml==='string'&&Buffer.byteLength(xml)>0&&Buffer.byteLength(xml)<=65536&&!/<!ENTITY|<!\[CDATA\[/i.test(xml),'bounded-diskutil-info-required');
 function cell(name,type){
  const occurrences=[...xml.matchAll(new RegExp('<key>\\s*'+name+'\\s*</key>','g'))];req(occurrences.length===1,'diskutil-field-missing-or-ambiguous:'+name);
  const suffix=xml.slice(occurrences[0].index+occurrences[0][0].length);
  const value=type==='string'?/^\s*<string>([^<>&]*)<\/string>/.exec(suffix)?.[1]:/^\s*<(true|false)\s*\/>/.exec(suffix)?.[1];
  req(value!==undefined,'diskutil-field-type-unverified:'+name);return value;
 }
 req(cell('MountPoint','string')===pin.root&&cell('VolumeUUID','string').toUpperCase()===pin.uuid&&cell('Internal','bool')==='false'&&cell('GlobalPermissionsEnabled','bool')==='true','external-volume-identity-mismatch');
 // An ownership-disabled volume may synthesize per-file permissions;
 // unknown actual plist schema is a typed refusal, not guessed UID proof.
 return {root:pin.root,uuid:pin.uuid,external:true,ownershipEnabled:true};
}
function safeDir(st,uid,dev){return st.isDirectory()&&!st.isSymbolicLink()&&st.uid===uid&&(st.mode&0o022)===0&&st.dev===dev;}
function sameDirectory(a,b){return a.isDirectory()&&b.isDirectory()&&a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid&&a.mode===b.mode;}
async function anchorDirectories(root,home,managed,file,dev){
 const uid=process.getuid(),paths=[],parts=path.relative(managed,path.dirname(file)).split(path.sep);
 req(inside(root,home)&&managed===path.join(home,'managed-models')&&inside(managed,file)&&parts.every(x=>x&&x!=='.'&&x!=='..'),'external-managed-artifact-path-required');
 let dir=root;for(const part of path.relative(root,home).split(path.sep)){dir=path.join(dir,part);paths.push(dir);}paths.push(managed);dir=managed;for(const part of parts){dir=path.join(dir,part);paths.push(dir);}
 const result=[];
 for(const p of paths){const st=await fs.lstat(p);req(safeDir(st,uid,dev)&&await fs.realpath(p)===p,'external-private-owner-directory-unverified');result.push({p,st});}
 return result;
}
async function recheckAnchors(anchors){for(const {p,st} of anchors){req(sameDirectory(st,await fs.lstat(p))&&await fs.realpath(p)===p,'external-managed-directory-changed');}}
/** Internal metadata collector. Only actual native arm64 accepted; never
 * substitute a fixture/platform arg or a removable drive discovered by name. */
export async function inspectMacExternalVolume(pin0,{signal}={}){
 req(native(),'native-arm64-external-volume-review-required');const pin=validateMacExternalPin(pin0);
 const st=await fs.lstat(pin.root),parent=await fs.lstat('/Volumes');
 req(st.isDirectory()&&!st.isSymbolicLink()&&st.dev!==parent.dev&&Number.isSafeInteger(st.dev)&&await fs.realpath(pin.root)===pin.root,'exact-external-mounted-device-required');
 const tool='/usr/sbin/diskutil',ts=await fs.stat(tool);req(ts.isFile()&&ts.uid===0&&(ts.mode&0o022)===0,'native-diskutil-unverified');
 const stop=AbortSignal.any([AbortSignal.timeout(3000),...(signal?[signal]:[])]);
 const r=await exec(tool,['info','-plist',pin.root],{timeout:3000,maxBuffer:65536,signal:stop,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
 const volume=parseMacExternalVolumeInfo(String(r.stdout),pin),after=await fs.lstat(pin.root);
 req(sameDirectory(st,after)&&await fs.realpath(pin.root)===pin.root,'external-mount-changed');stop.throwIfAborted();
 return {...volume,dev:st.dev,ino:st.ino};
}
function exactDescriptor(v,owned){const f=v?.files?.[0];return v?.source==='huggingface'&&v.private!==true&&v.gated!==true&&v.format==='gguf'&&v.complete===true&&v.files?.length===1&&isOrdinarySingleFileGguf(f?.path)&&typeof v.repo==='string'&&typeof v.revision==='string'&&/^[a-f0-9]{40}$/.test(v.revision)&&hex(f.sha256)&&Number.isSafeInteger(v.weightBytes)&&v.weightBytes>=4&&v.weightBytes<=512*G&&f.sizeBytes===v.weightBytes&&owned?.sha256===f.sha256&&owned.size===v.weightBytes&&!owned.deletedAt&&equal(owned.sourceVariant,v);}
export function macExternalArtifactReviewShape({pin,volume,home,variant,owned,artifact}={}){
 try{
  const p=validateMacExternalPin(pin),managed=path.join(home,'managed-models');
  req(shape(volume,'root,uuid,external,ownershipEnabled,dev,ino')&&volume.root===p.root&&volume.uuid===p.uuid&&volume.external===true&&volume.ownershipEnabled===true&&Number.isSafeInteger(volume.dev)&&Number.isSafeInteger(volume.ino)&&inside(p.root,home),'exact-external-volume-evidence-unavailable');
  req(exactDescriptor(variant,owned)&&inside(managed,owned.file)&&artifact?.path===owned.file&&artifact.sha256===owned.sha256&&artifact.size===owned.size&&artifact.dev===volume.dev&&artifact.regular===true&&artifact.symlink===false&&artifact.singleLink===true&&artifact.ownerDirectoryVerified===true&&artifact.volumeDigest===stableHash(volume)&&equal(metadataIdentity(owned),metadataIdentity(artifact))&&artifact.header?.metadataComplete===true&&comparePinnedShape(variant.shape??{},artifact.header).length===0,'exact-external-artifact-evidence-unavailable');
  return {status:'external-artifact-review',volumeDigest:stableHash(volume),artifactDigest:stableHash({sha256:artifact.sha256,identity:metadataIdentity(artifact),header:artifact.header}),previewOnly:true,launchAuthorized:false,mappedRuntimeEvidence:'unavailable'};
 }catch(e){return {status:'unverified',reason:e.message,previewOnly:true,launchAuthorized:false,mappedRuntimeEvidence:'unavailable'};}
}
/** Exact already-owned GGUF only, reconstructed canonical downloader path,
 * full checksum on anchored descriptor, same-device private directory chain,
 * exact volume rechecked. This is not a live guard/mapped engine proof. */
export async function verifyMacOwnedResearchArtifact({pin,home,variant,owned,signal}={}){
 req(native(),'native-arm64-external-volume-review-required');
 req(exactDescriptor(variant,owned),'exact-already-owned-publisher-descriptor-required');
 const volume=await inspectMacExternalVolume(pin,{signal}),managed=path.join(home,'managed-models');
 req(inside(volume.root,home)&&inside(managed,owned.file),'external-managed-artifact-path-required');
 const proof=await downloadHfGguf({repo:variant.repo,revision:variant.revision,filename:variant.files[0].path,sizeBytes:variant.weightBytes,sha256:owned.sha256,destinationRoot:managed,maxDownloadBytes:variant.weightBytes,minDiskBytes:2*G,dryRun:true});
 req(proof.output===owned.file&&proof.availableBytes>=2*G,'exact-owned-path-or-disk-headroom-unavailable');
 const anchors=await anchorDirectories(volume.root,home,managed,owned.file,volume.dev);
 const file=owned.file,safe=st=>st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o022)===0&&st.nlink===1&&st.size===owned.size&&st.dev===volume.dev;
 const before=await exactStat(o=>fs.lstat(file,o));req(safe(before)&&sameMetadata(before,owned)&&await fs.realpath(file)===file,'exact-external-owned-inode-unverified');
 const fd=await fs.open(file,F.O_RDONLY|F.O_NOFOLLOW|F.O_NONBLOCK);
 try{
  const opened=await exactStat(o=>fd.stat(o));req(safe(opened)&&sameFullMetadata(opened,before),'external-artifact-changed-before-read');
  const hash=createHash('sha256'),buf=Buffer.alloc(M);let n=0;
  while(n<opened.size){signal?.throwIfAborted();const r=await fd.read(buf,0,Math.min(M,opened.size-n),n);req(r.bytesRead>0,'external-artifact-truncated');hash.update(buf.subarray(0,r.bytesRead));n+=r.bytesRead;}
  const sha256=hash.digest('hex');req(sha256===owned.sha256,'external-artifact-checksum-mismatch');
  const header=fromGguf(await readBoundedGgufMetadata(fd,{maxBytes:64*M}));signal?.throwIfAborted();
  const after=await exactStat(o=>fd.stat(o)),named=await exactStat(o=>fs.lstat(file,o));
  req(safe(after)&&safe(named)&&sameFullMetadata(opened,after)&&sameFullMetadata(opened,named)&&await fs.realpath(file)===file,'external-artifact-changed-after-read');
  await recheckAnchors(anchors);req(equal(volume,await inspectMacExternalVolume(pin,{signal})),'external-volume-changed');await recheckAnchors(anchors);req(sameFullMetadata(opened,await exactStat(o=>fd.stat(o)))&&sameFullMetadata(opened,await exactStat(o=>fs.lstat(file,o))),'external-artifact-changed-before-review');signal?.throwIfAborted();
  const artifact={path:file,sha256,...metadataIdentity(opened),ctimeMs:opened.ctimeMs,regular:true,symlink:false,singleLink:true,ownerDirectoryVerified:true,volumeDigest:stableHash(volume),header};
  const review=macExternalArtifactReviewShape({pin,volume,home,variant,owned,artifact});req(review.status==='external-artifact-review',review.reason);
  return {volume,artifact,review};
 }finally{await fd.close();}
}
