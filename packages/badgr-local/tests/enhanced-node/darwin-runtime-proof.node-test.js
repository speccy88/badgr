import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDarwinProbe,projectDarwinEngineMappings,collectDarwinRuntimeProof,summarizeDarwinEngineProof,inspectManagedDarwinEngineProvenance,darwinProcessIdentityDigest} from '../../src/enhanced/darwin-runtime-proof.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex'),encode=x=>Buffer.from(x).toString('hex');
const executable='/private/fixture/llama-server',lib='/private/fixture/libggml-metal.0.dylib',extra='/private/fixture/libllama.0.dylib';
const identity=['I','123','456','501','501','501','123456789','12345',encode(executable)].join('\t');
const run=(rows=[['R','100','20','5','7','11',encode(executable)],['R','200','20','5','7','12',encode(lib)],['R','300','20','5','0','0','-'],['R','400','20','5','7','13',encode('/usr/lib/libSystem.B.dylib')]])=>[identity,...rows.map(r=>r.join('\t')),identity,['E','10',String(rows.length),'22'].join('\t'),''].join('\n');
const owned={pid:123,parentPid:456,uid:501,executable},expectedFiles=[{file:executable,sha256:sha('exe')},{file:lib,sha256:sha('lib')}];
test('bounded Darwin parsed identities and explicit unknown/non-engine regions; pinned engine scope only',()=>{
 const p=parseDarwinProbe(run(),owned),s=projectDarwinEngineMappings(p,{executable,expectedFiles});
 assert.equal(p.completeNativeAttestation,false);assert.equal(s.completeNativeAttestation,false);assert.equal(s.engineMappings.length,2);assert.equal(s.unidentifiedExecutableRegions,1);assert.equal(s.otherExecutableRegions,1);assert.equal(s.allExecutableRegions,4);
});
test('reject incomplete, wrong parent/PID/start/UID, overlap, writable code, noncanonical paths, missing or changed engine mappings',()=>{
 for(const bad of [run().replace(/E\t10\t4\t22/,'E\t10\t4\t1'),run().replace(identity,identity.replace('123456789','123456788')),run().replace('R\t200\t','R\t110\t'),run().replace('R\t100\t20\t5','R\t100\t20\t7'),run().replace(encode(lib),encode('/private/fixture/../libggml.dylib'))])assert.throws(()=>parseDarwinProbe(bad,owned));
 for(const change of [{pid:124},{parentPid:457},{uid:502},{executable:'/different'}])assert.throws(()=>parseDarwinProbe(run(),{...owned,...change}));
 const p=parseDarwinProbe(run(),owned);
 assert.throws(()=>projectDarwinEngineMappings(p,{executable,expectedFiles:[expectedFiles[0],{file:extra,sha256:sha('other')}]}),/Unpinned/);
 assert.throws(()=>projectDarwinEngineMappings(p,{executable,expectedFiles:[expectedFiles[0],{file:lib,sha256:sha('lib')},{file:lib,sha256:sha('lib')}]}),/duplicate/);
 const unknown=parseDarwinProbe(run().replace('R\t200\t20\t5\t7\t12','R\t200\t20\t5\t0\t0'),owned);assert.throws(()=>projectDarwinEngineMappings(unknown,{executable,expectedFiles}),/unidentified/);
 const late=parseDarwinProbe(run().replace(encode('/usr/lib/libSystem.B.dylib'),encode(extra)),owned);assert.throws(()=>projectDarwinEngineMappings(late,{executable,expectedFiles}),/Unpinned/);
});
test('private projection never discloses absolute paths or process ID; no fabricated admission or borrowed runtime',async()=>{
 const proof={schema:'badgr-darwin-runtime-readonly-probe-v2',approvedNative:false,comparisonEligible:false,completeNativeAttestation:false,scope:'observed-pinned-llama-engine-executable-and-dylibs-only',mappingDigest:sha('map'),engineMappingDigest:sha('engine'),helperSha256:sha('helper'),unidentifiedExecutableRegions:1,otherExecutableRegions:1,allExecutableRegions:4,files:expectedFiles.map(x=>({...x,bytes:100})),identity:parseDarwinProbe(run(),owned).identity};const s=summarizeDarwinEngineProof(proof);
 assert.equal(s.approvedNative,false);assert.equal(s.completeNativeAttestation,false);assert(!JSON.stringify(s).includes('/private/'));assert.equal('identity' in s,false);assert.equal(s.engineFiles.find(x=>x.sha256===expectedFiles[0].sha256).name,'owned-executable');assert.match(s.engineBuildDigest,/^[a-f0-9]{64}$/);assert.match(s.processIdentityDigest,/^[a-f0-9]{64}$/);assert.throws(()=>summarizeDarwinEngineProof({...proof,approvedNative:true}));
 await assert.rejects(inspectManagedDarwinEngineProvenance({backend:{kind:'llama.cpp-metal'},load:{managed:true}}),/owned managed Metal/);
 if(process.platform!=='darwin'||process.arch!=='arm64')await assert.rejects(collectDarwinRuntimeProof({}),/Native arm64 Darwin/);
});
const hosted=process.platform==='darwin'&&process.arch==='arm64'&&process.env.CI==='true'&&process.env.GITHUB_ACTIONS==='true';
const optIn=process.platform==='darwin'&&process.arch==='arm64'&&process.env.BADGR_DARWIN_NATIVE_FIXTURE==='1';
const execute=promisify(execFile);
function line(rl,timeout=5000){return new Promise((resolve,reject)=>{let timer=setTimeout(()=>{clean();reject(Error('Native fixture readiness timeout'));},timeout);const next=x=>{clean();resolve(x)},ended=()=>{clean();reject(Error('Native fixture closed before readiness'))};function clean(){clearTimeout(timer);rl.off('line',next);rl.off('close',ended)}rl.once('line',next);rl.once('close',ended);});}
test('actual hosted Darwin arm64 SDK fixture: owned child, pinned mapped dylib, late mapping denial and exact exit', {skip:!(hosted||optIn),timeout:180000},async()=>{
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'badgr-darwin-probe-fixture-')));let child,rl,exited;
 try{
  const helper=path.join(root,'probe'),slow=path.join(root,'probe-timeout'),target=path.join(root,'fixture-child'),a=path.join(root,'libggml-badgr-first.dylib'),b=path.join(root,'libggml-badgr-late.dylib');
  const base=fileURLToPath(new URL('./fixtures/darwin-mapped/',import.meta.url)),helperSource=fileURLToPath(new URL('../../src/enhanced/native/darwin-runtime-probe.c',import.meta.url));
  const compiler=async args=>execute('/usr/bin/clang',['-arch','arm64','-std=c11','-Wall','-Wextra','-Werror','-O2',...args],{timeout:30000,maxBuffer:2**20,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
  await compiler([helperSource,'-o',helper]);await compiler([path.join(base,'fixture-timeout.c'),'-o',slow]);
  for(const d of [a,b])await compiler(['-dynamiclib','-Wl,-install_name,'+d,path.join(base,'fixture-library.c'),'-o',d]);
  await compiler([path.join(base,'fixture-child.c'),a,'-o',target]);
  const helperSha256=sha(await fs.readFile(helper)),pins=await Promise.all([target,a].map(async file=>({file,sha256:sha(await fs.readFile(file))})));
  child=spawn(target,[b],{stdio:['pipe','pipe','pipe'],env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});exited=once(child,'exit');rl=createInterface({input:child.stdout});assert.equal(await line(rl),'ready');
  const collect=(expectedFiles=pins,signal)=>collectDarwinRuntimeProof({child,helper,helperSha256,executable:target,expectedFiles,signal});
  const before=await collect(),summary=summarizeDarwinEngineProof(before);
  assert.equal(summary.engineFiles.length,2);assert.equal(summary.approvedNative,false);assert.equal(summary.completeNativeAttestation,false);assert.equal(summary.unidentifiedExecutableRegions+summary.otherExecutableRegions>=0,true);
  assert.ok(summary.engineFiles.some(x=>x.name===path.basename(a)&&x.sha256===pins[1].sha256));assert.ok(summary.engineFiles.some(x=>x.name==='owned-executable'&&x.sha256===pins[0].sha256));
  await assert.rejects(collectDarwinRuntimeProof({child,helper,helperSha256:'a'.repeat(64),executable:target,expectedFiles:pins}),/helper differs/);
  const abort=new AbortController();abort.abort();await assert.rejects(collect(pins,abort.signal),/abort/i);
  const start=Date.now();await assert.rejects(collectDarwinRuntimeProof({child,helper:slow,helperSha256:sha(await fs.readFile(slow)),executable:target,expectedFiles:pins}),/Native probe deadline/);assert.ok(Date.now()-start<20000);assert.equal(child.exitCode,null);
  const late=line(rl);child.stdin.write('L');assert.equal(await late,'late');
  await assert.rejects(collect(),/Unpinned/);
  const after=await collect([...pins,{file:b,sha256:sha(await fs.readFile(b))}]);assert.equal(after.files.length,3);assert.notEqual(after.engineMappingDigest,before.engineMappingDigest);assert.equal(darwinProcessIdentityDigest(after.identity),darwinProcessIdentityDigest(before.identity));
  child.stdin.end('Q');const [code,signal]=await exited;assert.equal(code,0);assert.equal(signal,null);await assert.rejects(collect(),/owned child/i);
  console.log(JSON.stringify({nativeFixture:'observed-pinned-engine-file-scopes',sdkCompile:true,initialFiles:summary.engineFiles.length,afterLateFiles:after.files.length,unidentifiedExecutableRegions:summary.unidentifiedExecutableRegions,otherExecutableRegions:summary.otherExecutableRegions,approvedNative:false,actualModel:false}));
 }finally{
  rl?.close();
  if(child&&child.exitCode===null&&child.signalCode===null){
   child.kill('SIGTERM');await Promise.race([exited,new Promise(r=>setTimeout(r,3000))]);
   if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');await Promise.race([exited,new Promise(r=>setTimeout(r,3000))]);}
  }
  if(child&&child.exitCode===null&&child.signalCode===null)throw Error('Owned fixture exit unconfirmed; temp retained');
  await fs.rm(root,{recursive:true,force:true});
 }
});

test('native lifetime digest distinguishes PID reuse, UID and start; malformed raw identity cannot be projected',()=>{
 const i=parseDarwinProbe(run(),owned).identity,d=darwinProcessIdentityDigest(i);assert.match(d,/^[a-f0-9]{64}$/);
 for(const patch of [{pid:124},{ppid:457},{startSec:'123456790'},{startUsec:'12346'},{uid:502,ruid:502,svuid:502},{executable:'/private/other'}])assert.notEqual(darwinProcessIdentityDigest({...i,...patch}),d);
 for(const patch of [{pid:0},{startSec:'0'},{startUsec:'1000000'},{uid:502},{executable:'../bad'},{startSec:123456789},{additional:'unexpected'}])assert.throws(()=>darwinProcessIdentityDigest({...i,...patch}),/Exact native process lifetime/);
});
