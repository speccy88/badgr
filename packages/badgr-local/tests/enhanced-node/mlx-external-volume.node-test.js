import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MlxExternalVolume,MLX_VOLUME_POLICY,validateMlxDirectoryIdentity,verifyMlxVolumeFreshness,boundedMlxUuidCheck} from '../../src/enhanced/mlx-external-volume.js';
import {parseMacExternalVolumeInfo} from '../../src/enhanced/mac-engine-review-evidence.js';
import {createMemoryWatchdog} from '../../src/enhanced/memory-watchdog.js';
const G=2**30,M=2**20,uid=501n;
const anchor={dev:12n,ino:44n,uid,mode:0o40700n,directory:true,symlink:false};
const verify=(patch={})=>validateMlxDirectoryIdentity({expected:anchor,named:anchor,held:anchor,uid,device:12n,privateRoot:true,canonicalPath:true,...patch});
test('exact named/held directory device, inode, owner and mode; no mount replacement, alias or nonprivate substitute',()=>{
 assert.equal(verify(),true);
 for(const edit of [{named:{...anchor,dev:13n}},{held:{...anchor,ino:45n}},{named:{...anchor,uid:502n}},{held:{...anchor,mode:0o40755n}},{named:{...anchor,symlink:true}},{named:{...anchor,directory:false}},{canonicalPath:false},{device:13n},{uid:0n},{expected:{...anchor,mode:0o40777n},named:{...anchor,mode:0o40777n},held:{...anchor,mode:0o40777n}}])assert.throws(()=>verify(edit),/identity|owner|mode|device/);
 const root={...anchor,uid:0n,mode:0o40755n};assert.equal(verify({expected:root,named:root,held:root,allowRootOwner:true,privateRoot:false}),true);assert.throws(()=>verify({expected:root,named:root,held:root}),/owner/);
});
test('native volume identity requires exact UUID, mountpoint, external and ownership enabled; staleness never treated as valid',()=>{
 const pin={root:'/Volumes/Synthetic SSD',uuid:'12345678-1234-1234-1234-123456789ABC'},xml='<plist><dict><key>MountPoint</key><string>'+pin.root+'</string><key>VolumeUUID</key><string>'+pin.uuid+'</string><key>Internal</key><false/><key>GlobalPermissionsEnabled</key><true/></dict></plist>';
 assert.equal(parseMacExternalVolumeInfo(xml,pin).ownershipEnabled,true);
 for(const bad of [xml.replace(pin.uuid,'bad'),xml.replace('<false/>','<true/>'),xml.replace('<true/>','<false/>'),xml.replace(pin.root,'/Volumes/Other'),xml.replace('GlobalPermissionsEnabled','Unknown')])assert.throws(()=>parseMacExternalVolumeInfo(bad,pin));
 assert.equal(verifyMlxVolumeFreshness({lastVerifiedMs:100,nowMs:100+MLX_VOLUME_POLICY.maxUuidAgeMs}),true);
 for(const args of [{lastVerifiedMs:null,nowMs:100},{lastVerifiedMs:100,nowMs:99},{lastVerifiedMs:100,nowMs:101+MLX_VOLUME_POLICY.maxUuidAgeMs},{lastVerifiedMs:100,nowMs:101,failed:true}])assert.throws(()=>verifyMlxVolumeFreshness(args),/stale/);
 assert.equal(MLX_VOLUME_POLICY.uuidDeadlineMs,3000);assert.equal(MLX_VOLUME_POLICY.minDiskBytes,4*G);
 if(process.platform!=='darwin'||process.arch!=='arm64')assert.throws(()=>new MlxExternalVolume(pin.root,pin.uuid),/Native unprivileged Apple Silicon/);
});
test('complete UUID proof deadline and cancellation fail closed even if a synthetic async check ignores cancellation',async()=>{
 const aborted=new AbortController();aborted.abort();await assert.rejects(boundedMlxUuidCheck(async()=>{throw Error('must not execute')},{signal:aborted.signal}));
 assert.equal(await boundedMlxUuidCheck(async()=>17),17);
 const start=performance.now(),keepalive=setInterval(()=>{},1000);
 try{await assert.rejects(boundedMlxUuidCheck(async()=>new Promise(()=>{})),/timed out/);assert.ok(performance.now()-start>=2900&&performance.now()-start<5000);}finally{clearInterval(keepalive);}
});
const fakeChild=()=>({pid:123,exitCode:null,signalCode:null,kills:[],kill(s){this.kills.push(s);this.signalCode=s;return true}});
const sampleMac=pid=>({hostAvailableBytes:8*G,swapouts:22,pageouts:10,pressureFreePercent:60,...(pid?{physicalFootprintBytes:2*G,peakPhysicalFootprintBytes:3*G}:{physicalProbeVerified:true})});
test('synthetic unchanged Darwin memory watchdog fails closed for replaced mount and physical pressure independently; exact owned child only',async()=>{
 // Test the existing generic Darwin physical-footprint watchdog with synthetic
 // telemetry. This does not qualify MLX or spoof actual platform admission.
 for(const breach of ['mount','pressure']){
  let child=null,changed=false;const w=createMemoryWatchdog({kind:'llama.cpp-metal',platform:'darwin',limits:{maxMemoryBytes:8*G,minRamBytes:2*G,minVramBytes:768*M},getChild:()=>child,sample:async({pid})=>{verify(changed&&breach==='mount'?{named:{...anchor,dev:13n}}:{});return {...sampleMac(pid),...(changed&&breach==='pressure'?{pageouts:11}:{})};}});
  try{assert.ok(await w.arm());child=fakeChild();w.childStarted(child);assert.ok(await w.verifyLoaded({managed:true,residency:'gpu-reported-full'}));changed=true;await w.check();assert.equal(w.signal.aborted,true);assert.deepEqual(child.kills,['SIGKILL']);assert.equal(w.report().breach.code,breach==='mount'?'telemetry_unavailable':'host_memory_pressure');}finally{await w.close();}
 }
});
