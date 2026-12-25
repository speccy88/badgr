// SPDX-License-Identifier: Apache-2.0
// Declared/observed optimization capability preview, not execution authority.
import {stableHash} from './store.js';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>=0,keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(','),eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const catalog=Object.freeze({
 'flash-attention':['flashAttention'],'kv-cache-types':['cacheTypeK','cacheTypeV'],'batch-microbatch':['batchSize','microbatchSize'],'thread-count':['threads'],'mmap-policy':['noMmap'],'mlx-kv-limit':['maxKvSize'],'mlx-prefill':['prefillStepSize'],'ngram-cache-static':[],'ngram-cache-dynamic':[],
 // Visible research concepts, not supported managed configurations.
 'mtp':null,'dflash':null,'speculative-draft':null,'paged-attention':null,'prefix-cache':null,'expert-streaming':null,'weight-spill':null,'tensor-split':null
});
export const OPTIMIZATION_STATES=Object.freeze(['supported','default','configurable','unknown','unsupported']);
export function optimizationResearchCatalog(){return Object.entries(catalog).map(([id,parameters])=>({id,parameters,managedPreview:parameters!==null,state:'unknown',launchAuthorized:false}));}
export function optimizationScope(candidate,engine,hardware){
 if(!candidate?.artifact||!engine?.identity||!hex(hardware?.digest)||!hex(candidate.artifact.sha256)||!hex(engine.identity.executableDigest)||!hex(engine.identity.probeDigest))throw Error('Exact optimization evidence scope required');
 return stableHash({schema:'engine-optimization-scope-v1',hardwareDigest:hardware.digest,artifact:candidate.artifact,backend:candidate.backend,engineId:engine.engineId,version:engine.identity.version,executableDigest:engine.identity.executableDigest,probeDigest:engine.identity.probeDigest});
}
function declaredValues(config){
 const out=[];
 for(const [id,fields] of Object.entries(catalog)){
  if(fields===null)continue;
  if(fields.length){const value=Object.fromEntries(fields.filter(k=>Object.hasOwn(config.parameters,k)).map(k=>[k,config.parameters[k]]));if(Object.keys(value).length)out.push({id,value});}
  else if(config.optimizations.includes(id))out.push({id,value:{storage:config.storage}});
 }
 return out;
}
export function optimizationIncompatibilities(configuration){
 const c=configuration?.parameters??{},o=configuration?.optimizations??[],reasons=[];
 if(c.splitMode!==undefined&&c.splitMode!=='none'||Object.hasOwn(c,'tensorSplit')||o.some(x=>['weight-spill','tensor-split','expert-streaming'].includes(x)))reasons.push('strict-residency-no-spill-or-split');
 if(['q4_0','q8_0'].includes(c.cacheTypeV)&&c.flashAttention!=='on')reasons.push('quantized-v-cache-requires-explicit-flash');
 if(c.microbatchSize!==undefined&&c.batchSize!==undefined&&c.microbatchSize>c.batchSize)reasons.push('microbatch-exceeds-batch');
 if(o.includes('ngram-cache-static')&&o.includes('ngram-cache-dynamic'))reasons.push('mutually-exclusive-ngram-modes');
 if(o.some(x=>!Object.hasOwn(catalog,x)||catalog[x]===null))reasons.push('no-verified-managed-optimization-adapter');
 return reasons;
}
// Exact engine/model/hardware-scoped typed evidence. An advertised flag
// or generic supported state alone is insufficient to vary a setting.
// No effective optimization is asserted until actual guarded measurement.
export function inspectOptimizationPlan({candidate,engine,hardware,evidence,now}={}){
 const reasons=optimizationIncompatibilities(candidate?.configuration);
 try{
  const scopeDigest=optimizationScope(candidate,engine,hardware);
  if(!Array.isArray(evidence)||evidence.length>32||new Set(evidence.map(e=>e.id)).size!==evidence.length)return {allowed:false,reasons:[...reasons,'optimization-evidence-unverified'],rows:[],launchAuthorized:false};
  for(const e of evidence){
   if(!keys(e,'id,state,scopeDigest,values,proofDigest,observedAt')||!Object.hasOwn(catalog,e.id)||!OPTIMIZATION_STATES.includes(e.state)||e.scopeDigest!==scopeDigest||!hex(e.proofDigest)||!num(e.observedAt)||e.observedAt>now||now-e.observedAt>30000||!Array.isArray(e.values)||e.values.length>16||e.values.some(v=>!v||typeof v!=='object'||Array.isArray(v)||JSON.stringify(v).length>2048))return {allowed:false,reasons:[...reasons,'optimization-evidence-unverified'],rows:[],launchAuthorized:false};
  }
  const rows=declaredValues(candidate.configuration).map(({id,value})=>{
   const e=evidence.find(x=>x.id===id),state=e?.state??'unknown',matching=e?.values.some(v=>eq(v,value))??false;
   const allowed=matching&&(candidate.configuration.baseline===true?state==='default':state==='configurable');
   if(!allowed)reasons.push('optimization-value-not-proven:'+id);
   return {id,state,value,allowed,proofDigest:e?.proofDigest??null,effective:'unverified'};
  });
  return {allowed:reasons.length===0,reasons,rows,scopeDigest,launchAuthorized:false};
 }catch{return {allowed:false,reasons:[...reasons,'optimization-evidence-unverified'],rows:[],launchAuthorized:false}}
}
