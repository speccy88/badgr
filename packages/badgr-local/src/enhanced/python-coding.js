// SPDX-License-Identifier: Apache-2.0
// Independent tool-free source-generation protocol; never invokes host Python.
// Not yet a scheduler lane or a public contribution format.
import {createHash,randomUUID} from 'node:crypto';
import {PodmanSandbox} from './agent.js';
import {stableHash} from './store.js';
import {PYTHON_CASES} from './fixtures/python-coding.js';
export {PYTHON_CASES};
const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const req=(ok,message)=>{if(!ok)throw Error(message)};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const PYTHON_PROTOCOL='badgr.python-coding.closed-book.v1';
export const PYTHON_CONFIG=Object.freeze({contextTokens:4096,maxTokens:768,seed:68431,temperature:0,topP:1,topK:40,minP:0,repeatPenalty:1,thinking:false,tools:0,externalNetwork:false,independentTurns:true,groupsPerCase:3,maxSourceBytes:16384,groupTimeoutMs:12000,caseJudgeTimeoutMs:45000,sandboxMemoryMiB:256,sandboxCpus:1,sandboxMaxPids:64});
const SYSTEM='Produce a complete Python 3 function named solve matching the requested signature. Use only the Python standard library. Return one Python module as raw source or one python fenced block, with no surrounding prose or alternative answers. Use JSON-compatible types for the returned value. Do not print, use tools, access files, networks, or external resources. Do not request clarification.';
// Fixed trusted harness receives input only. The model response is a separate
// fixture file, never interpolated into the trusted harness or a shell command.
// The unpredictable marker is necessary but not sufficient; one complete JSON
// value must match the host-side expected value with strict recursive types.
const HARNESS=`import json\nfrom candidate import solve\nargs=json.loads(INPUT_JSON)\nvalue=solve(*args)\nprint(MARKER+":"+json.dumps(value,ensure_ascii=True,sort_keys=True,separators=(",",":"),allow_nan=False))\n`;
export const PYTHON_CONFIG_DIGEST=digest(PYTHON_CONFIG);
export const PYTHON_PROTOCOL_DIGEST=digest({protocol:PYTHON_PROTOCOL,config:PYTHON_CONFIG,system:SYSTEM,harness:HARNESS,cases:PYTHON_CASES,scoring:'strict-json-value-marker-v2-single-source-semantic-format'});
function exactCase(id){const c=PYTHON_CASES.find(x=>x.id===id);req(c,'Unknown Python coding case');return c;}
// Same fixed existing hidden group harness, exposed for the separate dormant
// VM judge. This does not alter the suite digest or existing native protocol.
export function buildPythonSandboxGroup(id,index,marker){
 const c=exactCase(id);req(Number.isInteger(index)&&index>=0&&index<c.groups.length&&/^BADGR_PYTHON_[a-f0-9-]{36}$/.test(marker),'Exact Python group and marker required');const g=c.groups[index];
 return {code:'INPUT_JSON='+JSON.stringify(JSON.stringify(g.args))+'\nMARKER='+JSON.stringify(marker)+'\n'+HARNESS,expected:g.expected,inputDigest:stableHash(g.args)};
}
export const pythonCaseHash=id=>digest({protocol:PYTHON_PROTOCOL_DIGEST,case:exactCase(id)});
export function buildPythonCodingRequest(id,modelAlias){const c=exactCase(id);req(typeof modelAlias==='string'&&modelAlias.length>0&&modelAlias.length<=180&&!/[\r\n]/.test(modelAlias),'Exact model alias required');return {model:modelAlias,messages:[{role:'system',content:SYSTEM},{role:'user',content:c.prompt}],seed:PYTHON_CONFIG.seed,max_tokens:PYTHON_CONFIG.maxTokens,temperature:0,top_p:1,top_k:40,min_p:0,repeat_penalty:1,chat_template_kwargs:{enable_thinking:false},cache_prompt:false,stream:true,stream_options:{include_usage:true}};}
export function assertPythonCodingRequest(id,request){req(request&&digest(request)===digest(buildPythonCodingRequest(id,request.model)),'Python coding request differs from exact tool-free protocol');return true;}
export function pythonCodingRequestDigest(id,request){assertPythonCodingRequest(id,request);return digest({protocol:PYTHON_PROTOCOL_DIGEST,caseHash:pythonCaseHash(id),request});}
// One complete source candidate only. A single explicitly delimited Python
// block may have explanatory prose; this is recorded as a format difference,
// never a correctness penalty. No stitching, edits, or parsing source on host.
// Without fences, pass full raw text to the isolated Python syntax/entrypoint
// judge: docstrings/constants/classes/decorators and imports are all legitimate.
export function extractPythonSource(answer){
 if(typeof answer!=='string'||!answer.trim()||Buffer.byteLength(answer)>PYTHON_CONFIG.maxSourceBytes||/[\u0000\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(answer))return null;
 let source=answer,format='raw-python',formatCompliant=true;const fences=(answer.match(/```/g)||[]).length;
 if(fences){if(fences!==2)return null;const m=/(?:^|\n)[ \t]*```(?:python|py)[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```[ \t]*(?=\r?\n|$)/i.exec(answer);if(!m||!m[1].trim())return null;source=m[1];format='single-python-fence';formatCompliant=!answer.slice(0,m.index).trim()&&!answer.slice(m.index+m[0].length).trim();}
 return {source,format,formatCompliant,sourceDigest:createHash('sha256').update(source).digest('hex')};
}
// Bounded strict JSON parser. Each numeric token is normalized as an exact
// decimal coefficient and base-10 exponent, without expanding exponents or
// silently rounding into JS Number equality. Numeric 2,2.0,2e0 compare equal;
// true/string "2"/2.00000000000000001 do not. Object order is irrelevant, while
// key uniqueness, array order, types, strings and complete consumption matter.
function comparableJson(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>30000)return null;
 const str=/"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y,num=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;let at=0,tokens=0;
 const bad=()=>{throw Error('Invalid bounded JSON value')},ws=()=>{while(/^[ \t]$/.test(raw[at]??''))at++;},take=rx=>{rx.lastIndex=at;const m=rx.exec(raw);if(!m)bad();at=rx.lastIndex;return m[0]},string=()=>JSON.parse(take(str));
 function number(){const t=take(num);if(t.length>128||!Number.isFinite(Number(t)))bad();const m=/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(t),frac=m[3]??'',e=Number(m[4]??0)-frac.length;if(!Number.isSafeInteger(e)||Math.abs(e)>10000)bad();let digits=(m[2]+frac).replace(/^0+/,'');if(!digits)return ['number','0',0];const trimmed=digits.replace(/0+$/,'');return ['number',m[1]+trimmed,e+digits.length-trimmed.length];}
 function value(depth){if(depth>32||++tokens>4096)bad();ws();const c=raw[at];if(c==='"')return ['string',string()];if(c==='['){at++;ws();const a=[];if(raw[at]===']'){at++;return ['array',a];}while(true){a.push(value(depth+1));ws();const d=raw[at++];if(d===']')return ['array',a];if(d!==',')bad();}}
  if(c==='{'){at++;ws();const pairs=[],keys=new Set();if(raw[at]==='}'){at++;return ['object',pairs];}while(true){ws();const k=string();if(keys.has(k))bad();keys.add(k);ws();if(raw[at++]!==':')bad();pairs.push([k,value(depth+1)]);ws();const d=raw[at++];if(d==='}')return ['object',pairs.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)];if(d!==',')bad();}}
  for(const [s,v] of [['true',['boolean',true]],['false',['boolean',false]],['null',['null']]])if(raw.startsWith(s,at)){at+=s.length;return v;}
  return number();}
 try{const v=value(0);ws();return at===raw.length?v:null;}catch{return null;}
}
export const isStrictPythonJsonValue=raw=>comparableJson(raw)!==null;
export function matchPythonGroupOutput(stdout,marker,expected){
 if(typeof stdout!=='string'||typeof marker!=='string'||!/^BADGR_PYTHON_[a-f0-9-]+$/.test(marker)||!stdout.startsWith(marker+':')||!stdout.endsWith('\n'))return false;
 const raw=stdout.slice(marker.length+1,-1);if(/[\r\n]/.test(raw))return false;const observed=comparableJson(raw),wanted=comparableJson(JSON.stringify(expected));return observed!==null&&wanted!==null&&JSON.stringify(observed)===JSON.stringify(wanted);
}
// Closure assertions must originate from the future direct-text guarded runner.
// This module cannot authenticate that external lifecycle: publication=false.
export function validatePythonCodingProvenance(p){req(p&&p.protocol===PYTHON_PROTOCOL&&p.protocolDigest===PYTHON_PROTOCOL_DIGEST&&p.effectiveConfigDigest===PYTHON_CONFIG_DIGEST,'Exact Python coding protocol/config required');req([p.artifactSha256,p.runtimeIdentityDigest,p.sourceClosureDigest,p.executionIsolationDigest,p.hardwareIdentityDigest].every(hex),'Exact runtime/artifact/source/hardware/isolation required');req(typeof p.runtimeKind==='string'&&p.runtimeKind.length>0&&p.runtimeKind.length<=100&&typeof p.modelAlias==='string'&&p.modelAlias.length>0&&p.modelAlias.length<=180&&/^sha256:[a-f0-9]{64}$/.test(p.sandboxImageId),'Exact runtime, model and pinned sandbox image required');req(p.directTextVerified===true&&p.toolsDisabledVerified===true&&p.externalNetworkDeniedVerified===true&&p.independentTurnsVerified===true&&p.watchdogArmed===true,'Trusted direct closed-book runner evidence required');return true;}
function resultShape(r){return r&&typeof r.ok==='boolean'&&Number.isInteger(r.exitCode)&&typeof r.stdout==='string'&&typeof r.stderr==='string';}
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const clean=c=>c?.containerRemoveExitCode===0&&c.containerExistsExitCode===1&&c.workspaceLstatCode==='ENOENT';
function groupRow(index,status){return {index,measured:status==='passed'||status==='failed',passed:status==='passed'?true:status==='failed'?false:null,status};}
function failedGroups(){return [0,1,2].map(i=>groupRow(i,'failed'));}
// One fresh disposable verified Podman sandbox container for each hidden group.
// No dynamic command, package pull, host interpreter, or caller-supplied executor.
export async function gradePythonCodingTrial({caseId,response,provenance,signal}={}){
 validatePythonCodingProvenance(provenance);const c=exactCase(caseId),request=buildPythonCodingRequest(caseId,provenance.modelAlias),base={caseId,caseHash:pythonCaseHash(caseId),requestDigest:pythonCodingRequestDigest(caseId,request),attempted:true};
 const actual=response&&response.actualInference===true&&response.isolationVerified===true&&response.responseModel===provenance.modelAlias&&response.toolCalls===0&&response.externalRequests===0&&Number.isFinite(response.elapsedMs)&&response.elapsedMs>0&&typeof response.text==='string'&&['stop','length','tool_calls'].includes(response.finishReason)&&Number.isInteger(response.returnedToolCalls)&&response.returnedToolCalls>=0;
 if(!actual)return {...base,status:'unverified-inference',sourceDigest:null,format:null,formatCompliant:null,groupReceipts:[null,null,null],sandboxVerification:null,groups:[0,1,2].map(i=>groupRow(i,'unmeasured'))};
 const parsed=response.finishReason==='stop'&&response.returnedToolCalls===0?extractPythonSource(response.text):null;
 if(!parsed)return {...base,status:'invalid-answer',sourceDigest:null,format:null,formatCompliant:null,groupReceipts:[null,null,null],sandboxVerification:null,groups:failedGroups()};
 const groups=[],groupReceipts=[],sandbox=new PodmanSandbox({command:'/usr/bin/podman',image:provenance.sandboxImageId,memoryMiB:PYTHON_CONFIG.sandboxMemoryMiB,cpus:PYTHON_CONFIG.sandboxCpus,maxPids:PYTHON_CONFIG.sandboxMaxPids});
 signal?.throwIfAborted();const isolation=await sandbox.verifyPythonCoding({signal});req(uuid(isolation.verification?.containerNonce)&&clean(isolation.verification?.cleanup)&&isolation.verified===true&&isolation.adapter==='rootless-podman'&&isolation.imageId===provenance.sandboxImageId&&isolation.memoryMiB===256&&isolation.cpus===1&&isolation.maxPids===64,'Exact verified rootless Podman judge unavailable');
 const deadline=AbortSignal.any([AbortSignal.timeout(PYTHON_CONFIG.caseJudgeTimeoutMs),...(signal?[signal]:[])]);
 for(const [i,g] of c.groups.entries()){
  deadline.throwIfAborted();const marker='BADGR_PYTHON_'+randomUUID(),{code}=buildPythonSandboxGroup(caseId,i,marker);
  const execution=await sandbox.executePythonCodingGroup({source:parsed.source,code,timeoutMs:PYTHON_CONFIG.groupTimeoutMs,signal:deadline});deadline.throwIfAborted();
  req(uuid(execution.containerNonce)&&uuid(execution.workspaceNonce)&&clean(execution.cleanup),'Python coding judge cleanup proof unavailable');const r=execution.result;
  const status=!resultShape(r)?'unmeasured':r.ok===true&&r.exitCode===0&&matchPythonGroupOutput(r.stdout,marker,g.expected)?'passed':'failed';groups.push(groupRow(i,status));
  groupReceipts.push({schema:1,caseId,caseHash:base.caseHash,requestDigest:base.requestDigest,responseDigest:stableHash(response),sourceDigest:parsed.sourceDigest,index:i,inputDigest:stableHash(g.args),disposition:status,sandbox:{verified:isolation.verified,imageId:isolation.imageId,adapter:isolation.adapter,memoryMiB:isolation.memoryMiB,cpus:isolation.cpus,maxPids:isolation.maxPids},execution:{...execution,marker}});

 }
 return {...base,status:groups.every(g=>g.measured)?'measured':'partial-unmeasured',sourceDigest:parsed.sourceDigest,format:parsed.format,formatCompliant:parsed.formatCompliant,groupReceipts,sandboxVerification:isolation.verification,groups};
}
// Strict closed roster + denominator: incomplete/guard-failed observations may
// show the measured counts, never a comparable percentage or a public score.
export function summarizePythonCoding({trials=[],provenance,guardPassed=false}={}){
 validatePythonCodingProvenance(provenance);req(Array.isArray(trials)&&trials.length<=PYTHON_CASES.length,'Invalid Python coding cohort');const byId=new Map();for(const t of trials){req(t&&PYTHON_CASES.some(c=>c.id===t.caseId)&&!byId.has(t.caseId)&&t.attempted===true&&t.caseHash===pythonCaseHash(t.caseId)&&t.requestDigest===pythonCodingRequestDigest(t.caseId,buildPythonCodingRequest(t.caseId,provenance.modelAlias)),'Unknown, duplicate or mismatched trial');req(Array.isArray(t.groups)&&t.groups.length===3&&t.groups.every((g,i)=>g&&g.index===i&&['passed','failed','unmeasured'].includes(g.status)&&digest(g)===digest(groupRow(i,g.status))),'Invalid exact group outcomes');req(['unverified-inference','invalid-answer','measured','partial-unmeasured'].includes(t.status)&&((t.status==='invalid-answer'&&t.sourceDigest===null&&t.format===null&&t.formatCompliant===null&&t.groups.every(g=>g.status==='failed'))||(t.status==='unverified-inference'&&t.sourceDigest===null&&t.format===null&&t.formatCompliant===null&&t.groups.every(g=>g.status==='unmeasured'))||(['measured','partial-unmeasured'].includes(t.status)&&hex(t.sourceDigest)&&['raw-python','single-python-fence'].includes(t.format)&&typeof t.formatCompliant==='boolean'&&(t.format!=='raw-python'||t.formatCompliant===true)&&(t.status==='measured')===t.groups.every(g=>g.measured))),'Invalid trial disposition');byId.set(t.caseId,t);}
 const cases=PYTHON_CASES.map(c=>{const t=byId.get(c.id),groups=t?.groups??[0,1,2].map(i=>groupRow(i,'unmeasured')),complete=groups.every(g=>g.measured);return {caseId:c.id,difficulty:c.difficulty,attempted:!!t,measured:complete,strictSuccess:complete?groups.every(g=>g.passed):null,groups,status:t?.status??'not-run',sourceDigest:t?.sourceDigest??null,format:t?.format??null,formatCompliant:t?.formatCompliant??null};});
 const measured=cases.filter(c=>c.measured).length,strict=cases.filter(c=>c.strictSuccess===true).length,allGroups=cases.flatMap(c=>c.groups),measuredGroups=allGroups.filter(g=>g.measured).length,passedGroups=allGroups.filter(g=>g.passed===true).length,rankable=guardPassed===true&&measured===cases.length;
 return {kind:'python-coding-scorecard',protocol:PYTHON_PROTOCOL,protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST,guardPassed:guardPassed===true,complete:measured===cases.length,comparisonEligible:false,publicationEligible:false,strict:{correct:strict,attempted:trials.length,measured,total:cases.length,fraction:rankable?strict/cases.length:null},groups:{passed:passedGroups,measured:measuredGroups,total:allGroups.length,fraction:rankable?passedGroups/allGroups.length:null},cases};
}
