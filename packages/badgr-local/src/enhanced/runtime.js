import {verifyPythonNativeArtifact} from './python-native-admission.js';
import {pythonNativeLaunchArgs,verifyPythonNativeDefaults,readPythonNativeResponse,pythonNativeReceipt} from './python-native-protocol.js';
import {buildPythonCodingRequest,assertPythonCodingRequest} from './python-coding.js';
import {checkPythonNativeGuard} from './memory-watchdog.js';
import {generalNativeLaunchArgs,verifyGeneralDefaults} from './general-runtime.js';
import {closedBookLaunch,parseClosedBookMarker,verifyClosedBookProcess,closedBookLauncherEnvironment,closedBookNativeEnvironment} from './general-isolation.js';
import {buildGeneralRequest,assertGeneralRequest} from './general-intelligence.js';
import {detectLfm3Capability,verifiedLfm3Capability} from './lfm3-capability.js';
import {validateDory2Launch,dory2OverrideArgs,DORY2_TEST_CONTEXT} from './dory2-planning.js';
import {detectDory2Capability,verifiedDory2Capability,exactDory2InitialConfig,revalidateDory2ArtifactReceipt,dory2NativeLoadEvidence} from './dory2-capability.js';
import {childEnvironment} from './child-environment.js';
import {parseLlamaDevices,parseLlamaVersion} from './hardware.js';
import {validateEngineProfile,installedEngineCapabilities,strictCudaDeviceArgs,strictCudaResidency} from './engine-profile.js';
import {prepareSsdOptimization} from './ssd-optimization.js';
import {startupCollector,nativeStartupDiagnostic} from './startup-diagnostics.js';
/**
 * Badgr enhanced local inference runtime interface.
 * Standalone adapters never download weights, execute repository code, or
 * silently fall back to a hosted model. Existing Badgr runtime may be borrowed.
 */
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { readFile, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import path from 'node:path';

const exec = promisify(execFile);
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const COUNT = (x) => Number.isSafeInteger(x) && x >= 0 ? x : null;
const finite = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null;
const ratio = (n, ms) => n !== null && ms > 0 ? n / (ms / 1000) : null;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class BackendError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'BackendError'; this.code = code; this.details = details; }
}
const fail = (code, msg, details) => { throw new BackendError(code, msg, details); };
function int(name, value, min = 0, max = 2 ** 30) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail('invalid_config', name + ' must be an integer in [' + min + ', ' + max + ']');
  return value;
}
function validModel(model) {
  if (typeof model !== 'string' || !model.trim() || model.length > 512) fail('invalid_config', 'A local model identifier is required.');
  if (/[:/-]cloud$/i.test(model)) fail('unsupported', 'Hosted cloud model identifiers are prohibited.');
  return model;
}
function localURL(input) {
  let u;
  try { u = new URL(input); } catch { fail('invalid_config', 'Expected an HTTP loopback URL.'); }
  if (!LOOPBACK.has(u.hostname) || !['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) fail('unsafe_endpoint', 'Only loopback HTTP(S) endpoints without URL credentials are accepted. Use a trusted local tunnel for a remote worker.');
  return u.toString().replace(/\/$/, '');
}
function combineSignal(timeoutMs, signal) {
  int('timeoutMs', timeoutMs, 1, 600000);
  return signal ? AbortSignal.any([AbortSignal.timeout(timeoutMs), signal]) : AbortSignal.timeout(timeoutMs);
}
async function request(fetchImpl, url, { body, method = 'GET', headers, timeoutMs = 120000, signal } = {}) {
  try {
    const r = await fetchImpl(url, {
      method, redirect: 'error', signal: combineSignal(timeoutMs, signal),
      headers: { ...(body === undefined ? {} : {'content-type':'application/json'}), ...headers },
      ...(body === undefined ? {} : {body: JSON.stringify(body)})
    });
    if (!r.ok) { if (r.body) await r.body.cancel().catch(() => {}); fail('http_error', 'Runtime responded HTTP ' + r.status, {status: r.status}); }
    return r;
  } catch (e) {
    if (e instanceof BackendError) throw e;
    fail(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'connection_error', 'Local inference request failed (' + (e?.name ?? 'Error') + ').');
  }
}
async function jsonRequest(fetchImpl, url, options) {
  const r = await request(fetchImpl, url, options);
  try { return await r.json(); } catch { fail('protocol_error', 'Runtime did not return valid JSON.'); }
}

/** SSE uses blank-line event separators and may split UTF-8/CRLF across TCP chunks. */
export async function* streamObjects(response, format, { maxBytes = 16 * 1024 * 1024, maxLine = 2 * 1024 * 1024 } = {}) {
  if (!response.body) fail('protocol_error','Expected a streaming response body.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', data = [], bytes = 0;
  function processLine(line) {
    if (line.endsWith('\r')) line = line.slice(0,-1);
    if (format === 'ndjson') return line.trim() ? line : null;
    if (line === '') { if (!data.length) return null; const joined = data.join('\n'); data = []; return joined; }
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /,''));
    return null;
  }
  function parse(payload) {
    if (payload === '[DONE]') return { done: true, payload: null };
    try { return { done: false, payload: JSON.parse(payload) }; }
    catch { fail('protocol_error','Malformed JSON in streamed model output.'); }
  }
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (value) bytes += value.byteLength;
      if (bytes > maxBytes) fail('resource_limit','Runtime stream exceeded byte budget.');
      buffer += done ? decoder.decode() : decoder.decode(value, {stream:true});
      let at;
      while ((at = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0,at); buffer = buffer.slice(at+1);
        if (line.length > maxLine) fail('resource_limit','Runtime stream line exceeded budget.');
        const payload = processLine(line);
        if (payload !== null) { const p = parse(payload); if (p.done) return; yield p.payload; }
      }
      if (buffer.length > maxLine) fail('resource_limit','Runtime stream line exceeded budget.');
      if (done) break;
    }
    if (buffer) {
      const payload = processLine(buffer);
      if (payload !== null) { const p = parse(payload); if (!p.done) yield p.payload; }
    }
    if (format === 'sse' && data.length) { const p = parse(data.join('\n')); if (!p.done) yield p.payload; }
  } catch (e) {
    if (e instanceof BackendError) throw e;
    fail(e?.name === 'AbortError' || e?.name === 'TimeoutError' ? 'timeout' : 'protocol_error', 'Runtime stream stopped before completion.');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

function usageOf(data = {}) {
  return {
    promptTokens: COUNT(data.prompt_tokens), outputTokens: COUNT(data.completion_tokens),
    reasoningTokens: COUNT(data.completion_tokens_details?.reasoning_tokens)
  };
}
function metricsOf({elapsed, first, usage, promptMs = null, decodeMs = null, loadMs = null, providerMs = null, timingsSource = null, promptEvalTokens = usage.promptTokens, outputEvalTokens = usage.outputTokens}) {
  return {
    elapsedMs: elapsed, ttftMs: first, ttftDefinition:'first text, reasoning, or tool delta (network included)',
    promptMs, decodeMs, loadMs, providerMs, timingsSource, promptEvalTokens, outputEvalTokens,
    promptTokensPerSecond: ratio(promptEvalTokens, promptMs),
    generationTokensPerSecond: ratio(outputEvalTokens, decodeMs),
    endToEndOutputTokensPerSecond: ratio(usage.outputTokens, elapsed),
    meanDecodeMsPerToken: outputEvalTokens > 0 && decodeMs !== null ? decodeMs / outputEvalTokens : null,
    interTokenLatency: null, // SSE frames can contain >1 token; not a per-token observation.
  };
}
function configKeys(config, allowed) {
  for (const key of Object.keys(config ?? {})) if (!allowed.includes(key)) fail('unsupported_parameter','Backend cannot apply ' + key);
}
const chatOptions = ['temperature','top_p','seed','maxTokens','stop'];
const llamaChatOptions=[...chatOptions,'top_k','thinking'];
function commonBody(model, req) {
  validModel(model);
  if (!Array.isArray(req.messages) || !req.messages.length) fail('invalid_config','messages must be a nonempty array.');
  const body = {model,messages:req.messages,stream:true};
  for (const key of ['temperature','top_p','seed','stop']) if (req[key] !== undefined) body[key] = req[key];
  body.max_tokens = int('maxTokens', req.maxTokens ?? 128,1,131072);
  if (req.tools !== undefined) body.tools = req.tools;
  if (req.toolChoice !== undefined) body.tool_choice = req.toolChoice;
  return body;
}
function updateTool(map, chunk) {
  const index = chunk.index ?? map.size;
  const c = map.get(index) ?? {id:'',type:'function',function:{name:'',arguments:''}};
  if (typeof chunk.id === 'string') c.id += chunk.id;
  if (typeof chunk.function?.name === 'string') c.function.name += chunk.function.name;
  if (typeof chunk.function?.arguments === 'string') c.function.arguments += chunk.function.arguments;
  else if (typeof chunk.function?.arguments === 'object' && chunk.function.arguments !== null) c.function.arguments += JSON.stringify(chunk.function.arguments);
  map.set(index,c);
}

export class OpenAIBackend {
  constructor(options = {}) {
    this.kind = options.kind ?? 'openai';
    this.model = options.model;
    this.baseURL = localURL(options.baseURL ?? 'http://127.0.0.1:8080');
    this.fetch = options.fetchImpl ?? globalThis.fetch;
    this.authHeaders = options.apiKey ? {authorization:'Bearer ' + options.apiKey} : {};
    this.includeUsage = options.includeUsage !== false;
    this.defaultConfig = options.config ?? {};
    this.owner = null;
  }
  get v1() { return this.baseURL.endsWith('/v1') ? this.baseURL : this.baseURL + '/v1'; }
  async probe() {
    const r = await jsonRequest(this.fetch,this.v1+'/models',{headers:this.authHeaders,timeoutMs:5000});
    if (!Array.isArray(r.data)) fail('protocol_error','/v1/models did not return a model roster.');
    const models = r.data.map(m=>m.id).filter(x=>typeof x === 'string' && !/[:/-]cloud$/i.test(x));
    return {kind:this.kind,reachable:true,models,managed:false,toolCalls:'protocol-supported, model-specific',runtimeResidency:'unknown',tunable:[]};
  }
  async load(model = this.model) {
    model = validModel(model);
    const p = await this.probe();
    if (!p.models.includes(model)) fail('not_installed','Model was not reported by the local endpoint; nothing loaded or downloaded.');
    this.model = model;
    return {managed:false,loadMs:null};
  }
  async unload() { return {ok:false,reason:'externally_owned_server'}; }
  async generate(req) {
    configKeys(req.config,[]);
    const body = commonBody(this.model,{...this.defaultConfig,...req});
    configKeys(this.defaultConfig,(this.kind.startsWith('llama.cpp')||this.kind==='mlx')?llamaChatOptions:chatOptions);
    const parameters={...this.defaultConfig,...req};
    if(parameters.top_k!==undefined||parameters.thinking!==undefined){
      if(!this.kind.startsWith('llama.cpp')&&this.kind!=='mlx')fail('unsupported_parameter','top_k and thinking require a runtime-specific request adapter.');
      if(parameters.top_k!==undefined)body.top_k=int('top_k',parameters.top_k,0,1000000);
      if(parameters.thinking!==undefined){if(typeof parameters.thinking!=='boolean')fail('invalid_config','thinking must be boolean.');body.chat_template_kwargs={enable_thinking:parameters.thinking};}
    }
    if (this.includeUsage) body.stream_options = {include_usage:true};
    let content='', reasoning='', finishReason=null, usage=usageOf(), first=null, promptMs=null, decodeMs=null, timingSource=null,promptEvalTokens=null,outputEvalTokens=null;
    const tools = new Map();
    const start = performance.now();
    const response = await request(this.fetch,this.v1+'/chat/completions',{method:'POST',headers:this.authHeaders,body,timeoutMs:req.timeoutMs,signal:req.signal});
    for await (const data of streamObjects(response,'sse')) {
      if (data.error) fail('inference_error','The runtime reported an error during generation.');
      const choice = data.choices?.[0];
      const delta = choice?.delta ?? {};
      const r = delta.reasoning_content ?? delta.reasoning ?? '';
      if (first === null && (delta.content || r || delta.tool_calls?.length)) first = performance.now()-start;
      if (typeof delta.content === 'string') content += delta.content;
      if (typeof r === 'string') reasoning += r;
      for (const t of delta.tool_calls ?? []) updateTool(tools,t);
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      if (data.usage) {const u=usageOf(data.usage);for(const key of Object.keys(u))if(u[key]!==null)usage[key]=u[key];}
      // llama.cpp exposes exact phase counters (milliseconds/tokens), not guessed text/token ratios.
      if (data.timings) {
        const t = data.timings;
        promptMs = finite(t.prompt_ms); decodeMs = finite(t.predicted_ms); timingSource='llama.cpp timings';
        promptEvalTokens=COUNT(t.prompt_n); outputEvalTokens=COUNT(t.predicted_n);
      }
    }
    if (finishReason === null && !content && !reasoning && !tools.size) fail('protocol_error','No completion was returned.');
    if (finishReason === null) fail('protocol_error','Stream ended without a completion finish reason.');
    const elapsed = performance.now()-start;
    usage.promptTokens ??= promptEvalTokens; usage.outputTokens ??= outputEvalTokens;
    const metric = metricsOf({elapsed,first,usage,promptMs,decodeMs,timingsSource:timingSource,promptEvalTokens,outputEvalTokens});
    return {text:content,reasoning,toolCalls:[...tools.values()],usage,metrics:metric,finishReason,residency:this.owner?.residency ?? 'unknown'};
  }
  async stats() { return {residency:this.owner?.residency ?? 'unknown',pid:this.owner?.child?.pid ?? null}; }
}

const ollamaKnobs = Object.freeze({contextTokens:'num_ctx',gpuLayers:'num_gpu',threads:'num_thread',batchSize:'num_batch',topK:'top_k'});
const supportedOllama = Object.keys(ollamaKnobs);
export class OllamaBackend {
  constructor(options={}) {
    this.kind='ollama'; this.model=options.model;
    this.baseURL=localURL(options.baseURL ?? 'http://127.0.0.1:11434');
    this.fetch=options.fetchImpl ?? globalThis.fetch;
    this.allowUnload=options.allowUnload===true; this.config=options.config ?? {};
    configKeys(this.config,supportedOllama);
    this.loadedByAdapter=false; this.usedExisting=false;
  }
  async probe() {
    const [tags,version] = await Promise.all([jsonRequest(this.fetch,this.baseURL+'/api/tags',{timeoutMs:5000}),jsonRequest(this.fetch,this.baseURL+'/api/version',{timeoutMs:5000})]);
    const models=(tags.models ?? []).filter(m=>typeof m.name==='string' && !m.remote_model && !m.remote_host && !/[:/-]cloud$/i.test(m.name)).map(m=>m.name);
    return {kind:this.kind,reachable:true,models,version:version.version ?? null,managed:false,toolCalls:'protocol-supported, model-specific',tunable:supportedOllama,runtimeResidency:'unknown',unloadAuthorized:this.allowUnload};
  }
  async load(model=this.model) {
    validModel(model);
    const p=await this.probe();
    if (!p.models.includes(model)) fail('not_installed','Model is not installed locally. Download explicitly outside this benchmark.');
    this.model=model;
    const ps=await this.stats();
    this.usedExisting=ps.loaded;
    this.loadedByAdapter=!ps.loaded;
    // Ollama loads on first generation; no extra hidden warm-up.
    return {managed:false,loadMs:null,preexisting:ps.loaded};
  }
  async unload() {
    if (!this.allowUnload || !this.loadedByAdapter || this.usedExisting) return {ok:false,reason:'not_owned_or_explicitly_authorized'};
    await jsonRequest(this.fetch,this.baseURL+'/api/generate',{method:'POST',body:{model:this.model,prompt:'',keep_alive:0},timeoutMs:30000});
    this.loadedByAdapter=false;
    return {ok:true};
  }
  async stats() {
    const r=await jsonRequest(this.fetch,this.baseURL+'/api/ps',{timeoutMs:5000});
    const m=(r.models ?? []).find(r=>r.name===this.model || r.model===this.model);
    const size=finite(m?.size), vram=finite(m?.size_vram);
    return {loaded:!!m,totalBytes:size,vramBytes:vram,residency:size>0 && vram!==null ? (vram===0?'cpu':vram>=size?'gpu-reported-full':'hybrid-reported'):'unknown',source:'/api/ps',contextTokens:COUNT(m?.context_length)};
  }
  async generate(req) {
    configKeys(req.config,supportedOllama);
    const c={...this.config,...req.config};
    const options={num_predict:int('maxTokens',req.maxTokens ?? 128,1,131072)};
    for (const [k,v] of Object.entries(c)) options[ollamaKnobs[k]]=int(k,v, k==='gpuLayers'?0:1);
    for (const key of ['temperature','top_p','seed','stop']) if(req[key]!==undefined) options[key]=req[key];
    if(req.top_k!==undefined)options.top_k=int('top_k',req.top_k,0,1000000);
    if (!this.model) fail('invalid_config','Model not selected.');
    // Probe each first use to reject Ollama cloud or missing model before any inference.
    if (!this.loadedByAdapter && !this.usedExisting) await this.load();
    const body={model:this.model,messages:req.messages,stream:true,options};
    if(req.thinking!==undefined){if(typeof req.thinking!=='boolean')fail('invalid_config','thinking must be boolean.');body.think=req.thinking;}
    if(req.tools!==undefined) body.tools=req.tools;
    if(req.toolChoice!==undefined) fail('unsupported_parameter','Ollama native chat does not expose tool_choice.');
    let text='',reasoning='',tools=[],first=null,last=null;
    const start=performance.now();
    const response=await request(this.fetch,this.baseURL+'/api/chat',{method:'POST',body,timeoutMs:req.timeoutMs,signal:req.signal});
    for await(const data of streamObjects(response,'ndjson')) {
      if(data.error) fail('inference_error','Ollama reported an error during generation.');
      const m=data.message??{};
      if(first===null && (m.content||m.thinking||m.tool_calls?.length)) first=performance.now()-start;
      text+=m.content??''; reasoning+=m.thinking??'';
      for(const t of m.tool_calls??[]) tools.push({id:t.id??'call_'+tools.length,type:'function',function:{name:t.function?.name,arguments:typeof t.function?.arguments==='string'?t.function.arguments:JSON.stringify(t.function?.arguments??{})}});
      if(data.done) last=data;
    }
    if(!last) fail('protocol_error','Ollama stream ended without done=true.');
    const elapsed=performance.now()-start;
    const ns=(v)=>finite(v)===null?null:v/1e6;
    const usage={promptTokens:COUNT(last.prompt_eval_count),outputTokens:COUNT(last.eval_count),reasoningTokens:null};
    const metrics=metricsOf({elapsed,first,usage,promptMs:ns(last.prompt_eval_duration),decodeMs:ns(last.eval_duration),loadMs:ns(last.load_duration),providerMs:ns(last.total_duration),timingsSource:'Ollama reported nanoseconds'});
    return {text,reasoning,toolCalls:tools,usage,metrics,finishReason:last.done_reason??null,residency:'unknown'};
  }
}

export async function inspectExecutable(file,{execImpl=exec,environment=childEnvironment()}={}) {
  try { const r=await execImpl(file,['--help'],{timeout:12000,maxBuffer:2*1024*1024,env:environment}); return String(r.stdout??'')+'\n'+String(r.stderr??''); }
  catch(e) { if(e.stdout||e.stderr) return String(e.stdout??'')+'\n'+String(e.stderr??''); fail('runtime_missing','Runtime executable is unavailable or cannot report its options.'); }
}
const llamaKnobs = Object.freeze({
  contextTokens:['--ctx-size','-c'], gpuLayers:['--n-gpu-layers','--gpu-layers','-ngl'],threads:['--threads','-t'],
  batchSize:['--batch-size','-b'],microbatchSize:['--ubatch-size','-ub'],
  cacheTypeK:['--cache-type-k','-ctk'],cacheTypeV:['--cache-type-v','-ctv'],
  flashAttention:['--flash-attn','-fa'],splitMode:['--split-mode','-sm'],tensorSplit:['--tensor-split','-ts'],
  noMmap:['--no-mmap']
});
const mlxKnobs=Object.freeze({maxKvSize:['--max-kv-size'],prefillStepSize:['--prefill-step-size'],cacheTypeK:['--kv-bits']});
function hasFlag(help,flag) {
  const escaped=flag.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
  return new RegExp('(?:^|[\\s,])'+escaped+'(?=[\\s,=]|$)','m').test(help);
}
export function supportedLaunchKnobs(kind,help) {
  const map=kind==='mlx'?mlxKnobs:llamaKnobs;
  return Object.entries(map).filter(([,f])=>f.some(flag=>hasFlag(help,flag))).map(([k])=>k);
}
function flagValue(key,value,kind) {
  if (['contextTokens','threads','batchSize','microbatchSize','maxKvSize','prefillStepSize'].includes(key)) return String(int(key,value,1,2**20));
  if (key==='gpuLayers') return String(int(key,value,0,10000));
  if(kind==='mlx' && key==='cacheTypeK') return String(int(key,value,2,16));
  if(['cacheTypeK','cacheTypeV'].includes(key)) {
    if (!['f32','f16','bf16','q8_0','q5_1','q5_0','q4_1','q4_0','iq4_nl'].includes(value)) fail('invalid_config','Invalid llama.cpp KV cache type.'); return value;
  }
  if(key==='flashAttention') {
    if(!['on','off','auto'].includes(value)) fail('invalid_config','flashAttention must be on/off/auto.'); return value;
  }
  if(key==='splitMode') { if(!['none','layer','row','tensor'].includes(value)) fail('invalid_config','Invalid splitMode.');return value; }
  if(key==='tensorSplit') { if(typeof value!=='string'||!/^\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?)*$/.test(value))fail('invalid_config','tensorSplit must be a comma-separated list of nonnegative weights.'); return value; }
  if(key==='noMmap') {if(typeof value!=='boolean')fail('invalid_config','noMmap must be boolean.');return value;}
  fail('unsupported_parameter','Cannot configure '+key);
}
export function buildLaunchArgs(kind,help,config,{dory2Capability}={}) {
  const requested={...(config??{})};let overrides=[];
  if(Object.hasOwn(requested,'doryLoops')||Object.hasOwn(requested,'doryKvMode')){
    try{validateDory2Launch(requested);}catch(error){fail('invalid_config',error.message);}
    if(kind!=='llama.cpp'||!verifiedDory2Capability(dory2Capability)||!exactDory2InitialConfig(requested)||requested.gpuLayers!==10000||(requested.cacheTypeK??'f16')!=='f16'||(requested.cacheTypeV??'f16')!=='f16'||requested.contextTokens!==DORY2_TEST_CONTEXT||!(hasFlag(help,'--parallel')||hasFlag(help,'-np')))fail('unsupported_parameter','Dory2 requires a separately verified native runtime and exact bounded initial full CUDA single-sequence F16 configuration');
    try{overrides=dory2OverrideArgs(requested,help);}catch(error){fail('unsupported_parameter',error.message);}
    delete requested.doryLoops;delete requested.doryKvMode;
  }
  configKeys(requested,supportedLaunchKnobs(kind,help));
  const map=kind==='mlx'?mlxKnobs:llamaKnobs;
  const args=[];
  for(const [key,value] of Object.entries(requested)) {
    const flag=map[key].find(f=>hasFlag(help,f));
    const v=flagValue(key,value,kind);
    if(key==='noMmap'){if(v)args.push(flag);continue;}
    // Older llama.cpp uses a bare --flash-attn switch. Do not send on/off/auto unless its help explicitly advertises these values.
    if(key==='flashAttention'&&!help.split('\n').some(l=>l.includes(flag)&&/(on.*off|off.*on|auto)/i.test(l))){
      if(value==='on'){args.push(flag);continue;}
      fail('unsupported_parameter','This llama.cpp help only advertises a bare flash-attention switch. Omit it for the default.');
    }
    args.push(flag,v);
  }
  return [...args,...overrides];
}
function freePort(){return new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});}
async function stopChild(child) {
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  await new Promise((resolve,reject)=>{
    let timer,deadline;
    const finish=()=>{clearTimeout(timer);clearTimeout(deadline);resolve();};
    child.once('exit',finish);child.once('error',finish);
    timer=setTimeout(()=>{try{child.kill('SIGKILL');}catch{}},3000);
    deadline=setTimeout(()=>{child.removeListener('exit',finish);child.removeListener('error',finish);reject(new BackendError('cleanup_failed','Managed process could not be verified stopped.'));},8000);
    if(!child.kill('SIGTERM'))finish();
  });
}
function parseResidency(log) {
  const matches=[...log.matchAll(/offloaded\s+(\d+)\s*\/\s*(\d+)\s+layers to GPU/gi)];
  const m=matches.at(-1);
  if(!m)return 'unknown';
  return Number(m[1])===0?'cpu-weights-reported':Number(m[1])===Number(m[2])?'gpu-reported-full':'hybrid-reported';
}

export class ManagedServerBackend extends OpenAIBackend {
  constructor(options={}) {
    super({...options,baseURL:'http://127.0.0.1:1'});
    this.binary=options.binary??(this.kind==='mlx'?'mlx_lm.server':'llama-server');
    this.modelPath=options.modelPath;
    this.launchConfig=options.config??{};
    this.defaultConfig={};
    this.startTimeoutMs=options.startTimeoutMs??180000;
    this.execImpl=options.execImpl??exec;
    this.spawnImpl=options.spawnImpl??spawn;
    this.requestedModel=options.model??'badgr-local-model';
    this.model=this.requestedModel;
    this.child=null;this.logs='';this.lastStartupFailure=null;this.help=null;this.residency='unknown';
    this.acceleration=options.acceleration??'auto';this.devices=null;this.exitHook=null;
    try{const profile=validateEngineProfile(this.kind,options.engineProfile,options.optimization,{managed:true});this.engine=profile.engine;this.optimization=profile.optimization;}catch(e){fail('invalid_config',e.message);}
    this.strictGpu=options.strictGpu===true;
    if(options.strictGpu!==undefined&&typeof options.strictGpu!=='boolean'||this.strictGpu&&this.acceleration!=='cuda')fail('invalid_config','Strict GPU proof is supported only for the explicit CUDA adapter');
    if(this.strictGpu&&process.platform==='win32')fail('unsupported_runtime','Strict CUDA cannot verify driver-controlled system memory fallback on Windows');
    this.engineVersion=undefined;this.optimizationStage=null;this.lastOptimization=null;
    this.dory2ArtifactReceipt=options.dory2ArtifactReceipt;this.dory2Capability=null;this.dory2Config=null;this.dory2Logs='';this.dory2Overflow=false;this.dory2Ready=false;
    this.onChildSpawn=typeof options.onChildSpawn==='function'?options.onChildSpawn:null;
    this.generalIntelligence=options.generalIntelligence===true;
    this.pythonCodingReference=options.pythonCodingReference===true;this.pythonWatchdog=options.pythonWatchdog;this.pythonArtifactReceipt=options.pythonArtifactReceipt;
    if(this.pythonCodingReference&&(!this.strictGpu||this.kind!=='llama.cpp'||!this.onChildSpawn||!this.pythonWatchdog||this.optimization.mode!=='none'||!path.isAbsolute(this.binary)||this.generalIntelligence||options.dualAgenticReference===true))fail('invalid_config','Python coding requires exclusive exact owned guarded CUDA native reference runtime');
    this.closedBook=this.generalIntelligence||this.pythonCodingReference;
    this.dualAgenticReference=options.dualAgenticReference===true;
    if(this.dualAgenticReference&&(!this.strictGpu||this.kind!=='llama.cpp'||!this.onChildSpawn||this.optimization.mode!=='none'||!path.isAbsolute(this.binary)||this.generalIntelligence))fail('invalid_config','Dual Agentic requires exact owned guarded CUDA native reference runtime');
    if(this.generalIntelligence&&(!this.strictGpu||this.kind!=='llama.cpp'||!this.onChildSpawn||this.optimization.mode!=='none'||!path.isAbsolute(this.binary)))fail('invalid_config','General requires exact owned guarded CUDA reference runtime');
    this.generalProof=null;this.generalUnsafe=false;this.generalMarker=null;this.generalMarkerBuffer='';this.generalLaunch=null;
  }
  async probe() {
    const environment=this.closedBook||this.dualAgenticReference?closedBookNativeEnvironment(this.binary):childEnvironment();
    this.help??=await inspectExecutable(this.binary,{execImpl:this.execImpl,environment});
    if(this.kind!=='mlx'&&this.devices===null&&hasFlag(this.help,'--list-devices')){
      try{const r=await this.execImpl(this.binary,['--list-devices'],{timeout:8000,maxBuffer:256000,env:environment});this.devices=String(r.stdout??'')+'\n'+String(r.stderr??'');}catch{this.devices='';}
    }
    if(this.engineVersion===undefined){try{const r=await this.execImpl(this.binary,['--version'],{timeout:5000,maxBuffer:256000,env:environment});this.engineVersion=this.kind==='mlx'?String(r.stdout??'').trim().slice(0,180)||null:parseLlamaVersion(String(r.stdout??'')+'\n'+String(r.stderr??''));}catch{this.engineVersion=null;}}
    return {engine:installedEngineCapabilities({...this.engine,version:this.engineVersion},this.help),strictGpu:this.strictGpu,optimization:this.optimizationStage?.info()??this.lastOptimization,kind:this.kind,reachable:true,managed:true,models:this.child?[this.model]:[],tunable:supportedLaunchKnobs(this.kind,this.help),toolCalls:'protocol-supported, model-specific',runtimeResidency:this.residency,accelerationRequested:this.acceleration,deviceListReported:this.devices!==null&&this.devices.length>0};
  }
  async load(model=this.requestedModel,config=this.launchConfig,{signal}={}) {
    this.lastStartupFailure=null;
    if(this.pythonCodingReference){await checkPythonNativeGuard(this.pythonWatchdog,null,'prelaunch');signal=AbortSignal.any([this.pythonWatchdog.signal,...(signal?[signal]:[])]);if(model!==this.requestedModel)fail('invalid_config','Python exact requested model alias required');await verifyPythonNativeArtifact(this.pythonArtifactReceipt,{watchdog:this.pythonWatchdog,file:this.modelPath,signal});}
    if(!this.modelPath||!path.isAbsolute(this.modelPath)) fail('invalid_config','Managed runtimes require an absolute local modelPath; no remote repository is permitted.');
    const s=await stat(this.modelPath).catch(()=>null);
    if(!s || (this.kind==='mlx'?!s.isDirectory():!s.isFile())) fail('not_installed','Local model artifact not found.');
    if(this.kind==='mlx'){
      // MLX auto-loading custom Hub code must be explicitly opted into by a separate app;
      // refuse known auto_map/custom code in local config before process launch.
      const cfg=JSON.parse(await readFile(path.join(this.modelPath,'config.json'),'utf8').catch(()=>'{ "auto_map": "unknown" }'));
      const tokenizerCfg=JSON.parse(await readFile(path.join(this.modelPath,'tokenizer_config.json'),'utf8').catch(()=>'{}'));
      if(cfg.auto_map||cfg.model_file||tokenizerCfg.auto_map||tokenizerCfg.model_file)fail('unsafe_model','Custom model/tokenizer code or missing config.json; managed MLX will not launch it.');
    }
    await this.probe();
    if(signal?.aborted)fail('cancelled','Runtime launch cancelled.');
    config={...this.launchConfig,...config};
    let strictArgs=[];
    if(this.kind!=='mlx'){
      const a=this.acceleration;
      if(!['auto','cpu','cuda','metal','vulkan','rocm'].includes(a))fail('unsupported_parameter','Unknown acceleration target.');
      if(a==='cpu'){
        if(config.gpuLayers!==undefined&&config.gpuLayers!==0)fail('invalid_config','CPU baseline requires gpuLayers=0.');
        config.gpuLayers=0;
        for(const f of ['--device','--no-kv-offload','--no-op-offload'])if(!hasFlag(this.help,f))fail('unsupported_runtime','Strict CPU mode requires '+f+' to avoid hidden GPU compute/KV offload; use auto with unknown residency if these flags are not available.');
      }else if(a!=='auto'){
        const detected=parseLlamaDevices(this.devices);
        if(detected?.[a]!==true)fail('unsupported_runtime','Requested acceleration not reported by installed binary --list-devices: '+a);
        if(config.gpuLayers===0)fail('invalid_config','GPU acceleration requested with zero GPU layers.');
        if(this.strictGpu){try{strictArgs=strictCudaDeviceArgs(this.help,this.devices,config);}catch(e){fail('unsupported_runtime',e.message);}if(config.gpuLayers===undefined)config.gpuLayers=999;}
      }
    }
    const typedDory=Object.hasOwn(config,'doryLoops')||Object.hasOwn(config,'doryKvMode');
    this.dory2Capability=null;this.dory2Config=null;this.dory2Logs='';this.dory2Overflow=false;this.dory2Ready=false;
    if(typedDory){
      if(!this.strictGpu||this.acceleration!=='cuda'||this.optimization.mode!=='none'||!exactDory2InitialConfig(config)||!await revalidateDory2ArtifactReceipt(this.dory2ArtifactReceipt,this.modelPath))fail('unsupported_runtime','Dory2 requires exact scheduled full-SHA artifact receipt, strict CUDA and approved configuration');
      const execText=async(file,args)=>{const r=await this.execImpl(file,args,{timeout:5000,maxBuffer:256000,env:childEnvironment()});return String(r.stdout??'')+'\n'+String(r.stderr??'');};
      this.dory2Capability=await detectDory2Capability({binary:this.binary,version:this.engineVersion,platform:process.platform,architecture:process.arch,cuda:parseLlamaDevices(this.devices)?.cuda,exec:execText,signal});
      if(!verifiedDory2Capability(this.dory2Capability))fail('unsupported_runtime','Fresh exact Dory2 native engine/dependency proof unavailable');
      this.dory2Config={doryLoops:config.doryLoops,doryKvMode:config.doryKvMode};
    }
    let generalArgs=[],generalCapability=null;
    if(this.closedBook){
      try{generalArgs=(this.pythonCodingReference?pythonNativeLaunchArgs:generalNativeLaunchArgs)(this.help,strictArgs,config);generalCapability=await detectLfm3Capability({binary:this.binary,version:this.engineVersion,platform:process.platform,architecture:process.arch,cuda:true,exec:async(file,args)=>{const r=await this.execImpl(file,args,{timeout:8000,maxBuffer:256000,env:closedBookNativeEnvironment(this.binary)});return String(r.stdout??'');}});if(!verifiedLfm3Capability(generalCapability))throw Error('Official b13688 native runtime re-verification failed');}catch(e){fail('unsupported_runtime',e.message);}
    }
    const knobs=buildLaunchArgs(this.kind,this.help,config,{dory2Capability:this.dory2Capability});
    await this.unload();
    const port=await freePort();
    this.baseURL='http://127.0.0.1:'+port;
    this.logs='';this.residency='unknown';this.generalProof=null;this.generalUnsafe=false;this.generalMarker=null;this.generalMarkerBuffer='';this.generalLaunch=null;
    let args;
    if(this.kind==='mlx'){
      for(const f of ['--model','--host','--port']) if(!hasFlag(this.help,f))fail('unsupported_runtime','MLX executable does not expose '+f);
      args=['--model',this.modelPath,'--host','127.0.0.1','--port',String(port),...knobs];
      this.authHeaders={}; // MLX's common server script is loopback-only and does not offer API keys.
    }else{
      for(const f of ['--host','--port','--api-key'])if(!hasFlag(this.help,f))fail('unsupported_runtime','llama.cpp executable does not expose '+f);
      const key=randomBytes(24).toString('hex');
      args=['-m',this.modelPath,'--host','127.0.0.1','--port',String(port),'--api-key',key];
      if(hasFlag(this.help,'--jinja'))args.push('--jinja');
      if(hasFlag(this.help,'--parallel'))args.push('--parallel','1');
      else if(hasFlag(this.help,'-np'))args.push('-np','1');
      if(hasFlag(this.help,'--alias'))args.push('--alias',this.requestedModel);
      if(config.contextTokens===undefined){
        const f=llamaKnobs.contextTokens.find(x=>hasFlag(this.help,x));
        if(!f)fail('unsupported_runtime','llama.cpp cannot explicitly bound context.');
        args.push(f,'4096');
      }
      if(this.acceleration==='cpu')args.push('--device','none','--no-kv-offload','--no-op-offload');
      if(this.strictGpu)args.push(...strictArgs);
      if(hasFlag(this.help,'--offline'))args.push('--offline');
      args.push(...knobs,...generalArgs);this.authHeaders={authorization:'Bearer '+key};
    }
    this.lastOptimization=null;
    if(this.optimization.mode!=='none'){
      try{this.optimizationStage=await prepareSsdOptimization(this.optimization,installedEngineCapabilities({...this.engine,version:this.engineVersion},this.help),{execImpl:this.execImpl});args.push(...this.optimizationStage.args);}
      catch(e){fail('unsupported_parameter',e.message);}
    }
    const start=performance.now(),binary=this.binary.includes('/')&&!path.isAbsolute(this.binary)?path.resolve(this.binary):this.binary;
    const launch=this.closedBook?await closedBookLaunch(binary,args):this.optimizationStage?.wrap(binary,args)??{binary,args};
    if(this.closedBook)this.generalLaunch=launch;
    // Managed launch configuration cannot be silently overridden by inherited runtime argument variables.
    const environment=this.closedBook?closedBookLauncherEnvironment():this.dualAgenticReference?closedBookNativeEnvironment(this.binary):childEnvironment();
    for(const key of Object.keys(environment))if(/^LLAMA_ARG_/i.test(key)||key==='GGML_CUDA_ENABLE_UNIFIED_MEMORY')delete environment[key];
    if(this.kind==='mlx'){environment.HF_HUB_OFFLINE='1';environment.TRANSFORMERS_OFFLINE='1';}
    if(this.dory2Config&&(!await revalidateDory2ArtifactReceipt(this.dory2ArtifactReceipt,this.modelPath)||signal?.aborted))fail('unsupported_runtime','Dory2 exact artifact identity changed or launch cancelled');
    if(this.pythonCodingReference){await verifyPythonNativeArtifact(this.pythonArtifactReceipt,{watchdog:this.pythonWatchdog,file:this.modelPath,signal});await checkPythonNativeGuard(this.pythonWatchdog,null,'prelaunch');}
    const startup=startupCollector();
    try{this.child=this.spawnImpl(launch.binary,launch.args,{stdio:['ignore','pipe','pipe'],windowsHide:true,env:environment,...(this.optimizationStage?{cwd:this.optimizationStage.cwd}:{})});}
    catch(e){this.lastStartupFailure=nativeStartupDiagnostic({collector:startup,engineFamily:this.kind,engineVersion:this.engineVersion,spawnError:typeof e?.code==='string'?e.code:'OTHER',elapsedMs:performance.now()-start});await this.unload();fail('launch_failed','Managed runtime process could not start.',{startupFailure:this.lastStartupFailure});}
    const child=this.child;
    this.exitHook=()=>{try{child.kill('SIGKILL');}catch{}};process.once('exit',this.exitHook);
    let spawnError=false,spawnCode=null,closed=false;
    child.once('error',e=>{spawnError=true;spawnCode=typeof e?.code==='string'?e.code:'OTHER';});
    child.once('close',()=>{closed=true;startup.end();});
    const append=c=>{if(this.closedBook&&!this.generalMarker){this.generalMarkerBuffer=(this.generalMarkerBuffer+String(c)).slice(0,16384);this.generalMarker=parseClosedBookMarker(this.generalMarkerBuffer);}if(this.dory2Config){const part=String(c);if(this.dory2Logs.length+part.length>2*1024*1024)this.dory2Overflow=true;else if(!this.dory2Overflow)this.dory2Logs+=part;}this.logs=(this.logs+String(c)).slice(-256000);const reported=parseResidency(this.logs);if(reported!=='unknown'||!this.strictGpu)this.residency=reported;if(this.strictGpu&&strictCudaResidency(this.logs).state==='rejected'){this.residency='unsafe-host-fallback';if(this.closedBook)this.generalUnsafe=true;}if(this.acceleration==='cpu'&&this.residency==='cpu-weights-reported')this.residency='cpu-configured-weights-reported';};
    child.stdout?.on('data',append); child.stderr?.on('data',c=>{startup.observe(c);append(c);});
    try{
      this.onChildSpawn?.(child);
      this.optimizationStage?.startMonitor(()=>{try{child.kill('SIGKILL');}catch{}});

      while(performance.now()-start<this.startTimeoutMs){
        if(signal?.aborted)fail('cancelled','Runtime launch cancelled.');
        if(this.optimizationStage?.alarm())fail('resource_limit',this.optimizationStage.alarm());
        if(spawnError||child.exitCode!==null||child.signalCode!==null){
          // Exit can precede stderr close; a bounded drain improves completeness
          // without turning a truncated or still-running capture into proof.
          if(!closed&&!signal?.aborted)await Promise.race([new Promise(r=>child.once('close',r)),sleep(100)]);
          fail('launch_failed','Managed runtime exited before readiness.');
        }
        if(this.strictGpu&&strictCudaResidency(this.logs).state==='rejected')fail('unsafe_residency',strictCudaResidency(this.logs).reason);
        if(this.dory2Config&&(this.dory2Overflow||dory2NativeLoadEvidence(this.dory2Logs,this.dory2Config).state==='rejected'))fail('unsafe_residency','Dory2 recurrent CUDA residency rejected or bounded log evidence exhausted');
        try{
          const list=await OpenAIBackend.prototype.probe.call(this);
          if((list.models.length||this.kind==='mlx') && !spawnError && child.exitCode===null){
            // MLX legacy server advertises cached models; default_model maps to explicit CLI --model.
            // Never select an unrelated first cached model. If explicit absolute model path is reported, use only it.
            if(this.kind==='mlx')this.model=list.models.includes(this.modelPath)?this.modelPath:'default_model';
            else if(list.models.includes(model))this.model=model;
            else if(list.models.length===1)this.model=list.models[0];
            else fail('protocol_error','Owned server returned an ambiguous model list.');
            // Strict CUDA requires actual full layer and model/KV allocation evidence.
            if(this.strictGpu){const proof=strictCudaResidency(this.logs);if(proof.state==='rejected')fail('unsafe_residency',proof.reason);if(proof.state!=='verified'){await sleep(250);continue;}this.residency='gpu-reported-full';}
            let dory2NativeEvidence=null;
            if(this.dory2Config){const evidence=dory2NativeLoadEvidence(this.dory2Logs,this.dory2Config);if(this.dory2Overflow||evidence.state==='rejected')fail('unsafe_residency','Dory2 recurrent CUDA residency rejected');if(evidence.state!=='verified'){await sleep(250);continue;}this.dory2Ready=true;dory2NativeEvidence={...evidence,capability:this.dory2Capability};}
            if(this.closedBook){
              try{
                if(this.generalUnsafe||this.model!==this.requestedModel)throw Error('General native model alias or residency unavailable');
                const isolation=await verifyClosedBookProcess({child,launch:this.generalLaunch,marker:this.generalMarker,port,signal});
                const props=await jsonRequest(this.fetch,this.baseURL+'/props',{headers:this.authHeaders,timeoutMs:5000,signal});
                const defaults=(this.pythonCodingReference?verifyPythonNativeDefaults:verifyGeneralDefaults)(props,{alias:this.model,modelPath:this.modelPath,isolation});
                this.generalProof={isolation,defaults,capability:generalCapability,port,residencyProof:strictCudaResidency(this.logs)};
              }catch(e){fail('unsupported_runtime',e.message);}
            }
            this.owner=this;startup.end();
            return {...(this.generalProof?{[this.pythonCodingReference?'pythonCodingEvidence':'generalEvidence']:{isolation:this.generalProof.isolation,defaults:this.generalProof.defaults,capability:this.generalProof.capability}}:{}),...(dory2NativeEvidence?{dory2NativeEvidence}:{}),engine:{...this.engine,version:this.engineVersion},strictGpu:this.strictGpu,optimization:this.optimizationStage?.info()??null,managed:true,loadMs:performance.now()-start,residency:this.residency,model:this.model,config:{...config},command:{binary:this.binary,args:args.map((v,i)=>args[i-1]==='--api-key'?'<runtime-generated-key>':v)}};
          }
        }catch(e){if(['launch_failed','unsafe_residency','resource_limit'].includes(e.code)||this.closedBook&&e.code==='unsupported_runtime')throw e;}
        await sleep(250);
      }
      fail('timeout',this.strictGpu?'Strict CUDA readiness could not establish complete GPU layer/model/KV evidence within the startup budget.':'Managed runtime did not become ready within the startup budget.');
    }catch(e){
      if(['launch_failed','timeout','cancelled','resource_limit','unsafe_residency'].includes(e?.code)){
        this.lastStartupFailure=nativeStartupDiagnostic({collector:startup,engineFamily:this.kind,engineVersion:this.engineVersion,child,spawnError:spawnCode,code:e.code,elapsedMs:performance.now()-start});
        e.details={startupFailure:this.lastStartupFailure};
      }
      await this.unload();throw e;
    }
  }
  startupFailureEvidence(){return this.lastStartupFailure;}
  async unload(){const c=this.child;await stopChild(c);this.child=null;this.owner=null;if(this.exitHook){process.removeListener('exit',this.exitHook);this.exitHook=null;}if(this.optimizationStage){this.lastOptimization=await this.optimizationStage.close();if(c?.signalCode==='SIGXFSZ'||(c?.exitCode!==null&&c?.exitCode!==undefined&&c.exitCode!==0))this.lastOptimization={...this.lastOptimization,valid:false,reason:'Owned optimization process exited abnormally; cache save not confirmed'};this.optimizationStage=null;}return {ok:this.lastOptimization?.valid!==false,optimization:this.lastOptimization};}
  dory2Evidence(){if(!this.dory2Config)return null;if(this.dory2Overflow)return {state:'rejected',reason:'Dory2 bounded native log evidence exhausted'};const evidence=dory2NativeLoadEvidence(this.dory2Logs,this.dory2Config);return this.dory2Ready&&evidence.state!=='verified'?{state:'rejected',reason:'Dory2 effective loop/cache or CUDA recurrent residency proof lost'}:evidence;}
  async stats(){const dory=this.dory2Evidence(),general=this.closedBook?(this.generalUnsafe?{state:'rejected',reason:'General native fallback observed'}:this.generalProof?.residencyProof??null):null;return {residency:this.residency,pid:this.child?.pid??null,loaded:!!this.child,strictGpu:this.strictGpu,strictCudaEvidence:this.strictGpu?(general??dory??strictCudaResidency(this.logs)):null,...(dory?{dory2NativeEvidence:dory}:{}),engine:{...this.engine,version:this.engineVersion},optimization:this.optimizationStage?.info()??this.lastOptimization,source:'llama.cpp startup logs when available'};}
  async generateGeneral(id,{timeoutMs=30000,signal}={}){
    if(!this.generalIntelligence||!this.generalProof||!this.child||this.generalUnsafe||this.residency!=='gpu-reported-full')fail('unsupported_runtime','Owned isolated General runtime unavailable');
    const verify=()=>verifyClosedBookProcess({child:this.child,launch:this.generalLaunch,marker:this.generalMarker,port:this.generalProof.port,previousStart:this.generalProof.isolation.processStart,signal});
    await verify();
    const body=buildGeneralRequest(id,this.model);assertGeneralRequest(id,body);
    const start=performance.now(),response=await request(this.fetch,this.v1+'/chat/completions',{method:'POST',headers:this.authHeaders,body,timeoutMs,signal});
    let text='',finish=null,alias=false,promptTokens=null,outputTokens=null,reasoning=false;
    const returnedTools=new Set();
    for await(const data of streamObjects(response,'sse')){
      if(data.error)fail('inference_error','General native model returned an error');
      if(data.model!==undefined){if(data.model!==this.model)fail('protocol_error','Wrong General response model identity');alias=true;}
      if(Array.isArray(data.choices)&&data.choices.length>1)fail('protocol_error','Unexpected multiple General responses');
      const choice=data.choices?.[0],delta=choice?.delta??{};
      if(choice?.index!==undefined&&choice.index!==0)fail('protocol_error','Unexpected General choice index');
      if(delta.reasoning_content||delta.reasoning)reasoning=true;
      if(typeof delta.content==='string')text+=delta.content;
      if(delta.tool_calls!==undefined){if(!Array.isArray(delta.tool_calls))fail('protocol_error','Malformed General tool-shaped output');for(const t of delta.tool_calls)returnedTools.add(t?.index??returnedTools.size);}
      if(choice?.finish_reason)finish=choice.finish_reason;
      if(data.timings){promptTokens=COUNT(data.timings.prompt_n);outputTokens=COUNT(data.timings.predicted_n);}
    }
    const elapsedMs=performance.now()-start;
    await verify();if(this.generalUnsafe||reasoning||!alias||!Number.isSafeInteger(promptTokens)||promptTokens<=0||!Number.isSafeInteger(outputTokens)||outputTokens>256||finish==='length'&&outputTokens!==256||!['stop','length','tool_calls'].includes(finish)||finish==='tool_calls'&&!returnedTools.size||returnedTools.size&&finish!=='tool_calls'||Buffer.byteLength(text,'utf8')>65536)fail('protocol_error','General native generation/configuration evidence incomplete');
    return {actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:returnedTools.size,responseModel:this.model,finishReason:finish,text,elapsedMs};
  }
  async generatePythonCoding(id,opts={}){
    if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['timeoutMs','signal'].includes(k)))fail('invalid_config','Python native request accepts only timeout/signal');const {timeoutMs=30000,signal}=opts;
    if(!this.pythonCodingReference||this.generalIntelligence||!this.generalProof||!this.child||this.owner!==this||this.generalUnsafe||this.residency!=='gpu-reported-full'||!verifiedLfm3Capability(this.generalProof.capability))fail('unsupported_runtime','Owned isolated Python native runtime unavailable');
    if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)fail('invalid_config','Invalid Python coding request timeout');
    const child=this.child,guard=this.pythonWatchdog,proof=this.generalProof,stop=AbortSignal.any([guard.signal,AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
    const verify=async()=>{stop.throwIfAborted();if(this.child!==child||this.generalProof!==proof||this.generalUnsafe||this.owner!==this||this.model!==this.requestedModel||this.baseURL!=='http://127.0.0.1:'+proof.port)fail('unsupported_runtime','Python native process identity/residency changed');return verifyClosedBookProcess({child,launch:this.generalLaunch,marker:this.generalMarker,port:proof.port,previousStart:proof.isolation.processStart,signal:stop});};
    await verifyPythonNativeArtifact(this.pythonArtifactReceipt,{watchdog:guard,file:this.modelPath,signal:stop});const before=await verify(),preGuard=await checkPythonNativeGuard(guard,child,'inference'),body=buildPythonCodingRequest(id,this.model);assertPythonCodingRequest(id,body);stop.throwIfAborted();
    const start=performance.now(),r=await request(this.fetch,this.v1+'/chat/completions',{method:'POST',headers:this.authHeaders,body,timeoutMs,signal:stop});
    let parsed;try{parsed=await readPythonNativeResponse(r,{alias:this.model,signal:stop});}catch(e){fail('protocol_error',e.message);}
    const elapsedMs=performance.now()-start;await verifyPythonNativeArtifact(this.pythonArtifactReceipt,{watchdog:guard,file:this.modelPath,signal:stop});const after=await verify(),postGuard=await checkPythonNativeGuard(guard,child,'inference');stop.throwIfAborted();
    if(JSON.stringify(before)!==JSON.stringify(after)||!Number.isFinite(elapsedMs)||elapsedMs<=0)fail('protocol_error','Python native isolation or response timing evidence changed');
    const response={actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,responseModel:this.model,elapsedMs,...parsed};
    return {response,receipt:pythonNativeReceipt({caseId:id,alias:this.model,response,preGuard,postGuard,isolation:after})};
  }
  async generate(req){if(this.pythonCodingReference)fail('unsupported_parameter','Python admits only its exact closed-book coding request');if(this.generalIntelligence)fail('unsupported_parameter','General admits only its exact closed-book request');if(!this.child||this.child.exitCode!==null)fail('not_loaded','Managed runtime must be loaded first.');if(this.optimizationStage?.alarm())fail('resource_limit',this.optimizationStage.alarm());if(this.strictGpu&&strictCudaResidency(this.logs).state==='rejected'||this.dory2Config&&this.dory2Evidence()?.state!=='verified'){await this.unload();fail('unsafe_residency','Host residency or fallback reported during strict CUDA generation');}return super.generate(req);}
}

/** Wrap upstream Badgr LlamaCppRuntime without changing its existing workflow. */
export class UpstreamLlamaBackend extends OpenAIBackend {
  constructor(options={}) {
    if(!options.runtime || typeof options.runtime.load!=='function')fail('invalid_config','An upstream LlamaCppRuntime instance is required.');
    super({...options,kind:'llama.cpp-upstream',baseURL:options.runtime.baseUrl});
    this.runtime=options.runtime;
    this.allowManagedLoad=options.allowManagedLoad===true;
    this.allowUnload=options.allowUnload===true;
    this.ownsModel=false;
  }
  refresh(){this.baseURL=localURL(this.runtime.baseUrl);this.authHeaders=this.runtime.authHeaders??{};}
  async probe(){const h=await this.runtime.health();return {kind:this.kind,reachable:h.reachable,models:(await this.runtime.installedModels()).map(m=>m.name),tunable:[],managed:this.allowManagedLoad,runtimeResidency:'unknown'};}
  async load(model=this.model){
    validModel(model);
    const loaded=await this.runtime.loadedModels();
    if(loaded.some(m=>m.name===model)){this.model=model;this.refresh();return {managed:false,loadMs:null};}
    if(loaded.length)fail('resource_busy','Borrowed upstream runtime already owns another model.');
    if(!this.allowManagedLoad)fail('not_loaded','Borrowed upstream runtime requires allowManagedLoad for starting a model.');
    const start=performance.now();await this.runtime.load(model);this.model=model;this.ownsModel=true;this.refresh();
    return {managed:true,loadMs:performance.now()-start};
  }
  async unload(){
    if(!this.allowUnload||!this.ownsModel)return {ok:false,reason:'not_owned_or_explicitly_authorized'};
    await this.runtime.stop();this.ownsModel=false;return {ok:true};
  }
  async generate(req){this.refresh();return super.generate(req);}
}
export function createBackend(options={}){
  const {kind='openai'}=options;
  if(typeof kind!=='string')fail('invalid_config','Backend kind must be a registered string');
  try{validateEngineProfile(kind,options.engineProfile,options.optimization,{managed:!!options.modelPath&&!options.runtime&&(kind.startsWith('llama.cpp')||kind==='mlx')});}catch(e){fail('invalid_config',e.message);}
  if(options.strictGpu===true&&(!options.modelPath||options.runtime||!(kind==='llama.cpp-cuda'||kind==='llama.cpp'&&options.acceleration==='cuda')))fail('invalid_config','Strict GPU verification requires an owned CUDA executable');
  if(options.pythonCodingReference===true&&(!options.modelPath||options.runtime||options.strictGpu!==true||!(kind==='llama.cpp-cuda'||kind==='llama.cpp'&&options.acceleration==='cuda')))fail('invalid_config','Python native reference cannot fall back to a borrowed or non-CUDA backend');
  if(options.dualAgenticReference===true&&(!options.modelPath||options.runtime||!(kind==='llama.cpp-cuda'||kind==='llama.cpp'&&options.acceleration==='cuda')))fail('invalid_config','Dual Agentic native reference cannot fall back to a borrowed or non-CUDA backend');
  if(kind==='ollama')return new OllamaBackend(options);
  if(kind==='llama.cpp'&&options.runtime)return new UpstreamLlamaBackend(options);
  if(['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','llama.cpp-vulkan','llama.cpp-rocm'].includes(kind))return createBackend({...options,kind:'llama.cpp',acceleration:kind.split('-').at(-1)});
  if(kind==='llama.cpp'||kind==='mlx'){
    if(options.modelPath)return new ManagedServerBackend(options);
    return new OpenAIBackend({...options,kind});
  }
  if(kind==='openai'||['lm-studio','vllm','tensorrt-llm'].includes(kind))return new OpenAIBackend({...options,kind});
  fail('unsupported_backend','No installed backend adapter for '+kind);
}
