import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planExploration,advanceExploration,rankCandidates,artifactIdentity} from '../../src/enhanced/exploration.js';
import {discoverHuggingFace} from '../../src/enhanced/discovery.js';
const GIB=2**30,REV='a'.repeat(40),HASH='b'.repeat(64);
const v=(id,params,bytes,extra={})=>({id,repo:'fixture/'+id,totalParameters:params,weightBytes:bytes,format:'gguf',quantization:'Q4_K_M',source:'huggingface',files:[{path:id+'.gguf',sha256:HASH}],...extra});
const c=(variant,{allowed=true,required=variant.weightBytes+GIB,usable=8*GIB,reason=null}={})=>({id:variant.id,variant,eligible:allowed,fit:{allowed,requiredBytes:required,usableBytes:usable},reason});
test('bounded rotating lanes progress through different query families and persist cursor only after all metadata succeeds',()=>{
 const settings={discoveryRepos:7,discoveryPages:2,maxModelGiB:8};
 const p=planExploration(settings);
 assert.ok(p.budget.listingRows<=7);assert.equal(p.selected.length,2);assert.deepEqual(p.selected.map(x=>x.query),['','']);
 const next=advanceExploration(p,{pagination:[{laneKey:p.selected[0].key,processed:true,nextCursor:'abc'},{laneKey:p.selected[1].key,processed:false,nextCursor:'skip'}]});
 assert.equal(next.cursors[p.selected[0].key],'abc');assert.equal(next.cursors[p.selected[1].key],undefined);
 const p2=planExploration(settings,next);assert.notEqual(p2.selected[0].query,p.selected[0].query);
 let cursor=next,loop;
 for(let i=0;i<p.laneCount;i++){loop=planExploration(settings,cursor);if(loop.selected.some(x=>x.key===p.selected[0].key)){assert.equal(loop.selected.find(x=>x.key===p.selected[0].key).cursor,'abc');break;}cursor=advanceExploration(loop,{})}
 const reset=advanceExploration(p,{pagination:[{laneKey:p.selected[0].key,invalidCursor:true}]});assert.equal(reset.cursors[p.selected[0].key],undefined);
});
test('small repo budget and explicit user query still bounded',()=>{
 const p=planExploration({discoveryRepos:1,discoveryPages:10,query:'user filter',maxModelGiB:8});
 assert.equal(p.selected.length,1);assert.equal(p.budget.listingRows,1);assert.equal(p.selected[0].query,'user filter');
});
test('quality screening prefers viable near-capacity instruction/reasoning alternatives, never overrides fit gate',()=>{
 const strong=v('larger-instruct',8e9,5.9*GIB,{toolCalling:'declared',reasoning:'declared',files:[{path:'strong.gguf',sha256:'c'.repeat(64)}]});
 const small=v('small',1e9,.7*GIB,{downloads:1000000,files:[{path:'small.gguf',sha256:'a'.repeat(64)}]});
 const huge=v('disallowed-think',30e9,20*GIB,{toolCalling:'declared'});
 const ranked=rankCandidates([c(small),c(huge,{allowed:false,reason:'outside fit'}),c(strong)],{scope:'same'});
 assert.equal(ranked[0].id,strong.id);assert.equal(ranked[2].eligible,false);
 assert.ok(ranked[0].selection.evidence.some(x=>x.includes('declares tool')));
 assert.match(ranked[0].selection.warning,/not a capability/);
});
test('remote checksum aliases deduplicate; local mutable name never considered immutable',()=>{
 const a=v('a',8e9,5*GIB),b=v('b',8e9,5*GIB);
 const local={...a,id:'local',source:'local',files:[{path:'local.gguf',sha256:HASH}]};
 assert.equal(artifactIdentity(local),null);
 const ranked=rankCandidates([c(a),c(b),c(local)],{scope:'x'});
 assert.equal(ranked.filter(x=>x.eligible).length,2);
 assert.ok(ranked.find(x=>!x.eligible).reason.includes('Duplicate'));
});
test('backoff defers failed artifact, diversity favors untested family, cross-profile measurements not used',()=>{
 const a=v('recent-8b',8e9,5.9*GIB,{baseModel:'maker/tested',files:[{path:'a.gguf',sha256:HASH}]});
 const b=v('new-8b',8e9,5.9*GIB,{baseModel:'other/new',files:[{path:'b.gguf',sha256:'c'.repeat(64)}]});
 const attempts={a:{scope:'x',status:'failed',sha256:HASH,selection:{baseFamily:'tested'},retryAt:new Date(Date.now()+100000).toISOString()},
   old:{scope:'other',status:'completed',strictSuccessRate:1,selection:{baseFamily:'new'}}};
 const r=rankCandidates([c(a),c(b)],{scope:'x',attempts});
 assert.equal(r[0].id,b.id);assert.equal(r[0].selection.measuredFamilyHint,null);
 assert.equal(r[1].selection.backoffActive,true);
});
test('discovery lanes process varied query/sort/cursor and preserve incomplete metadata marker',async()=>{
 const requests=[];
 const fetchImpl=async url=>{
  requests.push(url);const u=new URL(url);
  if(u.pathname==='/api/models'){
   assert.equal(u.searchParams.get('search'),'reasoning');assert.equal(u.searchParams.get('cursor'),'opaque');
   return new Response(JSON.stringify([{id:'fixture/model'}]),{headers:{link:'<https://huggingface.co/api/models?cursor=next>; rel="next"'}});
  }
  if(u.searchParams.get('blobs')==='true')return new Response(JSON.stringify({sha:REV,tags:['gguf'],gguf:{architecture:'llama'}}));
  if(u.pathname.includes('/tree/'))return new Response(JSON.stringify([{path:'model-Q4_K_M.gguf',type:'file',size:1024,lfs:{oid:HASH}}]));
  throw Error('unexpected '+url);
 };
 const r=await discoverHuggingFace({formats:['gguf'],maxRepos:1,searchLanes:[{key:'lane',query:'reasoning',sort:'downloads',cursor:'opaque',pageSize:1,maxPages:1}],fetchImpl});
 assert.equal(r.pagination[0].processed,true);assert.equal(r.pagination[0].nextCursor,'next');assert.equal(r.variants.length,1);assert.equal(requests.length,3);
 const broken=await discoverHuggingFace({formats:['gguf'],maxRepos:1,searchLanes:[{key:'lane',query:'reasoning',sort:'downloads',cursor:'opaque',pageSize:1,maxPages:1}],fetchImpl:async url=>new URL(url).pathname.includes('/tree/')?new Response('',{status:500}):fetchImpl(url)});
 assert.equal(broken.pagination[0].processed,false);assert.ok(broken.errors.length);
});
test('unguarded historical telemetry and mismatched contexts cannot authorize a capacity override',async()=>{
 const {exactGuardedFitReview}=await import('../../src/enhanced/exploration.js');
 const scope={artifactSha256:HASH,runtimeBinarySha256:'c'.repeat(64),hardwareFingerprint:'d'.repeat(64),runtime:'llama.cpp-cuda',runtimeVersion:'fixture',launchConfig:{contextTokens:4096,cacheTypeK:'f16',cacheTypeV:'f16',flashAttention:'off',batchSize:512,microbatchSize:512}};
 const safety={kind:'llama.cpp-cuda',breach:null,cleanup:{confirmed:true},residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'},peakGpuProcessBytes:6*GIB,devicePeakBytes:6*GIB,processSamples:8,swapoutDelta:0,minHostAvailableBytes:3*GIB,hostReserveBytes:GIB,minGpuFreeBytes:GIB,gpuReserveBytes:256*2**20,ceilingBytes:8*GIB};
 const sample={scope,runId:'one',completed:true,memorySafety:safety};
 assert.equal(exactGuardedFitReview({scope,observations:[sample,{...sample,runId:'two',scope:{...scope,launchConfig:{contextTokens:8192}}}],fit:{usableBytes:7.9*GIB}}).status,'unavailable');
 assert.equal(exactGuardedFitReview({scope,observations:[sample,{...sample,runId:'two',memorySafety:{...safety,strictCudaEvidence:null}}]}).status,'unavailable');
 const r=exactGuardedFitReview({scope,observations:[sample,{...sample,runId:'two'}],fit:{allowed:false,requiredBytes:8.41*GIB,usableBytes:7.9*GIB}});
 assert.equal(r.status,'diagnostic-only');assert.equal(r.evidenceWithinCurrentBudget,true);assert.equal(r.admissionOverride,false);
});
test('quality-first ranking avoids known zero-quality low-bit cohort without excluding its eligible alternatives',()=>{
 const low=v('large-reasoning',32e9,6.9*GIB,{quantization:'IQ2_M',toolCalling:'declared',files:[{path:'low.gguf',sha256:'d'.repeat(64)}]});
 const good=v('seven-instruct',7e9,4.7*GIB,{toolCalling:'declared',chatTemplate:'declared',files:[{path:'good.gguf',sha256:'e'.repeat(64)}]});
 const scope='matched';const observed=(sha,bits,quality,family)=>({sha256:sha,scope,status:'completed',benchmarkMode:'agent',measured:4,archiveIds:['fixture'],memorySafety:{breach:null,cleanup:{confirmed:true}},strictSuccessRate:quality,selection:{quantizationBits:bits,baseFamily:family}});
 const a=observed('a'.repeat(64),2,0,'large reasoning'),b=observed('b'.repeat(64),4,.75,'seven instruct');
 const rows=[c(low,{required:7.8*GIB}),c(good,{required:5.7*GIB})];
 const attempts={a,b,a2:{...a},a3:{...a},fake:{...b,sha256:'f'.repeat(64),memorySafety:null},unmatched:{...b,scope:'other'}};
 const ranked=rankCandidates(rows,{attempts,scope});
 assert.equal(ranked[0].id,good.id);assert.ok(ranked.every(x=>x.eligible));
 assert.equal(ranked[1].selection.familyCompleted,1);assert.equal(ranked[1].selection.matchedQuantizationArtifacts,1);
 assert.equal(ranked[0].selection.matchedQuantizationArtifacts,1);
 // v2 capacity-dominated heuristic on this fixture (same no-history
 // relevance/near-capacity inputs, relative size boost) preferred low.
 const v2Score=(row,relative)=>row.selection.capacityScore+.65*row.selection.nearCapacity+row.selection.metadataRelevance+.8*relative;
 assert.ok(v2Score(ranked[1],1)>v2Score(ranked[0],0));
 assert.ok(ranked[1].selection.precisionRisk>ranked[0].selection.precisionRisk);
});
test('heldout priors stay separate and require a unique supported exact protocol; near-equal diversity never bypasses owned priority',()=>{
 const a=v('family-a',7e9,4.7*GIB,{baseModel:'maker/family',files:[{path:'a.gguf',sha256:'a'.repeat(64)}]});
 const a2=v('family-b',7e9,4.7*GIB,{baseModel:'maker/family',files:[{path:'a2.gguf',sha256:'b'.repeat(64)}]});
 const b=v('z-alternate',7e9,4.7*GIB,{baseModel:'maker/alternate',files:[{path:'b.gguf',sha256:'c'.repeat(64)}]});
 const rows=[c(a),c(a2),c(b)];
 const ranked=rankCandidates(rows,{scope:'x'});
 assert.equal(ranked[0].selection.baseFamily,'family');assert.equal(ranked[1].selection.baseFamily,'alternate');
 const owned={...c(a),acquired:{owned:true}};assert.equal(rankCandidates([c(b),owned],{scope:'x'})[0].id,a.id);
 const item=(sha,workloadId)=>({sha256:sha,scope:'x',status:'completed',measured:4,strictSuccessRate:.75,archiveIds:['fixture'],memorySafety:{breach:null,cleanup:{confirmed:true}},selection:{baseFamily:'family',quantizationBits:4},heldout:{comparable:true,workloadId,strictSuccessRate:1}});
 const mixed={a:item('d'.repeat(64),'held-1'),b:item('e'.repeat(64),'held-2')};
 assert.equal(rankCandidates([c(a)],{scope:'x',attempts:mixed})[0].selection.heldoutFamilyHint,null);
 const matched={...mixed,b:item('e'.repeat(64),'held-1')};
 assert.ok(rankCandidates([c(a)],{scope:'x',attempts:matched})[0].selection.heldoutFamilyHint>0);
});
