import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {inspectResumableHeader,revalidateResumableHeaderSource} from '../../src/enhanced/resumable-header.js';
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
const str=s=>{const b=Buffer.from(s);return Buffer.concat([u64(b.length),b]);};
export function fixtureHeader(){
 const rows=[['general.architecture','llama'],['llama.block_count',4],['llama.embedding_length',256],['llama.attention.head_count',4],['llama.attention.head_count_kv',2],['llama.attention.key_length',64],['llama.attention.value_length',64],['llama.context_length',8192],['llama.vocab_size',256]];
 return Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(rows.length),...rows.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]);
}
async function fixture(fn){
 const managed=await fs.mkdtemp(path.join(tmpdir(),'badgr-resumable-header-'));
 const header=fixtureHeader(),content=Buffer.concat([header,Buffer.alloc(1024)]),sha=createHash('sha256').update(content).digest('hex');
 const variant={id:'fictional',repo:'example/fictional',revision:'a'.repeat(40),source:'huggingface',format:'gguf',complete:true,weightBytes:content.length,files:[{path:'model.gguf',sha256:sha,sizeBytes:content.length}],shape:{architecture:'llama',metadataComplete:false}};
 try{const plan=await downloadHfGguf({repo:variant.repo,revision:variant.revision,filename:'model.gguf',sizeBytes:content.length,sha256:sha,destinationRoot:managed,maxDownloadBytes:content.length,minDiskBytes:0,resume:true,dryRun:true});const dir=path.dirname(plan.output),prefix=path.join(dir,'.resume-'+sha);await fs.mkdir(dir,{recursive:true,mode:0o700});await fn({managed,header,content,variant,dir,prefix});}
 finally{await fs.rm(managed,{recursive:true,force:true});}
}
test('canonical partial recovers complete bounded metadata without claiming publisher verification',()=>fixture(async({managed,header,content,variant,prefix})=>{
 await fs.writeFile(prefix,content.subarray(0,header.length+10));
 const h=await inspectResumableHeader(variant,managed);assert.equal(h.status,'complete',h.reason);assert.equal(h.publisherShaVerified,false);assert.equal(h.provisional,true);assert.equal(h.shape.metadataSource,'gguf-resumable-prefix');assert.equal(h.shape.metadataComplete,true);assert.equal(h.shape.vocabSize,256);assert.ok(h.bytesRead<=64*2**20);
 assert.equal(await revalidateResumableHeaderSource(variant,managed,h.identity),true);
 await fs.appendFile(prefix,Buffer.from('changed'));assert.equal(await revalidateResumableHeaderSource(variant,managed,h.identity),false);
}));
test('short bounded header and conflicting shape do not grant provisional fit',()=>fixture(async({managed,header,content,variant,prefix})=>{
 await fs.writeFile(prefix,content.subarray(0,header.length-5));const incomplete=await inspectResumableHeader(variant,managed);assert.equal(incomplete.status,'incomplete',incomplete.reason);assert.equal(incomplete.shape,undefined);
 await fs.writeFile(prefix,content.subarray(0,header.length+10));
 const conflict=await inspectResumableHeader({...variant,shape:{...variant.shape,layers:99}},managed);assert.equal(conflict.status,'blocked');assert.deepEqual(conflict.conflicts,['layers']);
 const bounded=await inspectResumableHeader(variant,managed,{maxBytes:64});assert.equal(bounded.status,'incomplete',bounded.reason);assert.equal(bounded.bytesRead,64);
}));
test('symlink, hardlink, oversize and symlinked parent are rejected without modifying unrelated file',()=>fixture(async({managed,header,content,variant,prefix,dir})=>{
 const unrelated=path.join(managed,'unrelated.gguf');await fs.writeFile(unrelated,content);
 await fs.writeFile(prefix,header);const lock=path.join(dir,'.download.lock');await fs.writeFile(lock,'fixture-owner');assert.equal((await inspectResumableHeader(variant,managed)).status,'blocked');assert.deepEqual(await fs.readFile(prefix),header);await fs.unlink(lock);await fs.unlink(prefix);
 await fs.symlink(unrelated,prefix);assert.equal((await inspectResumableHeader(variant,managed)).status,'blocked');await fs.unlink(prefix);
 await fs.link(unrelated,prefix);assert.equal((await inspectResumableHeader(variant,managed)).status,'blocked');await fs.unlink(prefix);
 await fs.writeFile(prefix,Buffer.concat([content,Buffer.from('oversized')]));assert.equal((await inspectResumableHeader(variant,managed)).status,'blocked');await fs.unlink(prefix);
 const renamed=dir+'-moved';await fs.rename(dir,renamed);await fs.writeFile(path.join(renamed,path.basename(prefix)),header);await fs.symlink(renamed,dir);
 assert.equal((await inspectResumableHeader(variant,managed)).status,'blocked');
 assert.deepEqual(await fs.readFile(unrelated),content);
}));
