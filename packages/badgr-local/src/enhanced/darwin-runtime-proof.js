// SPDX-License-Identifier: Apache-2.0
// Source-only read-only Mac mapping probe. Not a runtime admission or scorer.
import {ChildProcess,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {posix as path} from 'node:path';
import {ManagedServerBackend} from './runtime.js';
const exec=promisify(execFile), hash=x=>createHash('sha256').update(x).digest('hex');
const require=(x,m)=>{if(!x)throw Error(m)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const integer=x=>typeof x==='string'&&/^(0|[1-9]\d{0,19})$/.test(x)&&BigInt(x)<=2n**64n-1n;
const validFile=x=>typeof x==='string'&&x.length<=4096&&path.isAbsolute(x)&&path.normalize(x)===x&&!x.endsWith('/')&&!/[\\\u0000-\u001f\u007f]/.test(x);
const decode=x=>{require(typeof x==='string'&&/^(?:[a-f0-9]{2}){1,4096}$/.test(x),'Invalid probe path');const p=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(x,'hex'));require(validFile(p),'Noncanonical probe path');return p};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safePid=x=>Number.isSafeInteger(x)&&x>1&&x<=2147483647;
const maxFile=512*1024*1024,maxTotal=1024*1024*1024;
const engineLooking=file=>typeof file==='string'&&/^lib(?:llama|ggml)/i.test(path.basename(file));
const supportedEngineDylib=file=>engineLooking(file)&&/^lib(?:llama|ggml)[A-Za-z0-9_.-]*\.dylib$/i.test(path.basename(file));
function identityFrom(p){require(p.length===9&&p[0]==='I'&&p.slice(1,8).every(integer),'Invalid probe identity');const i={pid:Number(p[1]),ppid:Number(p[2]),uid:Number(p[3]),ruid:Number(p[4]),svuid:Number(p[5]),startSec:p[6],startUsec:p[7],executable:decode(p[8])};require(safePid(i.pid)&&safePid(i.ppid)&&i.uid>0&&i.uid<=4294967295&&i.uid===i.ruid&&i.uid===i.svuid&&BigInt(i.startSec)>0&&BigInt(i.startUsec)<1000000n,'Invalid process identity');return i;}
/** Pure parser. Fixture output is never native authentication. */
export function parseDarwinProbe(raw,{pid,parentPid,uid,executable}={}){
 require(typeof raw==='string'&&Buffer.byteLength(raw)<=2*1024*1024&&raw.endsWith('\n')&&!raw.includes('\r'),'Unbounded/incomplete probe output');
 const lines=raw.slice(0,-1).split('\n').map(s=>s.split('\t'));require(lines.length>=4&&lines.length<=515,'Unexpected probe roster');
 const first=identityFrom(lines[0]),last=identityFrom(lines.at(-2));require(same(first,last)&&first.pid===pid&&first.ppid===parentPid&&first.uid===uid&&first.executable===executable,'Owned PID/start/UID/executable changed');
 const end=lines.at(-1),rows=lines.slice(1,-2);require(end.length===4&&end[0]==='E'&&end.slice(1).every(integer)&&Number(end[1])>=rows.length&&Number(end[1])<16384&&Number(end[2])===rows.length&&end[3]==='22','Incomplete region scan');
 const entries=[];let previous=0n;
 for(const r of rows){require(r.length===7&&r[0]==='R'&&r.slice(1,6).every(integer),'Malformed executable mapping');const [start,size,prot,dev,ino]=r.slice(1,6);require(BigInt(start)>=previous&&BigInt(size)>0&&BigInt(start)+BigInt(size)<2n**64n&&[5,4].includes(Number(prot)),'Overlapping or unsupported executable protection');previous=BigInt(start)+BigInt(size);require(BigInt(dev)<=4294967295n,'Invalid mapped device identity');const file=r[6]==='-'?null:decode(r[6]);entries.push({start,size,prot,dev,ino,file});}
 require(entries.some(x=>x.file===executable),'Running executable not observed in mappings');
 return {identity:first,regionCount:Number(end[1]),executableMappings:entries,terminalErrno:Number(end[3]),scope:'observed-executable-regions-with-explicit-unknowns',completeNativeAttestation:false};
}
/** Select the same narrow engine-specific scope as Linux's mapped library
 * proof. Non-engine/dyld/anonymous regions are retained in the evidence digest,
 * counted, and explicitly outside the attested engine file roster. Never
 * claim full native closure or isolation from names. */
function validateEngineManifest(executable,expectedFiles){
 require(validFile(executable)&&Array.isArray(expectedFiles)&&expectedFiles.length>=2&&expectedFiles.length<=33,'Exact closed engine file manifest required');
 const pinned=new Map();for(const item of expectedFiles){require(item&&Object.keys(item).sort().join(',')==='file,sha256'&&validFile(item.file)&&hex(item.sha256)&&!pinned.has(item.file)&&(item.file===executable||supportedEngineDylib(item.file)),'Invalid or duplicate reviewed engine file pin');pinned.set(item.file,item.sha256);}
 require(pinned.has(executable),'Executable pin required');return pinned;
}
export function projectDarwinEngineMappings(probe,{executable,expectedFiles}={}){
 require(probe?.completeNativeAttestation===false&&Array.isArray(probe.executableMappings)&&probe.executableMappings.length<=512,'Unverified parsed executable mappings');
 const pinned=validateEngineManifest(executable,expectedFiles),unique=new Map();let unidentified=0,other=0;
 for(const m of probe.executableMappings){
  if(m.file!==executable&&!engineLooking(m.file)){if(m.file===null||BigInt(m.ino)===0n)unidentified++;else other++;continue;}
  require(m.file===executable||supportedEngineDylib(m.file),'Unsupported engine-looking mapped file');
  require(pinned.has(m.file)&&BigInt(m.ino)>0n,'Unpinned or unidentified engine executable mapping');
  const prev=unique.get(m.file);require(!prev||prev.dev===m.dev&&prev.ino===m.ino,'Mapped engine vnode changed within enumeration');unique.set(m.file,m);
 }
 require(unique.size===pinned.size&&[...pinned.keys()].every(f=>unique.has(f)),'Exact expected mapped engine roster unavailable');
 return {engineMappings:[...unique.values()].sort((a,b)=>a.file.localeCompare(b.file)),pins:pinned,unidentifiedExecutableRegions:unidentified,otherExecutableRegions:other,allExecutableRegions:probe.executableMappings.length,scope:'observed-pinned-llama-engine-executable-and-dylibs-only',completeNativeAttestation:false};
}
function statKey(s){return [s.dev,s.ino,s.size,s.mode,s.mtimeNs,s.ctimeNs,s.nlink].map(String).join(':');}
async function lockedHash(file,expected,maxBytes,signal){
 signal?.throwIfAborted();require(validFile(file)&&await realpath(file)===file,'Noncanonical mapped path');const named=await lstat(file,{bigint:true});require(named.isFile()&&!named.isSymbolicLink()&&(named.mode&0o022n)===0n&&(named.uid===0n||named.uid===BigInt(process.getuid()))&&named.size>0n&&named.size<=BigInt(maxBytes),'Mapped file type/size unsupported');
 const fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const before=await fd.stat({bigint:true});require(statKey(named)===statKey(before)&&(!expected||(String(before.dev)===expected.dev&&String(before.ino)===expected.ino)),'Mapped vnode and file identity differ');const h=createHash('sha256');let count=0;for await(const bytes of fd.createReadStream({signal,autoClose:false,highWaterMark:1024*1024})){signal?.throwIfAborted();count+=bytes.length;require(count<=maxBytes,'Mapped hash byte cap');h.update(bytes);}require(BigInt(count)===before.size&&statKey(await fd.stat({bigint:true}))===statKey(before)&&statKey(await lstat(file,{bigint:true}))===statKey(before)&&await realpath(file)===file,'Mapped file changed');return {sha256:h.digest('hex'),bytes:count,stat:statKey(before)};}finally{await fd.close();}
}
const live=c=>c instanceof ChildProcess&&safePid(c.pid)&&c.exitCode===null&&c.signalCode===null&&!c.killed;
/** Native read-only collection proposed. No launch, no subprocess except exact
 * reviewed SDK helper. No runtime/score admission; `approvedNative:false` even
 * if collection succeeds because SDK probe has not been physically validated. */
export async function collectDarwinRuntimeProof({child,helper,helperSha256,executable,expectedFiles,signal}={}){
 require(process.platform==='darwin'&&process.arch==='arm64'&&typeof process.getuid==='function'&&process.getuid()>0,'Native arm64 Darwin required');require(live(child)&&validFile(helper)&&hex(helperSha256)&&validFile(executable)&&Array.isArray(expectedFiles)&&expectedFiles.length>=2&&expectedFiles.length<=33,'Exact owned child/helper/file manifest required');
 require(child.spawnfile===executable&&child.spawnargs?.[0]===executable,'Exact direct owned executable required');validateEngineManifest(executable,expectedFiles);
 signal=AbortSignal.any([AbortSignal.timeout(30000),...(signal?[signal]:[])]);signal.throwIfAborted();
 const helperBefore=await lockedHash(helper,null,16*1024*1024,signal);require(helperBefore.sha256===helperSha256,'Native SDK helper differs from reviewed hash');
 const probe=async()=>{signal?.throwIfAborted();require(live(child),'Owned child exited');
  let r;try{r=await exec(helper,[String(child.pid)],{timeout:10000,maxBuffer:2*1024*1024,signal,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'},encoding:'utf8'});}catch(e){
   signal.throwIfAborted();if(e?.killed||e?.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER')throw Error('Native probe deadline or output cap');
   const reason=/^probe refused: (exact unprivileged PID required|invalid PID|initial identity unavailable|region enumeration unavailable or incomplete|nonmonotonic region enumeration|executable region cap|unterminated mapped path|terminal region or final identity unavailable)\r?\n?$/.exec(String(e?.stderr??''))?.[1];
   throw Error(reason?'Native probe refused: '+reason:'Native probe process failed');
  }
  require(!r.stderr,'Native probe diagnostic');return parseDarwinProbe(r.stdout,{pid:child.pid,parentPid:process.pid,uid:process.getuid(),executable});};
 const before=await probe(),scope=projectDarwinEngineMappings(before,{executable,expectedFiles});
 let remaining=maxTotal;const files=[];for(const m of scope.engineMappings){const file=m.file,h=await lockedHash(file,m,Math.min(maxFile,remaining),signal);remaining-=h.bytes;require(h.sha256===scope.pins.get(file),'Mapped engine file SHA differs from reviewed pin');files.push({file,...h});}
 const after=await probe();require(same(before,after),'Process identity or mapped region set changed');for(const f of files)require(statKey(await lstat(f.file,{bigint:true}))===f.stat&&await realpath(f.file)===f.file,'Mapped file changed after fingerprint');require(same(helperBefore,await lockedHash(helper,null,16*1024*1024,signal))&&live(child),'Helper/child changed during proof');
 return {schema:'badgr-darwin-runtime-readonly-probe-v2',approvedNative:false,comparisonEligible:false,helperSha256,identity:before.identity,mappingDigest:hash(JSON.stringify(before.executableMappings)),scope:scope.scope,engineMappingDigest:hash(JSON.stringify(scope.engineMappings)),unidentifiedExecutableRegions:scope.unidentifiedExecutableRegions,otherExecutableRegions:scope.otherExecutableRegions,allExecutableRegions:scope.allExecutableRegions,completeNativeAttestation:false,files:files.map(({file,sha256,bytes})=>({file,sha256,bytes})),limitations:['Experimental native read-only engine file scope; no launch or rating authority','Other/anonymous/dyld executable regions not fully attested; not complete memory/OS isolation proof']};
}

/** Private digest of exact kernel-observed process lifetime identity, never
 * raw PID, UID, start timestamp or path in the projected receipt. */
export function darwinProcessIdentityDigest(i){
 require(i&&Object.keys(i).sort().join(',')==='executable,pid,ppid,ruid,startSec,startUsec,svuid,uid'&&safePid(i.pid)&&safePid(i.ppid)&&Number.isSafeInteger(i.uid)&&i.uid>0&&i.uid<=4294967295&&i.uid===i.ruid&&i.uid===i.svuid&&integer(i.startSec)&&integer(i.startUsec)&&BigInt(i.startSec)>0n&&BigInt(i.startUsec)<1000000n&&validFile(i.executable),'Exact native process lifetime identity required');
 return hash(JSON.stringify([i.pid,i.ppid,i.uid,i.ruid,i.svuid,i.startSec,i.startUsec,i.executable]));
}
export function summarizeDarwinEngineProof(proof){
 require(proof?.schema==='badgr-darwin-runtime-readonly-probe-v2'&&proof.approvedNative===false&&proof.comparisonEligible===false&&proof.completeNativeAttestation===false&&proof.scope==='observed-pinned-llama-engine-executable-and-dylibs-only'&&hex(proof.mappingDigest)&&hex(proof.engineMappingDigest)&&hex(proof.helperSha256)&&[proof.unidentifiedExecutableRegions,proof.otherExecutableRegions,proof.allExecutableRegions].every(x=>Number.isSafeInteger(x)&&x>=0)&&Array.isArray(proof.files)&&proof.files.length>=2&&proof.files.length<=33&&proof.files.every(x=>validFile(x.file)&&hex(x.sha256)&&Number.isSafeInteger(x.bytes)&&x.bytes>0)&&validFile(proof.identity?.executable)&&proof.files.filter(x=>x.file===proof.identity.executable).length===1&&proof.files.every(x=>x.file===proof.identity.executable||supportedEngineDylib(x.file))&&new Set(proof.files.map(x=>x.file)).size===proof.files.length&&proof.allExecutableRegions>=proof.unidentifiedExecutableRegions+proof.otherExecutableRegions+proof.files.length&&proof.allExecutableRegions<=512,'Malformed experimental Darwin proof');
 const processIdentityDigest=darwinProcessIdentityDigest(proof.identity);
 const engineFiles=proof.files.map(x=>({name:x.file===proof.identity.executable?'owned-executable':path.basename(x.file),sha256:x.sha256,bytes:x.bytes})).sort((a,b)=>a.name.localeCompare(b.name)||a.sha256.localeCompare(b.sha256));
 return {schemaVersion:1,status:'observed-engine-file-scope-only',processIdentityDigest,approvedNative:false,comparisonEligible:false,completeNativeAttestation:false,mappingDigest:proof.mappingDigest,engineMappingDigest:proof.engineMappingDigest,helperSha256:proof.helperSha256,unidentifiedExecutableRegions:proof.unidentifiedExecutableRegions,otherExecutableRegions:proof.otherExecutableRegions,allExecutableRegions:proof.allExecutableRegions,engineFiles,engineBuildDigest:hash(JSON.stringify(engineFiles)),notice:'No runtime admission, full native closure, memory residency, model inference, quality or public ranking proof.'};
}

/** Future managed Metal bridge: an actual owned backend only, no borrowed
 * endpoint or caller process ID. Even positive native observation remains
 * non-admitting until independent SDK/guard/source review is complete. */
export function isManagedDarwinMetalAdapter(backend){return !!backend&&Object.getPrototypeOf(backend)===ManagedServerBackend.prototype&&backend.kind==='llama.cpp'&&backend.acceleration==='metal';}
export async function inspectManagedDarwinEngineProvenance({backend,load,helper,helperSha256,expectedFiles,signal}={}){
 require(isManagedDarwinMetalAdapter(backend)&&backend.owner===backend&&load?.managed===true&&load.residency==='gpu-reported-full'&&validFile(load.command?.binary)&&load.command.binary===backend.binary&&typeof backend.engineVersion==='string'&&load.engine?.version===backend.engineVersion,'Exact owned managed Metal runtime required');
 const proof=await collectDarwinRuntimeProof({child:backend.child,helper,helperSha256,executable:load.command.binary,expectedFiles,signal});return {runtimeVersion:load.engine.version,...summarizeDarwinEngineProof(proof),memoryGuardVerified:false};
}
