import test from 'node:test';
import assert from 'node:assert/strict';
import {ggufRepositoryMetadataScope,headerEvidenceMatchesArtifact} from '../../src/enhanced/artifact-metadata-scope.js';
import {deriveModelArchitectureEvidence} from '../../src/enhanced/architecture-evidence.js';
const repo='fixture/toolkit',revision='a'.repeat(40),filename='Nested/NuExtract-v1.5-Q8_0.gguf',sha256='b'.repeat(64),bytes=4*2**30,headerSha256='d'.repeat(64);
const file=(rfilename,sha)=>({rfilename,size:bytes,lfs:{size:bytes,sha256:sha}});
const v={repo,revision,source:'huggingface',format:'gguf',complete:true,gated:false,private:false,stem:filename,id:repo+'@'+revision+':'+filename,weightBytes:bytes,files:[{path:filename,sizeBytes:bytes,sha256}]};
const roster=[file(filename,sha256),...Array.from({length:30},(_,i)=>file('Other/model-'+i+'-Q4_K_M.gguf',i.toString(16).padStart(64,'0')))];
const info={id:repo,sha:revision,private:false,gated:false,gguf:{architecture:'qwen35moe',total:34660610688},siblings:roster};
const header={complete:true,prefixSha256:headerSha256,kv:{'general.architecture':'phi3'}};
test('single flat family only; nested, mixed, aliases, conflicting file paths and incomplete roster deny repo attribution',()=>{
 const one=file('model-Q4_K_M.gguf',sha256),two=file('model-Q8_0.gguf','c'.repeat(64));const scope=(f,c=true)=>ggufRepositoryMetadataScope(f,one.rfilename,{complete:c}).scope;
 assert.equal(scope([one,two]),'repository-revision');for(const f of [[one,file('unrelated-Q8_0.gguf','c'.repeat(64))],[one,file('nested/model-Q8_0.gguf','c'.repeat(64))],[one,file('model-Q8_0.gguf',sha256)],[one,{rfilename:'model.safetensors'}],[one,{...two,path:'different.gguf'}],[one,file('mmproj-model-F16.gguf','c'.repeat(64))],[one,file('model-Q8_0-00001-of-00002.gguf','c'.repeat(64)),file('model-Q8_0-00002-of-00002.gguf','d'.repeat(64))],[one,{rfilename:'model-Q8_0.gguf'}],[one,file('model-Q8_0.gguf','invalid')],[{rfilename:one.rfilename},two]])assert.equal(scope(f),'artifact-only');assert.equal(scope([one,two],false),'artifact-only');
});
test('actual-like heterogeneous nested repo cannot attribute unrelated 34.66B MoE; exact complete pinned phi3 header only',()=>{
 const e=deriveModelArchitectureEvidence(v,{info,header,headerSha256});assert.equal(e.architectureFamily,'phi3');assert.equal(e.totalParameters,null);assert.equal(e.expertCount,null);assert.equal(e.evidence.length,1);assert.equal(e.evidence[0].kind,'gguf-header');assert(headerEvidenceMatchesArtifact(e,{repo,revision,filename},{requireHeaderDigest:true}));assert(!headerEvidenceMatchesArtifact(e,{repo,revision,filename:'Other/model-1-Q4_K_M.gguf'},{requireHeaderDigest:true}));
 const counted=deriveModelArchitectureEvidence(v,{info,header:{...header,kv:{...header.kv,'general.parameter_count':3821000000}},headerSha256});assert.equal(counted.totalParameters,3821000000);assert.equal(counted.parameterScope,'artifact-header');
 for(const h of [undefined,{...header,complete:false},{...header,prefixSha256:'e'.repeat(64)}]){const unknown=deriveModelArchitectureEvidence(v,{info,header:h,headerSha256});assert.equal(unknown.architectureFamily,null);assert.equal(unknown.totalParameters,null);assert.equal(unknown.evidence.length,0);}
});

test('real discoverHfRepo entrypoint uses a strict exact pinned bounded prefix for nested target, never inherits repo parameters',async()=>{
 const {discoverHfRepo}=await import('../../src/enhanced/discovery.js');
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;},str=s=>Buffer.concat([u64(s.length),Buffer.from(s)]),kv=(k,t,b)=>Buffer.concat([str(k),u32(t),b]);
 const budget=2**20,raw=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(3),kv('general.architecture',8,str('phi3')),kv('phi3.block_count',4,u32(32)),kv('phi3.context_length',4,u32(4096))]),prefix=Buffer.concat([raw,Buffer.alloc(budget-raw.length)]);
 const files=roster.map((f,i)=>({...f,path:f.rfilename,type:'file',size:i===0?bytes:9*2**30,lfs:{...f.lfs,size:i===0?bytes:9*2**30}})),calls=[];
 const fetchImpl=async(url,opts)=>{calls.push({url,range:opts.headers?.Range});if(url.includes('/tree/'))return Response.json(files);if(url.includes('/api/models/'))return Response.json(info);if(opts.headers?.Range)return new Response(prefix,{status:206,headers:{'content-range':`bytes 0-${budget-1}/${bytes}`}});throw Error('Unexpected requested path');};
 const base={fetchImpl,enrich:false,enrichGgufHeaders:false,headerTargetBytes:bytes,headerCeilingBytes:bytes,maxHeaderProbes:1,maxHeaderBytes:budget};
 let got=await discoverHfRepo(repo,base),target=got.variants.find(x=>x.files[0].path===filename);
 assert.equal(target.repositoryMetadataScope,'artifact-only');assert.equal(target.shape.metadataComplete,false);assert.equal(target.totalParameters,null);assert.equal(got.totalParameters,null);
 got=await discoverHfRepo(repo,{...base,enrichGgufHeaders:true});target=got.variants.find(x=>x.files[0].path===filename);
 assert.equal(target.shape.metadataComplete,true);assert.equal(target.shape.architecture,'phi3');assert.equal(target.shape.layers,32);assert.equal(target.totalParameters,null);assert.equal(target.modelArchitectureEvidence.architectureFamily,'phi3');assert.equal(calls.filter(c=>c.range).length,1);assert.equal(calls.find(c=>c.range).range,`bytes=0-${budget-1}`);assert.ok(calls.some(c=>c.url.includes('/revision/'+revision)));
});

test('rotation never inherits unrelated cached repository parameter totals after exact complete artifact header',async()=>{
 const {enrichRotatingHeaders}=await import('../../src/enhanced/header-rotation.js');
 const exact={...v,repositoryMetadataScope:'artifact-only',shape:{metadataSource:'repository-metadata-ambiguous',metadataComplete:false,totalParameters:34660610688},totalParameters:34660610688};
 const proof=deriveModelArchitectureEvidence(exact,{info,header,headerSha256});
 const probe=async(_,n)=>({...header,bytesRead:n,modelArchitectureEvidence:proof});
 const opts={now:100,budgetBytes:8*2**20,headerCeilingBytes:bytes,headerTargetBytes:bytes,probe};
 const first=await enrichRotatingHeaders([exact],opts);
 assert.equal(first.variants[0].headerProbe.status,'complete');assert.equal(first.variants[0].shape.totalParameters,undefined);assert.equal(first.variants[0].totalParameters,null);
 assert.equal(first.variants[0].modelArchitectureEvidence.architectureFamily,'phi3');
 const again=await enrichRotatingHeaders([exact],{...opts,now:101,previous:first.receipt});assert.equal(again.receipt.counts.cacheComplete,1);assert.equal(again.variants[0].shape.totalParameters,undefined);assert.equal(again.variants[0].totalParameters,null);
 const wrong={...proof,evidence:proof.evidence.map(e=>({...e,sourceUrl:e.sourceUrl.replace('Nested/NuExtract-v1.5-Q8_0.gguf','Other/model-1-Q4_K_M.gguf')}))};
 const denied=await enrichRotatingHeaders([exact],{...opts,probe:async(_,n)=>({...header,bytesRead:n,modelArchitectureEvidence:wrong})});assert.equal(denied.variants[0].modelArchitectureEvidence,undefined);
});

test('legacy nested repository-derived shape conflict can be re-probed only with fresh artifact-only unknown shape; publisher and new conflicts stay blocked',async()=>{
 const {enrichRotatingHeaders}=await import('../../src/enhanced/header-rotation.js');
 const old={...v,shape:{architecture:'qwen35moe',metadataSource:'model-config',totalParameters:34660610688},totalParameters:34660610688};
 const fresh={...v,repositoryMetadataScope:'artifact-only',shape:{metadataSource:'repository-metadata-ambiguous',metadataComplete:false},totalParameters:null};
 const proof=deriveModelArchitectureEvidence(fresh,{info,header,headerSha256}),probe=async(_,n)=>({...header,bytesRead:n,modelArchitectureEvidence:proof});
 const opts={now:100,budgetBytes:8*2**20,headerCeilingBytes:bytes,headerTargetBytes:bytes,probe};
 const conflict=await enrichRotatingHeaders([old],opts);assert.equal(conflict.variants[0].headerProbe.status,'conflict');
 const legacy=structuredClone(conflict.receipt);delete legacy.entries[0].metadataScopePolicy;
 const recovered=await enrichRotatingHeaders([fresh],{...opts,now:101,previous:legacy});assert.equal(recovered.variants[0].headerProbe.status,'complete');assert.equal(recovered.variants[0].shape.architecture,'phi3');assert.equal(recovered.variants[0].totalParameters,null);
 const blocked=await enrichRotatingHeaders([fresh],{...opts,now:101,previous:conflict.receipt});assert.equal(blocked.variants[0].headerProbe.status,'conflict');assert.equal(blocked.receipt.requestedBytes,0);
 const pub=structuredClone(legacy);pub.entries[0].reason='publisher-mismatch';const denied=await enrichRotatingHeaders([fresh],{...opts,now:101,previous:pub});assert.equal(denied.variants[0].headerProbe.reason,'publisher-mismatch');assert.equal(denied.receipt.requestedBytes,0);
});
