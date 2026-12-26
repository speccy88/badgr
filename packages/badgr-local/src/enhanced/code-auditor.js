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
const MAX_RESPONSE_BYTES=1024*1024;
/** Attached local transport only. Exact response alias is required but is not
 * independent proof of loaded weights, executable or physical residency. */
export function createCodeAuditorAdapter({baseUrl,model,apiKey}={}){
 if(typeof model!=='string'||!model.trim()||model.length>180||/[\r\n]/.test(model))throw Error('Exact model alias required');
 if(typeof baseUrl!=='string'||baseUrl.length>256)throw Error('Exact loopback /v1 URL required');
 const url=new URL(baseUrl);
 if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','[::1]','localhost'].includes(url.hostname)||
 url.username||url.password||url.search||url.hash||!['/v1','/v1/'].includes(url.pathname)||baseUrl!==url.origin+url.pathname)throw Error('Canonical loopback /v1 URL required');
 if(apiKey!==undefined&&(typeof apiKey!=='string'||apiKey.length>8192||/[\r\n]/.test(apiKey)))throw Error('Invalid local authorization header');
 const target=url.origin+'/v1/chat/completions';
 return {kind:'code-auditor-loopback-v1',model,async complete({messages,tools,seed,budget,signal}){
  if(!Array.isArray(tools)||tools.length!==0||seed!==SEED||stableHash(budget)!==stableHash(BUDGET)||!AUDITOR_CASES.some(c=>stableHash(auditorRequest(c.id).messages)===stableHash(messages)))throw Error('Code Auditor protocol request differs');
  const r=await fetch(target,{method:'POST',redirect:'error',signal,headers:{'content-type':'application/json',...(apiKey?{authorization:'Bearer '+apiKey}:{})},
   body:JSON.stringify({model,messages,stream:false,temperature:budget.temperature,top_p:budget.topP,max_tokens:budget.maxTokens,seed})});
  const reader=r.body?.getReader();
  if(!reader)throw Error('Response body unavailable');
  try{
   if(!r.ok)throw Error('Local inference HTTP failure');
   const length=r.headers.get('content-length');
   if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_RESPONSE_BYTES))throw Error('Local response byte limit exceeded');
   const chunks=[];let bytes=0;
   while(true){signal?.throwIfAborted();const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>MAX_RESPONSE_BYTES)throw Error('Local response byte limit exceeded');chunks.push(part.value);}
   const raw=Buffer.concat(chunks.map(x=>Buffer.from(x)),bytes),data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
   if(!data||data.model!==model||!Array.isArray(data.choices)||data.choices.length!==1||!data.choices[0]?.message||
   !['stop','length','tool_calls','content_filter'].includes(data.choices[0].finish_reason))throw Error('Local response model/terminal identity unverified');
   return {message:data.choices[0].message,responseModel:data.model,finishReason:data.choices[0].finish_reason,usage:data.usage};
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }};
}
export const AUDITOR_DIGEST=stableHash({protocol:AUDITOR_PROTOCOL,budget:BUDGET,seed:SEED,system:SYSTEM,format:FORMAT,cases:AUDITOR_CASES,transport:'canonical-loopback-max-1MiB-exact-response-alias-v1',scoring:'exact-line-category-authored-repair-test-v1'});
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
// Coverage includes the entire immutable requested roster, not only returned rows.
// Nonresponding and unattempted cases remain unavailable; malformed observed
// model responses are measured strict failures, not inferred finding counts.
function auditCoverage(cases,rows){
 const requested=cases.length,attempted=rows.length,measured=rows.filter(r=>r.status==='measured').length;
 const unattempted=requested-attempted,attemptedUnmeasured=attempted-measured;
 return {requested,attempted,measured,unmeasured:requested-measured,attemptedUnmeasured,unattempted,
  infrastructureFailures:rows.filter(r=>r.status==='infrastructure_failure').length,
  requestTimeouts:rows.filter(r=>r.status==='request_timeout').length,
  cancelled:rows.filter(r=>r.status==='cancelled').length,complete:measured===requested};
}
function cleanControlOutcomes(cases,rows){
 const controls=cases.filter(c=>!c.defective),ids=new Set(controls.map(c=>c.id));
 const trials=rows.filter(r=>ids.has(r.id)),coverage=auditCoverage(controls,trials),measured=trials.filter(r=>r.status==='measured');
 const correct=measured.filter(r=>r.grade?.detection?.correctControl===true).length;
 const falsePositive=measured.filter(r=>r.grade?.detection?.cleanControl===true&&r.grade.detection.fp>0).length;
 const invalidFormat=measured.filter(r=>r.grade?.formatValid===false).length;
 return {coverage,correct,falsePositive,invalidFormat,
  measuredCorrectRate:coverage.measured?correct/coverage.measured:null,
  completeCorrectRate:coverage.complete&&coverage.requested?correct/coverage.requested:null};
}
export async function runCodeAuditor({adapter,signal,onResult}={}){
 if(!adapter?.complete||typeof adapter.model!=='string'||!adapter.model.trim()||adapter.model.length>180)throw Error('Code Auditor adapter and exact model alias required');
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
   if(answer?.responseModel!==adapter.model)throw Error('Response alias unavailable or mismatched');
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
  coverage:auditCoverage(AUDITOR_CASES,rows),cleanControlOutcomes:cleanControlOutcomes(AUDITOR_CASES,rows),
  auditRating:complete?100*summary.strictSuccessRate:null,fullDetection:complete&&summary.parsed===measured.length?summary.detectionParsedOnly:null,
  summary,byCategory:Object.fromEntries(AUDITOR_CATEGORIES.map(category=>{const cases=AUDITOR_CASES.filter(c=>c.category===category),attempts=rows.filter(r=>r.category===category);return [category,{...measuredMetrics(attempts.filter(r=>r.status==='measured')),coverage:auditCoverage(cases,attempts),cleanControlOutcomes:cleanControlOutcomes(cases,attempts)}];})),
  rankEligible:false,measurementScope:'attached-endpoint; no managed guard or physical residency claim',results:rows};
}
