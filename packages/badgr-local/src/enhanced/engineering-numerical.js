// SPDX-License-Identifier: Apache-2.0
// Separate attached, direct numerical protocol. No managed engine/ranking claim.
import {performance} from 'node:perf_hooks';
import {stableHash} from './store.js';
import {wilson} from './statistics.js';
import {ENGINEERING_PAIRS} from './fixtures/engineering-numerical.js';
export const ENGINEERING_PROTOCOL='modelscout.engineering-numerical.paired-language.v1';
const LANGUAGES=Object.freeze(['en','fr']),CONFIG=Object.freeze({temperature:0,topP:1,seed:78123,maxTokens:192,requestTimeoutMs:30000,maxResponseBytes:1048576,absoluteTolerance:1e-12,relativeTolerance:0.001});
const SYSTEM=Object.freeze({en:'Solve the original fictional numerical exercise independently. No tools, files, network, external resources or prior questions. Return only a JSON object with exactly numeric value and the unit string from the provided list. Use a JSON decimal point, at least four significant digits where rounding is needed, and no additional text.',fr:'Résous indépendamment cet exercice numérique fictif original. Aucun outil, fichier, réseau, ressource externe ou question précédente. Retourne uniquement un objet JSON avec exactement la valeur numérique value et la chaîne unit choisie dans la liste. Utilise le point décimal JSON, au moins quatre chiffres significatifs si un arrondi est nécessaire, sans texte supplémentaire.'});
// Each factor converts that exact, case-sensitive symbol to the named SI base.
// No expressions, guessed aliases, prefixes, temperature offsets or unit coercion.
const UNITS=Object.freeze(Object.fromEntries(Object.entries({A:{A:1,mA:0.001},W:{W:1,kW:1000,mW:0.001},s:{s:1,ms:0.001,min:60},J:{J:1,kJ:1000,MJ:1e6,Wh:3600,kWh:3600000},'m3/s':{'m3/s':1,'L/s':0.001,'L/min':0.001/60,'m3/h':1/3600},Pa:{Pa:1,kPa:1000,MPa:1e6},Hz:{Hz:1,kHz:1000},fraction:{fraction:1,'%':0.01},'kg/m3':{'kg/m3':1,'g/cm3':1000,'g/L':1},'m/s':{'m/s':1,'km/h':1/3.6,'cm/s':0.01},m3:{m3:1,L:0.001,mL:1e-6}}).map(([k,v])=>[k,Object.freeze(v)])));
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const caseId=(id,lang)=>ENGINEERING_PROTOCOL+'/'+id+'/'+lang;
const roster=Object.freeze(ENGINEERING_PAIRS.flatMap(p=>LANGUAGES.map(language=>Object.freeze({id:caseId(p.id,language),pairId:p.id,language,domain:p.domain,prompt:p[language],answer:p.answer}))));
export const ENGINEERING_CASES=roster;
const getCase=id=>{const c=roster.find(r=>r.id===id);req(c,'Unknown fixed engineering case');return c;};
const exactAlias=m=>typeof m==='string'&&m.trim()&&m.length<=180&&!/[\r\n]/.test(m);
export const ENGINEERING_DIGEST=stableHash({protocol:ENGINEERING_PROTOCOL,config:CONFIG,system:SYSTEM,units:UNITS,cases:roster,scoring:'strict-two-field-json-dimension-converted-relative-or-absolute-tolerance-v1',transport:'canonical-literal-loopback-max-1MiB-exact-alias-v1'});
export function engineeringRequest(id,model){
 const c=getCase(id);req(exactAlias(model),'Exact local model alias required');
 const suffix=c.language==='fr'?'\nUnités de réponse permises : ':'\nPermitted answer units: ';
 return {model,messages:[{role:'system',content:SYSTEM[c.language]},{role:'user',content:c.prompt+suffix+Object.keys(UNITS[c.answer.unit]).join(', ')+'. JSON: {"value": <number>, "unit": "<unit>"}'}],stream:false,temperature:CONFIG.temperature,top_p:CONFIG.topP,max_tokens:CONFIG.maxTokens,seed:CONFIG.seed};
}
const NUM='-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?',UNIT='"[A-Za-z0-9%/]{1,24}"',WS='[ \\t\\r\\n]*';
const VALUE='"value"'+WS+':'+WS+NUM,UN='"unit"'+WS+':'+WS+UNIT;
const FORMAT=new RegExp('^'+WS+'\\{'+WS+'(?:'+VALUE+WS+','+WS+UN+'|'+UN+WS+','+WS+VALUE+')'+WS+'\\}'+WS+'$');
export function gradeEngineeringResponse(id,text,{finishReason='stop',returnedToolCalls=0}={}){
 const c=getCase(id);const failed={formatValid:false,unitCorrect:false,numericCorrect:false,strictSuccess:false,answer:null};
 if(finishReason!=='stop'||returnedToolCalls!==0||typeof text!=='string'||Buffer.byteLength(text)>1024||!FORMAT.test(text))return failed;
 let a;try{a=JSON.parse(text);}catch{return failed;}
 if(typeof a.value!=='number'||!Number.isFinite(a.value)||Math.abs(a.value)>1e15)return failed;
 const factor=Object.hasOwn(UNITS[c.answer.unit],a.unit)?UNITS[c.answer.unit][a.unit]:null,unitCorrect=factor!==null;
 const converted=unitCorrect?a.value*factor:null,tolerance=Math.max(CONFIG.absoluteTolerance,Math.abs(c.answer.value)*CONFIG.relativeTolerance);
 const numericCorrect=unitCorrect&&Number.isFinite(converted)&&Math.abs(converted-c.answer.value)<=tolerance;
 return {formatValid:true,unitCorrect,numericCorrect,strictSuccess:numericCorrect,answer:{value:a.value,unit:a.unit}};
}
export function createEngineeringAdapter({baseUrl,model,apiKey}={}){
 req(exactAlias(model),'Exact local model alias required');req(typeof baseUrl==='string'&&baseUrl.length<=256,'Canonical literal loopback /v1 URL required');
 const url=new URL(baseUrl);req(['http:','https:'].includes(url.protocol)&&['127.0.0.1','[::1]'].includes(url.hostname)&&!url.username&&!url.password&&!url.search&&!url.hash&&['/v1','/v1/'].includes(url.pathname)&&baseUrl===url.origin+url.pathname,'Canonical literal loopback /v1 URL required');
 req(apiKey===undefined||typeof apiKey==='string'&&apiKey.length<=8192&&!/[\r\n]/.test(apiKey),'Invalid local authorization header');
 return {kind:'engineering-numerical-loopback-v1',model,async complete({id,request,signal}){
  req(stableHash(request)===stableHash(engineeringRequest(id,model)),'Engineering request differs from fixed protocol');
  const r=await fetch(url.origin+'/v1/chat/completions',{method:'POST',redirect:'error',signal,headers:{'content-type':'application/json',...(apiKey?{authorization:'Bearer '+apiKey}:{})},body:JSON.stringify(request)});
  const reader=r.body?.getReader();req(reader,'Local response body unavailable');
  try{req(r.ok,'Local inference HTTP failure');const length=r.headers.get('content-length');req(length===null||/^\d+$/.test(length)&&Number(length)<=CONFIG.maxResponseBytes,'Local response byte limit');
   const chunks=[];let bytes=0;while(true){signal?.throwIfAborted();const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;req(bytes<=CONFIG.maxResponseBytes,'Local response byte limit');chunks.push(Buffer.from(part.value));}
   signal?.throwIfAborted();const j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,bytes))),choice=j?.choices?.[0],msg=choice?.message;
   req(j?.model===model&&Array.isArray(j.choices)&&j.choices.length===1&&msg&&typeof msg==='object'&&!Array.isArray(msg)&&['stop','length','tool_calls','content_filter'].includes(choice.finish_reason)&&(msg.tool_calls===undefined||msg.tool_calls===null||Array.isArray(msg.tool_calls))&&(typeof msg.content==='string'||msg.content===null||msg.content===undefined&&msg.tool_calls?.length>0),'Exact returned model/terminal envelope unavailable');
   return {responseModel:j.model,text:msg.content??null,finishReason:choice.finish_reason,returnedToolCalls:msg.tool_calls?.length??0};
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }};
}
const count=x=>Number.isSafeInteger(x)&&x>=0;
function languageSummary(language,rows){
 const requested=roster.filter(c=>c.language===language).length,attempts=rows.filter(r=>r.language===language),measured=attempts.filter(r=>r.status==='measured'),strict=measured.filter(r=>r.grade.strictSuccess).length;
 const complete=measured.length===requested;
 return {language,coverage:{requested,attempted:attempts.length,measured:measured.length,unmeasured:requested-measured.length,unattempted:requested-attempts.length,infrastructureFailures:attempts.filter(r=>r.status==='infrastructure_failure').length,requestTimeouts:attempts.filter(r=>r.status==='request_timeout').length,cancelled:attempts.filter(r=>r.status==='cancelled').length,complete},strictSuccesses:strict,formatCorrect:measured.filter(r=>r.grade.formatValid).length,unitCorrect:measured.filter(r=>r.grade.unitCorrect).length,numericCorrect:measured.filter(r=>r.grade.numericCorrect).length,engineeringRating:complete?100*(strict/requested):null,observedStrictFraction:measured.length?strict/measured.length:null,wilson95:measured.length?wilson(strict,measured.length):null};
}
export async function runEngineeringNumerical({adapter,signal,onResult}={}){
 req(adapter?.complete&&exactAlias(adapter.model),'Exact engineering adapter required');const rows=[];
 for(const c of roster){if(signal?.aborted)break;const request=engineeringRequest(c.id,adapter.model),start=performance.now(),deadline=AbortSignal.any([AbortSignal.timeout(CONFIG.requestTimeoutMs),...(signal?[signal]:[])]);let row;
  try{const a=await adapter.complete({id:c.id,request,signal:deadline});deadline.throwIfAborted();req(a?.responseModel===adapter.model&&['stop','length','tool_calls','content_filter'].includes(a.finishReason)&&count(a.returnedToolCalls)&&(typeof a.text==='string'||a.text===null),'Exact returned model/terminal evidence unavailable');row={status:'measured',grade:gradeEngineeringResponse(c.id,a.text,a),responseSha256:stableHash({text:a.text,finishReason:a.finishReason,returnedToolCalls:a.returnedToolCalls})};}
  catch{row={status:signal?.aborted?'cancelled':deadline.aborted?'request_timeout':'infrastructure_failure',grade:null,responseSha256:null};}
  const trial={id:c.id,pairId:c.pairId,language:c.language,domain:c.domain,caseSha256:stableHash(c),requestSha256:stableHash(request),elapsedMs:performance.now()-start,...row};rows.push(trial);await onResult?.(trial);
 }
 const byLanguage=Object.fromEntries(LANGUAGES.map(lang=>[lang,languageSummary(lang,rows)]));
 return {protocol:ENGINEERING_PROTOCOL,protocolSha256:ENGINEERING_DIGEST,adapter:adapter.kind??null,model:adapter.model,coverage:{requested:roster.length,attempted:rows.length,measured:rows.filter(r=>r.status==='measured').length,complete:LANGUAGES.every(lang=>byLanguage[lang].coverage.complete)},byLanguage,rankEligible:false,measurementScope:'attached-endpoint; no managed guard or physical residency claim',results:rows};
}
export function engineeringPreview(){return {protocol:ENGINEERING_PROTOCOL,protocolSha256:ENGINEERING_DIGEST,cases:roster.length,perLanguage:ENGINEERING_PAIRS.length,launch:false,rankEligible:false};}
