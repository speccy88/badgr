import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {constants as F} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import dgram from 'node:dgram';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {evaluateDarwinClosedBookFixture,verifyOnlyAppSandboxEntitlement,requireSignedEntitlementXml,classifySyntheticChildFailure} from '../../src/enhanced/darwin-closedbook-review.js';
const identity={device:'100',inode:'123',size:22},entitlements={'com.apple.security.app-sandbox':true};
const keys=['path','tcp4','tcp6','udp4','udp6','listen4','listen6'];
const row=state=>({...Object.fromEntries(keys.map(k=>[k,{state,errno:state==='allowed'?0:1}])),taskEntitlements:{appSandbox:state==='allowed'?'absent':'true',networkClient:'absent',networkServer:'absent'},fd:{readOnly:true,pread:true,fileStream:true,mmapSharedRead:true,mmapPrivateRead:true,...identity}});
const observed={controlTcp4:1,controlTcp6:1,controlUdp4:1,controlUdp6:1,sandboxTcp4:0,sandboxTcp6:0,sandboxUdp4:0,sandboxUdp6:0};
test('synthetic App Sandbox witness requires exact positive/negative proof and never admits native/model isolation',()=>{
 const p={control:row('allowed'),sandboxed:row('denied'),entitlements,identity,observed},r=evaluateDarwinClosedBookFixture(p);assert.equal(r.inheritedReadOnlyFdAndMmapObserved,true);for(const k of ['approvedNative','comparisonEligible','modelSideIsolationVerified','modelExecuted','completeFilesystemIsolation','completeNetworkIsolation'])assert.equal(r[k],false,k);
 for(const k of keys){const x=structuredClone(p);x.sandboxed[k]={state:'unknown',errno:2};assert.throws(()=>evaluateDarwinClosedBookFixture(x));}
 for(const k of ['readOnly','pread','fileStream','mmapSharedRead','mmapPrivateRead']){const x=structuredClone(p);x.sandboxed.fd[k]=false;assert.throws(()=>evaluateDarwinClosedBookFixture(x));}
 assert.throws(()=>evaluateDarwinClosedBookFixture({...p,observed:{...observed,sandboxTcp4:1}}));assert.throws(()=>evaluateDarwinClosedBookFixture({...p,control:row('denied')}));assert.throws(()=>evaluateDarwinClosedBookFixture({...p,identity:{...identity,inode:'124'}}));
 for(const field of ['appSandbox','networkClient','networkServer']){const x=structuredClone(p);x.sandboxed.taskEntitlements[field]='unknown';assert.throws(()=>evaluateDarwinClosedBookFixture(x));}
 for(const ext of [{'com.apple.security.network.client':false},{'com.apple.security.network.server':true},{'com.apple.security.files.user-selected.read-write':true},{'com.apple.security.inherit':true}])assert.throws(()=>verifyOnlyAppSandboxEntitlement({...entitlements,...ext}));
});
test('explicit raw codesign XML format gate rejects human-readable DER and malformed framing before plist parsing',()=>{
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>com.apple.security.app-sandbox</key><true/></dict></plist>\n';
 assert.equal(requireSignedEntitlementXml(xml),xml);
 for(const bad of ['','[Dict]\n [Key] com.apple.security.app-sandbox\n [Value] [Bool] true',xml.slice(0,-10),'noise '+xml,xml+'garbage',xml.replace('</plist>','\0</plist>'),xml+' '.repeat(65536)])assert.throws(()=>requireSignedEntitlementXml(bad),/raw XML unavailable/);
 assert.throws(()=>verifyOnlyAppSandboxEntitlement({'com.apple.security.app-sandbox':true,'com.apple.security.network.client':false}));
});
test('native child failure diagnostics preserve phase, exit and bounded categorical evidence only',()=>{
 const d=classifySyntheticChildFailure({phase:'sandboxed',reason:'exit-failure',exitCode:1,signal:'SIGABRT',stderrPresent:true,stdoutBytes:1,stderrBytes:65537,elapsedMs:42,stderr:'PRIVATE',argv:['PRIVATE'],pid:123});
 assert.equal(d.phase,'sandboxed');assert.equal(d.reason,'exit-failure');assert.equal(d.exitCode,1);assert.equal(d.signal,'SIGABRT');assert.equal(d.stderrBytes,65536);assert.equal(d.approvedNative,false);assert.doesNotMatch(JSON.stringify(d),/PRIVATE|argv|pid/);
 assert.equal(classifySyntheticChildFailure({phase:'control',reason:'timeout',signal:'unverified raw output'}).signal,'other');
 assert.throws(()=>classifySyntheticChildFailure({phase:'PRIVATE',reason:'exit-failure'}));assert.throws(()=>classifySyntheticChildFailure({phase:'control',reason:'PRIVATE'}));
});
const hosted=process.platform==='darwin'&&process.arch==='arm64'&&process.env.GITHUB_ACTIONS==='true'&&process.env.CI==='true';
const run=promisify(execFile),fixedEnv={PATH:'/usr/bin:/bin',LC_ALL:'C',HOME:process.env.HOME};
const source=fileURLToPath(new URL('./fixtures/darwin-closedbook/probe.c',import.meta.url)),plist=fileURLToPath(new URL('./fixtures/darwin-closedbook/entitlements.plist',import.meta.url));
const payload=Buffer.from('BADGR_SYNTHETIC_FD_V1\n');
function tcp(host){const peer=net.createServer(socket=>{peer.count++;socket.destroy();});peer.count=0;return new Promise((resolve,reject)=>{peer.once('error',reject);peer.listen({host,port:0,ipv6Only:host==='::1'},()=>resolve(peer));});}
function udp(type,host){const peer=dgram.createSocket(type);peer.count=0;peer.on('message',b=>{if(b.toString('utf8')==='BADGR_LOCAL_ONLY_V1')peer.count++;else peer.count+=1000;});return new Promise((resolve,reject)=>{peer.once('error',reject);peer.bind(0,host,()=>resolve(peer));});}
function invoke(phase,binary,ports,file,fd){return new Promise((resolve,reject)=>{
 const started=performance.now();let child,stdout='',stderr='',stdoutBytes=0,stderrBytes=0,forcedFailure=null,settled=false,timer;
 const fail=(reason,exitCode=null,signal=null)=>{if(settled)return;settled=true;clearTimeout(timer);const d=classifySyntheticChildFailure({phase,reason,exitCode,signal,stderrPresent:stderr.trim()!=='',stdoutBytes,stderrBytes,elapsedMs:Math.ceil(performance.now()-started)});console.log(JSON.stringify(d));reject(Error('Synthetic native child failed: '+phase+' / '+reason));};
 try{child=spawn(binary,[...ports.map(String),file],{env:fixedEnv,stdio:['ignore','pipe','pipe',fd],windowsHide:true});}catch{fail('spawn-failure');return;}
 const stop=reason=>{if(!forcedFailure){forcedFailure=reason;child.kill('SIGKILL');}};
 timer=setTimeout(()=>stop('timeout'),10000);
 for(const [stream,isErr] of [[child.stdout,false],[child.stderr,true]])stream.on('data',b=>{if(isErr){stderrBytes+=b.length;if(stderrBytes<=4096)stderr+=b;else stop('output-cap');}else{stdoutBytes+=b.length;if(stdoutBytes<=4096)stdout+=b;else stop('output-cap');}});
 child.once('error',()=>fail('spawn-failure'));child.once('close',(code,signal)=>{if(settled)return;if(forcedFailure||code!==0||signal||stderr.trim()){fail(forcedFailure??(code!==0||signal?'exit-failure':'stderr-present'),code,signal);return;}let parsed;try{parsed=JSON.parse(stdout);}catch{fail('malformed-response',code,signal);return;}clearTimeout(timer);settled=true;resolve(parsed);});
});}
const tick=()=>new Promise(r=>setTimeout(r,250));
test('actual hosted Darwin arm64 App Sandbox only fixture: positive control, kernel-denied local socket, inherited read-only synthetic FD', {skip:!hosted,timeout:90000},async()=>{
 const dir=await fs.mkdtemp(path.join(os.homedir(),'.badgr-closedbook-fixture-')),control=path.join(dir,'control'),sandboxed=path.join(dir,'sandboxed'),file=path.join(dir,'outside-synthetic.txt'),entFile=path.join(dir,'signed-entitlements.plist');let fd,peers=[];
 try{
  await fs.chmod(dir,0o700);await fs.writeFile(file,payload,{mode:0o600,flag:'wx'});fd=await fs.open(file,F.O_RDONLY|F.O_NOFOLLOW);const s=await fd.stat({bigint:true}),named=await fs.lstat(file,{bigint:true});assert(s.isFile()&&s.nlink===1n&&s.dev===named.dev&&s.ino===named.ino&&!named.isSymbolicLink());const exact={device:String(s.dev),inode:String(s.ino),size:Number(s.size)};
  await run('/usr/bin/xcrun',['--sdk','macosx','clang','-arch','arm64','-std=c11','-Wall','-Wextra','-Werror','-O2',source,'-framework','Security','-framework','CoreFoundation','-o',control],{env:fixedEnv,timeout:30000,maxBuffer:65536});
  await fs.copyFile(control,sandboxed,F.COPYFILE_EXCL);const digest=bytes=>createHash('sha256').update(bytes).digest('hex');assert.equal(digest(await fs.readFile(control)),digest(await fs.readFile(sandboxed)));await run('/usr/bin/codesign',['--force','--sign','-','--identifier','org.badgr.closedbook.fixture','--entitlements',plist,sandboxed],{env:fixedEnv,timeout:10000,maxBuffer:65536});
  await run('/usr/bin/codesign',['--verify','--strict',sandboxed],{env:fixedEnv,timeout:10000,maxBuffer:65536});
  const e=await run('/usr/bin/codesign',['--display','--entitlements','-','--xml',sandboxed],{env:fixedEnv,timeout:10000,maxBuffer:65536});await fs.writeFile(entFile,requireSignedEntitlementXml(e.stdout),{mode:0o600,flag:'wx'});
  const parsed=JSON.parse((await run('/usr/bin/plutil',['-convert','json','-o','-',entFile],{env:fixedEnv,timeout:5000,maxBuffer:65536})).stdout);verifyOnlyAppSandboxEntitlement(parsed);
  peers.push(await tcp('127.0.0.1'));peers.push(await tcp('::1'));peers.push(await udp('udp4','127.0.0.1'));peers.push(await udp('udp6','::1'));
  const ports=peers.map(p=>p.address().port);
  const c=await invoke('control',control,ports,file,fd.fd);await tick();const first=peers.map(p=>p.count);
  const a=await invoke('sandboxed',sandboxed,ports,file,fd.fd);await tick();const second=peers.map((p,i)=>p.count-first[i]);
  const got={controlTcp4:first[0],controlTcp6:first[1],controlUdp4:first[2],controlUdp6:first[3],sandboxTcp4:second[0],sandboxTcp6:second[1],sandboxUdp4:second[2],sandboxUdp6:second[3]};
  // Diagnostic before the gate: no raw output, paths, ports or process/inode
  // identities even if the actual kernel refuses one of the hypotheses.
  const project=x=>({taskEntitlements:Object.fromEntries(['appSandbox','networkClient','networkServer'].map(k=>[k,['true','false','absent','unknown'].includes(x.taskEntitlements?.[k])?x.taskEntitlements[k]:'unknown'])),capabilities:Object.fromEntries(keys.map(k=>[k,x[k]?.state??'unknown'])),fd:{readOnly:x.fd?.readOnly===true,pread:x.fd?.pread===true,fileStream:x.fd?.fileStream===true,mmapSharedRead:x.fd?.mmapSharedRead===true,mmapPrivateRead:x.fd?.mmapPrivateRead===true}});
  console.log(JSON.stringify({nativeFixture:'darwin-app-sandbox-diagnostic',control:project(c),sandboxed:project(a),observed:got}));
  const result=evaluateDarwinClosedBookFixture({control:c,sandboxed:a,entitlements:parsed,identity:exact,observed:got});
  console.log(JSON.stringify({nativeFixture:'darwin-app-sandbox-positive-negative',sdkCompile:true,actualEntitlementReadback:true,...result}));
 }finally{await Promise.all(peers.map(p=>new Promise(resolve=>{try{p.close(()=>resolve());}catch{resolve();}})));await fd?.close();await fs.rm(dir,{recursive:true,force:true});}
});
