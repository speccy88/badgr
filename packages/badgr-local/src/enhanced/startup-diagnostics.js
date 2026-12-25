// Code-owned private startup categories. Never persist output text, paths or log hashes.
import {StringDecoder} from 'node:string_decoder';
import {stableHash} from './store.js';
const MAX_BYTES=512*1024,MAX_LINE=8192,MAX_MS=600000;
const HEX=/^[a-f0-9]{64}$/;
const VERSION=/^\d{1,9}(?: \([a-fA-F0-9]{7,40}\))?$/;
const SPAWN=new Set(['ENOENT','EACCES','ENOEXEC','EPERM','EINVAL','EMFILE','ENFILE','ENOMEM','OTHER']);
const SIGNAL=new Set(['SIGHUP','SIGINT','SIGQUIT','SIGILL','SIGTRAP','SIGABRT','SIGBUS','SIGFPE','SIGKILL','SIGSEGV','SIGPIPE','SIGALRM','SIGTERM','SIGXCPU','SIGXFSZ','SIGSYS','OTHER']);
const CATEGORIES=Object.freeze({
 'llama-model-unknown-architecture':'engine-reported-unsupported-architecture',
 'llama-chat-template-parser':'chat-template-parser',
 'llama-gguf-parser':'artifact-parser',
 'dynamic-loader-library':'runtime-library-abi',
 'dynamic-loader-symbol':'runtime-library-abi',
 'llama-buffer-allocation':'resource-allocation',
 'llama-model-load':'model-load',
 'startup-exit-unclassified':'unknown',
 'startup-mixed-diagnostics':'unknown',
 'startup-capture-incomplete':'unknown',
 'native-spawn-failed':'native-spawn',
 'native-signal-exit':'native-signal',
 'readiness-timeout':'readiness-timeout',
 'readiness-cancelled':'cancelled',
 'readiness-resource-guard':'resource-guard',
 'readiness-residency-rejected':'residency-guard',
});
const deterministic=new Set(['llama-model-unknown-architecture','llama-chat-template-parser','llama-gguf-parser']);
const sanitizedVersion=v=>typeof v==='string'&&VERSION.test(v)?v:null;
const exitCode=v=>Number.isSafeInteger(v)&&v>=0&&v<=0xffffffff?v:null;
const fixedEnum=(v,set)=>typeof v==='string'?(set.has(v)?v:'OTHER'):null;
const boundedMs=v=>Number.isFinite(v)&&v>=0?Math.min(MAX_MS,Math.round(v)):null;
// Known native fatal prefixes only; metadata lines, stdout, warnings and embedded
// substrings do not qualify. The variable part is neither returned nor hashed.
const PREFIX=/^(?:(?:\d{1,5}(?:\.\d{1,6}){1,4})\s+E\s+|\[\d{1,12}\]\s+)?/;
function classifyLine(line){
 if(typeof line!=='string'||line.length>MAX_LINE||/[\x00-\x08\x0b-\x1f\x7f]/.test(line))return null;
 const s=line.replace(PREFIX,'');
 if(/^llama_model_load: error loading model: (?:error loading model architecture: )?unknown model architecture: '[A-Za-z0-9_.-]{1,64}'$/.test(s))return 'llama-model-unknown-architecture';
 if(/^srv\s+load_model: chat template parsing error: .{1,4096}$/.test(s))return 'llama-chat-template-parser';
 if(/^gguf_init_from_file(?:_impl)?: (?:invalid magic(?: number)?|unsupported GGUF version)(?:[: .].{0,256})?$/.test(s))return 'llama-gguf-parser';
 if(/^dyld\[\d{1,12}\]: (?:Library not loaded:|Symbol not found:)\s+\S/.test(s))return s.includes(': Library not loaded:')?'dynamic-loader-library':'dynamic-loader-symbol';
 if(/^(?:[^\r\n]{1,512}: )?error while loading shared libraries: [^\r\n]{1,2048}$/.test(s))return 'dynamic-loader-library';
 if(/^llama_model_load: error loading model: (?:unable to allocate [A-Za-z0-9_. -]{1,128}buffer|failed to allocate buffer)$/.test(s))return 'llama-buffer-allocation';
 if(/^llama_model_load: error loading model: .{1,4096}$/.test(s)||/^llama_model_load_from_file_impl: failed to load model$/.test(s)||/^srv\s+load_model: failed to load model, .{1,4096}$/.test(s))return 'llama-model-load';
 return null;
}
export function startupCollector(){
 let decoder=new StringDecoder('utf8'),pending='',bytes=0,incomplete=false,ended=false,rules=new Set();
 function line(s){const r=classifyLine(s.replace(/\r$/,''));if(r)rules.add(r);}
 function add(s){
  if(incomplete)return;
  pending+=s;
  let i;while((i=pending.indexOf('\n'))>=0){const x=pending.slice(0,i);pending=pending.slice(i+1);if(x.length>MAX_LINE){incomplete=true;pending='';return;}line(x);}
  if(pending.length>MAX_LINE){incomplete=true;pending='';}
 }
 return {
  observe(chunk){if(ended||incomplete)return;const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(String(chunk));bytes+=b.length;if(bytes>MAX_BYTES){bytes=MAX_BYTES;incomplete=true;pending='';return;}add(decoder.write(b));},
  end(){if(ended)return;ended=true;add(decoder.end());if(pending&&!incomplete)line(pending);pending='';decoder=null;},
  diagnostic(){const strong=[...rules].filter(x=>x!=='llama-model-load');let rule;
   if(!ended||incomplete)rule='startup-capture-incomplete';else if(strong.length>1)rule='startup-mixed-diagnostics';else rule=strong[0]??(rules.has('llama-model-load')?'llama-model-load':'startup-exit-unclassified');
   return {rule,captureComplete:ended&&!incomplete,stderrBytes:bytes};
  }
 };
}
export function nativeStartupDiagnostic({collector,engineFamily,engineVersion,child,spawnError=null,code='launch_failed',elapsedMs=null}={}){
 const captured=collector?.diagnostic()??{rule:'startup-capture-incomplete',captureComplete:false,stderrBytes:0};
 const signal=fixedEnum(child?.signalCode,SIGNAL),status=exitCode(child?.exitCode),spawnCode=fixedEnum(spawnError,SPAWN);
 const family=['llama.cpp','mlx'].includes(engineFamily)?engineFamily:null;
 const version=family==='llama.cpp'?sanitizedVersion(engineVersion):null;
 let rule=code==='timeout'?'readiness-timeout':code==='cancelled'?'readiness-cancelled':code==='resource_limit'?'readiness-resource-guard':code==='unsafe_residency'?'readiness-residency-rejected':spawnCode?'native-spawn-failed':signal&&!['llama-model-unknown-architecture','llama-chat-template-parser','llama-gguf-parser','dynamic-loader-library','dynamic-loader-symbol','llama-buffer-allocation','llama-model-load'].includes(captured.rule)?'native-signal-exit':captured.rule;
 if(family!=='llama.cpp'&&rule.startsWith('llama-'))rule='startup-exit-unclassified';
 const deterministicCandidate=code==='launch_failed'&&family==='llama.cpp'&&version!==null&&status!==null&&status>0&&!signal&&!spawnCode&&captured.captureComplete&&deterministic.has(rule);
 return {schema:'badgr-native-startup-diagnostic-v1',managed:true,ready:false,engineFamily:family,engineVersion:version,engineVersionScope:version?'prelaunch-version-probe':null,exitCode:status,signal,spawnCode,category:CATEGORIES[rule],rule,captureComplete:captured.captureComplete,stderrBytes:captured.stderrBytes,elapsedMs:boundedMs(elapsedMs),deterministicCandidate,measured:false};
}
// Explicit field projection also rejects injected fields from custom/test adapters.
export function sanitizeStartupDiagnostic(d){
 if(!d||typeof d!=='object'||d.schema!=='badgr-native-startup-diagnostic-v1'||d.managed!==true||d.ready!==false||d.measured!==false||!Object.hasOwn(CATEGORIES,d.rule)||d.category!==CATEGORIES[d.rule])return null;
 if(!['llama.cpp','mlx',null].includes(d.engineFamily)||d.engineVersion!==null&&sanitizedVersion(d.engineVersion)!==d.engineVersion||d.engineVersionScope!==(d.engineVersion?'prelaunch-version-probe':null)||d.exitCode!==null&&exitCode(d.exitCode)!==d.exitCode||d.signal!==null&&!SIGNAL.has(d.signal)||d.spawnCode!==null&&!SPAWN.has(d.spawnCode)||typeof d.captureComplete!=='boolean'||!Number.isSafeInteger(d.stderrBytes)||d.stderrBytes<0||d.stderrBytes>MAX_BYTES||d.elapsedMs!==null&&boundedMs(d.elapsedMs)!==d.elapsedMs||typeof d.deterministicCandidate!=='boolean')return null;
 const eligible=d.engineFamily==='llama.cpp'&&d.engineVersion!==null&&d.exitCode>0&&d.signal===null&&d.spawnCode===null&&d.captureComplete&&deterministic.has(d.rule);
 if(d.deterministicCandidate!==eligible)return null;
 return Object.fromEntries(['schema','managed','ready','engineFamily','engineVersion','engineVersionScope','exitCode','signal','spawnCode','category','rule','captureComplete','stderrBytes','elapsedMs','deterministicCandidate','measured'].map(k=>[k,d[k]]));
}
export function effectiveStartupLaunchConfig(config,{runtime,contextTokens,fitPolicy}={}){return {...config,contextTokens,...(fitPolicy==='maximum-capacity'?{gpuLayers:runtime==='llama.cpp-cpu'?0:10000,microbatchSize:config?.microbatchSize??512,cacheTypeK:config?.cacheTypeK??'f16',cacheTypeV:config?.cacheTypeV??'f16'}:{})};}
export function startupConfigDigest(launchConfig){return launchConfig&&typeof launchConfig==='object'&&!Array.isArray(launchConfig)?stableHash(launchConfig):null;}
export function startupFailureRecord(d,{artifactSha,runtime,launchConfig,hardwareVersion}={}){
 const safe=sanitizeStartupDiagnostic(d);
 if(!safe||!HEX.test(artifactSha??'')||!/^llama\.cpp(?:-(?:cpu|metal|cuda|vulkan|rocm))?$|^mlx$/.test(runtime??'')||!startupConfigDigest(launchConfig))return null;
 return {...safe,artifactSha256:artifactSha,runtimeKind:runtime,configurationDigest:startupConfigDigest(launchConfig),hardwareVersionMatched:safe.engineVersion!==null&&safe.engineVersion===sanitizedVersion(hardwareVersion)};
}
export function sanitizeStartupFailureRecord(d){const safe=sanitizeStartupDiagnostic(d);if(!safe||!HEX.test(d.artifactSha256??'')||!HEX.test(d.configurationDigest??'')||!/^llama\.cpp(?:-(?:cpu|metal|cuda|vulkan|rocm))?$|^mlx$/.test(d.runtimeKind??'')||typeof d.hardwareVersionMatched!=='boolean')return null;return {...safe,artifactSha256:d.artifactSha256,runtimeKind:d.runtimeKind,configurationDigest:d.configurationDigest,hardwareVersionMatched:d.hardwareVersionMatched};}
function exactGroup(d){return {artifactSha256:d.artifactSha256,runtimeKind:d.runtimeKind,engineFamily:d.engineFamily,engineVersion:d.engineVersion,configurationDigest:d.configurationDigest,rule:d.rule,exitCode:d.exitCode};}
function eligibleLifecycle(row,key,group){
 const p=row?.payload,d=p?.startupFailure,m=p?.memorySafety;
 if(row?.kind!=='plan'||p?.kind!=='scheduled-result'||p.scheduled!==true||p.completed!==false||p.stage!=='load'||p.automationIdentity!==key||p.artifactId!=='sha256:'+group.artifactSha256||p.engineEvidence!==null||!Array.isArray(p.reportIds)||p.reportIds.length!==0||m?.breach!==null||m?.kind!==group.runtimeKind||m?.cleanup?.attempted!==true||m?.cleanup?.confirmed!==true||m.killRequested!==false||!Number.isSafeInteger(m.processSamples)||m.processSamples<1||m.swapoutDelta!==0||m.pageoutDelta!==0||d?.hardwareVersionMatched!==true||sanitizeStartupDiagnostic(d)?.deterministicCandidate!==true||stableHash(exactGroup(d))!==stableHash(group))return false;
 return true;
}
// Bounded exact repeat only. Never changes model score, ownership or artifact eligibility.
export function startupCooldown({store,key,lifecycleId,artifactSha,runtime,engineVersion,now=Date.now()}={}){
 if(!store?.get||!store?.listScheduledAutomation||!HEX.test(key??'')||!HEX.test(artifactSha??'')||!sanitizedVersion(engineVersion)||!Number.isFinite(now))return null;
 const latest=store.get(lifecycleId),d=latest?.payload?.startupFailure;
 if(!d||d.artifactSha256!==artifactSha||d.runtimeKind!==runtime||d.engineVersion!==engineVersion||!HEX.test(d.configurationDigest??''))return null;
 const group=exactGroup(d);
 if(!eligibleLifecycle(latest,key,group))return null;
 const history=store.listScheduledAutomation(key).slice(0,101);if(history[0]?.id!==latest.id)return null;
 const prior=history.filter(r=>r.id!==latest.id&&eligibleLifecycle(r,key,group)&&Date.parse(r.at)<=Date.parse(latest.at)&&now-Date.parse(r.at)<=24*3600000&&Date.parse(r.at)>=0);
 if(!prior.length||Date.parse(latest.at)>now||now-Date.parse(latest.at)>24*3600000)return null;
 const until=Date.parse(latest.at)+12*3600000;if(until<=now)return null;
 return {schema:'badgr-exact-startup-cooldown-v1',groupDigest:stableHash(group),...group,archiveIds:[latest.id,prior[0].id],cooldownUntil:new Date(until).toISOString(),measured:false,quarantined:false};
}
export function activeStartupCooldown(proof,{artifactSha,runtime,engineVersion,launchConfig,now=Date.now()}={}){
 return proof?.schema==='badgr-exact-startup-cooldown-v1'&&proof.measured===false&&proof.quarantined===false&&proof.artifactSha256===artifactSha&&proof.runtimeKind===runtime&&proof.engineVersion===sanitizedVersion(engineVersion)&&proof.configurationDigest===startupConfigDigest(launchConfig)&&Date.parse(proof.cooldownUntil)>now;
}
