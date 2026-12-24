import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {manualHeaderDescriptor,fetchManualPinnedGgufHeader} from '../../src/enhanced/discovery.js';
import {fromGguf} from '../../src/enhanced/gguf.js';
import {configureAutomation,runAutomation} from '../../src/enhanced/automation.js';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {lfm3CapabilityIdentity} from '../../src/enhanced/lfm3-capability.js';
const repo='LiquidAI/LFM3-1.7B-GGUF',revision='cd0c74c575b5c416f3011b5b4c298077f26ca8c2',filename='LFM3-1.7B-Q4_K_M.gguf',sha256='3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4',size=1099627808;
const variant={id:repo+'@'+revision+':'+filename,source:'huggingface',repo,revision,stem:filename,format:'gguf',complete:true,gated:false,private:false,pipeline:'text-generation',files:[{path:filename,sha256,sizeBytes:size}],weightBytes:size,shape:{architecture:'lfm3',contextLength:262144,metadataSource:'model-config'}};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;},str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
const heads=[0,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0],swa=Array.from({length:24},(_,i)=>[4,8,12,16,20].includes(i));
const values={'general.architecture':'lfm3','lfm3.block_count':24,'lfm3.embedding_length':2048,'lfm3.context_length':262144,'lfm3.attention.head_count':16,'lfm3.attention.head_count_kv':heads,'lfm3.attention.key_length':128,'lfm3.attention.value_length':128,'lfm3.attention.sliding_window_pattern':swa,'lfm3.attention.sliding_window':256,'lfm3.shortconv.l_cache':7,'lfm3.vocab_size':128000};
function gguf(m=values){const vals=Object.entries(m).map(([k,v])=>Buffer.concat([str(k),...(typeof v==='string'?[u32(8),str(v)]:Array.isArray(v)?[u32(9),u32(typeof v[0]==='boolean'?7:4),u64(v.length),...v.map(x=>typeof x==='boolean'?Buffer.from([Number(x)]):u32(x))]:[u32(4),u32(v)])]));return Buffer.concat([Buffer.from('GGUF'),u32(3),u64(0),u64(vals.length),...vals]);}
const info={id:repo,sha:revision,gated:false,private:false,siblings:[{rfilename:filename,size,lfs:{sha256,size}}]};
function fake({meta=info,status=206,total=size,body=gguf(),redirect=null}={}){
 const calls=[];
 const fetchImpl=async(url,opts)=>{
  calls.push(url);assert(opts.signal instanceof AbortSignal);
  if(url.includes('/api/models/')){assert(url.includes('/revision/'+revision+'?blobs=true'));return Response.json(meta);}
  assert.equal(opts.headers.Range,'bytes=0-8388607');
  if(redirect&&url.startsWith('https://huggingface.co/'))return new Response(null,{status:302,headers:{location:redirect}});
  return new Response(body,{status,headers:{'content-range':'bytes 0-'+(body.length-1)+'/'+total}});
 };return {fetchImpl,calls};
}
test('exact selected descriptor freshly verifies publisher revision and LFS SHA before one bounded range',async()=>{
 const f=fake({redirect:'https://cdn-lfs.hf.co/pinned'});
 const m=await fetchManualPinnedGgufHeader(variant,f);
 assert(m.complete);assert.equal(fromGguf(m).shortconvCacheLength,7);assert.equal(f.calls.length,3);
 assert.deepEqual(manualHeaderDescriptor(variant),{repo,revision,filename,sha256,bytes:size});
 for(const v of [{...variant,id:'arbitrary'},{...variant,private:true},{...variant,files:[...variant.files,...variant.files]},{...variant,revision:'main'},{...variant,weightBytes:size-1}])assert.equal(manualHeaderDescriptor(v),null);
});
test('reject wrong publisher object, duplicate file, untrusted redirect, non-range and wrong total',async()=>{
 for(const meta of [{...info,sha:'f'.repeat(40)},{...info,id:'other/model'},{...info,gated:true},{...info,siblings:[{...info.siblings[0],lfs:{...info.siblings[0].lfs,sha256:'a'.repeat(64)}}]},{...info,siblings:[...info.siblings,...info.siblings]},{...info,siblings:[{...info.siblings[0],lfs:{sha256,size:size+1}}]}]){
  const f=fake({meta});await assert.rejects(fetchManualPinnedGgufHeader(variant,f),/publisher metadata differs/);assert.equal(f.calls.length,1);
 }
 for(const opts of [{status:200},{total:size-1},{total:'*'},{redirect:'https://evil.example/path'},{redirect:'https://huggingface.co:8443/path'},{redirect:'http://huggingface.co/path'}]){
  const f=fake(opts);await assert.rejects(fetchManualPinnedGgufHeader(variant,f),/Range|redirect/);assert(f.calls.length<=2);
 }
});
test('whole metadata operation shares cancellation deadline and cannot run after caller abort',async()=>{
 const signal=AbortSignal.abort();let calls=0;
 await assert.rejects(fetchManualPinnedGgufHeader(variant,{signal,fetchImpl:async()=>{calls++;throw Error('unexpected');}}));assert.equal(calls,0);
 const f=fake();const start=Date.now();
 await assert.rejects(fetchManualPinnedGgufHeader(variant,{timeoutMs:20,fetchImpl:async(url,opts)=>{
  if(url.includes('/api/models/'))return f.fetchImpl(url,opts);
  return new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('unsettled timeout')),2000);opts.signal.addEventListener('abort',()=>{clearTimeout(t);reject(opts.signal.reason)},{once:true});});
 }}));assert(Date.now()-start<1500);
});
const version='1.2.0-dev (build 13688, commit 29bf7a1b2)',runtime='llama.cpp-cuda';
const capability=lfm3CapabilityIdentity({version,executableSha256:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',librarySha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858'});
const hw={platform:'linux',architecture:'x64',cpu:{model:'Fixture'},memory:{totalBytes:8*2**30,availableBytes:6*2**30,unified:false},gpus:[{vendor:'nvidia',freeBytes:7*2**30,totalBytes:8*2**30}],runtimes:{[runtime]:{available:true,version,lfm3ArchitectureEvidence:capability}},disk:{freeBytes:20*2**30}};
async function exchange(fn){const home=mkdtempSync(join(tmpdir(),'badgr-manual-header-'));let store;try{store=await openStore(home);configureAutomation({home,updates:{runtime,fitPolicy:'maximum-capacity',allowDownloads:true,maxMemoryGiB:8,contextTokens:2048}});await fn(home,store);}finally{store?.close();rmSync(home,{recursive:true,force:true});}}
test('manual dry-run enriches selected exact candidate only, no acquisition and automatic preview never uses selected probe',()=>exchange(async(home,store)=>{
 const f=fake(),other={...variant,id:variant.id+'-other'};
 let downloads=0,executions=0;
 const deps={detect:async()=>hw,discover:async()=>({variants:[variant,other],errors:[]}),manualHeaderFetch:f.fetchImpl,download:async()=>{downloads++;throw Error('unexpected');},execute:async()=>{executions++;throw Error('unexpected');}};
 const auto=await runAutomation({home,store,dryRun:true,deps});assert.equal(f.calls.length,0);assert.equal(auto.candidates.find(x=>x.id===variant.id).eligible,false);
 const manual=await runAutomation({home,store,modelId:variant.id,dryRun:true,deps});
 const c=manual.candidates.find(x=>x.id===variant.id);assert.equal(c.selectedHeader.status,'complete');assert.equal(c.selectedHeader.publisherArtifactVerified,false);assert.equal(c.eligible,true);assert.equal(c.variant.shape.metadataComplete,true);
 assert.equal(manual.candidates.find(x=>x.id===other.id).eligible,false);assert.equal(f.calls.length,2);assert.equal(downloads,0);assert.equal(executions,0);assert.equal(store.countSummary().catalogSnapshots,0);
}));
test('manual conflicting, incomplete, ambiguous, forbidden or already authoritative header cannot be patched by probe',()=>exchange(async(home,store)=>{
 for(const {rows,expected,body,callCount} of [
  {rows:[{...variant,shape:{...variant.shape,hiddenSize:4096}}],expected:'blocked',callCount:2},
  {rows:[variant],body:gguf().subarray(0,24),expected:'blocked',callCount:2},
  {rows:[variant,variant],expected:'blocked',callCount:0},
  {rows:[{...variant,shape:{...variant.shape,metadataComplete:true,hiddenSize:4096,metadataSource:'gguf-header'}}],expected:undefined,callCount:0}
 ]){
  const f=fake({body}),deps={detect:async()=>hw,discover:async()=>({variants:rows,errors:[]}),manualHeaderFetch:f.fetchImpl};
  const r=await runAutomation({home,store,dryRun:true,modelId:variant.id,deps});
  const c=r.candidates.find(x=>x.id===variant.id);assert.equal(c.eligible,false);assert.equal(c.selectedHeader?.status,expected);assert.equal(f.calls.length,callCount);
 }
}));
test('successful selected metadata probe cannot bypass configured fit, disk, download cap, or allowDownloads',()=>exchange(async(home,store)=>{
 for(const updates of [{maxMemoryGiB:.25},{maxMemoryGiB:8,maxDownloadGiB:.5},{maxDownloadGiB:8,allowDownloads:false}]){
  configureAutomation({home,updates});const f=fake();let calls=0;
  const deps={detect:async()=>hw,discover:async()=>({variants:[variant],errors:[]}),manualHeaderFetch:f.fetchImpl,download:async()=>{calls++;throw Error('unexpected acquisition');},execute:async()=>{calls++;throw Error('unexpected runtime');}};
  const r=await runAutomation({home,store,modelId:variant.id,deps});
  assert.equal(calls,0);assert(r.results?.every(x=>x.status!=='completed'));assert.equal(f.calls.length,updates.allowDownloads===false?0:2);
 }
}));
test('selected complete header cannot grant acquisition when disk has only the existing 2GiB floor',()=>exchange(async(home,store)=>{
 const f=fake();let calls=0;
 const deps={detect:async()=>({...hw,disk:{freeBytes:2*2**30}}),diskFree:async()=>2*2**30,discover:async()=>({variants:[variant],errors:[]}),manualHeaderFetch:f.fetchImpl,download:async()=>{calls++;throw Error('unexpected acquisition')},execute:async()=>{calls++;throw Error('unexpected runtime')}};
 const r=await runAutomation({home,store,modelId:variant.id,deps});assert.equal(f.calls.length,2);assert.equal(calls,0);assert.match(r.reason,/disk headroom/i);assert.equal(r.results.length,0);
}));
