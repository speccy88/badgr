import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseGgufHeaderProbes,discoverHfRepo} from '../../src/enhanced/discovery.js';
import {publicBenchmarkBreadth,nominalQuantizationBits} from '../../src/enhanced/quality-hints.js';
import {rankCandidates} from '../../src/enhanced/exploration.js';
const G=2**30,REV='a'.repeat(40),BASE='b'.repeat(40);
const row=(quant,bytes,extra={})=>({stem:'model-'+quant+'.gguf',format:'gguf',complete:true,weightBytes:bytes*G,quantization:quant,files:[{path:'model-'+quant+'.gguf'}],...extra});
test('dual probe preserves first near-capacity slot and existing count; only replaces a second slot with feasible Q4–Q8 metadata',()=>{
 const near=row('IQ2_M',5.95),near2=row('BF16',6.1),balanced=row('Q5_K_M',4.8),tooBig=row('Q8_0',7.9),unknown=row('UNKNOWN',5),split=row('Q6_K',5.5,{files:[{},{}]});
 const variants=[near,near2,balanced,tooBig,unknown,split],base={headerTargetBytes:6*G,headerCeilingBytes:7*G,maxHeaderProbes:2};
 assert.deepEqual(chooseGgufHeaderProbes(variants,base),[near,near2]);
 assert.deepEqual(chooseGgufHeaderProbes(variants,{...base,qualityAwareHeaders:true}),[near,balanced]);
 assert.deepEqual(chooseGgufHeaderProbes(variants,{...base,maxHeaderProbes:1,qualityAwareHeaders:true}),[near]);
 assert.deepEqual(chooseGgufHeaderProbes([near,near2,tooBig],{...base,qualityAwareHeaders:true}),[near,near2]);
 const goodAlready=row('Q4_K_M',5.85);
 assert.deepEqual(chooseGgufHeaderProbes([near,goodAlready,balanced],{...base,qualityAwareHeaders:true}),[near,goodAlready]);
 assert.deepEqual(chooseGgufHeaderProbes([near,near2,balanced],{...base,maxHeaderProbes:3,qualityAwareHeaders:true}),[near,balanced,near2]);
 assert.equal(nominalQuantizationBits('UD-IQ1_S'),1);assert.equal(nominalQuantizationBits('MXFP4'),4);assert.equal(nominalQuantizationBits('unknown'),null);
});
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;},str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
const header=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(0),u64(1),str('general.architecture'),u32(8),str('llama')]);
test('actual discovery metadata path issues exactly two bounded Range requests, no extra bytes or requests',async()=>{
 const rows=[{path:'model-IQ2_M.gguf',type:'file',size:Math.floor(5.95*G)},{path:'model-BF16.gguf',type:'file',size:Math.floor(6.1*G)},{path:'model-Q5_K_M.gguf',type:'file',size:Math.floor(4.8*G)}].map((x,i)=>({...x,lfs:{oid:String(i+1).repeat(64)}}));
 const calls=[],ranges=[];
 const fetchImpl=async(url,opts)=>{
  calls.push(url);
  if(url.includes('?blobs=true'))return Response.json({id:'fixture/model',sha:REV,tags:['gguf'],gguf:{architecture:'llama'},private:false,gated:false});
  if(url.includes('/tree/'))return Response.json(rows);
  if(url.includes('/resolve/')){
   const f=rows.find(x=>url.endsWith(x.path));assert(f);assert.equal(opts.headers.Range,'bytes=0-1048575');ranges.push(f.path);
   return new Response(header,{status:206,headers:{'content-range':'bytes 0-'+(header.length-1)+'/'+f.size}});
  }throw Error('unexpected URL');
 };
 const opts={fetchImpl,enrichGgufHeaders:true,maxHeaderProbes:2,maxHeaderBytes:2**20,headerTargetBytes:6*G,headerCeilingBytes:7*G};
 const normal=await discoverHfRepo('fixture/model',opts);assert.equal(calls.length,4);assert.equal(ranges.length,2);assert.deepEqual(new Set(ranges),new Set(['model-IQ2_M.gguf','model-BF16.gguf']));
 calls.length=0;ranges.length=0;
 const quality=await discoverHfRepo('fixture/model',{...opts,qualityAwareHeaders:true});assert.equal(calls.length,4);assert.equal(ranges.length,2);assert.deepEqual(new Set(ranges),new Set(['model-IQ2_M.gguf','model-Q5_K_M.gguf']));
 assert.equal(quality.variants.length,normal.variants.length);assert.equal(quality.variants.filter(v=>v.shape.metadataComplete===true).length,2);
});
const hint=(repo='fixture/model',revision=REV,extra={})=>({repo,revision,subject:'repository',source:'hf-model-index',benchmark:'mmlu',metric:'accuracy',value:82,config:'test',split:'test',...extra});
const variant=(id,extra={})=>({id,repo:'fixture/'+id,revision:REV,source:'huggingface',format:'gguf',weightBytes:4*G,totalParameters:7e9,quantization:'Q4_K_M',files:[{path:id+'.gguf',sha256:id==='a'?'a'.repeat(64):'b'.repeat(64)}],...extra});
const c=v=>({id:v.id,variant:v,eligible:true,fit:{allowed:true,requiredBytes:v.weightBytes+G,usableBytes:8*G}});
test('exact public structured breadth is tiny and deterministic; unknown scale, score values, duplicates, stale and unmatched do not imply quality',()=>{
 const normal=variant('a',{repo:'fixture/model',baseModel:'fixture/base',shape:{metadataSource:'base-model-config@'+BASE}});
 const n=publicBenchmarkBreadth(normal);assert.equal(n.bonus,0);
 const good=hint(),other=hint('fixture/model',REV,{benchmark:'ifeval',metric:'strict_accuracy'});
 const report={...normal,publicEvaluationHints:[good,good,other]};const b=publicBenchmarkBreadth(report);
 assert.equal(b.repositoryBenchmarks,2);assert.equal(b.matchedLocal,false);assert.equal(b.bonus,.02);
 assert.deepEqual(publicBenchmarkBreadth({...report,publicEvaluationHints:[{...good,value:.01},{...other,value:100}]}),b);
 assert.equal(publicBenchmarkBreadth({...normal,publicEvaluationHints:[hint('fixture/model','f'.repeat(40)),hint('evil/repo'),hint('fixture/model',REV,{metric:'reported-score',source:'hf-eval-results'}),hint('fixture/model',REV,{metric:'score'})]}).bonus,0);
 const base=hint('fixture/base',BASE,{subject:'declared-base',benchmark:'gpqa'});
 assert.equal(publicBenchmarkBreadth({...normal,publicEvaluationHints:[base]}).baseBenchmarks,1);assert.equal(publicBenchmarkBreadth({...normal,shape:{metadataSource:'gguf-header'},publicEvaluationHints:[base]}).bonus,0);
 const best=rankCandidates([c(variant('a')),c(variant('b',{publicEvaluationHints:[hint('fixture/b')]}))],{scope:'x'});
 assert.equal(best[0].id,'b');assert.equal(best[0].selection.publicBenchmarkBreadth.bonus,.01);
 const inference=rankCandidates([c(variant('a')),c(variant('b',{publicEvaluationHints:[hint('fixture/b')]}))],{scope:'x',benchmarkMode:'inference'});
 assert.equal(inference[0].id,'a');assert.equal(inference[0].selection.publicBenchmarkBreadth,undefined);
});
test('genuinely strong measured low-bit family remains eligible and can beat weaker standard artifact; safety and ownership priority unchanged',()=>{
 const low=variant('a',{baseModel:'fixture/known-strong',quantization:'IQ2_M',weightBytes:5.5*G,totalParameters:32e9,toolCalling:'declared'});
 const normal=variant('b',{baseModel:'fixture/known-weak',weightBytes:4*G,totalParameters:3e9,publicEvaluationHints:[hint('fixture/b')]});
 const scope='same',mk=(sha,bits,family,quality)=>({sha256:sha,scope,status:'completed',benchmarkMode:'agent',measured:4,strictSuccessRate:quality,archiveIds:['fixture'],memorySafety:{breach:null,cleanup:{confirmed:true}},selection:{baseFamily:family,quantizationBits:bits}});
 const attempts={strong:mk('f'.repeat(64),2,'known strong',.75),weak:mk('e'.repeat(64),4,'known weak',0),other:{...mk('d'.repeat(64),2,'known strong',0),scope:'different'}};
 const ranked=rankCandidates([c(normal),c(low)],{scope,attempts});
 assert.equal(ranked[0].id,'a');assert.equal(ranked[0].selection.familyCompleted,1);assert(ranked.every(x=>x.eligible));
 assert.equal(rankCandidates([c(low),{...c(normal),acquired:{owned:true}}],{scope,attempts})[0].id,'b');
 assert.equal(rankCandidates([c(low),{...c(normal),eligible:false}],{scope,attempts})[1].eligible,false);
});
