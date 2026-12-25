// SPDX-License-Identifier: Apache-2.0
// Additive, hardware-independent engine metadata/adapter registry. Detection is
// not launch admission, and never installs or executes discovered candidates.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {engineRegistry,installedEngineCapabilities} from './engine-profile.js';
import {inventoryEngineInstallations} from './engine-inventory.js';
import {supportedLaunchKnobs,createBackend} from './runtime.js';
import {parseLlamaDevices,parseLlamaVersion} from './hardware.js';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
import {stableHash} from './store.js';

const exec=promisify(execFile),HEX=/^[a-f0-9]{64}$/,ID=/^[a-z][a-z0-9.-]{0,63}$/;
const adapters=Object.freeze({
 'llama.cpp':{adapterKind:'managed',backendKinds:['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','llama.cpp-vulkan','llama.cpp-rocm'],nativeProbe:true,formats:['gguf'],guardedBackends:['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal'],protocol:'OpenAI-compatible'},
 'mlx-lm':{adapterKind:'managed',backendKinds:['mlx','mlx-lm'],nativeProbe:false,formats:['mlx','mlx-safetensors'],guardedBackends:[],protocol:'OpenAI-compatible (legacy) / direct native worker (manual opt-in, source-tested only)',nativeOwnedAdapter:'mlx-owned-native'},
 ollama:{adapterKind:'attached',backendKinds:['ollama'],nativeProbe:false,formats:['ollama'],guardedBackends:[],protocol:'Ollama native'},
 'openai-compatible':{adapterKind:'attached',backendKinds:['openai'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible'},
 'lm-studio':{adapterKind:'attached',backendKinds:['lm-studio'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible'},
 vllm:{adapterKind:'attached',backendKinds:['vllm'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible'},
 'tensorrt-llm':{adapterKind:'attached',backendKinds:['tensorrt-llm'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible'},
});
const none={adapterKind:'none',backendKinds:[],nativeProbe:false,formats:[],guardedBackends:[],protocol:null};
const clone=x=>JSON.parse(JSON.stringify(x));
const state=(values=[],evidence=[])=>({state:values.length?'verified':'unknown',values:[...new Set(values)].sort(),evidence:[...new Set(evidence)].sort()});
const unknown=()=>state();
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function catalogueRows(catalog){
 if(catalog==null)return [];
 if(catalog.schemaVersion!==1||!Array.isArray(catalog.engines)||catalog.engines.length>128)throw Error('Invalid engine declaration catalog');
 const seen=new Set();
 return catalog.engines.map(row=>{if(!row||typeof row.id!=='string'||!ID.test(row.id)||seen.has(row.id))throw Error('Invalid/duplicate engine declaration ID');seen.add(row.id);return row;});
}
/** Code-owned adapter contracts always win over declared external metadata.
 * Unknown future engine IDs become disabled catalog entries, never launchers. */
export function listEngineAdapters({catalog=null}={}){
 const legacy=engineRegistry(),declared=new Map(catalogueRows(catalog).map(x=>[x.id,x]));
 const ids=[...new Set([...Object.keys(adapters),...Object.keys(legacy.registered),...Object.keys(legacy.roadmap),...declared.keys()])].sort();
 return ids.map(id=>{
  const a=adapters[id]??none,old=legacy.registered[id]??legacy.roadmap[id]??{};
  return {engineId:id,projectId:id,implementationFamily:['llama.cpp','mlx-lm'].includes(id)?id:'unknown',displayName:declared.get(id)?.displayName??id,...clone(a),declaration:declared.has(id)?clone(declared.get(id)):{source:old.source??null,notes:old.reason??null},
   lifecycle:a.adapterKind==='managed'?'existing-managed-adapter-explicit-only':a.adapterKind==='attached'?'borrowed-endpoint-protocol-only':'disabled-no-adapter'};
 });
}
function emptyRecord(a,hint){
 return {engineId:a.engineId,projectId:a.engineId,implementationFamily:a.implementationFamily,execution:{ownership:a.adapterKind==='managed'?'explicit-owned-only':a.adapterKind==='attached'?'borrowed-protocol-only':'none',measurementScope:'none-metadata-only'},provenance:'read-only-installation-inventory',adapterKind:a.adapterKind,availability:hint?.status==='installation-hint'?'installation-hint':'not-observed',
  identity:{version:hint?.version??null,executableDigest:null,probeDigest:null},
  capabilities:{formats:unknown(),backends:unknown(),optimizations:unknown()},
  admission:{state:a.adapterKind==='none'?'blocked':'unverified',reason:a.adapterKind==='none'?'no-code-owned-adapter':'installation-or-protocol-metadata-is-not-guarded-admission'},
  installation:{executableHints:hint?.executableHints??[],packageMetadata:hint?.packageMetadata??[],versionEvidence:hint?.versionEvidence??'unknown'},
  adapter:{backendKinds:a.backendKinds,guardedBackends:a.guardedBackends,protocol:a.protocol,...(a.nativeOwnedAdapter?{nativeOwnedAdapter:a.nativeOwnedAdapter}:{})},declaration:a.declaration};
}
/** The default inventory performs no subprocesses or endpoint requests. The
 * optional declaration catalog may add hints only, never an executable. */
export async function enginePlatformInventory({catalog=null,...options}={}){
 const inventory=await inventoryEngineInstallations({...options,declarations:catalogueRows(catalog)}),map=new Map(inventory.engines.map(x=>[x.id,x]));
 const records=listEngineAdapters({catalog}).map(a=>emptyRecord(a,map.get(a.engineId)));
 return {schemaVersion:1,records,scan:inventory.scan,notice:'Read-only engine installation hints and declared capabilities; no launch, download, model compatibility, benchmark or measured runtime evidence.'};
}
const allowedEnvNames=new Set(['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','LANG','LC_ALL','LC_CTYPE']);
function probeEnvironment(source=process.env){return Object.fromEntries(Object.entries(source).filter(([k])=>allowedEnvNames.has(k.toUpperCase())));}
function parseVersion(text){
 const raw=String(text??''),line=parseLlamaVersion(raw)??/^\s*((?:\d+\.){1,3}\d+(?:-[A-Za-z0-9.]+)?\s*\(build\s*\d+,\s*commit\s+[a-f0-9]{7,40}\))\s*$/im.exec(raw)?.[1]??null;
 return line&&line.length<=180&&/^[0-9A-Za-z .,_()+-]+$/.test(line)?line:null;
}
const output=(r)=>String(r?.stdout??'')+'\n'+String(r?.stderr??'');
const commandFlags=Object.freeze(['--version','--help','--list-devices']);
/** Explicit local binary selection with an expected SHA-256 trust pin.
 * No PATH search, shell, inherited API credentials or arbitrary arguments.
 * Probe output is categorized, not archived verbatim. This is not a full
 * binary/library closure or physical residency proof; the ordinary scheduler
 * still independently verifies exact artifact, runtime and resource guards. */
export async function probeEngineAdapter(engineId,{binary,expectedSha256,signal,execImpl=exec,catalog=null}={}){
 const adapter=listEngineAdapters({catalog}).find(x=>x.engineId===engineId);
 if(!adapter)throw Error('Unknown engine ID');
 const row=emptyRecord(adapter,null);
 if(!adapter.nativeProbe){return {...row,admission:{state:'blocked',reason:'no-verified-native-metadata-probe-for-this-adapter'}};}
 if(typeof binary!=='string'||!path.isAbsolute(binary)||binary.length>2048||!HEX.test(expectedSha256??''))throw Error('Explicit absolute executable path and expected SHA-256 required; discovered candidates are never executed');
 const stop=signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000);
 try{
  stop.throwIfAborted();
  const canonical=await fs.realpath(binary);
  const proof=await lockedHash(canonical,{signal:stop,maxBytes:256*2**20,returnProof:true});
  if(proof.sha256!==expectedSha256)throw Error('pin-mismatch');
  row.identity.executableDigest=proof.sha256;
  const results=[];
  for(const flag of commandFlags){
   stop.throwIfAborted();await verifyHashProofs([proof],stop);
   if(await fs.realpath(binary)!==canonical)throw Error('path-changed');
   let r;try{r=await execImpl(canonical,[flag],{timeout:6000,maxBuffer:2*2**20,windowsHide:true,env:probeEnvironment(),signal:stop});}catch(e){
    // Some valid binaries exit 1 after printing help. Accept only a bounded,
    // ordinary numeric nonzero --help exit, never timeout/signal/truncated.
    if(flag!=='--help'||e?.killed||e?.signal||!Number.isInteger(e?.code)||e.code!==1||!e.stdout&&!e.stderr)throw Error('probe-failed');
    r=e;
   }
   const raw=output(r);if(!raw.trim()||Buffer.byteLength(raw)>2*2**20)throw Error('invalid-probe-output');
   await verifyHashProofs([proof],stop);if(await fs.realpath(binary)!==canonical)throw Error('path-changed');results.push(raw);
  }
  const [versionText,help,devices]=results,version=parseVersion(versionText),deviceFlags=parseLlamaDevices(devices);
  if(!version||!deviceFlags||!/(?:--model(?:[\s,=]|$)|(?:^|\s)-m(?:\s|,|$))/m.test(help))throw Error('unrecognized-installed-protocol');
  const observed=Object.entries(deviceFlags).filter(([,v])=>v===true).map(([key])=>key);
  // CPU is an available engine placement only when its actual strict
  // no-device/no-offload flags are present, not inferred from the vendor.
  const lines=help.split(/\r?\n/),deviceFlagLine=lines.findIndex(line=>/(?:^|[\s,])--device(?=[\s,=]|$)/.test(line));
  const explicitNone=deviceFlagLine>=0&&/\bnone\b/i.test(lines.slice(deviceFlagLine,deviceFlagLine+4).join(' '));
  if(explicitNone&&supportedLaunchKnobs('llama.cpp',help).includes('gpuLayers')&&/(?:--no-kv-offload|-nkvo)(?=[\s,=]|$)/m.test(help)&&/(?:--no-op-offload|-nopo)(?=[\s,=]|$)/m.test(help))observed.push('cpu');
  const optimizations=supportedLaunchKnobs('llama.cpp',help);
  const legacy=installedEngineCapabilities({id:'llama.cpp',version},help).optimizations.ngramCache;
  if(legacy.static)optimizations.push('ngram-cache-static');if(legacy.dynamic)optimizations.push('ngram-cache-dynamic');
  const format=/\bgguf\b/i.test(help)?['gguf']:[];
  row.availability='probe-verified';row.identity.version=version;row.provenance='pinned-executable-capability-advertisement';
  row.capabilities={formats:state(format,format.length?['pinned-executable-model-format-advertisement']:[]),backends:state(observed,observed.length?['pinned-executable-device-list-and-strict-cpu-flags']:[]),optimizations:state(optimizations,optimizations.length?['pinned-executable-help-typed-options']:[])};
  row.identity.probeDigest=digest({engineId,executableDigest:row.identity.executableDigest,version,capabilities:row.capabilities});
  row.admission={state:'unverified',reason:'advertised-capabilities-only; exact artifact fit, owned launch, independent guards and measured runtime proof still required'};
  return row;
 }catch(e){stop.throwIfAborted();return {...row,availability:'probe-failed',identity:{version:null,executableDigest:row.identity.executableDigest,probeDigest:null},capabilities:{formats:unknown(),backends:unknown(),optimizations:unknown()},admission:{state:'blocked',reason:['pin-mismatch','path-changed','probe-failed','invalid-probe-output','unrecognized-installed-protocol'].includes(e.message)?e.message:'executable-identity-or-probe-unavailable'}};}
}
/** Standardized protocol-only adapter contract. No managed execution is exposed
 * here: all owned launch/inference/unload authority stays in the existing
 * scheduled workflow or a separately reviewed native adapter with its guard.
 * A reachable endpoint is not exact engine/device identity. */
export function createAttachedEngineAdapter(engineId,{baseURL,kind,fetchImpl,model,apiKey,catalog=null}={}){
 const a=listEngineAdapters({catalog}).find(x=>x.engineId===engineId);
 if(!a||a.adapterKind!=='attached'||!a.backendKinds.includes(kind??a.backendKinds[0]))throw Error('No supported attached adapter');
 if(typeof baseURL!=='string'||!baseURL)throw Error('Explicit loopback endpoint required');
 const fetchBounded=async(url,options)=>{
  const response=await (fetchImpl??globalThis.fetch)(url,{...options,redirect:'error'});
  if(!response.ok)return response;
  if(!response.body)throw Error('Missing endpoint response');
  const reader=response.body.getReader(),parts=[];let size=0;
  try{for(;;){const x=await reader.read();if(x.done)break;if(!(x.value instanceof Uint8Array)||size+x.value.byteLength>2*2**20)throw Error('Endpoint metadata exceeds byte limit');size+=x.value.byteLength;parts.push(x.value);}}
  catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  return new Response(Buffer.concat(parts.map(x=>Buffer.from(x))),{status:response.status,headers:{'content-type':'application/json'}});
 };
 const runtime=createBackend({kind:kind??a.backendKinds[0],baseURL,fetchImpl:fetchBounded,model,apiKey,allowUnload:false});
 return Object.freeze({engineId,adapterKind:'attached',async probe(){const value=await runtime.probe();
  return {engineId,projectId:engineId,implementationFamily:'unknown',execution:{ownership:'borrowed-protocol-only',measurementScope:'none-metadata-only'},provenance:'loopback-protocol-response',adapterKind:'attached',availability:'probe-verified',identity:{version:typeof value.version==='string'&&/^[0-9A-Za-z.+_-]{1,80}$/.test(value.version)?value.version:null,executableDigest:null,probeDigest:null},
   capabilities:{formats:unknown(),backends:unknown(),optimizations:unknown()},protocol:{reachable:value.reachable===true,modelCount:Array.isArray(value.models)?value.models.length:0,transport:a.protocol},
   admission:{state:'blocked',reason:'attached-protocol-is-not-owned-native-execution-proof'}};
 }});
}

const GIB=2**30,MIB=2**20;
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const bounded=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const typedKnobs=new Set(['threads','batchSize','microbatchSize','cacheTypeK','cacheTypeV','flashAttention','noMmap']);
const cacheTypes=['f32','f16','bf16','q8_0','q5_1','q5_0','q4_1','q4_0','iq4_nl'];
const validKnob=(k,v)=>['threads','batchSize','microbatchSize'].includes(k)?bounded(v,1,2**20):['cacheTypeK','cacheTypeV'].includes(k)?cacheTypes.includes(v):k==='flashAttention'?['on','off','auto'].includes(v):k==='noMmap'?typeof v==='boolean':false;
/** Typed explicit selection -> existing scheduler configuration. Never accepts
 * a caller admission proof, supplied job state, raw arguments, arbitrary engine
 * binary search, implicit model download, or unsafe lower limits. The preview
 * cannot launch. Existing guarded runScheduledWorkflow is the only executor. */
export function prepareManagedEngineWorkflow(selection,{home}={}){
 if(!exact(selection,['engineId','backend','binary','expectedSha256','artifact','configuration','workload','limits','modelRoot','sandboxImage','fitPolicy'])||selection.engineId!=='llama.cpp'||!['cpu','cuda','metal'].includes(selection.backend))throw Error('Only current code-owned llama.cpp CPU/CUDA/Metal guarded workflow can be prepared');
 const {artifact:a,configuration:c={},workload:w,limits:l={},binary,expectedSha256,modelRoot,fitPolicy='safe-fit'}=selection;
 if(!['safe-fit','maximum-capacity'].includes(fitPolicy))throw Error('Explicit validated fit policy required');
 if(typeof home!=='string'||!path.isAbsolute(home)||typeof binary!=='string'||!path.isAbsolute(binary)||!HEX.test(expectedSha256??'')||typeof modelRoot!=='string'||!path.isAbsolute(modelRoot))throw Error('Explicit private home, local binary pin and model root required');
 if(!exact(a,['sha256','revision','format','quantization','modelPath','modelName'])||!HEX.test(a.sha256??'')||a.revision!==null&&!/^[a-f0-9]{40}$/.test(a.revision??'')||a.format!=='gguf'||typeof a.quantization!=='string'||!/^[A-Za-z0-9_.-]{1,40}$/.test(a.quantization)||typeof a.modelPath!=='string'||!path.isAbsolute(a.modelPath)||!a.modelPath.toLowerCase().endsWith('.gguf')||typeof a.modelName!=='string'||!a.modelName.trim()||a.modelName.length>200)throw Error('Explicit single-file local GGUF identity required');
 const rel=path.relative(modelRoot,a.modelPath);if(!rel||rel.startsWith('..'+path.sep)||rel==='..'||path.isAbsolute(rel))throw Error('Selected model must be inside the explicit model root');
 if(!exact(c,[...typedKnobs])||Object.entries(c).some(([k,v])=>!validKnob(k,v)))throw Error('Only typed supported launch options are allowed');
 if(!exact(w,['mode','contextTokens','maxTokens','seed','requestTimeoutMs','taskTimeoutMs'])||!['inference','agent'].includes(w.mode)||!bounded(w.contextTokens,512,131072)||!bounded(w.maxTokens,16,1536)||!bounded(w.seed,0,2147483647)||!bounded(w.requestTimeoutMs,1000,120000)||!bounded(w.taskTimeoutMs,1000,240000))throw Error('Exact bounded inference or reference-agent workload required');
 if(w.mode==='agent'&&(typeof selection.sandboxImage!=='string'||!selection.sandboxImage||selection.sandboxImage.length>256))throw Error('Explicit local sandbox image required for agent benchmark');
 if(!exact(l,['maxMemoryBytes','maxModelBytes','minDiskBytes','minRamBytes','minVramBytes','maxRuntimeMs','maxJobMs'])||Object.entries(l).some(([,v])=>!Number.isSafeInteger(v)))throw Error('Invalid bounded engine workflow limits');
 const limits={maxMemoryBytes:l.maxMemoryBytes??8*GIB,maxModelBytes:l.maxModelBytes??16*GIB,minDiskBytes:l.minDiskBytes??2*GIB,minRamBytes:l.minRamBytes??2*GIB,minVramBytes:l.minVramBytes??768*MIB,maxRuntimeMs:l.maxRuntimeMs??15*60000,maxJobMs:l.maxJobMs??10*60000};
 if(!bounded(limits.maxMemoryBytes,256*MIB,1024*GIB)||!bounded(limits.maxModelBytes,1024,512*GIB)||!bounded(limits.minDiskBytes,2*GIB,1024*GIB)||!bounded(limits.minRamBytes,2*GIB,256*GIB)||!bounded(limits.minVramBytes,768*MIB,64*GIB)||!bounded(limits.maxRuntimeMs,1000,24*3600000)||!bounded(limits.maxJobMs,1000,limits.maxRuntimeMs))throw Error('Engine workflow may not weaken minimum disk/RAM/VRAM or time guards');
 const backendKind='llama.cpp-'+selection.backend,configuration={...c,contextTokens:w.contextTokens,gpuLayers:selection.backend==='cpu'?0:10000,...(fitPolicy==='maximum-capacity'?{microbatchSize:c.microbatchSize??512,cacheTypeK:c.cacheTypeK??'f16',cacheTypeV:c.cacheTypeV??'f16'}:{})};
 const profileDigest=stableHash({engineId:selection.engineId,backend:selection.backend,executableDigest:expectedSha256,artifact:{sha256:a.sha256,revision:a.revision,format:a.format,quantization:a.quantization},configuration,fitPolicy,workload:w});
 const config={enabled:false,allowDownloads:false,fitPolicy,benchmarkMode:w.mode,modelRoots:[modelRoot],candidates:[{id:'engine-'+profileDigest,sha256:a.sha256,revision:a.revision,modelName:a.modelName,modelPath:a.modelPath,backend:{kind:backendKind,binary,expectedExecutableSha256:expectedSha256,config:configuration,engineProfile:{id:'llama.cpp'}}}],benchmark:{contextTokens:w.contextTokens,maxTokens:w.maxTokens,seed:w.seed,requestTimeoutMs:w.requestTimeoutMs,taskTimeoutMs:w.taskTimeoutMs},limits,...(w.mode==='agent'?{sandboxImage:selection.sandboxImage}:{})};
 return {schemaVersion:1,engineId:selection.engineId,backend:selection.backend,profileDigest,measurementScope:'existing-guarded-scheduled-workflow',admission:{state:'unverified',reason:'dry-run plan; runtime pin, artifact and independent resource guards still required'},config};
}
/**
 * Existing scheduler bridge, currently preview-only. An explicit boolean or
 * caller-provided JSON cannot grant research execution authority. The later
 * code-owned opaque ticket must bind actual current model, engine, hardware,
 * workload and source/schedule lock proof before any live path is enabled.
 * Ordinary existing scheduled-run remains the sole live executor.
 */
export async function benchmarkManagedEngine(selection,{home,signal,dryRun=true,execute=false}={}){
 const prepared=prepareManagedEngineWorkflow(selection,{home});
 if(!dryRun||execute===true)throw Error('Live engine research requires a verified code-owned admission ticket; this platform is preview-only');
 const {runScheduledWorkflow}=await import('./scheduled-workflow.js');
 return {prepared,workflow:await runScheduledWorkflow({config:prepared.config,home,signal,dryRun:true})};
}
/** Native MLX has a separate exact manual-owned lifecycle, not a llama
 * transport alias. Its constructor requires real unprivileged Apple Silicon,
 * runtime closure pins, external volume identity and explicit opt-in. No
 * automatic execution, score, or installation is implied by this factory. */
export async function createOwnedNativeEngineAdapter(engineId,options){
 if(engineId!=='mlx-lm')throw Error('No independent owned native adapter for this engine; use the existing guarded managed workflow where supported');
 const {MlxOwnedBackend}=await import('./mlx-owned-adapter.js');return new MlxOwnedBackend(options);
}
