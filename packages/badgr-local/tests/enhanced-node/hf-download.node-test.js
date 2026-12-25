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

const resumable=async(fn)=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'badgr-resume-'));
 try{
  const input={...base,destinationRoot:root,resume:true,dryRun:false,enabled:true};
  const plan=await downloadHfGguf({...input,dryRun:true});
  const dir=path.dirname(plan.output),prefix=path.join(dir,'.resume-'+sha256);
  await fs.mkdir(dir,{recursive:true});
  await fn({input,dir,prefix,output:plan.output});
 }finally{await fs.rm(root,{recursive:true,force:true})}
};
const rangeResponse=(start,body=content.subarray(start),header='bytes '+start+'-'+(content.length-1)+'/'+content.length)=>new Response(body,{status:206,headers:{'content-range':header,'content-length':String(body.length)}});
test('interrupted immutable stream keeps only verified GGUF prefix and resumes exact remaining bytes',()=>resumable(async({input,prefix,output,dir})=>{
 const c=new AbortController();let pulls=0;
 const stream=new ReadableStream({async pull(controller){
  if(!pulls++){controller.enqueue(content.subarray(0,9));return;}
  await new Promise(resolve=>setTimeout(resolve,20));c.abort();controller.error(new DOMException('cancelled','AbortError'));
 }});
 let error;try{await downloadHfGguf({...input,signal:c.signal,fetchImpl:async()=>new Response(stream)});}catch(e){error=e;}
 assert.ok(error?.partialPreserved);assert.equal(error.downloadedBytes,9);
 assert.deepEqual(await fs.readFile(prefix),content.subarray(0,9));
 await assert.rejects(fs.stat(output),/ENOENT/);
 let requests=0;
 const r=await downloadHfGguf({...input,fetchImpl:async(_url,options)=>{
  assert.equal(options.headers.range,'bytes=9-');
  if(!requests++)return new Response(null,{status:302,headers:{location:'https://cdn-lfs.hf.co/part'}});
  return rangeResponse(9);
 }});
 assert.equal(r.resumedBytes,9);assert.equal(r.downloadedBytes,content.length-9);assert.equal(r.calculatedSha256,sha256);
 assert.deepEqual(await fs.readFile(output),content);assert.deepEqual(await fs.readdir(dir),['test.gguf']);
}));
test('resumable prefix corruption is removed and cannot publish',()=>resumable(async({input,prefix,output})=>{
 await fs.writeFile(prefix,Buffer.from('BAD! corrupted'));
 await assert.rejects(downloadHfGguf({...input,fetchImpl:()=>{throw Error('must not fetch bad prefix')}}),/Resume prefix is not GGUF/);
 await assert.rejects(fs.stat(prefix),/ENOENT/);await assert.rejects(fs.stat(output),/ENOENT/);
 // A valid magic but poisoned prefix is caught by full-payload SHA after the resumed suffix.
 await fs.writeFile(prefix,Buffer.from('GGUF bad!'));
 await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>rangeResponse(9)}),/SHA-256 mismatch/);
 await assert.rejects(fs.stat(prefix),/ENOENT/);await assert.rejects(fs.stat(output),/ENOENT/);
}));
test('server refusing or misstating Range is rejected; no fallback or overwrite',()=>resumable(async({input,prefix,output})=>{
 await fs.writeFile(prefix,content.subarray(0,9));
 await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>response()}),/refused exact Range/);
 await assert.rejects(fs.stat(prefix),/ENOENT/);await assert.rejects(fs.stat(output),/ENOENT/);
 await fs.writeFile(prefix,content.subarray(0,9));
 await assert.rejects(downloadHfGguf({...input,fetchImpl:async()=>rangeResponse(9,content.subarray(9),'bytes 8-23/24')}),/Content-Range/);
 await assert.rejects(fs.stat(prefix),/ENOENT/);await assert.rejects(fs.stat(output),/ENOENT/);
}));
test('fully accumulated valid prefix is published after full hash without network; invalid complete prefix removed',()=>resumable(async({input,prefix,output})=>{
 const bad=Buffer.from(content);bad[bad.length-1]^=1;await fs.writeFile(prefix,bad);
 await assert.rejects(downloadHfGguf({...input,fetchImpl:()=>{throw Error('must not fetch full prefix')}}),/SHA-256 mismatch/);
 await assert.rejects(fs.stat(prefix),/ENOENT/);
 await fs.writeFile(prefix,content);
 const r=await downloadHfGguf({...input,fetchImpl:()=>{throw Error('must not fetch verified complete prefix')}});
 assert.equal(r.downloadedBytes,0);assert.equal(r.resumedBytes,content.length);assert.deepEqual(await fs.readFile(output),content);
 await assert.rejects(fs.stat(prefix),/ENOENT/);
}));
test('deterministic resume stage cannot be removed or changed by a non-owner or symlink',()=>resumable(async({input,prefix,dir,output})=>{
 const lock=path.join(dir,'.download.lock');await fs.writeFile(prefix,content.subarray(0,9));await fs.writeFile(lock,'other process');
 await assert.rejects(downloadHfGguf({...input,fetchImpl:()=>{throw Error('no network')}}),/EEXIST/);
 assert.deepEqual(await fs.readFile(prefix),content.subarray(0,9));await fs.unlink(lock);await fs.unlink(prefix);
 const target=path.join(dir,'unrelated');await fs.writeFile(target,content.subarray(0,9));await fs.symlink(target,prefix);
 await assert.rejects(downloadHfGguf({...input,fetchImpl:()=>{throw Error('no network')}}),/not a regular file/);
 assert.deepEqual(await fs.readFile(target),content.subarray(0,9));await assert.rejects(fs.stat(output),/ENOENT/);
}));
test('remaining transfer budget, not full artifact size, controls resumed network I/O; insufficient budget preserves exact prefix',()=>resumable(async({input,prefix,output})=>{
 await fs.writeFile(prefix,content.subarray(0,9));let calls=0;
 await assert.rejects(downloadHfGguf({...input,maxTransferBytes:1,fetchImpl:()=>{calls++;throw Error('no network')}}),e=>e.partialPreserved===true&&/transfer budget/.test(e.message));
 assert.equal(calls,0);assert.deepEqual(await fs.readFile(prefix),content.subarray(0,9));
 const remaining=content.length-9;
 const r=await downloadHfGguf({...input,maxTransferBytes:remaining,fetchImpl:async()=>{calls++;return rangeResponse(9,content.subarray(9))}});
 assert.equal(calls,1);assert.equal(r.downloadedBytes,remaining);assert.equal(r.resumedBytes,9);assert.deepEqual(await fs.readFile(output),content);
}));

test('ordinary acquisition filename policy preserves exact downloader restrictions',async()=>{
 const {isOrdinarySingleFileGguf}=await import('../../src/enhanced/hf-download.js');
 for(const x of ['Qwen3-8B-f16-imatrix:Q2_K.gguf','../good.gguf','/good.gguf','a\\b.gguf','a//b.gguf','./a.gguf','model-00001-of-00002.gguf','model.GGUF','a'.repeat(1000)+'.gguf',null])assert.equal(isOrdinarySingleFileGguf(x),false,String(x));
 for(const x of ['model-Q4_K_M.gguf','nested/model Q4.gguf','a_b-1.gguf'])assert.equal(isOrdinarySingleFileGguf(x),true);
});
