import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {readGgufMetadata,readBoundedGgufMetadata,parseGgufBuffer,fromGguf} from '../../src/enhanced/gguf.js';
const MIB=2**20;
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const str=b=>{b=Buffer.from(b);return Buffer.concat([u64(b.length),b]);};
const header=padding=>Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(2),str('tokenizer.ggml.unused'),u32(8),str(Buffer.alloc(padding,65)),str('general.architecture'),u32(8),str('llama')]);
async function fixture(padding,fn){
 const home=await fs.mkdtemp(path.join(tmpdir(),'badgr-gguf-reader-'));const file=path.join(home,'fixture.gguf'),bytes=header(padding);
 try{await fs.writeFile(file,bytes);await fs.truncate(file,80*MIB);await fn(file,bytes);}finally{await fs.rm(home,{recursive:true,force:true});}
}
test('small header in large sparse artifact stops after 1 MiB, preserving exact parsed metadata',()=>fixture(16,async(file,bytes)=>{
 const p=await readGgufMetadata(file,{maxBytes:64*MIB});
 assert.equal(p.bytesRead,MIB);assert.equal(p.complete,true);assert.deepEqual(p.kv,parseGgufBuffer(bytes).kv);assert.equal(fromGguf(p).architecture,'llama');
}));
test('larger header grows only until complete, respects explicit bound and does not accept incomplete metadata',()=>fixture(2*MIB,async(file,bytes)=>{
 const p=await readGgufMetadata(file,{maxBytes:64*MIB});
 assert.equal(p.bytesRead,4*MIB);assert.equal(p.complete,true);assert.deepEqual(p.kv,parseGgufBuffer(bytes).kv);
 const bounded=await readGgufMetadata(file,{maxBytes:MIB});assert.equal(bounded.complete,false);assert.equal(bounded.bytesRead,MIB);
 await fs.truncate(file,bytes.length-2);const truncated=await readGgufMetadata(file,{maxBytes:64*MIB});assert.equal(truncated.complete,false);
 // An invalid type is malformed, not a reason to read more weights.
 const bad=Buffer.from(header(0));bad.writeUInt32LE(999,24+8+Buffer.byteLength('tokenizer.ggml.unused'));await fs.writeFile(file,bad);await fs.truncate(file,80*MIB);
 const malformed=await readGgufMetadata(file,{maxBytes:64*MIB});assert.equal(malformed.complete,false);assert.equal(malformed.bytesRead,MIB);
}));
test('short reads resume at the exact next byte and do not re-read previous prefixes',async()=>{
 const content=Buffer.concat([header(2*MIB),Buffer.alloc(4*MIB)]),stat={isFile:()=>true,size:content.length,mtimeMs:1,ino:2,dev:3};
 let expected=0,calls=0;const fake={stat:async()=>stat,read:async(b,offset,length,position)=>{
  assert.equal(position,expected);calls++;const bytesRead=Math.min(length,137*1024);content.copy(b,offset,position,position+bytesRead);expected+=bytesRead;return{bytesRead};
 }};
 const p=await readBoundedGgufMetadata(fake,{maxBytes:64*MIB});assert.equal(p.complete,true);assert.equal(expected,4*MIB);assert.ok(calls>4);
 await assert.rejects(readBoundedGgufMetadata({...fake,read:async()=>({bytesRead:0})},{maxBytes:64*MIB}),/truncated while reading/);
 let count=0;
 await assert.rejects(readBoundedGgufMetadata({stat:async()=>({...stat,mtimeMs:++count}),read:async(b,offset,length,position)=>{content.copy(b,offset,position,position+length);return{bytesRead:length};}},{maxBytes:64*MIB}),/source changed/);
});
