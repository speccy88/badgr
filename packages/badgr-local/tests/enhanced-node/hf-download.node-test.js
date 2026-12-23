import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
const content=Buffer.from('GGUF synthetic test bytes'),sha256=createHash('sha256').update(content).digest('hex');
const base={repo:'example/fictional-model',revision:'a'.repeat(40),filename:'sub/test.gguf',sizeBytes:content.length,sha256,maxDownloadBytes:1024,minDiskBytes:0};
const response=(b=content)=>new Response(b,{headers:{'content-length':String(b.length)}});
test('preview validates immutable identity and budget without creating output or networking',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'badgr-download-'));let calls=0;
 const input={...base,destinationRoot:root,fetchImpl:()=>{calls++;throw Error('network must not run')}};
 try{
  const p=await downloadHfGguf(input);assert.equal(p.dryRun,true);assert.equal(calls,0);assert.deepEqual(await fs.readdir(root),[]);
  await assert.rejects(downloadHfGguf({...input,revision:'main'}),/Immutable/);
  await assert.rejects(downloadHfGguf({...input,filename:'../a.gguf'}),/single-file/);
  await assert.rejects(downloadHfGguf({...input,maxDownloadBytes:1}),/budget/);
  await assert.rejects(downloadHfGguf({...input,sha256:null}),/publisher checksum/);
  await assert.rejects(downloadHfGguf({...input,dryRun:false}),/enabled=true/);
 }finally{await fs.rm(root,{recursive:true,force:true})}
});
test('explicit download follows only HF artifact redirect, checks exact bytes and SHA, reuses without networking',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'badgr-download-'));let calls=[];
 const fetchImpl=async(url,opts)=>{
  calls.push(url);assert.equal(opts.redirect,'manual');
  if(calls.length===1)return new Response(null,{status:302,headers:{location:'https://cdn-lfs.hf.co/artifact'}});
  return response();
 };
 try{
  const input={...base,destinationRoot:root,fetchImpl,enabled:true,dryRun:false};
  const r=await downloadHfGguf(input);
  assert.equal(r.downloadedBytes,content.length);assert.equal(r.calculatedSha256,sha256);assert.equal(r.sourceChecksumVerified,true);
  assert.deepEqual(await fs.readFile(r.output),content);assert.equal(calls.length,2);
  assert.match(calls[0],new RegExp('/resolve/'+base.revision+'/sub/test.gguf$'));
  const again=await downloadHfGguf(input);assert.equal(again.reused,true);assert.equal(calls.length,2);
  await assert.rejects(downloadHfGguf({...input,sha256:'b'.repeat(64)}),/Existing file cannot be accepted/);
  assert.deepEqual(await fs.readFile(r.output),content);
 }finally{await fs.rm(root,{recursive:true,force:true})}
});
test('redirect, truncation, oversized stream, invalid format and digest mismatch leave no completed or partial files',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'badgr-download-'));
 const input={...base,destinationRoot:root,dryRun:false,enabled:true};
 try{
  await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>new Response(null,{status:302,headers:{location:'https://example.org/file'}})}),/Untrusted/);
  await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>new Response(content.subarray(0,4))}),/truncated/);
  await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>new Response(Buffer.concat([content,Buffer.from('extra')]))}),/byte budget/);
  await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>response(Buffer.alloc(content.length))}),/not GGUF/);
  await assert.rejects(downloadHfGguf({...input,sha256:'f'.repeat(64),fetchImpl:async()=>response()}),/SHA-256 mismatch/);
  const p=await downloadHfGguf({...input,dryRun:true});
  assert.deepEqual(await fs.readdir(path.dirname(p.output)),[]);
 }finally{await fs.rm(root,{recursive:true,force:true})}
});
test('missing publisher digest opt-in reports computed-only SHA and no verified source checksum',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'badgr-download-'));
 try{
  const r=await downloadHfGguf({...base,sha256:null,allowMissingChecksum:true,destinationRoot:root,enabled:true,dryRun:false,fetchImpl:async()=>response()});
  assert.equal(r.calculatedSha256,sha256);assert.equal(r.sourceChecksumVerified,false);
 }finally{await fs.rm(root,{recursive:true,force:true})}
});
