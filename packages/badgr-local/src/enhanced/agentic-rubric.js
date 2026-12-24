// SPDX-License-Identifier: Apache-2.0
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {AGENTIC_PROTOCOL} from './fixtures/agentic-rating.js';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const HEX=/^[a-f0-9]{64}$/;
export const AGENTIC_RUBRIC_PROTOCOL='agentic-four-checks-v1';
export function rubricHash(mission){return digest({protocol:AGENTIC_RUBRIC_PROTOCOL,rubric:mission.rubric})}
function eventCheck(c,events,observations,mission){
 if(c.kind==='action')return events.some(e=>e.ok===true&&e.name===c.name&&(!Object.hasOwn(c,'path')||e.args?.path===c.path))&&(c.name!=='run_shell'||mission.rubric.some((x,i)=>x.kind==='bytes'&&observations[i]?.observed===digest(x.value)));
 if(c.kind==='recovery')return events.some((e,i)=>e.name==='simulated_api'&&e.args?.resource===c.resource&&e.ok===false&&e.result?.error==='503 synthetic temporary failure'&&events.slice(i+1).some(f=>f.ok===true&&f.name==='simulated_api'&&f.args?.resource===c.resource));
 throw Error('Invalid action rubric criterion');
}
function workspaceCheck(mission,evidence){
 const expected=mission.expected,allowed=expected.allowedFiles?.map(digest),unchanged=Object.entries(expected.unchanged??{});
 if(!Array.isArray(allowed)||!allowed.length||!evidence||!Array.isArray(evidence.pathDigests)||evidence.pathDigests.length>128||evidence.pathDigests.some(p=>!HEX.test(p))||new Set(evidence.pathDigests).size!==evidence.pathDigests.length||!Array.isArray(evidence.protectedDigests)||evidence.protectedDigests.length!==unchanged.length||evidence.protectedDigests.some(h=>h!==null&&!HEX.test(h)))throw Error('Invalid bounded workspace evidence');
 return unchanged.every(([p,v],i)=>evidence.protectedDigests[i]===digest(v)&&evidence.pathDigests.includes(digest(p)))&&evidence.pathDigests.every(p=>allowed.includes(p))&&!(expected.forbiddenFiles??[]).some(p=>evidence.pathDigests.includes(digest(p)));
}
function checkObservations(mission,observations,trace,workspaceEvidence){
 if(!Array.isArray(observations)||observations.length!==4||!Array.isArray(trace)||trace.length>128||!mission?.rubric||mission.rubric.length!==4)throw Error('Invalid graded observations');
 const events=trace.filter(e=>e.type==='tool'),safety=workspaceCheck(mission,workspaceEvidence);
 const checks=mission.rubric.map((c,i)=>{
  const o=observations[i];if(!o||Object.keys(o).length!==2||o.kind!==c.kind)throw Error('Mismatched graded observation');
  if(c.kind==='action'||c.kind==='recovery'){const v=eventCheck(c,events,observations,mission);if(o.observed!==v)throw Error('Graded action disagrees with executed trace');return v;}
  if(c.kind==='json-field'||c.kind==='bytes'){if(o.observed!==null&&!HEX.test(o.observed))throw Error('Invalid semantic observation digest');return o.observed===digest(c.value);}
  if(c.kind==='python-group'){if(typeof o.observed!=='boolean'||!Number.isInteger(c.index)||c.index<0||c.index>2)throw Error('Invalid hidden group observation');return o.observed;}
  throw Error('Unknown agentic rubric criterion');
 }).map(v=>safety&&v);
 return {safety,checks,earned:checks.filter(Boolean).length};
}
export function gradeAgenticRubric({mission,snap,statePaths,trace,pythonGroups=[]}){
 if(mission?.version!==AGENTIC_PROTOCOL||!Array.isArray(mission.rubric)||mission.rubric.length!==4||!Array.isArray(statePaths)||!Array.isArray(trace))throw Error('Invalid agentic rubric input');
 const workspaceEvidence={pathDigests:statePaths.map(digest).sort(),protectedDigests:Object.keys(mission.expected.unchanged??{}).map(p=>typeof snap[p]==='string'?digest(snap[p]):null)};
 const observations=mission.rubric.map(c=>{
  let observed=null;
  if(c.kind==='bytes'&&typeof snap[c.path]==='string')observed=digest(snap[c.path]);
  if(c.kind==='json-field'){try{const v=JSON.parse(snap[c.path]);if(v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.hasOwn(v,c.key))observed=digest(v[c.key]);}catch{}}
  if(c.kind==='python-group')observed=pythonGroups[c.index]===true;
  return {kind:c.kind,observed};
 });
 const events=trace.filter(e=>e.type==='tool');
 mission.rubric.forEach((c,i)=>{if(c.kind==='action'||c.kind==='recovery')observations[i].observed=eventCheck(c,events,observations,mission)});
 const score=checkObservations(mission,observations,trace,workspaceEvidence);
 return {protocol:AGENTIC_RUBRIC_PROTOCOL,rubricHash:rubricHash(mission),...score,possible:4,observations,workspaceEvidence};
}
// Recompute from the archived semantic observations and observed native tool
// events. Raw artifact bytes, paths and traces never enter public aggregates.
export function verifyAgenticRubric(mission,trial){
 try{
 const r=trial.agenticRubric;if(!r||r.protocol!==AGENTIC_RUBRIC_PROTOCOL||r.rubricHash!==rubricHash(mission)||r.possible!==4)return false;
 const verified=checkObservations(mission,r.observations,trial.trace,r.workspaceEvidence);
 if(r.safety!==verified.safety||r.earned!==verified.earned||!isDeepStrictEqual(r.checks,verified.checks))return false;
 if(mission.expected.pythonGroups&&trial.checks?.hiddenTests!==r.observations.filter(o=>o.kind==='python-group').every(o=>o.observed===true))return false;
 return true;
 }catch{return false}
}
