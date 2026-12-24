// SPDX-License-Identifier: Apache-2.0
// Pure archive/ledger protocol. No runtime, acquisition, deletion or state I/O.
// Callers must supply independently audited proof resolvers; absent proof blocks.
import {stableHash} from './store.js';
export const DUAL_EVENT='dual-rating-obligation-event-v1';
const MAX=1000, LANES=['agentic','general'], PROTOCOLS={agentic:'agentic-rating-v1',general:'badgr.general-intelligence.closed-book.v1'};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),pin=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v),id=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v), exact=(v,keys)=>obj(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null), need=(v,m)=>{if(!v)throw Error(m);};
const ref=r=>({id:r.id,digest:stableHash(r)}), validRef=r=>exact(r,['id','digest'])&&id(r.id)&&hex(r.digest);
const stamp=v=>Number.isSafeInteger(v)&&v>=0;
function loadRef(store,r){need(validRef(r),'Invalid evidence reference');const row=store.get(r.id);need(row&&row.id===r.id&&stableHash(row)===r.digest,'Missing or changed evidence');return row;}
function validSpec(s){return exact(s,['artifactSha','revision','descriptorDigest','selection','scope','sourceDigest','hardwareDigest','expiresAt','lanes'])&&hex(s.artifactSha)&&pin(s.revision)&&hex(s.descriptorDigest)&&validRef(s.selection)&&hex(s.scope)&&hex(s.sourceDigest)&&hex(s.hardwareDigest)&&stamp(s.expiresAt)&&exact(s.lanes,LANES)&&LANES.every(l=>exact(s.lanes[l],['protocol','configDigest','runtimeDigest','expected'])&&s.lanes[l].protocol===PROTOCOLS[l]&&s.lanes[l].expected===54&&hex(s.lanes[l].configDigest)&&hex(s.lanes[l].runtimeDigest))&&s.lanes.agentic.configDigest!==s.lanes.general.configDigest;}
const identity=s=>stableHash({kind:DUAL_EVENT,spec:s});
const workload=s=>stableHash({artifactSha:s.artifactSha,revision:s.revision,descriptorDigest:s.descriptorDigest,scope:s.scope,sourceDigest:s.sourceDigest,hardwareDigest:s.hardwareDigest,lanes:s.lanes});
function evidence(store,verify,name,reference,expect){const row=loadRef(store,reference);need(typeof verify?.[name]==='function','Independent '+name+' verifier unavailable');const actual=verify[name](row,expect,store);need(eq(actual,expect),'Independent '+name+' proof mismatch');}
function transition(groups,row,{store,verify}){
 const p=row?.payload;need(row?.kind==='plan'&&row.schema===1&&id(row.id)&&p?.kind===DUAL_EVENT&&p.schema===1&&hex(p.obligation)&&stamp(p.at)&&Number.isInteger(p.sequence)&&p.sequence>0&&p.sequence<=MAX&&p.measured===false&&p.runtimeStarted===false,'Malformed obligation event');
 const core=['kind','schema','obligation','sequence','previous','at','event','measured','runtimeStarted'];let g=groups.get(p.obligation);
 if(p.event==='open'){
  need(!g&&p.sequence===1&&p.previous===null&&exact(p,[...core,'spec'])&&validSpec(p.spec)&&p.obligation===identity(p.spec)&&p.at<p.spec.expiresAt,'Invalid obligation opening');
  need(![...groups.values()].some(x=>!x.closed),'Another dual-rating obligation is active');
  need(![...groups.values()].some(x=>workload(x.spec)===workload(p.spec)),'Exact dual-rating workload already journaled');
  const s=p.spec; evidence(store,verify,'selection',s.selection,{artifactSha:s.artifactSha,revision:s.revision,descriptorDigest:s.descriptorDigest,scope:s.scope,sourceDigest:s.sourceDigest,hardwareDigest:s.hardwareDigest,eligible:true,lanes:s.lanes});
  g={spec:s,head:null,sequence:0,at:p.at,closed:false,lanes:Object.fromEntries(LANES.map(l=>[l,{starts:[],settled:[],closed:null}]))};groups.set(p.obligation,g);
 }else{
  need(g&&!g.closed&&p.sequence===g.sequence+1&&eq(p.previous,g.head)&&p.at>=g.at&&LANES.includes(p.lane),'Invalid obligation chain');const l=g.lanes[p.lane],s=g.spec, lane=s.lanes[p.lane];
  need(!l.closed,'Closed lane cannot be reopened');
  const pending=()=>l.starts.filter(x=>!l.settled.some(y=>y.dispatchId===x.dispatchId));
  if(p.event==='reserve'){
   need(exact(p,[...core,'lane','dispatchId','planDigest'])&&hex(p.dispatchId)&&hex(p.planDigest)&&p.at<s.expiresAt&&l.starts.length<54&&!LANES.some(k=>g.lanes[k].starts.some(x=>x.dispatchId===p.dispatchId)||g.lanes[k].starts.length!==g.lanes[k].settled.length),'Concurrent, repeated or expired dispatch reservation');
   l.starts.push({dispatchId:p.dispatchId,planDigest:p.planDigest});
  }else if(p.event==='settle'){
   need(exact(p,[...core,'lane','dispatchId','proof'])&&pending().length===1&&pending()[0].dispatchId===p.dispatchId,'No exact pending dispatch');
   evidence(store,verify,'cleanup',p.proof,{artifactSha:s.artifactSha,revision:s.revision,scope:s.scope,sourceDigest:s.sourceDigest,hardwareDigest:s.hardwareDigest,lane:p.lane,configDigest:lane.configDigest,runtimeDigest:lane.runtimeDigest,dispatchId:p.dispatchId,planDigest:pending()[0].planDigest,cleanup:'confirmed'});
   l.settled.push({dispatchId:p.dispatchId,proof:p.proof});
  }else if(p.event==='close'){
   need(exact(p,[...core,'lane','disposition','cohortId','measuredCases','proof'])&&!pending().length&&['complete','cutoff-incomplete','ineligible','quarantined'].includes(p.disposition)&&Number.isInteger(p.measuredCases)&&p.measuredCases>=0&&p.measuredCases<=54,'Unsafe terminal lane disposition');
   need(p.disposition==='complete'?p.measuredCases===54&&hex(p.cohortId):p.measuredCases<54&&(p.cohortId===null||hex(p.cohortId)),'Invalid measured count or cohort');
   need((p.measuredCases===0||hex(p.cohortId))&&(p.cohortId===null||!LANES.some(k=>k!==p.lane&&g.lanes[k].closed?.cohortId===p.cohortId)),'Measured lane requires its own distinct cohort');
   need(p.disposition!=='cutoff-incomplete'||p.at>=s.expiresAt,'Cutoff has not arrived');
   need(p.disposition!=='ineligible'||l.starts.length===0&&p.measuredCases===0&&p.cohortId===null,'Previously started lane cannot become ineligible');
   evidence(store,verify,'terminal',p.proof,{artifactSha:s.artifactSha,revision:s.revision,scope:s.scope,sourceDigest:s.sourceDigest,hardwareDigest:s.hardwareDigest,lane:p.lane,protocol:lane.protocol,configDigest:lane.configDigest,runtimeDigest:lane.runtimeDigest,disposition:p.disposition,cohortId:p.cohortId,measuredCases:p.measuredCases,settlements:l.settled});
   l.closed={disposition:p.disposition,cohortId:p.cohortId,measuredCases:p.measuredCases,proof:p.proof};
   g.closed=LANES.every(k=>g.lanes[k].closed!==null);
  }else throw Error('Unknown obligation event');
 }
 g.head=ref(row);g.sequence=p.sequence;g.at=p.at;return g;
}
/** Inspect only bounded categorical receipts. Any orphan, missing state pointer,
 * missing evidence or overflow means global retention/dispatch ambiguity. */
export function inspectDualObligations({store,heads={},verify}={}){
 try{
  need(obj(heads)&&Object.keys(heads).length<=MAX&&Object.entries(heads).every(([k,v])=>hex(k)&&validRef(v)),'Malformed obligation ledger');
  const rows=store.list({kind:'plan',payloadKind:DUAL_EVENT,limit:MAX+1});need(Array.isArray(rows)&&rows.length<=MAX&&new Set(rows.map(r=>r.id)).size===rows.length,'Obligation history bound or duplicate');
  // Replay global append order via explicit globally monotonic event timestamp,
  // retaining per-chain strict sequence. Same timestamp across obligations is
  // refused rather than arbitrarily inventing order.
  const ordered=rows.slice().sort((a,b)=>a.payload.at-b.payload.at||a.payload.sequence-b.payload.sequence);
  for(let i=1;i<ordered.length;i++)need(ordered[i-1].payload.at!==ordered[i].payload.at||ordered[i-1].payload.obligation===ordered[i].payload.obligation,'Ambiguous obligation chronology');
  const groups=new Map();for(const row of ordered)transition(groups,row,{store,verify});
  need(groups.size===Object.keys(heads).length&&[...groups].every(([k,g])=>eq(heads[k],g.head)),'Orphan or stale obligation ledger');
  return {unknown:false,eventCount:rows.length,groups,protectedShas:new Set([...groups.values()].filter(g=>!g.closed).map(g=>g.spec.artifactSha))};
 }catch(e){return {unknown:true,reason:String(e.message).slice(0,160),groups:new Map(),protectedShas:new Set()};}
}
export function createDualOpen(spec,at){need(validSpec(spec)&&stamp(at)&&at<spec.expiresAt,'Invalid dual obligation');return {kind:DUAL_EVENT,schema:1,obligation:identity(spec),sequence:1,previous:null,at,event:'open',measured:false,runtimeStarted:false,spec};}
export function createDualEvent(snapshot,obligation,event,fields,at){const g=snapshot?.groups?.get(obligation);need(snapshot?.unknown===false&&g&&!g.closed&&stamp(at),'Exact open obligation required');need(!Object.keys(fields??{}).some(k=>['kind','schema','obligation','sequence','previous','at','event','measured','runtimeStarted'].includes(k)),'Unexpected event override');return {kind:DUAL_EVENT,schema:1,obligation,sequence:g.sequence+1,previous:g.head,at,event,measured:false,runtimeStarted:false,...fields};}
/** Validate proposed event before archive append. Caller appends exact row then
 * atomically saves returned heads under both locks; a crash remains blocked. */
export function nextDualHeads({store,heads={},verify,row}){
 const snap=inspectDualObligations({store,heads,verify});need(!snap.unknown&&snap.eventCount<MAX,'Ambiguous or full obligation history');
 const p=row?.payload;need(p&&(!snap.groups.size||p.at>=Math.max(...[...snap.groups.values()].map(g=>g.at)))&&![...snap.groups].some(([k,g])=>k!==p.obligation&&g.at===p.at),'Non-monotonic or ambiguous obligation event');
 transition(snap.groups,row,{store,verify});return {...heads,[p.obligation]:ref(row)};
}
/** Existing terminal-retention proof is still mandatory. Fresh inspect at the
 * actual mutation boundary; a cached snapshot is not deletion authority. */
export function dualRetentionDecision({snapshot,artifactSha,existingProtected=false,terminalProof=false}={}){
 if(!hex(artifactSha)||snapshot?.unknown!==false||existingProtected||snapshot.protectedShas.has(artifactSha))return {allowed:false,reason:'active-or-ambiguous-obligation'};
 return terminalProof===true?{allowed:true,reason:'existing-terminal-proof-and-no-dual-hold'}:{allowed:false,reason:'existing-terminal-proof-required'};
}

/** Recompute at the mutation boundary instead of relying on a prior view.
 * This is a retention veto only, not permission to unlink. */
export function freshDualRetentionDecision({store,heads,verify,artifactSha,existingProtected,terminalProof}={}){return dualRetentionDecision({snapshot:inspectDualObligations({store,heads,verify}),artifactSha,existingProtected,terminalProof});}
