import test from 'node:test';
import assert from 'node:assert/strict';
import {DarwinVmJudge,validateDarwinVmJudgePin,validateDarwinMachineInspect,verifyDarwinGuestMounts,validateDarwinVmInfo,darwinVmJudgePrograms,darwinVmContainerArgs,verifyDarwinVmContainer,verifyDarwinVmImage,planDarwinVmJudgeCleanup} from '../../src/enhanced/darwin-vm-judge.js';
import {PYTHON_CASES,buildPythonSandboxGroup,PYTHON_PROTOCOL_DIGEST,pythonCaseHash,matchPythonGroupOutput} from '../../src/enhanced/python-coding.js';
import {stableHash} from '../../src/enhanced/store.js';
const h='a'.repeat(64),id='b'.repeat(64),nonce='12345678-1234-4321-9234-123456789abc',name='badgr-vm-'+nonce,imageId='sha256:'+h;
const pin={binary:'/opt/homebrew/Cellar/podman/6.1.3/bin/podman',binarySha256:h,imageId,imageManifestDigest:'sha256:'+'d'.repeat(64),machine:'badgr-synthetic-judge',socket:'/private/var/folders/x/T/podman/synthetic.sock'};
const machine={Name:pin.machine,State:'running',Rootful:false,Rosetta:false,UserModeNetworking:true,ConnectionInfo:{PodmanSocket:{Path:pin.socket.slice('/private'.length)},PodmanPipe:null},Created:'2026-01-01T00:00:00Z',LastUp:'2026-01-02T00:00:00Z',Resources:{CPUs:2,Memory:2048,DiskSize:32,USBs:[]},SSHConfig:{RemoteUsername:'core',Port:53298}};
const guestMounts='22 1 253:0 / / rw - btrfs /dev/vda rw\n23 22 0:1 / /proc rw - proc proc rw\n24 22 0:2 / /sys/fs/cgroup ro - cgroup2 cgroup rw\n';
const clone=structuredClone;
test('Darwin guard requires explicit existing native machine/image and safe exact socket, no constructor on unsupported platform',()=>{
 assert.deepEqual(validateDarwinVmJudgePin(pin),pin);
 for(const p of [{...pin,socket:'ssh://host/run/podman.sock'},{...pin,socket:'/Users/reader/shared.sock'},{...pin,socket:'/private/var/folders/../run/socket'},{...pin,machine:'--remote'},{...pin,imageId:'python:latest'},{...pin,command:'sh'}])assert.throws(()=>validateDarwinVmJudgePin(p));
 assert.throws(()=>new DarwinVmJudge({pin}),/Explicit dormant/);
 if(process.platform!=='darwin'||process.arch!=='arm64')assert.throws(()=>new DarwinVmJudge({pin,manualOptIn:true}),/Explicit dormant/);
});
test('actual documented machine metadata closed shape, fails rootful/stopped/oversized/emulated/mismatched socket and USB',()=>{
 const p=validateDarwinMachineInspect([machine],pin);assert.equal(p.memoryMiB,2048);
 for(const m of [{...machine,Rootful:true},{...machine,Rosetta:true},{...machine,State:'stopped'},{...machine,Resources:{...machine.Resources,Memory:8192}},{...machine,Resources:{...machine.Resources,USBs:[{}]}},{...machine,SSHConfig:{...machine.SSHConfig,RemoteUsername:'root'}},{...machine,ConnectionInfo:{PodmanSocket:{Path:'/var/folders/x/T/other.sock'}}}])assert.throws(()=>validateDarwinMachineInspect([m],pin));
 assert.throws(()=>validateDarwinMachineInspect([machine,machine],pin));
});
test('guest mount roster must be native Linux filesystem only; known personal/unknown/network shares fail closed and raw paths are not returned',()=>{
 const m=verifyDarwinGuestMounts(guestMounts);assert.equal(m.mountCount,3);assert.equal(m.noKnownHostMounts,true);assert(!JSON.stringify(m).includes('/dev/vda'));
 for(const row of ['25 22 0:3 / /Users rw - virtiofs host rw','25 22 0:3 / /mnt/data rw - 9p host rw','25 22 0:3 / /opt/data rw - nfs server:/ rw','25 22 0:3 / /Volumes rw - ext4 /dev/vdb rw','25 22 0:3 / /other rw - suspicious unknown rw','25 22 8:2 / /mnt/data rw - ext4 /dev/sdb rw','25 22 0:3 / /mnt/auto rw - autofs systemd rw','25 22 0:3 / /other rw - tmpfs /foreign/source rw','25 22 8:2 / /boot rw - ext4 /dev/sdb rw','22 22 0:3 / /other rw - tmpfs tmpfs rw','25 22 0:3 / /bad\\040name rw - tmpfs tmpfs rw'])assert.throws(()=>verifyDarwinGuestMounts(guestMounts+row));
 assert.throws(()=>verifyDarwinGuestMounts('22 1 253:0 / / rw - btrfs /dev/vda rw'));
 assert.deepEqual(validateDarwinVmInfo({host:{os:'linux',arch:'arm64',cgroupVersion:'v2',security:{rootless:true}}}),{os:'linux',architecture:'arm64',rootless:true,cgroupVersion:'v2'});
 for(const h of [{os:'linux',arch:'amd64',cgroupVersion:'v2',security:{rootless:true}},{os:'linux',arch:'arm64',cgroupVersion:'v1',security:{rootless:true}},{os:'linux',arch:'arm64',cgroupVersion:'v2',security:{rootless:false}}])assert.throws(()=>validateDarwinVmInfo({host:h}));
});
test('fixed create contract has no host mounts, pulls, logs, privileges or arbitrary executable; actual precheck before stdin and hidden marker removed',()=>{
 const {probe,tool}=darwinVmJudgePrograms(),a=darwinVmContainerArgs({name,nonce,imageId,program:tool});
 for(const v of ['--pull=never','--network=none','--read-only','--read-only-tmpfs=false','--image-volume=ignore','--http-proxy=false','--restart=no','--log-driver=none','--cap-drop=ALL','--security-opt=no-new-privileges','--memory','256m','--memory-swap','64','--userns=auto'])assert(a.includes(v),v);
 for(const v of ['--volume','--mount','--privileged','--device','--env-host','--publish','--replace','--rm'])assert(!a.includes(v),v);
 assert.equal(a.at(-1),tool);assert(tool.indexOf("status.get('Seccomp')")<tool.indexOf('data=json.load(sys.stdin)'));assert(tool.includes("pathlib.Path('/work/.isolation-probe').unlink()"));assert(probe.endsWith("print('badgr-isolation-ok')\n"));
 assert.throws(()=>darwinVmContainerArgs({name,nonce,imageId,program:'os.system("arbitrary")'}));assert.throws(()=>darwinVmContainerArgs({name:'user-container',nonce,imageId,program:tool}));
});
test('container create-before-start inspection exact image/owned ID and isolation settings deny every unknown or changed risk',()=>{
 const program=darwinVmJudgePrograms().tool,context={id,name,nonce,imageId,program},fixture={Id:id,Name:name,Image:h,State:{Running:false,Status:'configured'},Path:'/usr/local/bin/python',Args:['-I','-B','-c',program],Config:{Labels:{'org.badgr.owned':nonce},User:'65532:65532',WorkingDir:'/work',Env:['PATH=/usr/local/bin','HOME=/tmp','BADGR_MEMORY_LIMIT=268435456']},Pod:'',Dependencies:[],Mounts:[],EffectiveCaps:[],BoundingCaps:[],HostConfig:{Privileged:false,ReadonlyRootfs:true,NetworkMode:'none',PidMode:'private',IpcMode:'private',UTSMode:'private',UsernsMode:'auto',Binds:[],VolumesFrom:null,Devices:[],PublishAllPorts:false,PortBindings:{},AutoRemove:false,RestartPolicy:{Name:'no'},LogConfig:{Type:'none'},SecurityOpt:['no-new-privileges'],Memory:256*2**20,MemorySwap:256*2**20,PidsLimit:64,CpuQuota:100000,CpuPeriod:100000,Tmpfs:{'/work':'rw,nosuid,nodev,noexec,size=16m','/tmp':'rw,nosuid,nodev,noexec,size=32m'}}};
 const result=verifyDarwinVmContainer([fixture],context);assert.equal(result.network,'none');assert.equal(result.memoryMiB,256);
 for(const update of [x=>x.Image='c'.repeat(64),x=>x.Name='unrelated',x=>x.Config.Labels={},x=>x.State.Running=true,x=>x.Path='/bin/sh',x=>x.Args=['-c','arbitrary'],x=>x.Config.Env.push('API_KEY=fake'),x=>x.Mounts.push({Type:'bind',Destination:'/work'}),x=>x.HostConfig.Binds=['/Users/demo:/work'],x=>x.HostConfig.Privileged=true,x=>x.HostConfig.NetworkMode='host',x=>x.HostConfig.MemorySwap*=2,x=>x.HostConfig.Devices=[{}],x=>x.HostConfig.SecurityOpt.push('seccomp=unconfined'),x=>delete x.HostConfig.PidsLimit,x=>x.HostConfig.RestartPolicy.Name='always',x=>x.HostConfig.LogConfig.Type='journald',x=>x.HostConfig.Tmpfs['/other']='rw']){const x=clone(fixture);update(x);assert.throws(()=>verifyDarwinVmContainer([x],context));}
});
test('existing compact Python fixture groups reused exactly, no host interpreter or score computation from fixture alone',()=>{
 const c=PYTHON_CASES[0],marker='BADGR_PYTHON_'+nonce,g=buildPythonSandboxGroup(c.id,0,marker);
 assert.equal(g.inputDigest,stableHash(c.groups[0].args));assert.deepEqual(g.expected,c.groups[0].expected);assert(g.code.includes('from candidate import solve'));assert(g.code.includes(marker));assert.match(PYTHON_PROTOCOL_DIGEST,/^[a-f0-9]{64}$/);assert.match(pythonCaseHash(c.id),/^[a-f0-9]{64}$/);
 assert.equal(matchPythonGroupOutput(marker+':'+JSON.stringify(g.expected)+'\n',marker,g.expected),true);assert.throws(()=>buildPythonSandboxGroup(c.id,99,marker));assert.throws(()=>buildPythonSandboxGroup('missing',0,marker));
});

test('official reviewed native Python image binds local ID plus immutable registry manifest; unknown or mutable publisher refuses',()=>{
 const row={Id:imageId,Os:'linux',Architecture:'arm64',RepoDigests:['docker.io/library/python@'+pin.imageManifestDigest]};assert.equal(verifyDarwinVmImage([row],pin).manifestDigest,pin.imageManifestDigest);
 for(const v of [{...row,Architecture:'amd64'},{...row,Id:'sha256:'+'e'.repeat(64)},{...row,RepoDigests:['docker.io/library/python:latest']},{...row,RepoDigests:['example.test/python@'+pin.imageManifestDigest]},{...row,RepoDigests:[]}])assert.throws(()=>verifyDarwinVmImage([v],pin));
});
test('cleanup selects exact owned container only on original VM; absent, cancellation and unknown identity are not score authority',()=>{
 const identity='e'.repeat(64),scope={id,name,nonce,originalIdentity:identity,currentIdentity:identity},row={Id:id,Name:name,Config:{Labels:{'org.badgr.owned':nonce}}};
 assert.deepEqual(planDarwinVmJudgeCleanup([row],scope),{status:'remove-exact-id',id});assert.deepEqual(planDarwinVmJudgeCleanup(null,{...scope,id:null,knownAbsent:true}),{status:'no-container',id:null});assert.deepEqual(planDarwinVmJudgeCleanup([row],{...scope,id:null}),{status:'remove-exact-id',id});
 for(const [value,opts] of [[null,scope],[[row],{...scope,currentIdentity:'f'.repeat(64)}],[[{...row,Name:'user-container'}],scope],[[{...row,Config:{Labels:{}}}],scope],[[{...row,Id:'f'.repeat(64)}],scope],[[row,row],scope],[null,{...scope,id:null,knownAbsent:false}]])assert.throws(()=>planDarwinVmJudgeCleanup(value,opts));
});

test('guest normal same-root subvolumes and same virtual disk system boot may pass but foreign blocks never do',()=>{
 const root='22 1 253:3 /root / rw - btrfs /dev/vda3 rw\n24 22 0:2 / /sys/fs/cgroup ro - cgroup2 cgroup rw\n';
 const same='25 22 253:3 /var /var rw - btrfs /dev/vda3 rw\n',boot='26 22 253:2 / /boot ro - ext4 /dev/vda2 ro\n',efi='27 22 253:1 / /boot/efi ro - vfat /dev/vda1 ro\n';
 assert.equal(verifyDarwinGuestMounts(root+same+boot+efi).mountCount,5);assert.throws(()=>verifyDarwinGuestMounts(root+same+boot.replace('/dev/vda2','/dev/vdb2')));assert.throws(()=>verifyDarwinGuestMounts(root+same.replace('/var /var','/var /Volumes')));assert.throws(()=>verifyDarwinGuestMounts(root+boot.replace('/boot','/mnt/foreign')));
});
