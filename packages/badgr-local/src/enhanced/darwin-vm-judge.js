// SPDX-License-Identifier: Apache-2.0
// Dormant local Apple Silicon Podman VM judge, never a model-side isolation
// proof or dispatch. Does not install, create/start a VM, pull an image, or
// mount host files. Only code-owned fixed programs and bounded JSON stdin.
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {posix as path} from 'node:path';
import {randomUUID} from 'node:crypto';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
import {PRECHECK,TOOL_HANDLER,InfrastructureError,TOOLS} from './agent.js';
import {buildPythonSandboxGroup,extractPythonSource,matchPythonGroupOutput,pythonCaseHash,PYTHON_PROTOCOL_DIGEST} from './python-coding.js';
import {stableHash} from './store.js';
const M=2**20, LIMIT=256*M, PIN=/^sha256:[a-f0-9]{64}$/, SHA=/^[a-f0-9]{64}$/, UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&typeof process.getuid==='function'&&process.getuid()>0;
const req=(ok,m)=>{if(!ok)throw new InfrastructureError(m)};
const canonical=p=>typeof p==='string'&&path.isAbsolute(p)&&path.normalize(p)===p&&!p.endsWith('/')&&!/[\\\u0000-\u001f\u007f]/.test(p);
const equal=(a,b)=>stableHash(a)===stableHash(b);
const exactBrief=v=>typeof v==='string'&&v.length>0&&v.length<=160&&!/[\u0000-\u001f\u007f]/.test(v);
const noEntries=v=>v===null||Array.isArray(v)&&v.length===0||v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===0;
const machineName=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(v);
const arm=v=>v==='arm64'||v==='aarch64';
const envKeys=new Set(['PATH','LANG','LC_ALL','GPG_KEY','PYTHON_VERSION','PYTHON_SHA256','PYTHON_PIP_VERSION','PYTHON_GET_PIP_URL','PYTHON_GET_PIP_SHA256','HOSTNAME','TERM','container','HOME','PYTHONDONTWRITEBYTECODE','BADGR_MEMORY_LIMIT','BADGR_PID_LIMIT','BADGR_CPU_LIMIT']);
const VM_PRECHECK=PRECHECK.replace("print('badgr-isolation-ok')",'')+String.raw`
# Refuse injected bind/device/host mounts before consuming candidate stdin.
assert status.get('Seccomp')=='2', 'seccomp missing'
allowed={'/','/proc','/dev','/dev/pts','/dev/shm','/dev/mqueue','/sys','/sys/fs/cgroup','/tmp','/work','/etc/hostname','/etc/hosts','/etc/resolv.conf','/run/.containerenv','/proc/acpi','/proc/kcore','/proc/keys','/proc/latency_stats','/proc/sched_debug','/proc/scsi','/proc/timer_list','/proc/timer_stats','/sys/firmware','/sys/fs/selinux','/sys/devices/virtual/powercap','/proc/asound','/proc/bus','/proc/fs','/proc/irq','/proc/sys','/proc/sysrq-trigger'}
mountrows=[line.split(' - ',1) for line in open('/proc/self/mountinfo')]
assert len(mountrows)<=128
targets={}
for left,right in mountrows:
    fields=left.split(); target=fields[4]; kind=right.split()[0]
    assert target in allowed and target not in targets, 'unexpected container mount'
    targets[target]=(kind,fields[5].split(','))
assert targets['/'][0]=='overlay' and 'ro' in targets['/'][1], 'root not read only'
for target in ('/work','/tmp'):
    kind,opts=targets[target]
    assert kind=='tmpfs' and all(x in opts for x in ('nosuid','nodev','noexec')), 'unsafe workspace mount'
assert 'cgroup2'==targets['/sys/fs/cgroup'][0]
pathlib.Path('/work/.isolation-probe').unlink()
`;
const VM_PROBE=VM_PRECHECK+"\nprint('badgr-isolation-ok')\n",toolProgram=VM_PRECHECK+'\n'+TOOL_HANDLER;
const blockFs=new Set(['ext4','xfs','btrfs','vfat']);
const guestDisk=s=>typeof s==='string'?/^(\/dev\/(?:vd[a-z]+|sd[a-z]+|nvme\d+n\d+))(?:p?\d+)?$/.exec(s)?.[1]??null:null;
const knownFs=new Set('ext4 xfs btrfs overlay tmpfs proc sysfs devtmpfs devpts cgroup2 securityfs debugfs tracefs fusectl efivarfs pstore configfs mqueue ramfs hugetlbfs selinuxfs vfat'.split(' '));
function macAlias(p){return p?.startsWith('/var/')?'/private'+p:p;}
export function validateDarwinVmJudgePin(x){
 req(x&&Object.keys(x).sort().join(',')==='binary,binarySha256,imageId,imageManifestDigest,machine,socket'&&canonical(x.binary)&&SHA.test(x.binarySha256)&&PIN.test(x.imageId)&&PIN.test(x.imageManifestDigest)&&machineName(x.machine)&&canonical(x.socket)&&!/[\s?#%]/.test(x.socket)&&x.socket.startsWith('/private/var/folders/'),'Explicit canonical local Podman machine, socket, binary and image pin required');return {...x};
}
export function validateDarwinMachineInspect(value,pin){
 const p=validateDarwinVmJudgePin(pin),m=Array.isArray(value)&&value.length===1?value[0]:null,r=m?.Resources,ssh=m?.SSHConfig;
 req(m?.Name===p.machine&&m.State==='running'&&m.Rootful===false&&m.Rosetta===false&&m.UserModeNetworking===true&&canonical(m.ConnectionInfo?.PodmanSocket?.Path)&&macAlias(m.ConnectionInfo.PodmanSocket.Path)===p.socket&&m.ConnectionInfo.PodmanPipe==null&&exactBrief(m.Created)&&exactBrief(m.LastUp)&&Number.isInteger(r?.CPUs)&&r.CPUs>=1&&r.CPUs<=2&&Number.isInteger(r.Memory)&&r.Memory>=512&&r.Memory<=2048&&Number.isInteger(r.DiskSize)&&r.DiskSize>=2&&r.DiskSize<=128&&Array.isArray(r.USBs)&&r.USBs.length===0&&ssh?.RemoteUsername!=='root'&&typeof ssh?.RemoteUsername==='string'&&/^[a-z_][a-z0-9_-]{0,31}$/.test(ssh.RemoteUsername)&&Number.isInteger(ssh.Port)&&ssh.Port>1023&&ssh.Port<=65535,'Exact running rootless native machine and bounded existing VM required');
 return {machine:p.machine,created:m.Created,lastUp:m.LastUp,cpus:r.CPUs,memoryMiB:r.Memory,diskGiB:r.DiskSize,socket:p.socket,sshPort:ssh.Port,guestUser:ssh.RemoteUsername};
}
/** Refuse all unknown/share/network filesystem types and personal mountpoints.
 * No raw guest paths are returned; this is not hypervisor attestation. */
export function verifyDarwinGuestMounts(text){
 req(typeof text==='string'&&Buffer.byteLength(text)<=256*1024&&text.trim(),'Bounded guest mount roster required');const lines=text.trim().split('\n'),ids=new Set(),types={},mounts=[];
 req(lines.length<=512,'Guest mount roster exceeds bound');
 for(const l of lines){const parts=l.split(' - ');req(parts.length===2,'Malformed guest mount roster');const head=parts[0].split(' '),tail=parts[1].split(' '),target=head[4],kind=tail[0];
  req(head.length>=6&&tail.length>=3&&/^\d+$/.test(head[0])&&!ids.has(head[0])&&/^\d+:\d+$/.test(head[2])&&typeof target==='string'&&target.startsWith('/')&&!target.includes('\\')&&!/[\u0000-\u001f\u007f]/.test(target)&&knownFs.has(kind)&&!/^\/(?:Users|Volumes|host|mnt\/host|media\/host|run\/host)(?:\/|$)/i.test(target),'Unverified or host-shared guest mount');
  ids.add(head[0]);types[kind]=(types[kind]??0)+1;mounts.push({target,kind,source:tail[1],sourceRoot:head[3],device:head[2]});
 }
 const root=mounts.filter(x=>x.target==='/');req(root.length===1&&['ext4','xfs','btrfs'].includes(root[0].kind)&&guestDisk(root[0].source)&&mounts.some(x=>x.kind==='cgroup2'),'Guest root filesystem/cgroup v2 unverified');
 const disk=guestDisk(root[0].source);
 for(const m of mounts){
  if(blockFs.has(m.kind)){
   const sameRoot=m.kind===root[0].kind&&m.device===root[0].device&&m.source===root[0].source;
   const systemBoot=['/boot','/boot/efi'].includes(m.target)&&guestDisk(m.source)===disk&&(m.target==='/boot/efi'?m.kind==='vfat':m.kind==='ext4'||m.kind==='xfs');
   req(sameRoot||systemBoot,'Unexpected guest block storage mount');
  }else req(m.source==='none'||m.source===m.kind||m.kind==='cgroup2'&&m.source==='cgroup','Unexpected guest mount source');
 }
 return {mountCount:mounts.length,types,mountDigest:stableHash(mounts.sort((a,b)=>a.target.localeCompare(b.target)||a.kind.localeCompare(b.kind))),noKnownHostMounts:true};
}
export function validateDarwinVmInfo(j){
 const h=j?.host??j?.Host,security=h?.security??h?.Security;
 req((h?.os??h?.OS)==='linux'&&arm(h?.arch??h?.Arch)&&(h?.cgroupVersion??h?.CgroupVersion)==='v2'&&(security?.rootless??security?.Rootless)===true,'Rootless native Linux arm64 Podman guest and cgroup v2 required');
 return {os:'linux',architecture:'arm64',rootless:true,cgroupVersion:'v2'};
}
export function verifyDarwinVmImage(value,pin0){
 const pin=validateDarwinVmJudgePin(pin0),x=Array.isArray(value)&&value.length===1?value[0]:null;
 req(typeof x?.Id==='string'&&x.Id.replace(/^sha256:/,'')===pin.imageId.slice(7)&&x.Os==='linux'&&arm(x.Architecture)&&Array.isArray(x.RepoDigests)&&x.RepoDigests.includes('docker.io/library/python@'+pin.imageManifestDigest),'Exact local reviewed official Python image identity/native architecture unavailable');
 return {imageId:pin.imageId,manifestDigest:pin.imageManifestDigest,publisher:'docker.io/library/python',os:'linux',architecture:'arm64'};
}
export const darwinVmJudgePrograms=()=>Object.freeze({probe:VM_PROBE,tool:toolProgram});
export function darwinVmContainerArgs({name,nonce,imageId,program}){
 req(/^badgr-vm-[a-f0-9-]{36}$/.test(name)&&UUID.test(nonce)&&name==='badgr-vm-'+nonce&&PIN.test(imageId)&&[VM_PROBE,toolProgram].includes(program),'Exact repository sandbox program required');
 return ['create','--name',name,'--label','org.badgr.owned='+nonce,'--pull=never','--network=none','--userns=auto','--user','65532:65532','--cap-drop=ALL','--security-opt=no-new-privileges','--read-only','--read-only-tmpfs=false','--image-volume=ignore','--restart=no','--log-driver=none','--http-proxy=false','--pid=private','--ipc=private','--uts=private','--init=false','--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=32m','--tmpfs','/work:rw,nosuid,nodev,noexec,size=16m,mode=1777','--workdir','/work','--pids-limit','64','--memory','256m','--memory-swap','256m','--cpus','1','--ulimit','fsize=524288:524288','--ulimit','nofile=128:128','--ulimit','core=0:0','--env','HOME=/tmp','--env','PYTHONDONTWRITEBYTECODE=1','--env','BADGR_MEMORY_LIMIT='+LIMIT,'--env','BADGR_PID_LIMIT=64','--env','BADGR_CPU_LIMIT=1','--entrypoint','/usr/local/bin/python','-i',imageId,'-I','-B','-c',program];
}
const owned=(x,id,name,nonce)=>x?.Id===id&&x.Name===name&&x.Config?.Labels?.['org.badgr.owned']===nonce;
// Pure cleanup decision: never target a name alone, an unknown ID, another
// VM, or a container without this invocation's unique label.
export function planDarwinVmJudgeCleanup(value,{id=null,name,nonce,originalIdentity,currentIdentity,knownAbsent=false}={}){
 req(typeof originalIdentity==='string'&&SHA.test(originalIdentity)&&currentIdentity===originalIdentity&&UUID.test(nonce)&&name==='badgr-vm-'+nonce,'Original VM cleanup identity unavailable');
 if(id===null&&knownAbsent===true&&value===null)return {status:'no-container',id:null};
 const x=Array.isArray(value)&&value.length===1?value[0]:null;
 const candidate=id??x?.Id;req(SHA.test(candidate)&&owned(x,candidate,name,nonce),'Exact owned VM container cleanup identity unavailable');
 return {status:'remove-exact-id',id:candidate};
}
export function verifyDarwinVmContainer(value,{id,name,nonce,imageId,program}){
 const x=Array.isArray(value)&&value.length===1?value[0]:null,h=x?.HostConfig,c=x?.Config;
 req(SHA.test(id)&&owned(x,id,name,nonce)&&x.Image?.replace(/^sha256:/,'')===imageId?.replace(/^sha256:/,'')&&x.State?.Running===false&&['configured','created'].includes(x.State?.Status)&&x.Path==='/usr/local/bin/python'&&equal(x.Args,['-I','-B','-c',program])&&c?.User==='65532:65532'&&c.WorkingDir==='/work'&&h?.Privileged===false&&h.ReadonlyRootfs===true&&h.NetworkMode==='none'&&h.PidMode==='private'&&h.IpcMode==='private'&&h.UTSMode==='private'&&h.UsernsMode==='auto'&&noEntries(h.Binds)&&noEntries(h.VolumesFrom)&&noEntries(h.Devices)&&h.PublishAllPorts===false&&noEntries(h.PortBindings)&&h.AutoRemove===false&&['','no','never'].includes(h.RestartPolicy?.Name)&&h.LogConfig?.Type==='none'&&x.Pod===''&&noEntries(x.Dependencies)&&Array.isArray(x.Mounts)&&x.Mounts.every(m=>m.Type==='tmpfs'&&['/work','/tmp'].includes(m.Destination))&&Array.isArray(x.EffectiveCaps)&&x.EffectiveCaps.length===0&&Array.isArray(x.BoundingCaps)&&x.BoundingCaps.length===0&&Array.isArray(h.SecurityOpt)&&h.SecurityOpt.length===1&&h.SecurityOpt.every(s=>s==='no-new-privileges'||s==='no-new-privileges:true')&&h.Memory===LIMIT&&h.MemorySwap===LIMIT&&h.PidsLimit===64&&((h.CpuQuota===100000&&h.CpuPeriod===100000)||h.NanoCpus===1e9)&&Array.isArray(c.Env)&&c.Env.every(v=>typeof v==='string'&&envKeys.has(v.split('=')[0])),'Exact networkless resource-limited disposable VM container proof unavailable');
 req(h.Tmpfs&&Object.keys(h.Tmpfs).sort().join(',')==='/tmp,/work'&&Object.values(h.Tmpfs).every(v=>typeof v==='string'&&v.includes('nosuid')&&v.includes('nodev')&&v.includes('noexec')),'Exact disposable tmpfs proof unavailable');
 return {containerConfigDigest:stableHash({imageId,user:c.User,network:h.NetworkMode,readonly:true,mem:LIMIT,swap:LIMIT,pids:64,cpu:1,programDigest:stableHash(program)}),mounts:'tmpfs-only',network:'none',memoryMiB:256,cpus:1,maxPids:64};
}
function bounded(cmd,args,{env,stdin='',signal,timeoutMs=10000,maxOutput=256*1024}={}){
 return new Promise((resolve,reject)=>{let c,t,killed=false,bytes=0,stdout=[],stderr=[],done=false,stop;
  const finish=(e,v)=>{if(done)return;done=true;clearTimeout(t);clearTimeout(stop);signal?.removeEventListener('abort',abort);e?reject(e):resolve(v);};
  const abort=()=>{if(killed||done)return;killed=true;try{c?.kill('SIGKILL');}catch{}stop=setTimeout(()=>finish(new InfrastructureError('VM client exit unconfirmed')),2000);};
  try{signal?.throwIfAborted();c=spawn(cmd,args,{env,stdio:['pipe','pipe','pipe'],windowsHide:true});t=setTimeout(abort,timeoutMs);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();const chunk=(a,b)=>{bytes+=b.length;if(bytes>maxOutput)abort();else a.push(b);};c.stdout.on('data',b=>chunk(stdout,b));c.stderr.on('data',b=>chunk(stderr,b));c.on('error',()=>finish(new InfrastructureError('VM client unavailable')));c.on('close',code=>killed?finish(new InfrastructureError('VM client cancelled, timed out or exceeded output cap')):finish(null,{code,stdout:Buffer.concat(stdout).toString('utf8'),stderr:Buffer.concat(stderr).toString('utf8')}));c.stdin.on('error',()=>{});c.stdin.end(stdin);}catch{finish(new InfrastructureError('VM client unavailable'));}
 });
}
const parse=r=>{req(r.code===0,'VM client operation unavailable');try{return JSON.parse(r.stdout);}catch{throw new InfrastructureError('VM client metadata invalid');}};
const socketIdentity=s=>({dev:String(s.dev),ino:String(s.ino),uid:String(s.uid),mode:String(s.mode)});

function toolState(state){req(state&&typeof state==='object'&&!Array.isArray(state)&&Object.keys(state).length<=128,'Bounded synthetic workspace required');let size=0;for(const [name,b] of Object.entries(state)){req(typeof name==='string'&&name.length<=1024&&!name.includes('\\')&&!name.includes('\0')&&name.split('/').every(v=>v&&v!=='.'&&v!=='..')&&typeof b==='string'&&b.length<=700000,'Unsafe synthetic state');const bytes=Buffer.from(b,'base64');req(bytes.toString('base64')===b&&bytes.length<=512*1024,'Invalid synthetic state bytes');size+=bytes.length;}req(size<=M,'Synthetic workspace exceeds budget');const names=new Set(Object.keys(state));for(const name of names)for(let d=path.dirname(name);d!=='.';d=path.dirname(d))req(!names.has(d),'Synthetic workspace path collision');return structuredClone(state);}
export class DarwinVmJudge{
 #pin;#env;#proof;#lease=null;#busy=false;#failed=false;
 constructor({pin,manualOptIn=false}={}){
  req(manualOptIn===true&&native(),'Explicit dormant native Darwin VM judge authorization required');
  this.#pin=validateDarwinVmJudgePin(pin);const home=process.env.HOME;req(canonical(home),'Exact native home required');this.#env={PATH:'/usr/bin:/bin',HOME:home,LANG:'C',LC_ALL:'C'};
 }
 async #socket(){
  const p=this.#pin.socket,s=await fs.lstat(p,{bigint:true});req(s.isSocket()&&!s.isSymbolicLink()&&s.uid===BigInt(process.getuid())&&(s.mode&0o077n)===0n&&await fs.realpath(p)===p,'Exact local private VM socket unavailable');return socketIdentity(s);
 }
 async #client(args,options={},remote=true){
  const q=this.#proof;req(q,'Pinned VM client unavailable');await verifyHashProofs([q.binary],options.signal);req(equal(await this.#socket(),q.socket),'VM socket identity changed');const actual=remote?['--remote','--url','unix://'+this.#pin.socket,...args]:args;return bounded(this.#pin.binary,actual,{env:this.#env,...options});
 }
 async #transport(signal){
  signal?.throwIfAborted();const pin=this.#pin,binary=await lockedHash(pin.binary,{signal,maxBytes:512*M,returnProof:true});req(binary.sha256===pin.binarySha256&&(binary.stat.uid===0n||binary.stat.uid===BigInt(process.getuid()))&&(binary.stat.mode&0o022n)===0n&&(binary.stat.mode&0o111n)!==0n&&await fs.realpath(pin.binary)===pin.binary,'Pinned local Podman binary unavailable');
  const socket=await this.#socket();if(this.#proof)req(equal(socket,this.#proof.socket)&&binary.sha256===this.#proof.binary.sha256&&binary.stat.dev===this.#proof.binary.stat.dev&&binary.stat.ino===this.#proof.binary.stat.ino,'VM transport identity changed');this.#proof??={binary,socket};
  const machine=validateDarwinMachineInspect(parse(await this.#client(['machine','inspect',pin.machine],{signal},false)),pin);
  const mount=await this.#client(['machine','ssh',pin.machine,'/usr/bin/cat','/proc/self/mountinfo'],{signal},false);req(mount.code===0,'Guest mount proof unavailable');const mounts=verifyDarwinGuestMounts(mount.stdout);
  const boot=await this.#client(['machine','ssh',pin.machine,'/usr/bin/cat','/proc/sys/kernel/random/boot_id'],{signal},false);req(boot.code===0&&UUID.test(boot.stdout.trim()),'Guest boot identity unavailable');
  const info=validateDarwinVmInfo(parse(await this.#client(['info','--format','json'],{signal})));
  const image=verifyDarwinVmImage(parse(await this.#client(['image','inspect',pin.imageId],{signal})),pin);
  const after=validateDarwinMachineInspect(parse(await this.#client(['machine','inspect',pin.machine],{signal},false)),pin);req(equal(machine,after)&&equal(socket,await this.#socket()),'VM transport changed during proof');signal?.throwIfAborted();
  return {transportDigest:stableHash({machine,mounts,boot:boot.stdout.trim(),info,image,socket,binary:binary.sha256}),cleanupIdentity:stableHash({machine,boot:boot.stdout.trim(),socket,binary:binary.sha256}),guest:info,mounts:{mountCount:mounts.mountCount,types:mounts.types,noKnownHostMounts:true}};
 }
 async #cleanupIdentity(signal){
  const p=this.#pin,machine=validateDarwinMachineInspect(parse(await this.#client(['machine','inspect',p.machine],{signal},false)),p),boot=await this.#client(['machine','ssh',p.machine,'/usr/bin/cat','/proc/sys/kernel/random/boot_id'],{signal},false);
  req(boot.code===0&&UUID.test(boot.stdout.trim()),'Original VM boot identity unavailable');return stableHash({machine,boot:boot.stdout.trim(),socket:await this.#socket(),binary:this.#proof.binary.sha256});
 }
 async #invoke(program,input,signal){
  const before=await this.#transport(signal);if(this.#lease)req(before.transportDigest===this.#lease.transportDigest,'VM witness changed');const nonce=randomUUID(),name='badgr-vm-'+nonce,create=darwinVmContainerArgs({name,nonce,imageId:this.#pin.imageId,program});let id=null,config=null,result=null,ownedConfirmed=false,cleanup=false;
  try{
   const r=await this.#client(create,{signal,timeoutMs:15000});req(r.code===0&&SHA.test(r.stdout.trim()),'VM container create unavailable (cleanup unconfirmed)');id=r.stdout.trim();
   const inspect=parse(await this.#client(['container','inspect',id],{signal}));ownedConfirmed=Array.isArray(inspect)&&inspect.length===1&&owned(inspect[0],id,name,nonce);req(ownedConfirmed,'Exact new VM container identity unavailable');config=verifyDarwinVmContainer(inspect,{id,name,nonce,imageId:this.#pin.imageId,program});
   req((await this.#transport(signal)).transportDigest===before.transportDigest,'VM identity changed before container start');signal?.throwIfAborted();result=await this.#client(['start','--attach','--interactive',id],{stdin:input,signal,timeoutMs:program===VM_PROBE?20000:12000,maxOutput:2*M});
  }finally{
   try{
    const stop=AbortSignal.timeout(25000),currentIdentity=await this.#cleanupIdentity(stop);req(currentIdentity===before.cleanupIdentity,'Original VM cleanup transport unavailable');const plan=(rows,knownAbsent=false)=>planDarwinVmJudgeCleanup(rows,{id,name,nonce,originalIdentity:before.cleanupIdentity,currentIdentity,knownAbsent});
    if(!id){const exists=await this.#client(['container','exists',name],{signal:stop,timeoutMs:5000,maxOutput:4096});if(exists.code===1)cleanup=plan(null,true).status==='no-container';else if(exists.code===0){const rows=parse(await this.#client(['container','inspect',name],{signal:stop}));id=plan(rows).id;ownedConfirmed=true;}}
    if(id){const rows=parse(await this.#client(['container','inspect',id],{signal:stop}));ownedConfirmed=plan(rows).id===id;if(ownedConfirmed){const removed=await this.#client(['rm','--force',id],{signal:stop,timeoutMs:5000,maxOutput:4096}),absent=await this.#client(['container','exists',id],{signal:stop,timeoutMs:5000,maxOutput:4096});cleanup=removed.code===0&&absent.code===1;}}
   }catch{}
   if(!cleanup){this.#failed=true;throw new InfrastructureError('Exact VM container cleanup unavailable; judge disabled');}
  }
  req((await this.#transport(signal)).transportDigest===before.transportDigest,'VM transport changed after evaluation');signal?.throwIfAborted();
  return {result,receipt:{containerNonce:nonce,containerIdDigest:stableHash(id),config,transportDigest:before.transportDigest,cleanup:{removed:true,absent:true},modelSideIsolationVerified:false,comparable:false}};
 }
 async #exclusive(fn,signal){req(!this.#busy&&!this.#failed,'VM judge unavailable or busy');this.#busy=true;const deadline=AbortSignal.any([AbortSignal.timeout(120000),...(signal?[signal]:[])]);try{deadline.throwIfAborted();const result=await fn(deadline);deadline.throwIfAborted();return result;}catch(e){this.#failed=true;this.#lease=null;throw e;}finally{this.#busy=false;}}
 async verify({signal}={}){
  return this.#exclusive(async stop=>{req(!this.#lease,'VM judge already verified');const r=await this.#invoke(VM_PROBE,'',stop);req(r.result.code===0&&r.result.stdout.trim()==='badgr-isolation-ok'&&!r.result.stderr.trim(),'Exact guest container resource/isolation probe failed');this.#lease={transportDigest:r.receipt.transportDigest};return {status:'judge-isolation-observed',adapter:'darwin-local-rootless-podman-vm',imageId:this.#pin.imageId,imageManifestDigest:this.#pin.imageManifestDigest,...r.receipt,modelRunAuthorized:false,qualityMeasured:false};},signal);
 }
 async #syntheticTool(tool,args,state,signal){
  req(this.#lease,'Actual VM judge verification required');const found=TOOLS.find(t=>t.function.name===tool)?.function.parameters;req(found&&args&&typeof args==='object'&&!Array.isArray(args)&&Object.keys(args).every(k=>Object.hasOwn(found.properties,k))&&found.required.every(k=>Object.hasOwn(args,k))&&Object.values(args).every(v=>typeof v==='string')&&Buffer.byteLength(JSON.stringify(args))<=65536,'Invalid fixed synthetic tool arguments');const safeState=toolState(state);
  const x=await this.#invoke(toolProgram,JSON.stringify({tool,args,state:safeState}),signal);req(x.result.code===0,'VM judge infrastructure unavailable');let v;try{v=JSON.parse(x.result.stdout);}catch{throw new InfrastructureError('VM synthetic tool response invalid');}req(v?.response&&typeof v.response.ok==='boolean','VM synthetic tool response invalid');return {response:v.response,state:toolState(v.state),receipt:x.receipt,qualityMeasured:false};
 }
 async executeSyntheticTool({tool,args,state,signal}={}){return this.#exclusive(stop=>this.#syntheticTool(tool,args,state,stop),signal);}
 async executePythonGroup({caseId,index,answer,signal}={}){
  return this.#exclusive(async stop=>{req(this.#lease,'Actual VM judge verification required');const parsed=extractPythonSource(answer);req(parsed,'No exact bounded Python source candidate');const marker='BADGR_PYTHON_'+randomUUID(),g=buildPythonSandboxGroup(caseId,index,marker),v=await this.#syntheticTool('run_python',{code:g.code},{'candidate.py':Buffer.from(parsed.source).toString('base64')},stop);const r=v.response.result,valid=typeof v.response.ok==='boolean'&&Number.isInteger(r?.exitCode)&&typeof r?.stdout==='string'&&typeof r?.stderr==='string';
   return {status:valid?'judge-group-observed':'judge-group-unmeasured',caseId,index,caseHash:pythonCaseHash(caseId),protocolDigest:PYTHON_PROTOCOL_DIGEST,inputDigest:g.inputDigest,sourceDigest:parsed.sourceDigest,groupMatch:valid?v.response.ok===true&&r.exitCode===0&&matchPythonGroupOutput(r.stdout,marker,g.expected):null,receipt:v.receipt,qualityMeasured:false,comparable:false,modelSideIsolationVerified:false};
  },signal);
 }
}
