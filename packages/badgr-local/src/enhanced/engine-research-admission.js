// SPDX-License-Identifier: Apache-2.0
// Private code-owned already-local research review and explicit Linux-only
// execution authorization. Caller JSON never grants launch/retention authority.
import fs from 'node:fs/promises';
import {constants as F} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {stableHash,acquireLock,openStore,envelope} from './store.js';
import {readAutomationSettings,scopeFor} from './automation.js';
import {detectHardware} from './hardware.js';
import {engineHardwareFromDetected} from './engine-observation-archive.js';
import {verifyRunnerSource,validSourceProof} from './coverage-finalization.js';
import {probeEngineAdapter,benchmarkManagedEngine,prepareManagedEngineWorkflow} from './engine-platform.js';
import {scheduledInferenceWorkloadDescriptor} from './scheduled-workflow.js';
import {evaluateFitPolicy,fitReserves} from './fit-policy.js';
import {standaloneModelRole} from './compatibility.js';
import {macExternalArtifactReviewShape,validateMacExternalPin,inspectMacExternalVolume,verifyMacOwnedResearchArtifact} from './mac-engine-review-evidence.js';
import {lockedHash,verifyHashProofs} from './coverage-resume.js';
import {downloadHfGguf,isOrdinarySingleFileGguf} from './hf-download.js';
import {verifyNewDomainArtifact,domainReacquisitionBlocks} from './domain-reacquisition.js';
import {exactStat,sameFullMetadata,sameMetadata,metadataIdentity,canonicalPathEqual} from './file-identity.js';
import {fromGguf,readBoundedGgufMetadata} from './gguf.js';
import {comparePinnedShape} from './resumable-header.js';
import {candidateIdentity} from './multi-engine-research.js';
import {EXECUTION_RESERVATION,inspectEngineExecutionJournal,appendExecutionReservation,settleExecutionReservation} from './engine-execution-ledger.js';
const exec=promisify(execFile),G=2**30,M=2**20,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),rev=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>=0,keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(','),eq=(a,b)=>stableHash(a??null)===stableHash(b??null),req=(ok,m)=>{if(!ok)throw Error(m)};
const flags={previewOnly:true,launchAuthorized:false,productionClearance:false,measured:false,allowModelRetry:false};
const hold=reason=>({status:'unverified',reason,...flags});
const ref=r=>({id:r.id,digest:stableHash(r)});
export const ENGINE_RESEARCH_OPT_IN='engine-research-opt-in-v1';
const tickets=new WeakMap(),executionTickets=new WeakMap(),activeExecutionAdmissions=new WeakSet();
export const ENGINE_EXECUTION_OPT_IN='engine-execution-opt-in-v1';
const ENGINE_EXECUTION_REVOKED='engine-execution-revocation-v1';
function exactExecutionOptIn(store,policy,source,now=Date.now()){
 req(store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_REVOKED,limit:1}).length===0,'engine-execution-explicitly-revoked');
 const rows=store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_OPT_IN,limit:2});req(rows.length===1&&eq(store.get(rows[0].id),rows[0]),'explicit-execution-opt-in-required');const row=rows[0],p=row.payload;
 req(keys(p,'kind,version,enabled,reviewPolicy,sourceDigest,cutoffAt')&&p.kind===ENGINE_EXECUTION_OPT_IN&&p.version===1&&p.enabled===true&&eq(p.reviewPolicy,ref(policy))&&hex(p.sourceDigest)&&p.sourceDigest===policy.payload.sourceDigest&&p.sourceDigest===stableHash(source)&&num(p.cutoffAt)&&p.cutoffAt<=policy.payload.cutoffAt&&p.cutoffAt-now>=1000,'explicit-source-bound-execution-opt-in-required');return row;
}
function policyFacts(row,source,settings,now){
 const p=row?.payload,metal=p?.pin?.backend==='metal';
 req(row?.kind==='plan'&&keys(p,metal?'kind,schema,enabled,cutoffAt,sourceDigest,pin,lane,externalVolume':'kind,schema,enabled,cutoffAt,sourceDigest,pin,lane')&&p.kind===ENGINE_RESEARCH_OPT_IN&&p.schema===1&&p.enabled===true&&p.lane==='already-owned-inference-baseline'&&num(p.cutoffAt)&&p.cutoffAt-now>=120000&&validSourceProof(source)&&p.sourceDigest===stableHash(source),'exact-source-opt-in-or-time-window-unavailable');
 const a=p.pin;req(keys(a,'engineId,backend,binary,sha256')&&a.engineId==='llama.cpp'&&['cuda','cpu','metal'].includes(a.backend)&&typeof a.binary==='string'&&(metal?path.posix:path).isAbsolute(a.binary)&&hex(a.sha256)&&settings.binary===a.binary,'exact-approved-native-pin-unavailable');
 req(settings.enabled===true&&settings.benchmarkMode==='inference'&&(metal?['safe-fit','maximum-capacity'].includes(settings.fitPolicy):settings.fitPolicy==='safe-fit')&&settings.ssdMode==='off'&&['auto','llama.cpp-'+a.backend].includes(settings.runtime)&&num(settings.maxCandidates)&&settings.maxCandidates>=1,'existing-guarded-workflow-policy-not-exact');
 if(metal)validateMacExternalPin(p.externalVolume);
 return p;
}
function idleState(s){
 if(!s||s.schema!==1||!s.attempts||!s.owned||typeof s.attempts!=='object'||typeof s.owned!=='object'||Array.isArray(s.attempts)||Array.isArray(s.owned)||Object.keys(s.attempts).length>10000||Object.keys(s.owned).length>1024)return false;
 if(Object.values(s.attempts).some(a=>['running','acquiring','interrupted'].includes(a?.status)))return false;
 if(s.coverageCompletion?.active||s.stagedStudy?.active||s.dualRatingHeads&&Object.keys(s.dualRatingHeads).length||s.pythonCodingSession?.active)return false;
 const uncertain=new Set(['reserved','acquiring','acquired','running','unknown-cleanup','blocked-cleanup','unresolved','pending']);
 for(const k of ['coverageReuse','practicalFollowups','domainReacquisitions'])if(Object.values(s[k]??{}).some(x=>x?.pending||uncertain.has(x?.status)||uncertain.has(x?.phase)))return false;
 return true;
}
function candidateDescriptor(v){
 const f=v?.files?.[0];return v?.source==='huggingface'&&v.private!==true&&v.gated!==true&&v.format==='gguf'&&v.complete===true&&v.files?.length===1&&isOrdinarySingleFileGguf(f?.path)&&typeof v.repo==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(v.repo)&&!v.repo.includes('..')&&rev(v.revision)&&hex(f.sha256)&&num(v.weightBytes)&&v.weightBytes>=4&&f.sizeBytes===v.weightBytes&&typeof v.quantization==='string'&&/^[A-Za-z0-9_.-]{1,40}$/.test(v.quantization)&&typeof v.id==='string';
}
function inferenceWorkload(source,descriptor){return {kind:'inference',stage:'screening',protocol:descriptor.protocol,fixtureDigest:descriptor.promptsDigest,runnerSourceDigest:source.closureDigest,seed:42,repetitions:descriptor.repetitions,maxOutputTokens:descriptor.maxOutputTokens,comparisonMode:'controlled',cacheState:descriptor.cacheState,warmupTrials:descriptor.warmups,warmupFixtureDigest:descriptor.promptsDigest};}
function settledExactArtifacts({scopes=[],source,descriptor,engine,hardware,settings,pin}){
 const h=engineHardwareFromDetected(hardware),configuration=stableHash({contextTokens:settings.contextTokens,gpuLayers:pin.backend==='cpu'?0:10000});
 return new Set(scopes.filter(p=>p.sourceDigest===stableHash(source)&&p.engineProbeDigest===engine.identity.probeDigest&&p.hardwareDigest===h.identityDigest&&p.workloadDigest===stableHash(inferenceWorkload(source,descriptor))&&p.configurationDigest===configuration).map(p=>p.artifactSha256));
}
function optionsFromCatalog({catalog,state,hardware,settings,pin,excluded=new Set()}){
 const runtime='llama.cpp-'+pin.backend,scope=scopeFor(hardware,runtime,settings),p=catalog?.payload;
 req(catalog?.kind==='catalog'&&p?.automationCatalog===true&&p.discoveryQuery===(settings.query??'')&&Array.isArray(p.variants)&&p.variants.length<=20000,'exact-current-catalog-scope-unavailable');
 const values=[];
 // Metadata-only cached discovery is not a live guard.
 req(num(hardware.disk?.freeBytes)&&hardware.disk.freeBytes>=2*G,'disk-reserve-unavailable');
 for(const v of p.variants){
  if(!candidateDescriptor(v)||standaloneModelRole(v).standaloneEligible===false||v.headerProbe?.status==='conflict'||v.metadataCarry===true&&v.headerProbe?.status!=='complete'||/(?:^|[-_.\/])(?:imatrix|mmproj|projector|tokenizer|vocab|adapter|lora)(?:[-_.\/]|$)/i.test(v.files[0].path))continue;
  const sha=v.files[0].sha256,e=state.owned[sha];
  if(excluded.has(sha))continue;
  if(!e||e.deletedAt||e.sha256!==sha||e.size!==v.weightBytes||!eq(e.sourceVariant,v)||typeof e.file!=='string'||!(pin.backend==='metal'?path.posix:path).isAbsolute(e.file)||e.cacheEviction?.phase&&e.cacheEviction.phase!=='completed'||v.weightBytes>Math.floor(settings.maxModelGiB*G)||v.weightBytes<Math.max(4,settings.minModelGiB*G))continue;
  // Current ordinary workload completed under this exact scope is not
  // rerun or relabelled as a new engine observation. No broad SHA blacklist.
  if(Object.values(state.attempts).some(a=>a.sha256===sha&&(a.scope===scope||a.workloadScope===scope)))continue;
  const fit=evaluateFitPolicy(v,hardware,{runtime,contextTokens:settings.contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor(settings.maxMemoryGiB*G)});
  if(!fit.allowed)continue;
  values.push({variant:v,owned:e,scope,fit});
 }
 // Stable capacity baseline selection only, not inferred quality; bounded
 // to one already-owned candidate, no download/fallback/forced model.
 return values.sort((a,b)=>b.fit.requiredBytes-a.fit.requiredBytes||a.variant.files[0].sha256.localeCompare(b.variant.files[0].sha256));
}
function engineProbeOK(engine,pin,hardware){
 const r='llama.cpp-'+pin.backend;
 return engine?.engineId==='llama.cpp'&&engine.adapterKind==='managed'&&engine.availability==='probe-verified'&&engine.admission?.state==='unverified'&&engine.identity?.executableDigest===pin.sha256&&hex(engine.identity.probeDigest)&&typeof engine.identity.version==='string'&&hardware?.source==='detected'&&(pin.backend==='metal'?hardware.platform==='darwin'&&hardware.architecture==='arm64'&&hardware.memory?.unified===true&&hardware.memory?.source==='vm_stat (conservative reclaimable)':hardware.platform==='linux')&&hardware.runtimes?.[r]?.available===true&&hardware.runtimes[r].version===engine.identity.version&&engine.capabilities?.formats?.state==='verified'&&engine.capabilities.formats.values.includes('gguf')&&engine.capabilities?.backends?.state==='verified'&&engine.capabilities.backends.values.includes(pin.backend)&&engine.capabilities?.optimizations?.state==='verified'&&['contextTokens','gpuLayers'].every(x=>engine.capabilities.optimizations.values.includes(x));
}
/** Pure evidence verifier/reconstruction. Synthetic fixtures may call this
 * directly, but cannot create a ticket or acquire execution authority. */
export function reconstructEngineResearchPreview({policy,source,settings,state,catalog,engine,hardware,localProof,volume,descriptor,home,settledScopes=[],now=Date.now()}={}){
 try{
  const p=policyFacts(policy,source,settings,now),pin=p.pin;
  req(idleState(state)&&engineProbeOK(engine,pin,hardware),'local-idle-or-native-evidence-unverified');
  req(eq(descriptor,scheduledInferenceWorkloadDescriptor()),'exact-workload-descriptor-unavailable');
  const excluded=settledExactArtifacts({scopes:settledScopes,source,descriptor,engine,hardware,settings,pin});
  const chosen=optionsFromCatalog({catalog,state,hardware,settings,pin,excluded})[0];req(chosen,'no-exact-already-owned-untested-artifact');
  const {variant:v,owned,scope}=chosen,sha=v.files[0].sha256;
  req(localProof&&localProof.sha256===sha&&localProof.path===owned.file&&localProof.size===v.weightBytes&&localProof.regular===true&&localProof.symlink===false&&localProof.singleLink===true&&eq(metadataIdentity(localProof),metadataIdentity(owned))&&localProof.header?.metadataComplete===true&&comparePinnedShape(v.shape??{},localProof.header).length===0,'exact-local-artifact-or-header-unverified');
  let externalReview=null;
  if(pin.backend==='metal'){externalReview=macExternalArtifactReviewShape({pin:p.externalVolume,volume,home,variant:v,owned,artifact:localProof});req(externalReview.status==='external-artifact-review','exact-external-mac-artifact-unavailable:'+externalReview.reason);}
  const runtime='llama.cpp-'+pin.backend,fit=evaluateFitPolicy({...v,shape:localProof.header},hardware,{runtime,contextTokens:settings.contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor(settings.maxMemoryGiB*G)});
  req(fit.allowed,'fresh-native-fit-denied');
  const h=engineHardwareFromDetected(hardware),remaining=Math.floor(p.cutoffAt-now),maxRuntimeMs=Math.min(settings.maxRunMinutes*60000,remaining-30000),maxJobMs=Math.min(maxRuntimeMs,(settings.maxJobMinutes||settings.maxRunMinutes)*60000);
  req(maxJobMs>=60000,'insufficient-bounded-runtime-window');
  // Baseline controlled exact existing inference workflow only. GPU layers
  // match sole bridge full residency request, not a guessed alternative.
  const c={engineId:pin.engineId,backend:pin.backend,artifact:{sha256:sha,revision:v.revision,format:'gguf',quantization:v.quantization,weightBytes:v.weightBytes,metadataDigest:stableHash(localProof.header)},configuration:{parameters:{contextTokens:settings.contextTokens,gpuLayers:pin.backend==='cpu'?0:10000},optimizations:[],baseline:true},workload:inferenceWorkload(source,descriptor)};
  const identity=candidateIdentity(c,engine,{digest:h.identityDigest,placement:pin.backend});
  const reserves=fitReserves(settings.fitPolicy);
  const selection={...(pin.backend==='metal'?{fitPolicy:settings.fitPolicy}:{}),engineId:pin.engineId,backend:pin.backend,binary:pin.binary,expectedSha256:pin.sha256,artifact:{sha256:sha,revision:v.revision,format:'gguf',quantization:v.quantization,modelPath:owned.file,modelName:v.repo.slice(0,200)},configuration:{},workload:{mode:'inference',contextTokens:settings.contextTokens,maxTokens:descriptor.maxOutputTokens,seed:42,requestTimeoutMs:30000,taskTimeoutMs:60000},modelRoot:(pin.backend==='metal'?path.posix:path).join(home,'managed-models'),limits:{maxMemoryBytes:Math.floor(settings.maxMemoryGiB*G),maxModelBytes:Math.floor(settings.maxModelGiB*G),minDiskBytes:2*G,minRamBytes:reserves.ramReserveBytes,minVramBytes:reserves.gpuReserveBytes,maxRuntimeMs,maxJobMs}};
  // Exact archive linkage for later code-owned reservation/finalization;
  // preview never appends a production observation or claims measurement.
  const reservation={kind:'engine-research-reservation-review-v1',schema:1,candidateIdentity:identity.key,experimentKey:identity.experimentKey,comparisonKey:identity.comparisonKey,controlKey:identity.controlKey,policy:ref(policy),catalog:ref(catalog),sourceDigest:stableHash(source),hardwareDigest:h.identityDigest,engineProbeDigest:engine.identity.probeDigest,artifactSha256:sha,ownedIdentityDigest:stableHash(metadataIdentity(owned)),selectionDigest:stableHash(selection),workloadDigest:stableHash(c.workload),ordinaryScope:scope,...(externalReview?{externalVolumeDigest:externalReview.volumeDigest,externalArtifactDigest:externalReview.artifactDigest}:{}),expiresAt:p.cutoffAt,measured:false,previewOnly:true};
  return {status:'exact-owned-review',candidate:c,identity,selection,reservation,reservationDigest:stableHash(reservation),fit,guardAdmission:'unverified-until-existing-workflow-live-guard',...(externalReview?{externalReview,mappedRuntimeEvidence:'unavailable',workflowBridgeState:settings.fitPolicy==='maximum-capacity'?'exact-current-reserve-below-existing-platform-bridge-floor':'native-mapped-proof-required'}:{}),...flags};
 }catch(e){return hold(e.message)}
}
async function readPrivate(file,{max=64*M}={}){
 const before=await exactStat(o=>fs.lstat(file,o));req(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.uid===process.getuid()&&(before.mode&0o077)===0&&before.size>0&&before.size<=max,'private-research-file-unverified');
 const fd=await fs.open(file,F.O_RDONLY|F.O_NOFOLLOW|F.O_NONBLOCK);
 try{const opened=await exactStat(o=>fd.stat(o));req(sameFullMetadata(before,opened),'private-file-changed');const bytes=await fd.readFile();req(bytes.length===before.size&&sameFullMetadata(opened,await exactStat(o=>fd.stat(o)))&&sameFullMetadata(opened,await exactStat(o=>fs.lstat(file,o)))&&await fs.realpath(file)===file,'private-file-changed');return {data:JSON.parse(bytes),digest:stableHash(bytes.toString('utf8')),identity:metadataIdentity(opened)};}finally{await fd.close();}
}
async function currentLock(home){const file=path.join(home,'run.lock'),r=await readPrivate(file,{max:8192});req(r.data.host===os.hostname()&&r.data.pid===process.pid&&/^[a-f0-9-]{36}$/.test(r.data.token??''),'exact-current-process-lock-required');return {digest:r.digest,identity:r.identity,token:r.data.token,pid:r.data.pid};}
async function readOnlyResearchStore(home){
 const file=path.join(home,'records.sqlite'),st=await fs.lstat(file);
 req(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o077)===0&&await fs.realpath(file)===file,'private-existing-archive-required');
 const {DatabaseSync}=await import('node:sqlite'),db=new DatabaseSync(file,{readOnly:true});
 try{
  req(db.prepare('PRAGMA user_version').get().user_version===1,'existing-archive-schema-required');
  const get=db.prepare('SELECT id,kind,at,schema,payload,digest FROM records WHERE id=?');
  const decode=r=>{if(!r)return null;req(typeof r.payload==='string'&&Buffer.byteLength(r.payload)<=16*M,'bounded-archive-row-required');const {digest,...row}=r;row.payload=JSON.parse(row.payload);req(row.schema===1&&hex(digest)&&stableHash(row)===digest,'archive-row-integrity-unverified');return row;};
  return {get:id=>decode(get.get(id)),list({kind=null,payloadKind=null,limit=1000,offset=0}={}){req(num(limit)&&limit>=1&&limit<=10000&&num(offset),'bounded-archive-query-required');const filters=[],args=[];if(kind){filters.push('kind=?');args.push(kind);}if(payloadKind){filters.push("json_extract(payload,'$.kind')=?");args.push(payloadKind);}return db.prepare('SELECT id FROM records '+(filters.length?'WHERE '+filters.join(' AND ')+' ':'')+'ORDER BY at DESC,id LIMIT ? OFFSET ?').all(...args,limit,offset).map(r=>decode(get.get(r.id)));},close:()=>db.close()};
 }catch(e){db.close();throw e}
}
function optIn(store){const rows=store.list({kind:'plan',payloadKind:ENGINE_RESEARCH_OPT_IN,limit:2});req(rows.length===1&&eq(store.get(rows[0].id),rows[0]),'engine-research-opt-in-missing-or-ambiguous');return rows[0];}
function latestCatalog(store){for(let i=0;i<100;i++){const r=store.list({kind:'catalog',limit:1,offset:i})[0];if(!r)break;if(r.payload?.automationCatalog===true&&eq(store.get(r.id),r))return r;}throw Error('exact-cached-catalog-unavailable');}
async function collectHardware(pin,home,signal){
 // Exact pinned native binary + fixed read-only system commands only. No
 // arbitrary PATH engine probe or borrowed endpoint. Capability failure is
 // typed, including engines needing an unreviewed custom environment.
 const fixed=new Map([['nvidia-smi','/usr/bin/nvidia-smi'],['lspci','/usr/bin/lspci'],['uname','/usr/bin/uname'],['lscpu','/usr/bin/lscpu'],['vm_stat','/usr/bin/vm_stat'],['sysctl','/usr/sbin/sysctl'],['system_profiler','/usr/sbin/system_profiler']]);
 return detectHardware({diskPath:home,llamaBinary:pin.binary,exec:async(command,args)=>{
  const selected=command===pin.binary,original=selected?pin.binary:fixed.get(command);
  if(!original)throw Error('nonapproved-metadata-command');
  const binary=await fs.realpath(original);
  const stop=AbortSignal.any([AbortSignal.timeout(6000),...(signal?[signal]:[])]);
  let pinProof=null;
  if(selected){
   req(args.length===1&&['--version','--list-devices'].includes(args[0]),'unexpected-native-metadata-flag');
   pinProof=await lockedHash(binary,{signal:stop,returnProof:true,maxBytes:512*M});
   req(pinProof.sha256===pin.sha256&&await fs.realpath(original)===binary,'native-pin-changed');
  }else{
   const st=await fs.stat(binary);req(st.isFile()&&st.uid===0&&(st.mode&0o022)===0,'unverified-system-metadata-command');
  }
  const r=await exec(binary,args,{env:{PATH:'/usr/bin:/bin',LANG:'C'},timeout:6000,maxBuffer:2*M,signal:stop});
  if(pinProof){await verifyHashProofs([pinProof],stop);req(await fs.realpath(original)===binary,'native-alias-changed');}
  return String(r.stdout??'')+(selected?'\n'+String(r.stderr??''):'');
 }});
}
/** Code-owned read-only reconstruction. No input selection, computed proof,
 * command, model path or engine record is accepted from caller. The actual
 * live branch stays disabled in engine-platform. Under outer lock this may
 * issue a review-only opaque ticket; it cannot be used to launch. */
export async function previewOwnedEngineResearch({home,signal,lockedReview=false}={}){
 let store;
 try{
  req((process.platform==='linux'||process.platform==='darwin'&&process.arch==='arm64')&&typeof home==='string'&&path.isAbsolute(home)&&await fs.realpath(home)===home,'private-supported-native-home-unavailable');
  const homeStat=await fs.lstat(home);req(homeStat.isDirectory()&&!homeStat.isSymbolicLink()&&homeStat.uid===process.getuid()&&(homeStat.mode&0o077)===0,'private-home-unverified');
  store=await readOnlyResearchStore(home);const policy=optIn(store); // default absent => no hardware/native probe
  const deadline=AbortSignal.any([AbortSignal.timeout(120000),...(signal?[signal]:[])]);
  const outer=lockedReview?await currentLock(home):null;
  const source=await verifyRunnerSource({signal:deadline}),rawSettings=await readPrivate(path.join(home,'automation-settings.json')),rawState=await readPrivate(path.join(home,'automation-state.json')),settings=readAutomationSettings(home),now=Date.now();
  req(eq(rawSettings,await readPrivate(path.join(home,'automation-settings.json'))),'private-settings-changed');
  const p=policyFacts(policy,source,settings,now),state=rawState.data,metal=p.pin.backend==='metal';
  req(metal?process.platform==='darwin'&&process.arch==='arm64':process.platform==='linux','exact-native-platform-required');
  const volumeBefore=metal?await inspectMacExternalVolume(p.externalVolume,{signal:deadline}):null;
  if(metal)req(home.startsWith(volumeBefore.root+path.sep)&&homeStat.dev===volumeBefore.dev,'private-home-not-on-pinned-external-volume');
  req(idleState(state),'local-work-or-cleanup-unverified');
  const blockers=domainReacquisitionBlocks(state,store);req(!blockers.unknown&&!blockers.globalUnsettled&&!blockers.retirementUnsettled,'historical-local-obligation-unverified');
  const engine=await probeEngineAdapter(p.pin.engineId,{binary:p.pin.binary,expectedSha256:p.pin.sha256,signal:deadline});
  const hardware=await collectHardware(p.pin,home,deadline);req(engineProbeOK(engine,p.pin,hardware),'installed-engine-or-hardware-unverified');
  // Use actual private filesystem free space, not the shell CWD.
  const disk=await fs.statfs(home);hardware.disk={freeBytes:Number(disk.bavail)*Number(disk.bsize),source:'statfs'};
  req(num(hardware.disk.freeBytes)&&hardware.disk.freeBytes>=2*G,'disk-reserve-unavailable');
  const journal=inspectEngineExecutionJournal(store);req(journal.valid&&!journal.blocked,'unresolved-engine-execution-journal');
  const descriptor=scheduledInferenceWorkloadDescriptor(),excluded=settledExactArtifacts({scopes:journal.settledScopes,source,descriptor,engine,hardware,settings,pin:p.pin});
  const catalog=latestCatalog(store),chosen=optionsFromCatalog({catalog,state,hardware,settings,pin:p.pin,excluded})[0];req(chosen&&!blockers.blocked.has(chosen.variant.files[0].sha256),'no-exact-owned-admissible-candidate');
  const v=chosen.variant,sha=v.files[0].sha256,managed=path.join(home,'managed-models');
  let before,file,header,volume;
  if(metal){
   const inspected=await verifyMacOwnedResearchArtifact({pin:p.externalVolume,home,variant:v,owned:chosen.owned,signal:deadline});
   req(eq(volumeBefore,inspected.volume),'external-volume-changed');volume=inspected.volume;file=inspected.artifact;header=file.header;
   before=await exactStat(o=>fs.lstat(file.path,o));req(sameFullMetadata(before,file),'external-owned-file-changed-after-review');
  }else{
   const expected=await downloadHfGguf({repo:v.repo,revision:v.revision,filename:v.files[0].path,sizeBytes:v.weightBytes,sha256:sha,destinationRoot:managed,maxDownloadBytes:v.weightBytes,minDiskBytes:2*G,dryRun:true});
   req(canonicalPathEqual(expected.output,chosen.owned.file),'owned-path-differs-from-publisher');
   before=await exactStat(o=>fs.lstat(expected.output,o));file=await verifyNewDomainArtifact({managed,plan:{expectedOutput:expected.output,artifactSha:sha,transferBytes:v.weightBytes},download:{output:expected.output},signal:deadline});
   const handle=await fs.open(file.path,F.O_RDONLY|F.O_NOFOLLOW|F.O_NONBLOCK);
   try{req(sameFullMetadata(before,await exactStat(o=>handle.stat(o))),'owned-header-inode-changed');header=fromGguf(await readBoundedGgufMetadata(handle,{maxBytes:64*M}));req(sameFullMetadata(before,await exactStat(o=>handle.stat(o))),'owned-header-inode-changed');}finally{await handle.close();}
   req(sameMetadata(file,chosen.owned)&&sameFullMetadata(before,await exactStat(o=>fs.lstat(file.path,o))),'owned-file-changed-after-header');
  }
  const result=reconstructEngineResearchPreview({policy,source,settings,state,catalog,engine,hardware,localProof:{...file,header},volume,descriptor,settledScopes:journal.settledScopes,home,now:Date.now()});
  req(result.status==='exact-owned-review','exact-review-reconstruction-unavailable:'+result.reason);
  req(eq(await verifyRunnerSource({signal:deadline}),source)&&eq(optIn(store),policy)&&eq(latestCatalog(store),catalog)&&eq(rawSettings,await readPrivate(path.join(home,'automation-settings.json')))&&eq(rawState,await readPrivate(path.join(home,'automation-state.json')))&&sameFullMetadata(before,await exactStat(o=>fs.lstat(file.path,o))),'review-evidence-changed');
  if(outer)req(eq(outer,await currentLock(home)),'outer-lock-changed');
  deadline.throwIfAborted();
  const observedAt=Date.parse(hardware.timestamp);req(Number.isFinite(observedAt)&&Date.now()-observedAt>=0&&Date.now()-observedAt<=30000,'hardware-metadata-stale-after-local-verification');
  // Metal remains a review-only lane even if the pure exact fit succeeds.
  // Existing live Metal watchdog and new mapped-native archive proof have
  // separate scopes; never reinterpret legacy performance or floor mismatch.
  if(metal){req(eq(volume,await inspectMacExternalVolume(p.externalVolume,{signal:deadline}))&&sameFullMetadata(before,await exactStat(o=>fs.lstat(file.path,o))),'external-volume-or-artifact-changed-before-review');return {...result,actualDispatch:'unverified-not-enabled',workflow:null,...flags};}
  const workflow=await benchmarkManagedEngine(result.selection,{home,signal:deadline,dryRun:true});
  req(workflow.prepared?.config?.fitPolicy===settings.fitPolicy&&workflow.workflow?.dryRun===true,'existing-workflow-preview-unverified');
  const response={...result,workflow,actualDispatch:'unverified-not-enabled',...flags};
  if(lockedReview){const ticket=Object.freeze({kind:'engine-research-review-ticket-v1',candidateIdentity:result.identity.key});tickets.set(ticket,{home,result,outer,rawSettings,rawState,source,policy,catalog,before,file,engine,hardware});response.ticket=ticket;}
  return response;
 }catch(e){return hold(e.message)}finally{store?.close()}
}
/** Future scheduler hook rehearsal: exact outer and existing schedule lock
 * under the same process, immutable refs/current bytes, no dispatch. */
export async function validateEngineResearchReviewTicket(ticket,{home,signal,settlement=false}={}){
 const t=tickets.get(ticket);req(t&&t.home===home,'exact-code-owned-review-ticket-required');
 const store=await readOnlyResearchStore(home);try{
 req(eq(t.outer,await currentLock(home)),'outer-lock-changed');const schedule=await currentLock(path.join(home,'schedule'));
 req(schedule.token!==t.outer.token&&eq(t.source,await verifyRunnerSource({signal}))&&eq(t.policy,optIn(store))&&eq(t.catalog,latestCatalog(store))&&eq(t.rawSettings,await readPrivate(path.join(home,'automation-settings.json')))&&eq(t.rawState,await readPrivate(path.join(home,'automation-state.json')))&&sameFullMetadata(t.before,await exactStat(o=>fs.lstat(t.file.path,o)))&&(settlement===true||Date.now()<t.result.reservation.expiresAt),'review-ticket-stale');
 signal?.throwIfAborted();
 return {status:'exact-under-lock-review',reservation:t.result.reservation,reservationDigest:t.result.reservationDigest,launchAuthorized:false,productionClearance:false};
 }finally{store.close()}
}

async function ensurePrivateScheduleHome(home){
 const dir=path.join(home,'schedule');
 try{await fs.mkdir(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const st=await fs.lstat(dir);req(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&await fs.realpath(dir)===dir,'private-schedule-home-unverified');return dir;
}
/** Explicit local operator setup. No model or runtime is launched, no
 * installation, automatic schedule, settings edit, or model download. The
 * existing configured binary (not a caller-supplied path) is SHA pinned.
 * One bounded source-bound authorization admits future NEW exact candidates
 * without per-job approvals. Revocation is immutable and fail-closed. */
export async function authorizeOwnedEngineResearch({home,backend,expectedSha256,cutoffAt,confirm=false,signal}={}){
 req(confirm===true&&process.platform==='linux'&&['cuda','cpu'].includes(backend)&&hex(expectedSha256)&&num(cutoffAt)&&cutoffAt-Date.now()>=120000&&cutoffAt-Date.now()<=48*3600000,'explicit-supported-engine-research-authorization-required');
 req(typeof home==='string'&&path.isAbsolute(home)&&await fs.realpath(home)===home,'private-supported-native-home-unavailable');
 const d=await fs.lstat(home);req(d.isDirectory()&&!d.isSymbolicLink()&&d.uid===process.getuid()&&(d.mode&0o077)===0,'private-home-unverified');
 const existing=await readOnlyResearchStore(home);existing.close();
 let unlock,store,scheduleUnlock;
 try{
  signal?.throwIfAborted();unlock=acquireLock(home);scheduleUnlock=acquireLock(await ensurePrivateScheduleHome(home));
  const settingsFile=path.join(home,'automation-settings.json'),stateFile=path.join(home,'automation-state.json'),rawSettings=await readPrivate(settingsFile),rawState=await readPrivate(stateFile),settings=readAutomationSettings(home),source=await verifyRunnerSource({signal}),now=Date.now();
  req(validSourceProof(source)&&idleState(rawState.data)&&typeof settings.binary==='string'&&path.isAbsolute(settings.binary),'exact-current-private-source-settings-idle-required');
  const policy=envelope('plan',{kind:ENGINE_RESEARCH_OPT_IN,schema:1,enabled:true,cutoffAt,sourceDigest:stableHash(source),pin:{engineId:'llama.cpp',backend,binary:settings.binary,sha256:expectedSha256},lane:'already-owned-inference-baseline'},{at:new Date(now).toISOString()});
  policyFacts(policy,source,settings,now);const binary=await fs.realpath(settings.binary),proof=await lockedHash(binary,{signal,returnProof:true,maxBytes:512*M});req(proof.sha256===expectedSha256,'configured-native-binary-pin-mismatch');
  await verifyHashProofs([proof],signal);req(await fs.realpath(settings.binary)===binary,'configured-native-binary-changed');
  const check=await readOnlyResearchStore(home);try{
   const j=inspectEngineExecutionJournal(check),blockers=domainReacquisitionBlocks(rawState.data,check);
   req(j.valid&&!j.blocked&&!blockers.unknown&&!blockers.globalUnsettled&&!blockers.retirementUnsettled,'local-obligation-unresolved');
   req(check.list({kind:'plan',payloadKind:ENGINE_EXECUTION_REVOKED,limit:1}).length===0,'previous-execution-authorization-revoked');
   const oldReviews=check.list({kind:'plan',payloadKind:ENGINE_RESEARCH_OPT_IN,limit:2}),oldApprovals=check.list({kind:'plan',payloadKind:ENGINE_EXECUTION_OPT_IN,limit:2});
   if(oldReviews.length||oldApprovals.length){
    req(oldReviews.length===1&&oldApprovals.length===1&&eq(oldReviews[0].payload,policy.payload),'different-or-ambiguous-existing-engine-research-authorization');
    const prior=exactExecutionOptIn(check,oldReviews[0],source,now);return {schemaVersion:1,status:'already-authorized',review:ref(oldReviews[0]),approval:ref(prior),cutoffAt,launchAuthorized:false};
   }
  }finally{check.close();}
  req(eq(rawSettings,await readPrivate(settingsFile))&&eq(rawState,await readPrivate(stateFile))&&eq(source,await verifyRunnerSource({signal})),'current-authorization-input-changed');
  await currentLock(home);await currentLock(path.join(home,'schedule'));signal?.throwIfAborted();
  const approval=envelope('plan',{kind:ENGINE_EXECUTION_OPT_IN,version:1,enabled:true,reviewPolicy:ref(policy),sourceDigest:stableHash(source),cutoffAt},{at:policy.at});
  const before=await exactStat(o=>fs.lstat(path.join(home,'records.sqlite'),o));store=await openStore(home);const actual=await exactStat(o=>fs.lstat(store.file,o));req(before.dev===actual.dev&&before.ino===actual.ino,'private-archive-identity-changed');
  req(store.list({kind:'plan',payloadKind:ENGINE_RESEARCH_OPT_IN,limit:1}).length===0&&store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_OPT_IN,limit:1}).length===0&&store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_REVOKED,limit:1}).length===0,'engine-research-authorization-changed');
  req(store.ingest([policy,approval])===2&&eq(store.get(policy.id),policy)&&eq(store.get(approval.id),approval),'engine-research-authorization-archive-failed');
  return {schemaVersion:1,status:'authorized',review:ref(policy),approval:ref(approval),cutoffAt,launchAuthorized:false};
 }finally{store?.close();scheduleUnlock?.();unlock?.();}
}
export async function revokeOwnedEngineResearch({home,confirm=false}={}){
 req(confirm===true&&typeof home==='string'&&path.isAbsolute(home)&&await fs.realpath(home)===home&&process.platform==='linux','explicit-native-engine-research-revocation-required');
 const d=await fs.lstat(home);req(d.isDirectory()&&!d.isSymbolicLink()&&d.uid===process.getuid()&&(d.mode&0o077)===0,'private-home-unverified');
 const existing=await readOnlyResearchStore(home);existing.close();
 let unlock,scheduleUnlock,store;try{
  unlock=acquireLock(home);scheduleUnlock=acquireLock(await ensurePrivateScheduleHome(home));
  const check=await readOnlyResearchStore(home);let approval;try{const old=check.list({kind:'plan',payloadKind:ENGINE_EXECUTION_REVOKED,limit:2});if(old.length===1)return {schemaVersion:1,status:'revoked',receipt:ref(old[0]),launchAuthorized:false};req(old.length===0,'ambiguous-engine-revocation');const rows=check.list({kind:'plan',payloadKind:ENGINE_EXECUTION_OPT_IN,limit:2});req(rows.length===1,'exact-engine-execution-authorization-unavailable');approval=rows[0];}finally{check.close();}
  store=await openStore(home);req(eq(store.get(approval.id),approval),'engine-execution-authorization-changed');
  const row=envelope('plan',{kind:ENGINE_EXECUTION_REVOKED,version:1,approval:ref(approval)});req(store.add(row)===true&&eq(store.get(row.id),row),'engine-revocation-append-failed');return {schemaVersion:1,status:'revoked',receipt:ref(row),launchAuthorized:false};
 }finally{store?.close();scheduleUnlock?.();unlock?.();}
}
export async function ownedEngineResearchStatus({home}={}){
 let store;try{
  req(typeof home==='string'&&path.isAbsolute(home)&&await fs.realpath(home)===home,'private-supported-native-home-unavailable');
  store=await readOnlyResearchStore(home);const journal=inspectEngineExecutionJournal(store),revoked=store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_REVOKED,limit:2}),approvals=store.list({kind:'plan',payloadKind:ENGINE_EXECUTION_OPT_IN,limit:2});
  return {schemaVersion:1,status:!journal.valid||journal.blocked?'unresolved-no-replay':revoked.length?'revoked':approvals.length===1?(approvals[0].payload.cutoffAt>Date.now()?'configured-not-admitted':'expired'):'not-authorized',nativeExecutionPlatform:process.platform==='linux'?'linux-only':'unsupported',pending:journal.pending.length,settled:journal.settled.length,launchAuthorized:false};
 }catch{return {schemaVersion:1,status:'not-authorized-or-unverified',launchAuthorized:false};}finally{store?.close();}
}
// Exact private production dispatch path, not a generic caller-supplied plan.
// The policy record and local owned artifact are reconstructed from current
// private state, source, runtime and filesystem. No model acquisition/deletion.
export async function runOwnedEngineResearch({home,signal}={}){
 let unlock,store,own;
 try{
  req(process.platform==='linux'&&typeof home==='string'&&path.isAbsolute(home)&&await fs.realpath(home)===home,'guarded-native-engine-execution-not-supported-on-this-platform');
  const dir=await fs.lstat(home);req(dir.isDirectory()&&!dir.isSymbolicLink()&&dir.uid===process.getuid()&&(dir.mode&0o077)===0,'private-home-unverified');
  // Explicit existing source-bound opt-in before creating even the lock.
  const ro=await readOnlyResearchStore(home);try{const policy=optIn(ro);const source=await verifyRunnerSource({signal});req(validSourceProof(source),'exact-current-source-required');exactExecutionOptIn(ro,policy,source);req(policy.payload?.enabled===true&&policy.payload.pin?.engineId==='llama.cpp'&&['cuda','cpu'].includes(policy.payload.pin.backend)&&Date.now()<policy.payload.cutoffAt,'explicit-execution-opt-in-required');const journal=inspectEngineExecutionJournal(ro);req(journal.valid&&!journal.blocked,'unresolved-engine-execution-journal');}finally{ro.close();}
  signal?.throwIfAborted();unlock=acquireLock(home);
  const review=await previewOwnedEngineResearch({home,signal,lockedReview:true}),t=tickets.get(review.ticket);
  req(t&&review.status==='exact-owned-review','exact-owned-engine-research-unavailable:'+review.reason);
  const journalCheck=await readOnlyResearchStore(home);let approval;try{approval=exactExecutionOptIn(journalCheck,t.policy,t.source);const journal=inspectEngineExecutionJournal(journalCheck);req(journal.valid&&!journal.blocked&&!journal.identities.includes(review.identity.key),'duplicate-or-unresolved-engine-execution');}finally{journalCheck.close();}
  const beforeDb=await exactStat(o=>fs.lstat(path.join(home,'records.sqlite'),o));store=await openStore(home);const afterDb=await exactStat(o=>fs.lstat(store.file,o));req(beforeDb.dev===afterDb.dev&&beforeDb.ino===afterDb.ino,'private-archive-identity-changed');
  const prepared=prepareManagedEngineWorkflow(review.selection,{home}),identity=review.identity.key,config={...prepared.config,enabled:true,automationIdentity:identity,profile:{id:'engine-execution-'+identity},engineExecution:{version:1,identity}};
  const ticket=Object.freeze({kind:'engine-research-execution-ticket-v1'});
  own={home,store,reviewTicket:review.ticket,t,identity,configDigest:stableHash(config),prepared,approval,phase:'pre-executor',opened:false,reservation:null,settlement:null};executionTickets.set(ticket,own);
  const remaining=Math.floor(approval.payload.cutoffAt-Date.now());req(remaining>=1000,'exact-execution-cutoff-expired');
  await ensurePrivateScheduleHome(home);const {runScheduledWorkflow}=await import('./scheduled-workflow.js');
  const result=await runScheduledWorkflow({home,store,config,dryRun:false,engineExecutionTicket:ticket,signal:AbortSignal.any([AbortSignal.timeout(remaining),...(signal?[signal]:[])])});
  return {schemaVersion:1,status:own.settlement?'settled':own.reservation?'unresolved-no-replay':'not-dispatched',reservation:own.reservation,settlement:own.settlement,settlementState:own.settlement?store.get(own.settlement.id)?.payload.state??null:null,qualityEvaluated:false,controlled:false,publicEligible:false,result};
 }catch(e){return {schemaVersion:1,status:own?.reservation?'unresolved-no-replay':'blocked',reservation:own?.reservation??null,reason:String(e.message??'exact-engine-execution-unavailable').slice(0,256),qualityEvaluated:false,controlled:false,publicEligible:false};}finally{store?.close();unlock?.();}
}
export function validateEngineExecutionTicket(ticket,{home,store,config}={}){
 const a=executionTickets.get(ticket);req(a&&a.home===home&&a.store===store&&config?.engineExecution?.version===1&&config.engineExecution.identity===a.identity&&a.configDigest===stableHash(config),'exact-code-owned-engine-execution-ticket-required');return a;
}
export async function openEngineExecutionTicket(ticket,{home,store,config,profile,plan,state,signal}={}){
 const a=validateEngineExecutionTicket(ticket,{home,store,config});req(!a.opened&&!a.reservation&&process.platform==='linux'&&profile.id==='engine-execution-'+a.identity&&plan.decisions.length===1&&plan.decisions[0].id===config.candidates[0].id&&plan.decisions[0].decision==='benchmark-local'&&!Object.values(state.jobs).some(j=>j.status==='running'||j.profileId===profile.id),'duplicate-or-unresolved-schedule-job');
 const proof=await validateEngineResearchReviewTicket(a.reviewTicket,{home,signal});req(proof.reservationDigest===a.t.result.reservationDigest&&eq(a.approval,exactExecutionOptIn(store,a.t.policy,a.t.source)),'engine-execution-review-ticket-changed');
 const r=a.t.result.reservation,p=a.prepared.config,l=p.limits,artifact=a.t.result.candidate.artifact;
 const journal=inspectEngineExecutionJournal(store);req(journal.valid&&!journal.blocked&&!journal.identities.includes(a.identity),'duplicate-or-unresolved-engine-execution');
 signal?.throwIfAborted();
 a.reservation=appendExecutionReservation({store,payload:{kind:EXECUTION_RESERVATION,version:1,identity:a.identity,artifactSha256:r.artifactSha256,publisherRevision:artifact.revision,engineId:'llama.cpp',backend:a.t.result.candidate.backend,executableSha256:a.t.engine.identity.executableDigest,engineProbeDigest:r.engineProbeDigest,engineVersion:a.t.engine.identity.version,hardwareDigest:r.hardwareDigest,sourceDigest:r.sourceDigest,workloadDigest:r.workloadDigest,selectionDigest:r.selectionDigest,profileDigest:a.prepared.profileDigest,configurationDigest:stableHash(p.candidates[0].backend.config),requestedCases:scheduledInferenceWorkloadDescriptor().expectedCases,caseIds:scheduledInferenceWorkloadDescriptor().caseIds,candidateId:config.candidates[0].id,jobKey:stableHash([config.candidates[0].id,profile]),maxTokens:scheduledInferenceWorkloadDescriptor().maxOutputTokens,guardPolicy:{maxMemoryBytes:l.maxMemoryBytes,minHostReserveBytes:l.minRamBytes,minGpuReserveBytes:l.minVramBytes,minDiskBytes:l.minDiskBytes},policy:r.policy,catalog:r.catalog,approval:ref(a.approval),cutoffAt:a.approval.payload.cutoffAt}});a.opened=true;activeExecutionAdmissions.add(a);return a;
}
export async function checkpointEngineExecution(a,{signal,hardware=null,executorEntered=false}={}){
 req(a?.opened&&a.reservation&&activeExecutionAdmissions.has(a),'engine-execution-reservation-required');
 if(executorEntered)a.phase='executor';
 const proof=await validateEngineResearchReviewTicket(a.reviewTicket,{home:a.home,signal});req(proof.reservationDigest===a.t.result.reservationDigest&&Date.now()<a.approval.payload.cutoffAt&&eq(a.approval,exactExecutionOptIn(a.store,a.t.policy,a.t.source))&&stableHash(a.store.get(a.reservation.id))===a.reservation.digest,'engine-execution-reservation-changed');
 if(hardware!==null)req(engineHardwareFromDetected(hardware).identityDigest===a.t.result.reservation.hardwareDigest,'engine-execution-hardware-changed');
 signal?.throwIfAborted();
}
export async function settleEngineExecution(a,scheduler){
 req(a?.reservation&&a.opened&&activeExecutionAdmissions.has(a),'engine-execution-reservation-missing');
 // Settlement runs even after cancellation, but only fresh exact source and
 // locks plus actual cleanup evidence can create an immutable terminal row.
 await validateEngineResearchReviewTicket(a.reviewTicket,{home:a.home,settlement:true});req(eq(a.approval,a.store.get(a.approval.id)),'engine-execution-opt-in-changed');const sourceAfter=await verifyRunnerSource();
 a.settlement=settleExecutionReservation({store:a.store,reservation:a.reservation,scheduler,phase:a.phase,sourceAfter});return a.settlement;
}
