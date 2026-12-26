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
import {supportedLaunchKnobs} from './runtime.js';
import {attachedProbeEndpoint,probeAttachedMetadata} from './attached-engine-probe.js';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
import {stableHash} from './store.js';

const exec=promisify(execFile),HEX=/^[a-f0-9]{64}$/,ID=/^[a-z][a-z0-9.-]{0,63}$/;
const adapters=Object.freeze({
 'llama.cpp':{adapterKind:'managed',backendKinds:['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','llama.cpp-vulkan','llama.cpp-rocm'],nativeProbe:true,formats:['gguf'],guardedBackends:['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal'],protocol:'OpenAI-compatible'},
 'mlx-lm':{adapterKind:'managed',backendKinds:['mlx','mlx-lm'],nativeProbe:false,formats:['mlx','mlx-safetensors'],guardedBackends:[],protocol:'OpenAI-compatible (legacy) / direct native worker (manual opt-in, source-tested only)',nativeOwnedAdapter:'mlx-owned-native'},
 ollama:{adapterKind:'attached',backendKinds:['ollama'],nativeProbe:false,formats:['ollama'],guardedBackends:[],protocol:'Ollama native'},
 'openai-compatible':{adapterKind:'attached',backendKinds:['openai'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible'},
 'muse-inference':{adapterKind:'attached',backendKinds:['muse-inference'],nativeProbe:false,formats:[],guardedBackends:[],protocol:'OpenAI-compatible',declaredRelationship:{category:'wrapper',underlyingEngines:['executorch'],source:'https://github.com/meta-models/muse-inference/blob/2593f4f4ffe11e0786decd688aa620b3f4abf5c8/README.md'}},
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
  adapter:{backendKinds:a.backendKinds,guardedBackends:a.guardedBackends,protocol:a.protocol,...(a.nativeOwnedAdapter?{nativeOwnedAdapter:a.nativeOwnedAdapter}:{}),...(a.declaredRelationship?{declaredRelationship:clone(a.declaredRelationship)}:{})},declaration:a.declaration};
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
// This stricter parser applies only to explicitly pinned adapter metadata.
// Legacy hardware inventory and measured runtime guard remain unchanged.
function parseVersion(text){
 const lines=String(text??'').split(/\r?\n/),candidates=[];
 const semantic=/^\s*((?:\d+\.){1,3}\d+(?:-[A-Za-z0-9.]+)?\s*\(build\s*\d+,\s*commit\s+[a-f0-9]{7,40}\))\s*$/i;
 for(const line of lines){
  const labeled=/^\s*(?:llama(?:\.cpp|-server)?\s+)?version\s*:?\s+(.*)\s*$/i.exec(line),plain=semantic.exec(line);
  if(labeled||plain)candidates.push((labeled?.[1]??plain[1]).trim());
 }
 if(candidates.length!==1)return null;
 const v=candidates[0];
 // Exact numeric build or semantic version, optional evidenced build/commit.
 // No arbitrary suffix (paths, user/host strings), truncation or guess.
 const exact=/^\d+(?:\.\d+){0,3}(?:-[A-Za-z0-9.]+)*(?:\s*\((?:[a-f0-9]{7,40}|build\s*\d+,\s*commit\s+[a-f0-9]{7,40})\))?$/i;
 return v.length<=180&&exact.test(v)?v:null;
}
function pinnedDeviceStructure(text){
 const lines=String(text??'').split(/\r?\n/),heads=lines.flatMap((line,i)=>/^\s*Available devices\s*:\s*$/i.test(line)?[i]:[]);
 if(heads.length!==1)return null;
 const known=/^(CUDA|MTL|Metal|Vulkan|HIP|ROCm)(0|[1-9]\d{0,3})$/i,knownPrefix=/^(?:CUDA|MTL|Metal|Vulkan|HIP|ROCm)(?:\d*|[^_\s:].*)$/i;
 const family=x=>/^cuda$/i.test(x)?'cuda':/^(?:mtl|metal)$/i.test(x)?'metal':/^vulkan$/i.test(x)?'vulkan':'rocm';
 const roster=[],seen=new Set();let other=0,none=false,ended=false;
 for(const line of lines.slice(heads[0]+1)){
  if(!line.trim()){if(roster.length||other||none)ended=true;continue;}
  if(/^\s*\(none\)\s*$/i.test(line)){if(ended||none||roster.length||other)return null;none=true;continue;}
  const labeled=/^\s*([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line),match=labeled&&known.exec(labeled[1]);
  if(!labeled){ended=true;continue;}
  // Non-list diagnostics after the heading cannot establish a device. Known
  // device rows reappearing after such a break are ambiguous, not evidence.
  const isOther=/^\s/.test(line)||/^(?:BLAS|CPU)$/i.test(labeled[1]);
  const malformedKnown=knownPrefix.test(labeled[1])&&!match;
  if(!match&&!malformedKnown&&!isOther){ended=true;continue;}
  if(ended||none||malformedKnown||!labeled[2].trim()||labeled[2].length>512||/[\u0000-\u0008\u000a-\u001f\u007f]/.test(labeled[2]))return null;
  const backend=match?family(match[1]):null,index=match?Number(match[2]):null,id=match?backend+':'+index:'other:'+labeled[1].toLowerCase();
  if(seen.has(id)||seen.size>=128)return null;seen.add(id);
  if(match)roster.push({backend,index});else other++;
 }
 // Ignore descriptions, available memory, unknown identifier strings and
 // ordering: only canonical indexed backend structure contributes to digest.
 roster.sort((a,b)=>a.backend.localeCompare(b.backend)||a.index-b.index);
 return {roster,other,none};
}
function explicitCpuNone(help){
 const lines=help.split(/\r?\n/),starts=lines.flatMap((line,i)=>/^(?:\s*)(?:-[A-Za-z0-9-]+,\s*)?--device(?=[\s,=]|$)/.test(line)?[i]:[]);
 if(starts.length!==1)return false;
 const start=starts[0],parts=[lines[start]];
 for(let i=start+1;i<Math.min(lines.length,start+6);i++){
  if(!lines[i].trim()||/^\s*-{1,2}[A-Za-z0-9]/.test(lines[i])||!/^\s/.test(lines[i]))break;
  parts.push(lines[i]);
 }
 return /\bnone\b/i.test(parts.join(' '));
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
  const [versionText,help,devices]=results,version=parseVersion(versionText),deviceStructure=pinnedDeviceStructure(devices);
  if(!version||!deviceStructure||!/(?:--model(?:[\s,=]|$)|(?:^|\s)-m(?:\s|,|$))/m.test(help))throw Error('unrecognized-installed-protocol');
  const observed=[...new Set(deviceStructure.roster.map(x=>x.backend))];
  // CPU is an available engine placement only when its actual strict
  // no-device/no-offload flags are present, not inferred from the vendor.
  const explicitNone=explicitCpuNone(help);
  if(explicitNone&&supportedLaunchKnobs('llama.cpp',help).includes('gpuLayers')&&/(?:--no-kv-offload|-nkvo)(?=[\s,=]|$)/m.test(help)&&/(?:--no-op-offload|-nopo)(?=[\s,=]|$)/m.test(help))observed.push('cpu');
  const optimizations=supportedLaunchKnobs('llama.cpp',help);
  const legacy=installedEngineCapabilities({id:'llama.cpp',version},help).optimizations.ngramCache;
  if(legacy.static)optimizations.push('ngram-cache-static');if(legacy.dynamic)optimizations.push('ngram-cache-dynamic');
  const format=/\bgguf\b/i.test(help)?['gguf']:[];
  row.availability='probe-verified';row.identity.version=version;row.provenance='pinned-executable-capability-advertisement-v2';
  row.capabilities={formats:state(format,format.length?['pinned-executable-model-format-advertisement']:[]),backends:state(observed,observed.length?['pinned-executable-device-structure-v2-and-strict-cpu-flags']:[]),optimizations:state(optimizations,optimizations.length?['pinned-executable-help-typed-options']:[])};
  row.identity.probeDigest=digest({schema:'badgr-pinned-native-probe-v2',engineId,executableDigest:row.identity.executableDigest,version,capabilities:row.capabilities,deviceStructure});
  row.admission={state:'unverified',reason:'advertised-capabilities-only; exact artifact fit, owned launch, independent guards and measured runtime proof still required'};
  return row;
 }catch(e){stop.throwIfAborted();return {...row,availability:'probe-failed',identity:{version:null,executableDigest:row.identity.executableDigest,probeDigest:null},capabilities:{formats:unknown(),backends:unknown(),optimizations:unknown()},admission:{state:'blocked',reason:['pin-mismatch','path-changed','probe-failed','invalid-probe-output','unrecognized-installed-protocol'].includes(e.message)?e.message:'executable-identity-or-probe-unavailable'}};}
}
/** Standardized protocol-only adapter contract. No managed execution is exposed
 * here: all owned launch/inference/unload authority stays in the existing
 * scheduled workflow or a separately reviewed native adapter with its guard.
 * A reachable endpoint is not exact engine/device identity. */
export function createAttachedEngineAdapter(engineId,{baseURL,kind,apiKey,catalog=null}={}){
 const a=listEngineAdapters({catalog}).find(x=>x.engineId===engineId);
 if(!a||a.adapterKind!=='attached'||!a.backendKinds.includes(kind??a.backendKinds[0]))throw Error('No supported attached adapter');
 attachedProbeEndpoint(baseURL);
 return Object.freeze({engineId,adapterKind:'attached',async probe({signal}={}){
  const value=await probeAttachedMetadata(baseURL,{ollama:engineId==='ollama',signal,apiKey});
  return {engineId,projectId:engineId,implementationFamily:'unknown',execution:{ownership:'borrowed-protocol-only',measurementScope:'none-metadata-only'},provenance:'loopback-protocol-response',adapterKind:'attached',availability:value.ok?'probe-verified':'probe-failed',identity:{version:value.ok?value.version:null,executableDigest:null,probeDigest:null},
   ...(a.declaredRelationship?{declaredRelationship:clone(a.declaredRelationship)}:{}),capabilities:{formats:unknown(),backends:unknown(),optimizations:unknown()},protocol:{reachable:value.ok,modelCount:value.ok?value.modelCount:null,transport:a.protocol},
   admission:{state:'blocked',reason:value.ok?'attached-protocol-is-not-owned-native-execution-proof':value.reason}};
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
