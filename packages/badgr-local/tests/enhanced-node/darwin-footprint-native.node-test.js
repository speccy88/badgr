import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {DARWIN_RUSAGE_V4_PROBE,readDarwinProcessFootprint,parseDarwinFootprintResponse,sampleMemoryTelemetry,createMemoryWatchdog} from '../../src/enhanced/memory-watchdog.js';
const exec=promisify(execFile),G=2**30;
const vm='Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 100000.\nPages inactive: 200000.\nPages speculative: 50000.\nSwapouts: 25.\nPageouts: 4.\n';
const mockHost=async(name,args)=>name==='vm_stat'?{stdout:vm}:name==='memory_pressure'?{stdout:'System-wide memory free percentage: 67%'}:null;
const ok={status:'ok',physicalFootprintBytes:2**20,peakPhysicalFootprintBytes:4*2**20};
test('Darwin footprint native response is exact, bounded and closed; error categories never expose raw fields',async()=>{
 assert.deepEqual(parseDarwinFootprintResponse(JSON.stringify(ok)),{physicalFootprintBytes:2**20,peakPhysicalFootprintBytes:4*2**20,physicalSource:'darwin proc_pid_rusage V4'});
 for(const reason of ['permission','not-found','unsupported','invalid-data','exited','unavailable']){
  assert.throws(()=>parseDarwinFootprintResponse(JSON.stringify({status:'failed',reason})),e=>e.probeReason===reason&&!e.message.includes('private'));
 }
 for(const x of [null,[],{}, {...ok,physicalFootprintBytes:0},{...ok,peakPhysicalFootprintBytes:1},{...ok,physicalFootprintBytes:2**53},{...ok,physicalSource:'/private/path'},{status:'failed',reason:'/private/path'},{status:'failed',reason:'permission',raw:'secret'},'malformed']){
  assert.throws(()=>parseDarwinFootprintResponse(JSON.stringify(x)),e=>e.probeReason==='invalid-data'&&!e.message.includes('private'));
 }
 const opts=[];const result=await readDarwinProcessFootprint({pid:123,execImpl:async(cmd,args,o)=>{opts.push(o);assert.equal(args[0],'-c');assert.equal(args[2],'123');return {stdout:JSON.stringify(ok)};}});
 assert.equal(result.peakPhysicalFootprintBytes,ok.peakPhysicalFootprintBytes);assert.equal(opts[0].timeout,900);assert.equal(opts[0].maxBuffer,256*1024);
 await assert.rejects(readDarwinProcessFootprint({pid:0,execImpl:()=>assert.fail('invalid PID executed')}),e=>e.probeReason==='invalid-data');
});
test('Darwin failure categories preserve the actual guarded breach, no retry or stale footprint fallback',async()=>{
 for(const reason of ['permission','not-found','unsupported','invalid-data','exited','unavailable','timeout']){
  let child=null,failed=false,calls=0;
  const sample=args=>sampleMemoryTelemetry({...args,execImpl:async(name,argv,o)=>{
   const host=await mockHost(name,argv);if(host)return host;
   calls++;assert.equal(o.timeout,900);
   if(failed&&reason==='timeout'){const e=new Error('/private/secret raw probe');e.killed=true;throw e;}
   return {stdout:JSON.stringify(failed?{status:'failed',reason}:ok)};
  }});
  const w=createMemoryWatchdog({kind:'llama.cpp-metal',platform:'darwin',getChild:()=>child,sample});
  try{
   assert.ok(await w.arm());child={pid:123,exitCode:null,signalCode:null,kills:[],kill(sig){this.kills.push(sig);this.signalCode=sig;return true;}};
   assert.ok(await w.verifyLoaded({managed:true,residency:'gpu-reported-full'}));failed=true;const before=calls;assert.equal(await w.check(),false);
   const r=w.report(),f=r.telemetryDiagnostics.lastFailedSample;assert.equal(r.breach.code,'telemetry_unavailable');assert.equal(f.source,'darwin-process-footprint');assert.equal(f.reason,reason);assert.equal(f.ownedChildState,'live');assert.deepEqual(child.kills,['SIGKILL']);assert.equal(calls,before+1);assert.equal(r.peakPhysicalFootprintBytes,ok.peakPhysicalFootprintBytes);assert.doesNotMatch(JSON.stringify(r),/private\/secret|raw probe/);
  }finally{await w.close();}
 }
});
// Real SDK ABI check on hosted macOS only. A tiny own C child uses the
// SDK's struct, then the production ctypes probe reads that exact live child.
// No model, GPU, installed engine, unrelated PID, elevated access or network.
const C=String.raw`
#include <libproc.h>
#include <sys/resource.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
int main(void) {
    struct rusage_info_v4 r={0};
    volatile unsigned char *p=malloc(2*1024*1024);
    if(!p)return 2;
    for(size_t i=0;i<2*1024*1024;i+=4096)p[i]=1;
    if(proc_pid_rusage(getpid(),RUSAGE_INFO_V4,(rusage_info_t*)&r)!=0)return 3;
    if(!r.ri_proc_start_abstime||r.ri_proc_exit_abstime||!r.ri_phys_footprint||r.ri_lifetime_max_phys_footprint<r.ri_phys_footprint)return 4;
    printf("{\"size\":%zu,\"footprintOffset\":%zu,\"peakOffset\":%zu,\"startOffset\":%zu,\"exitOffset\":%zu,\"current\":%llu,\"peak\":%llu}\n",
      sizeof(r),offsetof(struct rusage_info_v4,ri_phys_footprint),offsetof(struct rusage_info_v4,ri_lifetime_max_phys_footprint),offsetof(struct rusage_info_v4,ri_proc_start_abstime),offsetof(struct rusage_info_v4,ri_proc_exit_abstime),(unsigned long long)r.ri_phys_footprint,(unsigned long long)r.ri_lifetime_max_phys_footprint);
    fflush(stdout); (void)getchar(); free((void*)p); return 0;
}
`;
test('actual hosted Darwin SDK struct agrees with production ctypes probe on its own live bounded child',{skip:process.platform!=='darwin',timeout:30000},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-native-footprint-')),src=path.join(root,'fixture.c'),binary=path.join(root,'fixture');
 let child,reader,closed,deathTimer;
 try{
  await fs.writeFile(src,C);await exec('/usr/bin/xcrun',['clang','-std=c11','-Wall','-Wextra','-Werror',src,'-o',binary],{timeout:12000,maxBuffer:64*1024});
  const layout=JSON.parse((await exec('python3',['-c',DARWIN_RUSAGE_V4_PROBE,'--layout'],{timeout:3000,maxBuffer:4096})).stdout);
  child=spawn(binary,[],{stdio:['pipe','pipe','ignore']});closed=once(child,'close');deathTimer=setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');},8000);deathTimer.unref();reader=createInterface({input:child.stdout,crlfDelay:Infinity});
  const ready=await Promise.race([once(reader,'line').then(x=>JSON.parse(x[0])),closed.then(()=>{throw Error('SDK fixture exited before ready');}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('SDK fixture ready timeout')),3000);t.unref();})]);
  const {current,peak,...sdk}=ready;assert.deepEqual(layout,sdk);assert.ok(current>0&&peak>=current);
  const a=await readDarwinProcessFootprint({pid:child.pid});const b=await readDarwinProcessFootprint({pid:child.pid});
  assert.ok(a.physicalFootprintBytes>0&&a.peakPhysicalFootprintBytes>=a.physicalFootprintBytes);assert.ok(b.peakPhysicalFootprintBytes>=a.peakPhysicalFootprintBytes&&a.peakPhysicalFootprintBytes>=peak);
  assert.equal(child.exitCode,null);child.stdin.end();assert.deepEqual(await closed,[0,null]);
 }finally{clearTimeout(deathTimer);reader?.close();if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await closed?.catch(()=>{});}await fs.rm(root,{recursive:true,force:true});}
});
