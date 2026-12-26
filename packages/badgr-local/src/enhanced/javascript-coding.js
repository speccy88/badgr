// SPDX-License-Identifier: Apache-2.0
// ModelScout original direct JS protocol. Never execute generated code on host.
import {randomUUID,createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {PodmanSandbox} from './agent.js';
import {matchPythonGroupOutput} from './python-coding.js'; // strict bounded JSON comparator only
import {stableHash} from './store.js';
import {distribution} from './statistics.js';
import {JAVASCRIPT_CASES} from './fixtures/javascript-coding.js';
export {JAVASCRIPT_CASES};
export const JS_PROTOCOL='modelscout.javascript-coding.closed-book.v1';
const CONFIG=Object.freeze({maxTokens:768,temperature:0,topP:1,seed:68432,requestTimeoutMs:30000,maxSourceBytes:16384,groupTimeoutMs:12000,caseTimeoutMs:45000,memoryMiB:256,cpus:1,maxPids:64,responseBytes:1048576});
const SYSTEM='Return one complete standalone JavaScript CommonJS module exporting function solve via module.exports = solve. It may be async. Follow the requested signature and contract. Do not mutate arguments. No dependencies, imports, files, network, tools, prints, external resources, or previous questions. Return raw JS source or one javascript fenced block; no prose or multiple candidates.';
const NODE_DRIVER=String.raw`
(async()=>{
 const fs=require('node:fs');
 const args=JSON.parse(fs.readFileSync('/work/input.json','utf8'));
 const solve=require('/work/candidate.cjs');
 if(typeof solve!=='function')throw Error('export must be a function');
 const before=JSON.stringify(args);
 const value=await solve(...args);
 if(JSON.stringify(args)!==before)throw Error('arguments mutated');
 const raw=JSON.stringify(value);
 if(typeof raw!=='string')throw Error('JSON-compatible result required');
 process.stdout.write(process.argv[1]+':'+raw);
})().catch(()=>{process.exitCode=1;});
`;
// This Python wrapper is trusted code carried by the existing strict container
// transport. candidate.py is an INERT DATA FILE, never imported/executed by Python.
// Node executable/path/hash/version are checked before invoking even the probe.
const HARNESS=String.raw`
import hashlib,json,os,pathlib,secrets,stat,subprocess
p=pathlib.Path(NODE_PATH)
s=p.lstat()
assert stat.S_ISREG(s.st_mode) and s.st_uid==0 and (s.st_mode & 0o022)==0 and p.resolve()==p
with p.open('rb') as f:
    assert hashlib.file_digest(f,'sha256').hexdigest()==NODE_SHA
env={'PATH':'/usr/bin:/usr/local/bin','HOME':'/tmp','LANG':'C','LC_ALL':'C'}
v=subprocess.run([str(p),'--version'],cwd='/work',env=env,stdin=subprocess.DEVNULL,capture_output=True,timeout=3)
assert v.returncode==0 and v.stdout.decode('ascii').strip()==NODE_VERSION and not v.stderr
def emit(status,raw=None):
    print(MARKER+':'+json.dumps({'status':status,'raw':raw},ensure_ascii=True,separators=(',',':')))
if PROBE:
    q=subprocess.run([str(p),'-e','process.stdout.write(JSON.stringify({probe:42}))'],cwd='/work',env=env,stdin=subprocess.DEVNULL,capture_output=True,timeout=3)
    assert q.returncode==0 and q.stdout==b'{"probe":42}' and not q.stderr
    emit('probe-ok')
else:
    candidate=pathlib.Path('/work/candidate.py').read_bytes()
    assert len(candidate)<=16384
    pathlib.Path('/work/candidate.cjs').write_bytes(candidate)
    pathlib.Path('/work/input.json').write_text(INPUT_JSON,encoding='utf-8')
    # Output files are inside /work tmpfs, bounded by inherited fsize and
    # container memory; do not capture unbounded candidate output into RAM.
    out=pathlib.Path('/work/answer.out')
    err=pathlib.Path('/work/answer.err')
    node_marker='MODELSCOUT_NODE_'+secrets.token_hex(16)
    # Keep the original opened descriptors: candidate code can change its own
    # paths, so do not reopen any path after candidate execution.
    with out.open('x+b') as a,err.open('x+b') as b:
        try:
            q=subprocess.run([str(p),'-e',NODE_DRIVER,node_marker],cwd='/work',env=env,stdin=subprocess.DEVNULL,stdout=a,stderr=b,timeout=6)
        except subprocess.TimeoutExpired:
            emit('unmeasured')
        else:
            if q.returncode==1:
                emit('candidate-failed')
            elif q.returncode!=0:
                emit('unmeasured')
            else:
                st=os.fstat(a.fileno())
                if not stat.S_ISREG(st.st_mode) or st.st_nlink!=1 or st.st_size>30000:
                    emit('unmeasured')
                else:
                    a.seek(0)
                    data=a.read(30001)
                    if len(data)>30000:
                        emit('unmeasured')
                    else:
                        try: raw=data.decode('utf-8')
                        except UnicodeError: emit('candidate-failed')
                        else:
                            prefix=node_marker+':'
                            if not raw.startswith(prefix): emit('candidate-failed')
                            else: emit('value',raw[len(prefix):])
`;
export const JS_PROTOCOL_DIGEST=stableHash({protocol:JS_PROTOCOL,config:CONFIG,system:SYSTEM,driver:NODE_DRIVER,harness:HARNESS,cases:JAVASCRIPT_CASES,scoring:'strict-json-3-fresh-groups-v1',transport:'canonical-loopback-1MiB-exact-alias-v1'});
const req=(v,m)=>{if(!v)throw Error(m)};
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const nonce=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const clean=x=>x?.containerRemoveExitCode===0&&x?.containerExistsExitCode===1&&x?.workspaceLstatCode==='ENOENT';
const count=x=>Number.isSafeInteger(x)&&x>=0;
const getCase=id=>{const c=JAVASCRIPT_CASES.find(x=>x.id===id);req(c,'Unknown JS case');return c;};
export function jsCodingRequest(id,model){
 req(typeof model==='string'&&model.trim()&&model.length<=180&&!/[\r\n]/.test(model),'Exact model alias required');
 const c=getCase(id);
 return {model,messages:[{role:'system',content:SYSTEM},{role:'user',content:c.prompt}],temperature:CONFIG.temperature,top_p:CONFIG.topP,max_tokens:CONFIG.maxTokens,seed:CONFIG.seed,stream:false};
}
export function extractJavascriptSource(answer){
 if(typeof answer!=='string'||!answer.trim()||Buffer.byteLength(answer)>CONFIG.maxSourceBytes||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(answer))return null;
 let source=answer,format='raw-js',formatCompliant=true;const fences=(answer.match(/```/g)||[]).length;
 if(fences){if(fences!==2)return null;const m=/(?:^|\n)[ \t]*```(?:javascript|js)[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```[ \t]*(?=\r?\n|$)/i.exec(answer);if(!m||!m[1].trim())return null;source=m[1];format='single-js-fence';formatCompliant=!answer.slice(0,m.index).trim()&&!answer.slice(m.index+m[0].length).trim();}
 return {source,format,formatCompliant,sourceSha256:createHash('sha256').update(source).digest('hex')};
}
function exactNodeConfig(c){
 req(c&&/^sha256:[a-f0-9]{64}$/.test(c.sandboxImageId)&&['/usr/bin/node','/usr/local/bin/node'].includes(c.nodePath)&&sha(c.nodeSha256)&&/^v(?:22|24)\.\d+\.\d+$/.test(c.nodeVersion),'Exact pinned local image, Node LTS binary hash/path/version required');
 return {sandboxImageId:c.sandboxImageId,nodePath:c.nodePath,nodeSha256:c.nodeSha256,nodeVersion:c.nodeVersion};
}
function harnessCode(c,marker,args,probe=false){
 // All values are serialized data; only the fixed wrapper is executable Python.
 const pystr=x=>JSON.stringify(x);
 return 'NODE_PATH='+pystr(c.nodePath)+'\nNODE_SHA='+pystr(c.nodeSha256)+'\nNODE_VERSION='+pystr(c.nodeVersion)+'\nMARKER='+pystr(marker)+'\nINPUT_JSON='+pystr(JSON.stringify(args))+'\nNODE_DRIVER='+pystr(NODE_DRIVER)+'\nPROBE='+(probe?'True':'False')+'\n'+HARNESS;
}
function parseReceipt(execution,marker,{probe=false,expected}={}){
 req(nonce(execution?.containerNonce)&&nonce(execution?.workspaceNonce)&&clean(execution?.cleanup),'Exact disposable container/workspace cleanup unconfirmed');
 const r=execution.result;
 if(!r||r.ok!==true||r.exitCode!==0||typeof r.stdout!=='string'||typeof r.stderr!=='string'||r.stderr.trim()||Buffer.byteLength(r.stdout)>64000||!r.stdout.startsWith(marker+':')||!r.stdout.endsWith('\n'))return 'unmeasured';
 const raw=r.stdout.slice(marker.length+1,-1);
 if(/[\r\n]/.test(raw))return 'unmeasured';
 let payload;try{payload=JSON.parse(raw);}catch{return 'unmeasured';}
 if(!payload||Object.keys(payload).join(',')!=='status,raw'||typeof payload.status!=='string')return 'unmeasured';
 // Exact wrapper encoding is fixed; prevent duplicate/ambiguous envelope keys.
 if(raw!==JSON.stringify(payload).replace(/[\u007f-\uffff]/g,ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'))&&raw!==JSON.stringify(payload))return 'unmeasured';
 if(probe)return payload.status==='probe-ok'&&payload.raw===null?'probe-ok':'unmeasured';
 if(payload.status==='candidate-failed'&&payload.raw===null)return 'failed';
 if(payload.status!=='value'||typeof payload.raw!=='string')return 'unmeasured';
 // Reuse existing strict numeric/JSON comparator; no Python execution.
 const legacyMarker='BADGR_PYTHON_'+marker.slice('MODELSCOUT_JS_'.length);
 return matchPythonGroupOutput(legacyMarker+':'+payload.raw+'\n',legacyMarker,expected)?'passed':'failed';
}
const sessions=new WeakMap(),responseReceipts=new WeakMap();
export async function admitJavascriptSandbox(config,{signal}={}){
 const c=exactNodeConfig(config),sandbox=new PodmanSandbox({command:'/usr/bin/podman',image:c.sandboxImageId,memoryMiB:CONFIG.memoryMiB,cpus:CONFIG.cpus,maxPids:CONFIG.maxPids});
 signal?.throwIfAborted();
 const p=await sandbox.verifyPythonCoding({signal});
 req(p?.verified===true&&p.imageId===c.sandboxImageId&&p.adapter==='rootless-podman'&&p.memoryMiB===CONFIG.memoryMiB&&p.cpus===CONFIG.cpus&&p.maxPids===CONFIG.maxPids&&nonce(p.verification?.containerNonce)&&clean(p.verification?.cleanup),'Strict rootless Podman isolation unavailable');
 signal?.throwIfAborted();
 const marker='MODELSCOUT_JS_'+randomUUID(),probe=await sandbox.executePythonCodingGroup({source:'MODELSCOUT_INERT_PROBE_DATA',code:harnessCode(c,marker,[],true),timeoutMs:CONFIG.groupTimeoutMs,signal});
 req(parseReceipt(probe,marker,{probe:true})==='probe-ok'&&new Set([p.verification.containerNonce,probe.containerNonce,probe.workspaceNonce]).size===3,'Pinned Node runtime probe unavailable');
 const proof=Object.freeze({protocol:JS_PROTOCOL,protocolSha256:JS_PROTOCOL_DIGEST,config:Object.freeze(c),isolationSha256:stableHash(p),nodeProbeSha256:stableHash(probe)});
 sessions.set(proof,{sandbox,config:c,identity:stableHash(proof),attempted:new Set(),records:new Map(),model:null,inflight:false,broken:false,nonces:new Set([p.verification.containerNonce,probe.containerNonce,probe.workspaceNonce])});
 return proof;
}
function nativeUsage(u){
 const a=u?.prompt_tokens,b=u?.completion_tokens,r=u?.completion_tokens_details?.reasoning_tokens;
 if(!count(a)||!count(b)||!count(a+b)||u.total_tokens!==undefined&&u.total_tokens!==a+b)return {promptTokens:null,generatedTokens:null,reasoningTokens:null};
 return {promptTokens:a,generatedTokens:b,reasoningTokens:count(r)&&r<=b?r:null};
}
const group=(index,status)=>({index,status,passed:status==='passed'?true:status==='failed'?false:null});
export async function gradeJavascriptTrial({session,caseId,response,model,signal}={}){
 const b=sessions.get(session);req(b&&stableHash(session)===b.identity&&!b.broken&&!b.inflight&&!b.attempted.has(caseId),'Exact active code-owned JS sandbox session required');
 const c=getCase(caseId),request=jsCodingRequest(caseId,model);
 b.inflight=true;b.attempted.add(caseId);
 const finish=result=>{b.records.set(caseId,stableHash(result));return result;};
 const base={caseId,caseSha256:stableHash(c),requestSha256:stableHash(request),sourceSha256:null,format:null,formatCompliant:null,elapsedMs:null,usage:null,groups:c.groups.map((_,i)=>group(i,'unmeasured')),groupProofs:[]};
 try{
  signal?.throwIfAborted();
  const receipt=response&&responseReceipts.get(response);
  if(b.model!==null&&b.model!==model||!receipt||receipt.session!==session||receipt.caseId!==caseId||receipt.model!==model||receipt.responseSha256!==stableHash(response)||response.responseModel!==model||typeof response.elapsedMs!=='number'||!Number.isFinite(response.elapsedMs)||response.elapsedMs<=0||!['stop','length','tool_calls','content_filter'].includes(response.finishReason)||!count(response.returnedToolCalls)||typeof response.text!=='string'&&response.text!==null)return finish({...base,status:'unverified-response'});
  b.model=model;base.elapsedMs=response.elapsedMs;base.usage=nativeUsage(response.usage);
  const parsed=response.finishReason==='stop'&&response.returnedToolCalls===0?extractJavascriptSource(response.text):null;
  if(!parsed)return finish({...base,status:'invalid-answer',groups:c.groups.map((_,i)=>group(i,'failed'))});
  Object.assign(base,{sourceSha256:parsed.sourceSha256,format:parsed.format,formatCompliant:parsed.formatCompliant});
  const deadline=AbortSignal.any([AbortSignal.timeout(CONFIG.caseTimeoutMs),...(signal?[signal]:[])]);
  for(const [i,g] of c.groups.entries()){
   deadline.throwIfAborted();
   const marker='MODELSCOUT_JS_'+randomUUID(),execution=await b.sandbox.executePythonCodingGroup({source:parsed.source,code:harnessCode(b.config,marker,g.args),timeoutMs:CONFIG.groupTimeoutMs,signal:deadline});
   deadline.throwIfAborted();
   const status=parseReceipt(execution,marker,{expected:g.expected});
   req(!b.nonces.has(execution.containerNonce)&&!b.nonces.has(execution.workspaceNonce)&&execution.containerNonce!==execution.workspaceNonce,'Duplicate sandbox receipt identity');
   b.nonces.add(execution.containerNonce);b.nonces.add(execution.workspaceNonce);
   base.groups[i]=group(i,status);
   base.groupProofs.push({index:i,inputSha256:stableHash(g.args),executionSha256:stableHash(execution),containerNonce:execution.containerNonce,workspaceNonce:execution.workspaceNonce,cleanupConfirmed:true});
   if(status==='unmeasured'){b.broken=true;break;}
  }
  return finish({...base,status:base.groups.every(g=>g.passed!==null)?'measured':'partial-unmeasured'});
 }catch{b.broken=true;return finish({...base,status:'judge-unavailable',groups:c.groups.map((_,i)=>group(i,'unmeasured')),groupProofs:[]});}
 finally{b.inflight=false;}
}
export function summarizeJavascriptCoding(trials,{session=null}={}){
 const b=sessions.get(session);const admitted=!!b&&stableHash(session)===b.identity&&!b.broken;
 req(Array.isArray(trials)&&trials.length<=JAVASCRIPT_CASES.length&&(trials.length===0||!!b),'Invalid JS cohort or missing code-owned session');
 const ids=new Set();
 for(const t of trials){const c=getCase(t.caseId);req(!ids.has(t.caseId)&&t.caseSha256===stableHash(c)&&t.groups?.length===3&&t.groups.every((g,i)=>g.index===i&&['passed','failed','unmeasured'].includes(g.status)&&g.passed===group(i,g.status).passed),'Invalid JS cohort trial');if(b)req(b.records.get(t.caseId)===stableHash(t),'Exact code-owned JS trial receipt differs');ids.add(t.caseId);}
 const measured=trials.filter(t=>t.groups.every(g=>g.passed!==null)),correct=measured.filter(t=>t.groups.every(g=>g.passed===true)).length,groups=trials.flatMap(t=>t.groups),complete=admitted&&measured.length===JAVASCRIPT_CASES.length;
 return {protocol:JS_PROTOCOL,protocolSha256:JS_PROTOCOL_DIGEST,comparisonEligible:false,publicationEligible:false,coverage:{requested:JAVASCRIPT_CASES.length,attempted:trials.length,measured:measured.length,complete},strict:{correct,total:JAVASCRIPT_CASES.length,score:complete?100*correct/JAVASCRIPT_CASES.length:null},groups:{passed:groups.filter(g=>g.passed===true).length,measured:groups.filter(g=>g.passed!==null).length,total:36},formatCompliant:trials.filter(t=>t.formatCompliant===true).length,
  observedInference:{elapsedMs:distribution(trials.map(t=>t.elapsedMs).filter(x=>Number.isFinite(x)&&x>0)),nativeUsage:Object.fromEntries(['promptTokens','generatedTokens','reasoningTokens'].map(k=>{const xs=trials.map(t=>t.usage?.[k]).filter(count),sum=xs.reduce((a,b)=>a+b,0);return [k,{observed:xs.length,expected:trials.length,total:trials.length>0&&xs.length===trials.length&&count(sum)?sum:null}];}))},trials};
}

/** One explicitly attached loopback endpoint. No model download/start or remote
 * target; exact response alias is useful identity evidence, not weight proof. */
export function createJavascriptCodingAdapter({baseUrl,model,apiKey}={}){
 jsCodingRequest(JAVASCRIPT_CASES[0].id,model);
 req(typeof baseUrl==='string'&&baseUrl.length<=256,'Canonical loopback /v1 URL required');
 const url=new URL(baseUrl);
 req(['http:','https:'].includes(url.protocol)&&['127.0.0.1','[::1]','localhost'].includes(url.hostname)&&!url.username&&!url.password&&!url.search&&!url.hash&&['/v1','/v1/'].includes(url.pathname)&&baseUrl===url.origin+url.pathname,'Canonical loopback /v1 URL required');
 req(apiKey===undefined||typeof apiKey==='string'&&apiKey.length<=8192&&!/[\r\n]/.test(apiKey),'Invalid local authorization header');
 return {model,kind:'javascript-coding-loopback-v1',async generate(caseId,{signal,session}={}){
  const binding=sessions.get(session);req(binding&&stableHash(session)===binding.identity&&!binding.broken&&!binding.inflight&&!binding.attempted.has(caseId)&&(binding.model===null||binding.model===model),'Exact admitted JS judge session required before inference');
  const request=jsCodingRequest(caseId,model),start=performance.now(),deadline=AbortSignal.any([AbortSignal.timeout(CONFIG.requestTimeoutMs),...(signal?[signal]:[])]);
  const r=await fetch(url.origin+'/v1/chat/completions',{method:'POST',redirect:'error',signal:deadline,headers:{'content-type':'application/json',...(apiKey?{authorization:'Bearer '+apiKey}:{})},body:JSON.stringify(request)});
  const reader=r.body?.getReader();req(reader,'Response body unavailable');
  try{
   req(r.ok,'Local inference HTTP failure');const length=r.headers.get('content-length');
   req(length===null||/^\d+$/.test(length)&&Number(length)<=CONFIG.responseBytes,'Response byte cap');
   let bytes=0;const chunks=[];
   while(true){deadline.throwIfAborted();const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;req(bytes<=CONFIG.responseBytes,'Response byte cap');chunks.push(Buffer.from(part.value));}
   const j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,bytes)));
   const choice=j?.choices?.[0],msg=choice?.message;
   req(j?.model===model&&Array.isArray(j.choices)&&j.choices.length===1&&msg&&typeof msg==='object'&&!Array.isArray(msg)&&['stop','length','tool_calls','content_filter'].includes(choice.finish_reason)&&(msg.tool_calls===undefined||msg.tool_calls===null||Array.isArray(msg.tool_calls))&&(typeof msg.content==='string'||msg.content===null||msg.content===undefined&&msg.tool_calls?.length>0),'Exact local response alias/terminal protocol unavailable');
   const response={responseModel:j.model,text:msg.content??null,finishReason:choice.finish_reason,returnedToolCalls:msg.tool_calls?.length??0,usage:j.usage,elapsedMs:performance.now()-start};
   responseReceipts.set(response,{session,caseId,model,responseSha256:stableHash(response)});return response;
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }};
}
export function javascriptCodingPreview(config){
 exactNodeConfig(config);createJavascriptCodingAdapter(config);
 return {protocol:JS_PROTOCOL,protocolSha256:JS_PROTOCOL_DIGEST,cases:JAVASCRIPT_CASES.length,groups:36,sandboxAdmission:'not-performed',launch:false,comparisonEligible:false,publicationEligible:false};
}
/** Explicit private run; no scheduler or public integration. Refuse before
 * inference if exact local isolated judge and Node readback cannot be proven. */
export async function runJavascriptCoding({config,signal,onResult}={}){
 const adapter=createJavascriptCodingAdapter(config);
 let session;
 try{session=await admitJavascriptSandbox(config,{signal});}
 catch{return {status:signal?.aborted?'cancelled':'sandbox-unavailable',...summarizeJavascriptCoding([]),model:adapter.model,measurementScope:'attached-endpoint-no-physical-guard'};}
 const trials=[];
 for(const c of JAVASCRIPT_CASES){
  if(signal?.aborted||sessions.get(session)?.broken)break;
  let response;
  try{response=await adapter.generate(c.id,{signal,session});}catch{response=null;}
  const trial=await gradeJavascriptTrial({session,caseId:c.id,response,model:adapter.model,signal});
  trials.push(trial);await onResult?.(trial);
  if(trial.status==='unverified-response'||trial.status==='judge-unavailable'||trial.status==='partial-unmeasured')break;
 }
 const score=summarizeJavascriptCoding(trials,{session});
 return {status:score.coverage.complete?'completed':signal?.aborted?'cancelled':'partial-unmeasured',...score,model:adapter.model,sandboxAdmission:session,measurementScope:'attached-endpoint-no-physical-guard'};
}
