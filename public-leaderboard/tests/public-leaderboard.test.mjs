import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fixture,args} from './fixture.mjs';
import {summarizeGuardedArchive} from '../convert.mjs';
import {validateContribution,contributionDigest,protocolDigest,normalizeRuntimeVersion} from '../schema.mjs';
import {buildSite,loadContributions} from '../build.mjs';
const generated=()=>summarizeGuardedArchive(fixture(),args);
const rehash=r=>{r.contributionId=contributionDigest(r);return r;};
test('guarded archive reduction includes exact hardware/model/protocol evidence and no private data',()=>{
 const a=generated(),b=generated();assert.deepEqual(a,b);assert.equal(a.results.length,2);assert.equal(a.hardware.device,'NVIDIA GeForce RTX 2060 SUPER');assert.equal(a.runtime.version,'b1234-abcdef01234');
 assert.equal(a.results[0].comparable,true);assert.equal(a.results[1].metrics.strictSuccesses,1);assert.equal(a.results[1].metrics.measured,2);
 const json=JSON.stringify(a);for(const sensitive of ['PRIVATE','sk-','/Users/','private-host','private-uuid','PRIVATE-SCHEDULE-ID','case-one'])assert.equal(json.includes(sensitive),false);
 assert.equal(validateContribution(a,{filename:a.contributionId+'.json'}),a);
});
test('reject extra fields, path/username/secret input and invalid result protocol/guard evidence',()=>{
 for(const mutate of [x=>{x.hardware.hostname='private.local'},x=>{x.model.repository='../../secret'},x=>{x.hardware.device='NVIDIA GeForce RTX @username'},x=>{x.runtime.version='sk-PRIVATE'},x=>{x.memory.peakBytes=x.memory.ceilingBytes+1},x=>{x.results[1].metrics.strictSuccesses=3},x=>{x.results[1].comparable=false},x=>{x.results[1].protocol.contextTokens=8192},x=>{x.provenance.rawExport='private'}]){
   const row=generated();mutate(row);assert.throws(()=>validateContribution(rehash(row)));
 }
 const row=generated();row.results[1].protocol.samples=1;row.results[1].protocolSha256=protocolDigest(row.results[1].protocol,row.provenance.badgrCommit);assert.throws(()=>validateContribution(rehash(row)),/denominator/);
 assert.throws(()=>validateContribution(generated(),{filename:'wrong.json'}),/filename/);
});
test('converter rejects failed cleanup, partial GPU residency, missing exact trial and invalid private profile',()=>{
 for(const mutate of [r=>{r[0].payload.completed=false},r=>{r[0].payload.memorySafety.cleanup.confirmed=false},r=>{r[0].payload.memorySafety.residency='cpu'},r=>{r[0].payload.memorySafety.breach={code:'memory'}},r=>{r.pop()},r=>{r[2].payload.summary.strictSuccesses=2},r=>{r[1].payload.profileConfig={...r[1].payload.profileConfig,seed:7}}]){
   const records=fixture();mutate(records);assert.throws(()=>summarizeGuardedArchive(records,args));
 }
});
test('informational perf is never promoted to matched leaderboard without exact output protocol',()=>{
 const f=fixture();f[1].payload.trials[0].usage.outputTokens=24;
 const result=summarizeGuardedArchive(f,args);assert.equal(result.results[0].comparable,false);assert.equal(result.results[0].protocol.suite,'runtime-smoke');
});
test('build copies only approved static assets and summaries; no examples, hidden files, duplicate keys or symlinks',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-public-')),input=path.join(dir,'data'),out=path.join(dir,'site');
 try{
  await fs.mkdir(input);const row=generated(),name=row.contributionId+'.json';await fs.writeFile(path.join(input,name),JSON.stringify(row,null,2)+'\n');
  assert.deepEqual(await buildSite({contributionDirectory:input,outDirectory:out}),{contributions:1,results:2});
  assert.deepEqual((await fs.readdir(out)).sort(),['.nojekyll','app.js','artifact-dates.json','index.html','provenance-public.json','results.json','style.css']);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8')),{schemaVersion:1,contributions:[row],dates:{schemaVersion:1,releases:[],tests:[]},generalObservations:[],architecture:{schemaVersion:1,models:[]},pythonObservations:[],engineObservations:[]});
  const app=await fs.readFile(path.join(out,'app.js'),'utf8'),html=await fs.readFile(path.join(out,'index.html'),'utf8');
  assert.equal(app.includes('innerHTML'),false);assert.match(html,/Content-Security-Policy/);assert.match(html,/Exact protocol/);
  const bad=JSON.stringify(row,null,2).replace('  "schemaVersion": 1,','  "schemaVersion": "PRIVATE",\n  "schemaVersion": 1,')+'\n';
  await fs.writeFile(path.join(input,name),bad);await assert.rejects(loadContributions(input),/canonical/);
  await fs.writeFile(path.join(input,name),JSON.stringify(row,null,2)+'\n');await fs.symlink(path.join(input,name),path.join(input,'extra.json'));await assert.rejects(loadContributions(input),/Unexpected contribution/);
 }finally{await fs.rm(dir,{recursive:true,force:true})}
});

test('native Prism semantic version, build and commit retained; no truncated b0 fallback',()=>{
 assert.equal(normalizeRuntimeVersion('0.7.0-dev (build 12178, commit 03ec60072)'), '0.7.0-dev-b12178-03ec60072');
 assert.throws(()=>normalizeRuntimeVersion('0.7.0-dev'),/Unrecognized/);
 const f=fixture();f[0].payload.hardware.runtimes['llama.cpp-cuda'].version='0.7.0-dev (build 12178, commit 03ec60072)';
 assert.equal(summarizeGuardedArchive(f,args).runtime.version,'0.7.0-dev-b12178-03ec60072');
});
test('practical v2 cannot be published as v1 or through a relabeled trial',()=>{
 const a=fixture();a[2].payload.level='practical-heldout-v2';assert.throws(()=>summarizeGuardedArchive(a,args),/private pending public-protocol review/);
 const b=fixture();b[2].payload.practicalScorecard={protocol:'practical-heldout-v2',complete:true};assert.throws(()=>summarizeGuardedArchive(b,args),/private pending public-protocol review/);
 const c=fixture();c[4].payload.trial.version='practical-heldout-v2';assert.throws(()=>summarizeGuardedArchive(c,args),/cannot be relabeled/);
 const d=generated();d.results[1].protocol.suite='practical-heldout-v2';d.results[1].protocolSha256=protocolDigest(d.results[1].protocol,d.provenance.badgrCommit);assert.throws(()=>validateContribution(rehash(d)),/protocol.suite/);
});
