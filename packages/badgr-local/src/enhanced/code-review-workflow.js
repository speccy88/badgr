// SPDX-License-Identifier: Apache-2.0
// Authored repair selection only; no model-generated source is executed.
import http from 'node:http';
import https from 'node:https';
import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
import {attachedProbeEndpoint} from './attached-engine-probe.js';
import {AUDITOR_CASES} from './fixtures/code-auditor.js';
import {auditorRequest,parseAuditorFindings,gradeAuditorResponse,auditFixtureIntegrity,AUDITOR_DIGEST} from './code-auditor.js';
import {stableHash} from './store.js';
const PROTOCOL='modelscout.paired-authored-repair.v1';
const IDS=['audit-01','audit-02','audit-03','audit-04','audit-05','audit-06','audit-13'];
const CASES=IDS.map(id=>AUDITOR_CASES.find(c=>c.id===id));
const BUDGET=Object.freeze({maxTokens:256,temperature:0,topP:1,requestMs:30000,runMs:480000});
const ARMS=['self-review','independent-alias-review'];
const STAGES=['initial','review','correction'];
const instruction={
 initial:'Return your own findings using the specified schema.',
 review:'Independently review the original program and the preceding normalized findings. Return your complete findings, not commentary.',
 correction:'Reconsider the original program and both preceding normalized findings. Return your final complete findings.'
};
const SHA=stableHash({protocol:PROTOCOL,auditor:AUDITOR_DIGEST,ids:IDS,budget:BUDGET,arms:ARMS,stages:STAGES,instruction,seedBase:6031,order:'alternating',scope:'local-attached-alias-only'});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const terminal=new Set(['stop','length','tool_calls','content_filter']);
function endpoint(value){
 if(!object(value)||Object.keys(value).some(k=>!['model','baseUrl'].includes(k))||typeof value.model!=='string'||!value.model.trim()||value.model.length>180||/[\x00-\x20\x7f]/.test(value.model))throw Error('Exact alias and local endpoint required');
 const e=attachedProbeEndpoint(value.baseUrl),u=new URL(value.baseUrl);
 if(!['/v1','/v1/'].includes(u.pathname)||value.baseUrl!==u.origin+u.pathname)throw Error('Canonical loopback /v1 required');
 return {alias:value.model,address:e,aliasSha256:stableHash(value.model),endpointSha256:stableHash(value.baseUrl)};
}
function plan(config){
 if(!object(config)||Object.keys(config).length!==2||!Object.hasOwn(config,'generator')||!Object.hasOwn(config,'auditor'))throw Error('Require generator and auditor local endpoints only');
 const generator=endpoint(config.generator),auditor=endpoint(config.auditor);
 if(generator.alias===auditor.alias)throw Error('Distinct aliases required; not proof of distinct weights');
 return {generator,auditor};
}
const identity=e=>({aliasSha256:e.aliasSha256,endpointSha256:e.endpointSha256});
export function codeReviewWorkflowPreview(config){
 const p=plan(config);
 return {protocol:PROTOCOL,protocolSha256:SHA,caseIds:IDS.slice(),budget:BUDGET,maxRequests:42,arms:ARMS.slice(),stages:STAGES.slice(),generator:identity(p.generator),auditor:identity(p.auditor),measurementScope:'attached local aliases; unknown artifact, hardware, and guard',launch:false,rankEligible:false};
}
function usage(u){
 if(!object(u)||!count(u.prompt_tokens)||!count(u.completion_tokens)||!count(u.prompt_tokens+u.completion_tokens)||u.total_tokens!==undefined&&u.total_tokens!==u.prompt_tokens+u.completion_tokens)return {promptTokens:null,generatedTokens:null,reasoningTokens:null};
 const r=u.completion_tokens_details?.reasoning_tokens;
 return {promptTokens:u.prompt_tokens,generatedTokens:u.completion_tokens,reasoningTokens:count(r)&&r<=u.completion_tokens?r:null};
}
function complete(e,messages,seed,signal){
 const payload=JSON.stringify({model:e.alias,messages,stream:false,temperature:BUDGET.temperature,top_p:BUDGET.topP,max_tokens:BUDGET.maxTokens,seed});
 return new Promise((resolve,reject)=>{
  const a=e.address,t=a.protocol==='https:'?https:http;
  let req,done=false,size=0;const parts=[];
  function fail(){if(done)return;done=true;parts.length=0;req?.destroy();reject(Error('local-response-unverified'));}
  try{
   signal.throwIfAborted();
   req=t.request({protocol:a.protocol,hostname:a.hostname,port:a.port,path:'/v1/chat/completions',method:'POST',agent:false,maxHeaderSize:16384,servername:a.servername,rejectUnauthorized:true,signal,headers:{host:a.host,'content-type':'application/json','accept':'application/json','accept-encoding':'identity','content-length':Buffer.byteLength(payload),connection:'close'}},res=>{
    res.on('error',fail);res.on('aborted',fail);
    if(done){res.destroy();return;}
    const n=res.headers['content-length'],ct=res.headers['content-type'];
    if(res.statusCode!==200||typeof ct!=='string'||!/^application\/json(?:\s*;[^\r\n]*)?$/i.test(ct)||res.headers['content-encoding']!==undefined&&res.headers['content-encoding']!=='identity'||n!==undefined&&(!/^\d+$/.test(n)||Number(n)>1048576))return fail();
    res.on('data',b=>{if(done)return;size+=b.length;if(size>1048576)return fail();parts.push(b);});
    res.on('end',()=>{
     if(done)return;
     try{
      if(!res.complete||signal.aborted)throw Error();
      const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
      const ch=data?.choices, m=ch?.[0]?.message;
      if(data?.model!==e.alias||!Array.isArray(ch)||ch.length!==1||!terminal.has(ch[0].finish_reason)||!object(m)||!(typeof m.content==='string'||m.content===null||m.content===undefined&&Array.isArray(m.tool_calls)&&m.tool_calls.length>0)||!(m.tool_calls===undefined||m.tool_calls===null||Array.isArray(m.tool_calls)))throw Error();
      done=true;parts.length=0;resolve({content:m.content,finish:ch[0].finish_reason,toolCalls:m.tool_calls?.length??0,usage:usage(data.usage)});
     }catch{fail();}
    });
   });
   req.on('error',fail);req.end(payload);
  }catch{fail();}
 });
}
function stats(rows){
 const aggregate=k=>{const ns=rows.map(r=>r.usage?.[k]).filter(count),sum=ns.reduce((a,b)=>a+b,0);return {observed:ns.length,attempted:rows.length,observedSubtotal:ns.length&&count(sum)?sum:null,total:rows.length&&ns.length===rows.length&&count(sum)?sum:null};};
 return {attempted:rows.length,measured:rows.filter(r=>r.status==='measured').length,elapsedSeconds:rows.reduce((n,r)=>n+r.elapsedSeconds,0),nativeUsage:Object.fromEntries(['promptTokens','generatedTokens','reasoningTokens'].map(k=>[k,aggregate(k)]))};
}
function timing(wallSeconds,requestAndGradingSeconds){
 return {wallSeconds,requestAndGradingSeconds:wallSeconds===null?null:requestAndGradingSeconds,orchestrationSeconds:wallSeconds===null?null:Math.max(0,wallSeconds-requestAndGradingSeconds),energyJoules:null};
}
function armEfficiency(cost,wallSeconds,successes,pairedComplete){
 const measured=pairedComplete===true&&Number.isFinite(wallSeconds)&&wallSeconds>0;
 const perSuccess=total=>measured&&successes>0&&count(total)?total/successes:null;
 const native=cost.nativeUsage,prompt=native.promptTokens.total,generated=native.generatedTokens.total;
 const processed=count(prompt)&&count(generated)&&count(prompt+generated)?prompt+generated:null;
 return {schema:'paired-workflow-efficiency-v1',scope:'attached-alias-observation-only',rankEligible:false,completePairedEvidence:measured,
  timing:timing(wallSeconds,cost.elapsedSeconds),successfulCasesPerHour:measured?successes*3600/wallSeconds:null,
  perSuccessfulCase:{wallSeconds:measured&&successes>0?wallSeconds/successes:null,promptTokens:perSuccess(prompt),generatedTokens:perSuccess(generated),processedTokens:perSuccess(processed),reasoningTokens:perSuccess(native.reasoningTokens.total),energyJoules:null}};
}
function prior(r){return r?.findings===null||r?.findings===undefined?{status:'no-valid-findings'}:{findings:r.findings};}
export async function runCodeReviewWorkflow({config,signal,append}={}){
 if(typeof append!=='function')throw Error('Durable private ledger required');
 const p=plan(config),preview=codeReviewWorkflowPreview(config),runId=randomUUID();
 await auditFixtureIntegrity();
 const runStart=performance.now(),deadline=AbortSignal.any([AbortSignal.timeout(BUDGET.runMs),...(signal?[signal]:[])]);
 let chain=null,seq=0;
 async function record(kind,payload){
  const body={kind:'code-review-workflow-'+kind+'-v1',runId,protocolSha256:SHA,sequence:++seq,previous:chain,...payload};
  const digest=stableHash(body);await append({...body,digest});chain=digest;return digest;
 }
 await record('reservation',{preview,status:'reserved-not-observed'});
 const arms=[],all=[];
 for(const [i,c] of CASES.entries()){
  for(const arm of (i%2?[...ARMS].reverse():ARMS)){
   if(deadline.aborted)break;
   const armStart=performance.now(),rows=[],links=[];let last=null;
   for(const [j,stage] of STAGES.entries()){
    if(deadline.aborted)break;
    const e=stage==='review'&&arm===ARMS[1]?p.auditor:p.generator;
    const seed=6031+i*3+j,messages=auditorRequest(c.id).messages.map(x=>({...x}));
    messages[1].content+='\n'+instruction[stage]+(j?'\nPrior normalized responses: '+JSON.stringify(rows.map(prior)):'');
    const intent=await record('stage-intent',{arm,caseId:c.id,stage,seed,identity:identity(e),requestSha256:stableHash(messages),status:'reserved-not-observed'});
    const start=performance.now(),stop=AbortSignal.any([deadline,AbortSignal.timeout(BUDGET.requestMs)]);
    let row={arm,caseId:c.id,stage,status:'cancelled',attempted:false,findings:null,grade:null,usage:null};
    if(!stop.aborted){
     row.attempted=true;
     try{
      const reply=await complete(e,messages,seed,stop);
      stop.throwIfAborted();
      row.usage=reply.usage;
      row.grade=await gradeAuditorResponse(c.id,reply.content,{finishReason:reply.finish,returnedToolCalls:reply.toolCalls});
      row.findings=reply.finish==='stop'&&reply.toolCalls===0?parseAuditorFindings(reply.content,c.lines.length):null;
      row.status='measured';
     }catch{row.status=deadline.aborted?'cancelled':stop.aborted?'request-timeout':'infrastructure-failure';}
    }
    row.elapsedSeconds=(performance.now()-start)/1000;
    last=await record('stage',{intent,...row});
    links.push(last);rows.push(row);if(row.attempted)all.push(row);
    if(row.status!=='measured')break;
   }
   const completeArm=rows.length===STAGES.length&&rows.every(x=>x.status==='measured');
   const detail={arm,caseId:c.id,stageDigests:links,complete:completeArm,strictSuccess:completeArm?rows.at(-1).grade.strictSuccess:null,initialStrictSuccess:rows[0]?.grade?.strictSuccess??null,cost:stats(rows.filter(r=>r.attempted))};
   const armDigest=await record('arm',detail);arms.push({...detail,armDigest,wallSeconds:(performance.now()-armStart)/1000});
  }
 }
 const completeRun=arms.length===14&&arms.every(x=>x.complete);
 const armStats=Object.fromEntries(ARMS.map(arm=>{const xs=arms.filter(x=>x.arm===arm),successes=xs.filter(x=>x.strictSuccess===true).length,cost=stats(all.filter(x=>x.arm===arm));return [arm,{completed:xs.filter(x=>x.complete).length,expected:7,strictSuccesses:successes,strictRate:completeRun?successes/7:null,initialMeasured:xs.filter(x=>x.initialStrictSuccess!==null).length,initialSuccesses:xs.filter(x=>x.initialStrictSuccess===true).length,cost,initialCost:stats(all.filter(x=>x.arm===arm&&x.stage==='initial')),efficiency:armEfficiency(cost,xs.length?xs.reduce((n,x)=>n+x.wallSeconds,0):null,successes,completeRun)}];}));
 const comparison=completeRun?{independentMinusSelf:armStats[ARMS[1]].strictRate-armStats[ARMS[0]].strictRate,independentOnly:CASES.filter(c=>arms.find(x=>x.caseId===c.id&&x.arm===ARMS[1]).strictSuccess&&!arms.find(x=>x.caseId===c.id&&x.arm===ARMS[0]).strictSuccess).length,selfOnly:CASES.filter(c=>arms.find(x=>x.caseId===c.id&&x.arm===ARMS[0]).strictSuccess&&!arms.find(x=>x.caseId===c.id&&x.arm===ARMS[1]).strictSuccess).length}:null;
 // Retain the measured timing of each actually appended arm receipt. No
 // synthetic rows for cases that were never entered, and no changes to the
 // stage/arm ledger: the final run receipt binds these observations by digest.
 const armTimingObservations=arms.map(a=>{const {wallSeconds,requestAndGradingSeconds,orchestrationSeconds}=timing(a.wallSeconds,a.cost.elapsedSeconds);return {caseId:a.caseId,arm:a.arm,armDigest:a.armDigest,complete:a.complete,wallSeconds,requestAndGradingSeconds,orchestrationSeconds};});
 const cost=stats(all),elapsedSeconds=(performance.now()-runStart)/1000;
 const result={preview,complete:completeRun,comparison,armStats,cost,elapsedSeconds,workflowTiming:timing(elapsedSeconds,cost.elapsedSeconds),timingBoundary:'monotonic after fixture check through last durable arm receipt; excludes terminal run receipt append',armDigests:arms.map(x=>x.armDigest),armTimingObservations,rankEligible:false};
 await record('run',result);return result;
}
