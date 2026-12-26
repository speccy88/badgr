// SPDX-License-Identifier: Apache-2.0
// Closed-book direct text protocol. This module scores evidence; it does not launch
// models, grant tools, prove isolation or publish observations.
import {createHash} from 'node:crypto';
import {GENERAL_CASES,GENERAL_DOMAINS,GENERAL_DIFFICULTIES} from './fixtures/general-intelligence.js';
export {GENERAL_CASES,GENERAL_DOMAINS,GENERAL_DIFFICULTIES};
const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
export const GENERAL_PROTOCOL='badgr.general-intelligence.closed-book.v1';
export const GENERAL_CONFIG=Object.freeze({contextTokens:4096,maxTokens:256,seed:47381,temperature:0,topP:1,topK:40,minP:0,repeatPenalty:1,thinking:false,reasoningBudget:0,cachePrompt:false,parallel:1,tools:0,externalNetwork:false,independentTurns:true});
export const GENERAL_SYSTEM='Answer independently from your learned knowledge or the information in this question. No external resources, tools, files, browsing, calculations executed by a tool, or previous questions. Return only the requested JSON object. Use correct JSON types; do not include markdown, explanation, additional keys or reasoning.';
const FORMAT='Return a single JSON object containing exactly these keys and types: ';
const caseHash=c=>digest({protocol:GENERAL_PROTOCOL,case:c});
export function generalCaseHash(id){const c=GENERAL_CASES.find(x=>x.id===id);req(c,'Unknown closed-book case');return caseHash(c)}
export const GENERAL_PROTOCOL_DIGEST=digest({protocol:GENERAL_PROTOCOL,config:GENERAL_CONFIG,system:GENERAL_SYSTEM,format:FORMAT,cases:GENERAL_CASES,scoring:'unique-structured-semantic-v3-unexecuted-tool-response-zero'});
export function buildGeneralRequest(id,modelAlias){
 const c=GENERAL_CASES.find(x=>x.id===id);req(c,'Unknown closed-book case');req(typeof modelAlias==='string'&&modelAlias.length>0&&modelAlias.length<=180&&!/[\r\n]/.test(modelAlias),'Exact response alias required');
 return {model:modelAlias,messages:[{role:'system',content:GENERAL_SYSTEM},{role:'user',content:c.prompt+'\n'+FORMAT+c.criteria.map(r=>r.key+' ('+r.type+')').join(', ')+'.'}],seed:GENERAL_CONFIG.seed,max_tokens:GENERAL_CONFIG.maxTokens,temperature:0,top_p:1,top_k:40,min_p:0,repeat_penalty:1,chat_template_kwargs:{enable_thinking:false},cache_prompt:false,stream:true,stream_options:{include_usage:true}};
}
export function assertGeneralRequest(id,request){req(request&&digest(request)===digest(buildGeneralRequest(id,request.model)),'Closed-book request differs from exact protocol');return true}
export function generalRequestDigest(id,request){assertGeneralRequest(id,request);return digest({protocol:GENERAL_PROTOCOL_DIGEST,caseHash:generalCaseHash(id),request})}
export function generalPlan(modelAlias){
 return GENERAL_CASES.map(c=>{const request=buildGeneralRequest(c.id,modelAlias);return {id:c.id,domain:c.domain,difficulty:c.difficulty,caseHash:caseHash(c),requestDigest:generalRequestDigest(c.id,request),request}});
}
// Deliberately only scalar JSON objects. JSON.parse alone silently accepts
// duplicate keys; a small lexical scanner rejects duplicates and trailing data.
function scalarObject(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>65536)return null;
 const quoted=/"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
 const scalar=/(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/y;
 let p=0;const space=()=>{while(p<raw.length&&/^[ \t\r\n]$/.test(raw[p]))p++;};
 const token=rx=>{rx.lastIndex=p;const m=rx.exec(raw);if(!m)return null;p=rx.lastIndex;return m[0];};
 const obj=Object.create(null);
 space();if(raw[p++]!=='{')return null;
 space();if(raw[p]==='}'){p++;space();return p===raw.length?obj:null;}
 while(p<raw.length){
  space();const keyToken=token(quoted);if(keyToken===null)return null;
  const key=JSON.parse(keyToken);if(Object.hasOwn(obj,key))return null;
  space();if(raw[p++]!==':')return null;
  space();const valueToken=raw[p]==='"'?token(quoted):token(scalar);if(valueToken===null)return null;
  const value=JSON.parse(valueToken);if(typeof value==='number'&&!Number.isFinite(value))return null;
  obj[key]=value;space();const end=raw[p++];
  if(end==='}'){space();return p===raw.length?obj:null;}
  if(end!==',')return null;
 }
 return null;
}
const folded=v=>v.normalize('NFC').trim().toLocaleLowerCase('en-US');
function criterionMatches(rule,value){
 if(typeof value!==rule.type)return false;
 if(rule.type!=='string'||rule.match==='exact')return Object.is(value,rule.value);
 return [rule.value,...rule.aliases].some(v=>folded(value)===folded(v));
}
// Semantic criteria may use one uniquely delimited structured answer, but
// never search for individual matching values or choose among alternatives.
function semanticObject(raw,c,strict){
 if(strict)return {obj:strict,kind:'exact-json'};
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>65536)return null;
 // A plain canonical labeled answer is unambiguous, unlike unlabeled
 // positional guesses. Exactly one line per expected key, no prose.
 const lines=raw.trim().split(/\r?\n/);
 if(lines.length===c.criteria.length){
  const obj=Object.create(null);let ok=true;
  for(const line of lines){
   const m=/^\s*([a-z_]+)\s*[:=]\s*(.+?)\s*$/.exec(line);
   const rule=m&&c.criteria.find(r=>r.key===m[1]);
   if(!rule||Object.hasOwn(obj,m[1])){ok=false;break;}
   let value;
   try{value=JSON.parse(m[2]);}catch{if(rule.type!=='string'||/["{}\[\]]/.test(m[2])){ok=false;break;}value=m[2];}
   if(value!==null&&typeof value==='object'||typeof value==='number'&&!Number.isFinite(value)){ok=false;break;}
   obj[m[1]]=value;
  }
  if(ok&&c.criteria.every(r=>Object.hasOwn(obj,r.key)))return {obj,kind:'labeled-lines'};
 }
 const first=raw.indexOf('{');
 if(first<0||raw.slice(0,first).includes('}'))return null;
 // Locate exactly one balanced object, honoring quoted JSON strings.
 let depth=0,inString=false,escape=false,last=-1;
 for(let i=first;i<raw.length;i++){
  const ch=raw[i];
  if(inString){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')inString=false;continue;}
  if(ch==='"'){inString=true;continue;}
  if(ch==='{')depth++;
  else if(ch==='}'&&--depth===0){last=i+1;break;}
 }
 if(last<0)return null;
 const obj=scalarObject(raw.slice(first,last));if(!obj)return null;
 let before=raw.slice(0,first),after=raw.slice(last),kind='embedded-json';
 // A single complete fenced object only: no additional candidates/fences.
 const fenceCount=(raw.match(/```/g)||[]).length;
 if(fenceCount){
  if(fenceCount!==2||!/```(?:json)?[ \t]*\r?\n[ \t\r\n]*$/i.test(before)||!/^\s*```/.test(after))return null;
  before=before.replace(/```(?:json)?[ \t]*\r?\n[ \t\r\n]*$/i,'');
  after=after.replace(/^\s*```/,'');kind='fenced-json';
 }
 // Reject second structured objects/arrays and explicit key/value alternatives.
 // Explanatory prose is not searched for semantic matches.
 const outside=before+'\n'+after;
 if(/[{}\[\]`]/.test(outside))return null;
 for(const r of c.criteria){
  if(new RegExp('(?:^|[^a-z0-9_])'+r.key+'[\"\'*]*\\s*[:=]','i').test(outside))return null;
 }
 return {obj,kind};
}
export function gradeGeneralAnswer(id,answer,{finishReason='stop'}={}){
 const c=GENERAL_CASES.find(x=>x.id===id);req(c,'Unknown closed-book case');
 const strict=finishReason==='stop'?scalarObject(answer):null;
 const semantic=finishReason==='stop'?semanticObject(answer,c,strict):null,obj=semantic?.obj;
 const criteria=c.criteria.map(rule=>({key:rule.key,earned:obj&&Object.hasOwn(obj,rule.key)&&criterionMatches(rule,obj[rule.key])?1:0,possible:rule.weight}));
 const earned=criteria.reduce((v,r)=>v+r.earned,0),possible=criteria.reduce((v,r)=>v+r.possible,0),formatValid=!!strict&&Object.keys(strict).length===c.criteria.length&&c.criteria.every(r=>Object.hasOwn(strict,r.key));
 return {strictSuccess:formatValid&&earned===possible,formatValid,semanticFormat:semantic?.kind??null,criteria,earned,possible};
}
// These are typed assertions from the future trusted, guarded direct runner.
// This source module cannot independently prove network isolation, identity or
// actual model execution. Never treat a scorecard alone as publishable.
export function validateGeneralProvenance(p){
 req(p&&p.protocol===GENERAL_PROTOCOL&&p.protocolDigest===GENERAL_PROTOCOL_DIGEST&&p.effectiveConfigDigest===digest(GENERAL_CONFIG),'Exact protocol and effective generation config required');
 req([p.artifactSha256,p.runtimeIdentityDigest,p.sourceClosureDigest,p.executionIsolationDigest,p.hardwareIdentityDigest].every(hex),'Exact artifact/runtime/source/hardware/isolation digests required');
 req(typeof p.runtimeKind==='string'&&p.runtimeKind.length>0&&p.runtimeKind.length<=100&&typeof p.modelAlias==='string'&&p.modelAlias.length>0&&p.modelAlias.length<=180,'Exact runtime and model alias required');
 req(p.directTextVerified===true&&p.toolsDisabledVerified===true&&p.externalNetworkDeniedVerified===true&&p.independentTurnsVerified===true&&p.watchdogArmed===true,'Trusted runner must assert direct closed-book isolation and watchdog evidence');
 return true;
}
export const GENERAL_CONFIG_DIGEST=digest(GENERAL_CONFIG);
const statusSet=new Set(['ok','timeout','guard-aborted','protocol-error','inference-error','isolation-error']);
// The native adapter and archive must agree on what counts as an actual
// completed response. A missing counter is not evidence of zero tool calls.
export function validGeneralDirectResponse(r,modelAlias,answer){
 return !!r&&r.actualInference===true&&r.responseModel===modelAlias&&r.toolCalls===0&&r.externalRequests===0&&r.isolationVerified===true&&
  Number.isSafeInteger(r.returnedToolCalls)&&(['stop','length'].includes(r.finishReason)&&r.returnedToolCalls===0||r.finishReason==='tool_calls'&&r.returnedToolCalls>0)&&
  typeof answer==='string'&&Buffer.byteLength(answer,'utf8')<=65536&&Number.isFinite(r.elapsedMs)&&r.elapsedMs>0;
}

function summary(rows,rankable){
 const attempted=rows.filter(r=>r.attempted).length,known=rows.filter(r=>r.measured),correct=known.filter(r=>r.strictSuccess).length;
 const possible=rows.reduce((v,r)=>v+r.possible,0),observedPossible=known.reduce((v,r)=>v+r.possible,0),earned=known.reduce((v,r)=>v+r.earned,0),complete=known.length===rows.length;
 return {complete,strict:{correct,attempted,measured:known.length,total:rows.length,fraction:rankable&&complete?correct/rows.length:null},criteria:{earned,possible,observedPossible,fraction:rankable&&complete?earned/possible:null}};
}
export function scoreGeneralIntelligence({trials=[],provenance,guardPassed=false}={}){
 validateGeneralProvenance(provenance);req(Array.isArray(trials)&&trials.length<=GENERAL_CASES.length,'Invalid closed-book cohort size');
 const byId=new Map();for(const t of trials){req(t&&GENERAL_CASES.some(c=>c.id===t.caseId)&&!byId.has(t.caseId)&&statusSet.has(t.status),'Unknown, duplicate or invalid closed-book trial');byId.set(t.caseId,t);}
 const rows=GENERAL_CASES.map(c=>{
  const t=byId.get(c.id),request=buildGeneralRequest(c.id,provenance.modelAlias),requestDigest=generalRequestDigest(c.id,request),possible=c.criteria.reduce((v,r)=>v+r.weight,0);
  if(t){req(t.caseHash===caseHash(c)&&t.requestDigest===requestDigest,'Trial does not match exact case/request');}
  const measured=t?.status==='ok'&&validGeneralDirectResponse(t,provenance.modelAlias,t.answer);
  const g=measured?gradeGeneralAnswer(c.id,t.answer,{finishReason:t.finishReason}):null;
  return {caseId:c.id,domain:c.domain,difficulty:c.difficulty,caseHash:caseHash(c),requestDigest,attempted:!!t,measured,status:t?.status==='ok'&&!measured?'unverified':t?.status??'not-run',strictSuccess:g?.strictSuccess??null,formatValid:g?.formatValid??null,semanticFormat:g?.semanticFormat??null,criteria:g?.criteria??[],earned:g?.earned??null,possible,elapsedMs:measured?t.elapsedMs:null};
 });
 const complete=rows.every(r=>r.measured),rankable=complete&&guardPassed===true;
 const evidence=summary(rows,rankable);
 return {kind:'general-intelligence-scorecard',protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,configDigest:GENERAL_CONFIG_DIGEST,complete,guardPassed:guardPassed===true,comparisonEligible:rankable,publicationEligible:false,rating:{kind:'semantic-criteria',fraction:evidence.criteria.fraction},...evidence,domains:GENERAL_DOMAINS.map(domain=>({domain,...summary(rows.filter(r=>r.domain===domain),rankable)})),difficulty:GENERAL_DIFFICULTIES.map(difficulty=>({difficulty,...summary(rows.filter(r=>r.difficulty===difficulty),rankable)})),cases:rows,provenance:{protocol:provenance.protocol,protocolDigest:provenance.protocolDigest,effectiveConfigDigest:provenance.effectiveConfigDigest,artifactSha256:provenance.artifactSha256,runtimeIdentityDigest:provenance.runtimeIdentityDigest,sourceClosureDigest:provenance.sourceClosureDigest,executionIsolationDigest:provenance.executionIsolationDigest,hardwareIdentityDigest:provenance.hardwareIdentityDigest,runtimeKind:provenance.runtimeKind,modelAlias:provenance.modelAlias,directTextVerified:true,toolsDisabledVerified:true,externalNetworkDeniedVerified:true,independentTurnsVerified:true,watchdogArmed:true}};
}
