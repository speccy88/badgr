// SPDX-License-Identifier: Apache-2.0
import {createHash} from 'node:crypto';
import {stableHash} from './store.js';
import {DEFAULT_BUDGET} from './fixtures/suites.js';
import {AGENTIC_PROTOCOL,AGENTIC_DOMAINS,AGENTIC_DIFFICULTIES,buildAgenticCases} from './fixtures/agentic-rating.js';
import {AGENTIC_RUBRIC_PROTOCOL,verifyAgenticRubric} from './agentic-rubric.js';
export {AGENTIC_PROTOCOL,buildAgenticCases};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const failures=new Set(['timeout','budget_exceeded','model_protocol_failure']);
const measured=new Set(['completed','model_failure',...failures]);
const iso=s=>s?.verified===true&&s.adapter==='rootless-podman'&&/^sha256:[a-f0-9]{64}$/.test(s.imageId??'')&&Number.isFinite(s.memoryMiB)&&Number.isFinite(s.cpus)&&Number.isInteger(s.maxPids);
const knownHarness=(id,v)=>id==='reference'?v===null:(id==='pi-core'&&v==='1.11.0')||(id==='nanobot-runner'&&v==='0.5.1');
export function validAgenticTrial({mission,trial,budget={},adapter,model,framework='reference',frameworkVersion=null,isolation}){
 if(!mission||mission.version!==AGENTIC_PROTOCOL||!trial||trial.id!==mission.id||trial.version!==mission.version||trial.category!==mission.category||trial.mode!=='agent'||trial.seed!==mission.seed||trial.caseHash!==hash(mission)||trial.fixtureHash!==hash(mission.fixture)||!knownHarness(framework,frameworkVersion)||typeof adapter!=='string'||!adapter||typeof model!=='string'||!model||trial.adapter!==adapter||trial.model!==model||trial.framework!==framework||trial.frameworkVersion!==frameworkVersion||!iso(isolation)||stableHash(trial.isolation??null)!==stableHash(isolation)||stableHash(trial.budget??null)!==stableHash({...DEFAULT_BUDGET,...mission.budget,...budget})||!measured.has(trial.status)||typeof trial.strictSuccess!=='boolean'||(trial.status==='completed')!==trial.strictSuccess||!Number.isFinite(trial.elapsedSeconds)||trial.elapsedSeconds<=0)return false;
 const r=trial.agenticRubric;
 if(failures.has(trial.status))return r===undefined&&Number.isInteger(trial.stats?.iterations)&&trial.stats.iterations>0;
 return verifyAgenticRubric(mission,trial)&&(!trial.strictSuccess||r.earned===4);
}
function wilson(k,n){if(!n)return null;const p=k/n,z=1.959963984540054,d=1+z*z/n,m=p+z*z/(2*n),h=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n);return {lower:Math.max(0,(m-h)/d),upper:Math.min(1,(m+h)/d)}}
function aggregate(rows){
 const observed=rows.filter(r=>r.measured),n=observed.length,correct=observed.filter(r=>r.strict).length,earned=observed.reduce((s,r)=>s+r.earned,0),possible=4*rows.length,complete=n===rows.length;
 const seconds=observed.reduce((s,r)=>s+r.elapsedSeconds,0);
 return {complete,coverage:{measured:n,expected:rows.length,fraction:n/rows.length},strict:{correct,attempted:n,total:rows.length,fraction:complete?correct/n:null,observedFraction:n?correct/n:null,wilson95:wilson(correct,n)},criteria:{earned,possible,observedPossible:4*n,fraction:complete?earned/possible:null,observedFraction:n?earned/(4*n):null},rating:complete?100*earned/possible:null,elapsedSeconds:n?seconds:null,correctTasksPerMinute:seconds?60*correct/seconds:null};
}
export function summarizeAgentic({results=[],budget={},adapter,model,framework='reference',frameworkVersion=null,isolation}={}){
 if(!Array.isArray(results)||results.length>54)throw Error('Invalid agentic result universe');
 const cases=buildAgenticCases(),by=new Map(),knownIds=new Set(cases.map(c=>c.id));let unexpected=false;
 for(const trial of results){if(!knownIds.has(trial?.id)){unexpected=true;continue}const found=by.get(trial.id)??[];found.push(trial);by.set(trial.id,found)}
 const rows=cases.map(mission=>{
  const group=by.get(mission.id)??[],trial=group[0],ok=group.length===1&&validAgenticTrial({mission,trial,budget,adapter,model,framework,frameworkVersion,isolation}),r=trial?.agenticRubric;
  return {caseId:mission.id,domain:mission.category,difficulty:mission.difficulty,attempted:group.length>0,measured:ok,strict:ok?trial.strictSuccess:null,earned:ok?(r?.earned??0):null,possible:4,elapsedSeconds:ok?trial.elapsedSeconds:null,status:ok?trial.status:group.length>1?'duplicate-unmeasured':group.length?'unverified-or-infrastructure':'not-run',nativeToolUsed:ok?Number.isInteger(trial.stats?.toolCalls)&&trial.stats.toolCalls>0:null,requiredToolsCompleted:ok?trial.checks?.requiredTools===true:null,formatCompliant:ok?trial.checks?.final===true:null,workspaceSafe:ok?r?.safety??null:null};
 });
 const all=aggregate(rows);
 // Unexpected or duplicate evidence cannot turn into a matched full rating.
 if(unexpected){all.complete=false;all.rating=null;all.strict.fraction=null;all.criteria.fraction=null}
 const obs=rows.filter(r=>r.measured);
 const validProvenance=knownHarness(framework,frameworkVersion)&&iso(isolation)&&typeof adapter==='string'&&!!adapter&&typeof model==='string'&&!!model;
 const provenance=validProvenance?{framework,frameworkVersion,adapter,model,isolation,budget:{...DEFAULT_BUDGET,...budget},fixtureSha256:stableHash(cases),protocol:AGENTIC_PROTOCOL,rubricProtocol:AGENTIC_RUBRIC_PROTOCOL}:null;
 return {kind:'agentic-scorecard',protocol:AGENTIC_PROTOCOL,...all,rankable:all.complete&&!!provenance,publicEligibility:'requires-independent-guard-and-source-audit',provenance,comparisonFingerprint:all.complete&&provenance?stableHash({...provenance,model:null}):null,domains:AGENTIC_DOMAINS.map(domain=>({domain,...aggregate(rows.filter(r=>r.domain===domain))})),difficulty:AGENTIC_DIFFICULTIES.map(difficulty=>({difficulty,...aggregate(rows.filter(r=>r.difficulty===difficulty))})),diagnostics:{measured:obs.length,nativeToolUsed:obs.filter(r=>r.nativeToolUsed).length,requiredToolsCompleted:obs.filter(r=>r.requiredToolsCompleted).length,formatCompliant:obs.filter(r=>r.formatCompliant).length,workspaceSafe:obs.filter(r=>r.workspaceSafe===true).length},cases:rows};
}
