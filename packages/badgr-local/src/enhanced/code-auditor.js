// SPDX-License-Identifier: Apache-2.0
// Synthetic review only, attached local inference; never run model-generated code.
import vm from 'node:vm';
import {performance} from 'node:perf_hooks';
import {stableHash} from './store.js';
import {distribution,wilson} from './statistics.js';
import {AUDITOR_CASES,AUDITOR_CATEGORIES} from './fixtures/code-auditor.js';
export const AUDITOR_PROTOCOL='badgr.code-auditor.v1';
const BUDGET=Object.freeze({temperature:0,topP:1,maxTokens:256,requestTimeoutMs:30000});
const SYSTEM='Review the original synthetic JavaScript against its stated contract. Report actual defects only. No tools, network, external sources, or previous questions. Do not execute any code.';
const FORMAT='Return only {"findings":[[lineNumber,"category","repairId"]]} with zero or more findings. Use one-based source lines; category must be one of logic, units, api, exceptions, edge, performance, concurrency. repairId must be A, B, or C, the authored replacement for that reported line. A correct program has {"findings":[]}. No extra keys or prose.';
const SEED=6031;
export const AUDITOR_DIGEST=stableHash({protocol:AUDITOR_PROTOCOL,budget:BUDGET,seed:SEED,system:SYSTEM,format:FORMAT,cases:AUDITOR_CASES,scoring:'exact-line-category-authored-repair-test-v1'});
const getCase=id=>{const c=AUDITOR_CASES.find(x=>x.id===id);if(!c)throw Error('Unknown Code Auditor case');return c;};
export function auditorRequest(id){
 const c=getCase(id);
 return {messages:[{role:'system',content:SYSTEM},{role:'user',content:'Contract: '+c.contract+'\nSource:\n'+c.lines.map((s,i)=>(i+1)+': '+s).join('\n')+'\nAuthored replacements (replace the reported line):\n'+Object.entries(c.repairs).map(([k,v])=>k+': '+v).join('\n')+'\n'+FORMAT}],tools:[],seed:SEED,budget:BUDGET};
}
// Restricted JSON grammar avoids duplicate keys, ambiguous findings, extra keys, and string/code injection.
export function parseAuditorFindings(raw,lineCount){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>8192)return null;
 const token='\\[\\s*[1-9][0-9]{0,2}\\s*,\\s*"(?:'+AUDITOR_CATEGORIES.join('|')+')"\\s*,\\s*"[ABC]"\\s*\\]';
 if(!new RegExp('^\\s*\\{\\s*"findings"\\s*:\\s*\\[\\s*(?:'+token+'(?:\\s*,\\s*'+token+')*)?\\s*\\]\\s*\\}\\s*$').test(raw))return null;
 let rows;try{rows=JSON.parse(raw).findings;}catch{return null;}
 if(rows.length>lineCount||rows.some(([line])=>line>lineCount)||new Set(rows.map(([line,cat])=>line+':'+cat)).size!==rows.length)return null;
 return rows;
}
async function trustedCheck(c,replacement=null){
 // c is always looked up in immutable internal fixture roster. Replacement is an authored
 // option retrieved from that fixture, never source text supplied by the model.
 const lines=[...c.lines];if(replacement!==null)lines[c.lineNumber-1]=c.repairs[replacement];
 const program=new vm.Script(lines.join('\n')+'\nsolve');
 const fn=program.runInNewContext(Object.create(null),{timeout:100,contextCodeGeneration:{strings:false,wasm:false}});
 let passed=0;
 for(const check of c.checks){
  const args=structuredClone(check.args);let value,error=null;
  try{value=await fn(...args);}catch(e){error=e?.name??'Error';}
  if(check.error?error===check.error:error===null&&JSON.stringify(value)===JSON.stringify(check.result)&&JSON.stringify(args)===JSON.stringify(check.args))passed++;
 }
 return {passed,total:c.checks.length};
}
export async function auditFixtureIntegrity(){
 return Promise.all(AUDITOR_CASES.map(async c=>{
  const original=await trustedCheck(c);
  const repairs=Object.fromEntries(await Promise.all(Object.keys(c.repairs).map(async k=>[k,await trustedCheck(c,k)])));
  const valid=Object.keys(repairs).filter(k=>repairs[k].passed===repairs[k].total);
  if((original.passed===original.total)===c.defective||valid.length!==1||c.repairs[valid[0]]!==c.correctLine)throw Error('Invalid Code Auditor fixture: '+c.id);
  return {id:c.id,category:c.category,defective:c.defective,original,repairs};
 }));
}
export async function gradeAuditorResponse(id,text,{finishReason='stop',returnedToolCalls=0}={}){
 const c=getCase(id);
 const findings=finishReason==='stop'&&returnedToolCalls===0?parseAuditorFindings(text,c.lines.length):null;
 if(findings===null)return {formatValid:false,strictSuccess:false,detection:null,authoredRepair:null};
 const matching=findings.filter(([line,category])=>c.defective&&line===c.lineNumber&&category===c.category);
 const tp=matching.length,fp=findings.length-tp,fn=Number(c.defective)-tp;
 const repair=tp?await trustedCheck(c,matching[0][2]):null;
 const repairPass=repair===null?null:repair.passed===repair.total;
 return {formatValid:true,strictSuccess:fp===0&&fn===0&&(!c.defective||repairPass===true),
  detection:{tp,fp,fn,cleanControl:!c.defective,correctControl:!c.defective&&fp===0},
  authoredRepair:repair?{...repair,passedAll:repairPass}:null};
}
const count=x=>Number.isSafeInteger(x)&&x>=0;
function nativeUsage(u){
 if(!u||!count(u.prompt_tokens)||!count(u.completion_tokens)||u.total_tokens!==undefined&&u.total_tokens!==u.prompt_tokens+u.completion_tokens)return {promptTokens:null,generatedTokens:null,reasoningTokens:null};
 const r=u.completion_tokens_details?.reasoning_tokens;
 if(!count(u.prompt_tokens+u.completion_tokens))return {promptTokens:null,generatedTokens:null,reasoningTokens:null};
 return {promptTokens:u.prompt_tokens,generatedTokens:u.completion_tokens,reasoningTokens:count(r)&&r<=u.completion_tokens?r:null};
}
function measuredMetrics(rows){
 const parsed=rows.filter(r=>r.grade?.detection!==null&&r.grade?.detection!==undefined),s=parsed.reduce((a,r)=>{for(const k of ['tp','fp','fn'])a[k]+=r.grade.detection[k];return a;},{tp:0,fp:0,fn:0});
 const ratio=(n,d)=>d>0?n/d:null;
 const repairs=parsed.filter(r=>r.grade.authoredRepair!==null);
 const successes=rows.filter(r=>r.grade?.strictSuccess===true).length;
 return {measured:rows.length,strictSuccesses:successes,strictSuccessRate:ratio(successes,rows.length),wilson95:wilson(successes,rows.length),
  parsed:parsed.length,formatCompliance:ratio(parsed.length,rows.length),
  detectionParsedOnly:{...s,precision:ratio(s.tp,s.tp+s.fp),recall:ratio(s.tp,s.tp+s.fn),f1:ratio(2*s.tp,2*s.tp+s.fp+s.fn),
   correctControls:parsed.filter(r=>r.grade.detection.correctControl).length,parsedControls:parsed.filter(r=>r.grade.detection.cleanControl).length},
  authoredRepairSelection:{eligibleDefectiveParsed:parsed.filter(r=>!r.grade.detection.cleanControl).length,attempted:repairs.length,passed:repairs.filter(r=>r.grade.authoredRepair.passedAll).length,passRate:ratio(repairs.filter(r=>r.grade.authoredRepair.passedAll).length,repairs.length)},
  latencySeconds:distribution(rows.map(r=>r.elapsedSeconds).filter(x=>Number.isFinite(x)&&x>0)),
  nativeUsage:Object.fromEntries(['promptTokens','generatedTokens','reasoningTokens'].map(k=>{const xs=rows.map(r=>r.usage?.[k]),observed=xs.filter(count);const total=observed.reduce((a,b)=>a+b,0);return [k,{observed:observed.length,total:rows.length&&observed.length===rows.length&&count(total)?total:null}];}))};
}
export async function runCodeAuditor({adapter,signal,onResult}={}){
 if(!adapter?.complete)throw Error('Code Auditor adapter required');
 // No arbitrary caller-provided fixtures, trust markers, budget overrides or partial ranking.
 await auditFixtureIntegrity();
 const rows=[];
 for(const c of AUDITOR_CASES){
  if(signal?.aborted)break;
  const start=performance.now(),deadline=AbortSignal.any([AbortSignal.timeout(BUDGET.requestTimeoutMs),...(signal?[signal]:[])]);
  let row,answer=null;
  try{
   answer=await adapter.complete({...auditorRequest(c.id),signal:deadline});
   if(deadline.aborted)throw Error('request-aborted');
   const msg=answer?.message;
   if(!msg||typeof msg!=='object'||Array.isArray(msg)||!(msg.content===null||typeof msg.content==='string'||msg.content===undefined&&Array.isArray(msg.tool_calls)&&msg.tool_calls.length>0)||!(msg.tool_calls===undefined||msg.tool_calls===null||Array.isArray(msg.tool_calls)))throw Error('response-protocol-unavailable');
   const grade=await gradeAuditorResponse(c.id,msg.content,{finishReason:answer.finishReason??null,returnedToolCalls:msg.tool_calls?.length??0});
   row={status:'measured',grade,usage:nativeUsage(answer.usage)};
  }catch(e){
   row={status:signal?.aborted?'cancelled':deadline.aborted?'request_timeout':'infrastructure_failure',grade:null,usage:null};
  }
  const record={id:c.id,category:c.category,caseSha256:stableHash(c),...row,elapsedSeconds:(performance.now()-start)/1000};
  rows.push(record);await onResult?.(record);
 }
 const measured=rows.filter(r=>r.status==='measured'),summary=measuredMetrics(measured),complete=measured.length===AUDITOR_CASES.length;
 return {protocol:AUDITOR_PROTOCOL,protocolSha256:AUDITOR_DIGEST,adapter:adapter.kind??null,model:adapter.model??null,
  coverage:{requested:AUDITOR_CASES.length,attempted:rows.length,measured:measured.length,unmeasured:rows.length-measured.length,complete},
  auditRating:complete?100*summary.strictSuccessRate:null,fullDetection:complete&&summary.parsed===measured.length?summary.detectionParsedOnly:null,
  summary,byCategory:Object.fromEntries(AUDITOR_CATEGORIES.map(category=>[category,measuredMetrics(measured.filter(r=>r.category===category))])),
  rankEligible:false,measurementScope:'attached-endpoint; no managed guard or physical residency claim',results:rows};
}
