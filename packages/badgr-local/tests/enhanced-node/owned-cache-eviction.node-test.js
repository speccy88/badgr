import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {choosePressureEvictions,verifyCacheEvictionArtifact,guardedCompletionProof,CACHE_EVICTION_MARGIN} from '../../src/enhanced/owned-cache-eviction.js';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {metadataIdentity,exactStat} from '../../src/enhanced/file-identity.js';
const MiB=2**20,GiB=2**30;
const target={sha256:'a'.repeat(64),bytes:GiB,diskOnlyBlocked:true};
const victim=(id,bytes,eligible=true)=>({sha256:id.repeat(64),bytes,eligible});
const plan=(options={})=>choosePressureEvictions({policy:'evict-reacquirable',candidate:target,freeBytes:2*GiB,pending:new Map(),maxPendingDownloads:2,victims:[victim('b',2*GiB),victim('c',GiB+CACHE_EVICTION_MARGIN)],...options});
test('explicit policy pressure chooses smallest sufficient victim; never selects existing target or claims unknown capacity',()=>{
 assert.equal(plan().victims[0].sha256,'c'.repeat(64));
 assert.equal(plan({policy:'retain'}).allowed,false);
 assert.equal(plan({freeBytes:null}).allowed,false);
 assert.equal(plan({freeBytes:4*GiB}).allowed,false);
 assert.equal(plan({victims:[victim('b',GiB),victim('c',GiB,false)]}).allowed,false);
 assert.equal(plan({victims:[victim('a',2*GiB)]}).allowed,false);
 assert.equal(plan({pending:new Map([['1',{key:'1',remainingBytes:1}],['2',{key:'2',remainingBytes:1}]])}).allowed,false);
});
function header(){
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
 const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','eagle3'],['eagle3.block_count',4],['eagle3.context_length',8192],['eagle3.vocab_size',256]];
 return Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]);
}
test('strict eviction proof requires owned immutable actual regular single-link full hash; never unlinks', {skip:process.platform==='win32'}, async()=>{
 const managed=await fs.mkdtemp(path.join(tmpdir(),'badgr-cache-proof-'));try{
  const bytes=Buffer.concat([header(),Buffer.alloc(1024)]),sha=createHash('sha256').update(bytes).digest('hex');
  const v={source:'huggingface',repo:'example/draft',revision:'b'.repeat(40),format:'gguf',complete:true,weightBytes:bytes.length,files:[{path:'draft.gguf',sha256:sha,sizeBytes:bytes.length}],shape:{architecture:'eagle3'}};
  const d=await downloadHfGguf({repo:v.repo,revision:v.revision,filename:'draft.gguf',sha256:sha,sizeBytes:bytes.length,destinationRoot:managed,maxDownloadBytes:bytes.length,minDiskBytes:0,resume:true,dryRun:true});
  await fs.mkdir(path.dirname(d.output),{recursive:true,mode:0o700});await fs.writeFile(d.output,bytes,{mode:0o600});
  const entry={file:d.output,sha256:sha,size:bytes.length,...metadataIdentity(await exactStat(o=>fs.lstat(d.output,o))),cacheEvictionEligible:true};
  assert.equal((await verifyCacheEvictionArtifact(v,entry,managed)).role,'eagle3');assert.deepEqual(await fs.readFile(d.output),bytes);
  await assert.rejects(verifyCacheEvictionArtifact(v,{...entry,cacheEvictionEligible:false},managed));
  await assert.rejects(verifyCacheEvictionArtifact(v,{...entry,cacheEviction:{phase:'intent'}},managed));
  const extra=path.join(managed,'extra');await fs.link(d.output,extra);await assert.rejects(verifyCacheEvictionArtifact(v,entry,managed));await fs.unlink(extra);
  const changed=Buffer.from(bytes);changed[changed.length-1]^=1;await fs.writeFile(d.output,changed);
  const fresh={...entry,...metadataIdentity(await exactStat(o=>fs.lstat(d.output,o)))};
  await assert.rejects(verifyCacheEvictionArtifact(v,fresh,managed));assert.deepEqual(await fs.readFile(d.output),changed);
  await fs.rename(d.output,extra);await fs.symlink(extra,d.output);await assert.rejects(verifyCacheEvictionArtifact(v,fresh,managed));assert.deepEqual(await fs.readFile(extra),changed);
 }finally{await fs.rm(managed,{recursive:true,force:true});}
});

test('completed cache proof requires matched report identity and actual clean guarded completion',()=>{
 const artifactSha='a'.repeat(64),artifactId='sha256:'+artifactSha,automationIdentity='fixture-key',scheduleRunId='fixture-run';
 const report={id:'score',kind:'agent',payload:{kind:'run',artifactId,automationIdentity,scheduleRunId,level:'quick',summary:{measured:4,attempted:4,strictSuccessRate:.75,correctTasksPerMinute:2}}};
 const row={id:'life',kind:'plan',payload:{kind:'scheduled-result',artifactId,automationIdentity,scheduleRunId,completed:true,benchmarkMode:'agent',memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}},reportIds:['score']}};
 const opts={artifactSha,automationIdentity,benchmarkMode:'agent'};
 assert.deepEqual(guardedCompletionProof(row,{get:()=>report},opts).archiveIds,['life','score']);
 assert.equal(guardedCompletionProof(row,{get:()=>({...report,payload:{...report.payload,artifactId:'sha256:'+'b'.repeat(64)}})},opts),null);
 assert.equal(guardedCompletionProof(row,{get:()=>({...report,payload:{...report.payload,summary:{...report.payload.summary,infrastructureFailures:1}}})},opts),null);
 assert.equal(guardedCompletionProof({...row,payload:{...row.payload,memorySafety:{breach:null,cleanup:{attempted:true,confirmed:false}}}},{get:()=>report},opts),null);
 assert.equal(guardedCompletionProof(row,{get:()=>report},{...opts,benchmarkMode:'inference'}),null);
});
