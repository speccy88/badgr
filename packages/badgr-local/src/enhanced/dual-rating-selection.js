// SPDX-License-Identifier: Apache-2.0
// Code-owned prelaunch receipt helpers. No runtime start, acquisition, deletion,
// automatic selection override or persistence. Caller must hold existing locks.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {stableHash} from './store.js';
import {createDualScorelessRetryEvidence} from './dual-rating-failure.js';
import {scopeFor} from './automation.js';
import {configurationScope,researchArtifactKey} from './config-research.js';
import {hardwareProfile,lockedHash,verifyHashProofs} from './coverage-resume.js';
import {validSourceProof,verifyRunnerSource} from './coverage-finalization.js';
import {evaluateFitPolicy} from './fit-policy.js';
import {hostLoadingAdmission} from './host-loading-admission.js';
import {standaloneModelRole} from './compatibility.js';
import {verifyGeneralDiscoveryReference,verifyGeneralModel,revalidateGeneralModelEvidence} from './general-model-identity.js';
import {detectLfm3Capability,verifiedLfm3Capability,lfm3ArtifactModality} from './lfm3-capability.js';
import {buildLaunchArgs,inspectExecutable} from './runtime.js';
import {strictCudaDeviceArgs} from './engine-profile.js';
import {closedBookNativeEnvironment,CLOSED_BOOK_LAUNCHER_SHA} from './general-isolation.js';
import {generalNativeLaunchArgs,balancedGeneralPlan} from './general-runtime.js';
import {GENERAL_PROTOCOL,GENERAL_CONFIG_DIGEST} from './general-intelligence.js';
import {AGENTIC_PROTOCOL,buildAgenticCases} from './agentic-rating.js';
import {PodmanSandbox} from './agent.js';
import {verifyNewDomainArtifact} from './domain-reacquisition.js';
import {downloadHfGguf} from './hf-download.js';
import {metadataIdentity,exactStat,sameMetadata,sameFullMetadata,canonicalPathEqual} from './file-identity.js';
import {readGgufMetadata} from './gguf.js';
import {DEFAULT_BUDGET} from './fixtures/suites.js';
import {dualPublisherDescriptor,dualRatingScope,DUAL_RESERVATION} from './dual-rating-evidence.js';
const exec=promisify(execFile), GIB=2**30, MIB=2**20,runtime='llama.cpp-cuda';
const req=(ok,m)=>{if(!ok)throw Error(m)},hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),pin=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null),obj=v=>v&&typeof v==='object'&&!Array.isArray(v),exact=(v,keys)=>obj(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v),variantId=v=>typeof v==='string'&&v.length>0&&v.length<=1024;
const ref=r=>{req(r&&safeId(r.id),'Exact archive row required');return {id:r.id,digest:stableHash(r)}},read=(store,r)=>{req(exact(r,['id','digest'])&&safeId(r.id)&&hex(r.digest),'Exact archive reference required');const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Archive reference missing or changed');return row;};
export const DUAL_AUTO_DECISION='dual-rating-automatic-decision-v1',DUAL_NATIVE_PLAN='dual-rating-static-native-plan-v1',DUAL_SELECTION='dual-rating-selection-proof-v1',DUAL_LOCAL_PROOF='dual-rating-owned-local-proof-v1';
export const agenticLaunchConfig=()=>({contextTokens:4096,batchSize:256,microbatchSize:256,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16'});
export const agenticDomainBudget=()=>({...DEFAULT_BUDGET,context:4096,maxTokens:768,timeoutMs:60000,requestTimeoutMs:30000});
const generalDefaults={contextTokens:4096,parallel:1,seed:47381,temperature:0,topK:40,topP:1,minP:0,repeatPenalty:1,maxTokens:256,reasoningBudget:0,cachePrompt:false,source:'native-props-sampling-and-exact-pinned-command'};
const has=(help,f)=>new RegExp('(?:^|[\\s,])'+f+'(?=[\\s,=]|$)','m').test(help);
function sourceValid(s){return validSourceProof(s)&&['package-lock.json','packages/badgr-local/src/enhanced/coverage-finalization.js','packages/badgr-local/src/enhanced/dual-rating-selection.js','packages/badgr-local/src/enhanced/closed-book-launcher.py'].every(p=>s.files.some(f=>f.path===p))&&s.files.some(f=>f.path==='packages/badgr-local/src/enhanced/closed-book-launcher.py'&&f.sha256===CLOSED_BOOK_LAUNCHER_SHA);}
function hardwareFacts(h){
 req(h?.source==='detected'&&h.platform==='linux'&&h.architecture==='x64'&&h.memory?.unified===false&&h.gpus?.filter(g=>g.vendor==='nvidia'&&g.unified!==true).length===1&&verifiedLfm3Capability(h.runtimes?.[runtime]?.lfm3ArchitectureEvidence),'Exact single Linux CUDA native hardware capability required');
 return hardwareProfile(h,runtime);
}
function settingsValid(s){
 req(obj(s)&&s.mode==='automatic'&&s.benchmarkMode==='agent'&&['safe-fit','maximum-capacity'].includes(s.fitPolicy)&&s.ssdMode==='off'&&(['off'].includes(s.researchMode)||s.researchMode==='balanced'&&['all','cache','flash','batch'].includes(s.researchKnobs))&&Number.isFinite(s.maxMemoryGiB)&&s.maxMemoryGiB>0&&s.maxMemoryGiB<=8&&Number.isFinite(s.minModelGiB)&&s.minModelGiB>=0&&Number.isFinite(s.maxModelGiB)&&s.maxModelGiB>=s.minModelGiB&&Number.isInteger(s.contextTokens)&&s.contextTokens>=512&&s.contextTokens<=4096&&Number.isFinite(s.cudaLoadMarginMiB)&&s.cudaLoadMarginMiB>=512&&s.cudaLoadMarginMiB<=4096,'Unsupported automatic reference selection context or resource settings');
 return s;
}
function exactVariant(store,catalogRow,id){
 req(catalogRow?.kind==='catalog'&&catalogRow.payload.automationCatalog===true&&Array.isArray(catalogRow.payload.variants)&&catalogRow.payload.variants.length<=10000&&variantId(id),'Current immutable automation catalog unavailable');
 const vs=catalogRow.payload.variants.filter(v=>v.id===id);req(vs.length===1,'Selected variant absent or ambiguous');const v=vs[0],f=v.files?.[0];
 req(v.source==='huggingface'&&v.format==='gguf'&&v.complete===true&&v.gated===false&&v.private!==true&&v.files?.length===1&&hex(f?.sha256)&&pin(v.revision)&&Number.isSafeInteger(v.weightBytes)&&v.weightBytes===f.sizeBytes&&v.shape?.metadataComplete===true&&v.headerProbe?.status!=='conflict'&&standaloneModelRole(v).standaloneEligible!==false&&!/(?:^|[-_.\/])(?:imatrix|mmproj|projector|tokenizer|vocab|adapter|lora)(?:[-_.\/]|$)/i.test(f.path),'Selected variant is not exact standalone public complete GGUF metadata');
 req(!v.pipeline||['text-generation','text2text-generation','conversational'].includes(v.pipeline),'Not a text language candidate');
 const reference={catalogId:catalogRow.id,variantId:v.id,repository:v.repo,quantization:v.quantization,filename:f.path,sizeBytes:f.sizeBytes};
 const catalogEvidence=verifyGeneralDiscoveryReference({store,reference,revision:v.revision,sha256:f.sha256});
 return {v,reference,catalogEvidence,artifactSha:f.sha256,revision:v.revision,descriptorDigest:stableHash(dualPublisherDescriptor(reference,f.sha256,v.revision))};
}
function fitFacts(v,h,s,configuration=null){
 const cap=Math.floor(s.maxMemoryGiB*GIB);req(v.weightBytes>=Math.max(4,s.minModelGiB*GIB)&&v.weightBytes<=Math.min(cap,s.maxModelGiB*GIB),'Candidate exceeds approved size/memory budget');
 const cfg=configuration?.launchConfig??{};
 req(s.researchMode==='off'?configuration===null:configuration?.eligible===true&&!configuration.studyIdentity&&obj(cfg)&&Object.keys(cfg).every(k=>['contextTokens','gpuLayers','threads','batchSize','microbatchSize','cacheTypeK','cacheTypeV','flashAttention'].includes(k))&&(cfg.contextTokens===undefined||cfg.contextTokens===s.contextTokens),'Unsupported ordinary research configuration');
 const ordinary=evaluateFitPolicy(v,h,{runtime,contextTokens:s.contextTokens,fitPolicy:s.fitPolicy,maxMemoryBytes:cap,...(configuration?{cacheTypeK:cfg.cacheTypeK??'f16',cacheTypeV:cfg.cacheTypeV??'f16',microbatch:cfg.microbatchSize??512}:{})}),rating=evaluateFitPolicy(v,h,{runtime,contextTokens:4096,fitPolicy:'safe-fit',maxMemoryBytes:cap,cacheTypeK:'f16',cacheTypeV:'f16',microbatch:256});
 const staging=hostLoadingAdmission({hardware:h,runtime,weightBytes:v.weightBytes,hostReserveBytes:rating.hostReserveBytes,cacheBytes:0,loaderMarginBytes:s.cudaLoadMarginMiB*MIB});
 req(ordinary.allowed===true&&rating.allowed===true&&staging.allowed===true,'Exact selected candidate does not fit both fixed rating workloads');
 return {ordinary,rating,staging,cap};
}
/** Must be called by the actual runAutomation loop after it selects/filters/
 * chooses the candidate, not by a CLI or user-supplied model. The returned
 * categorical payload is for the future caller to append under both locks. */
export function createDualAutomaticDecision({store,preview,ordered,candidate,choice,hardwareRow,manualModelId=null,manualForce=false}={}){
 req(manualModelId===null&&manualForce===false&&preview?.settings&&preview.runtime===runtime&&Array.isArray(ordered)&&ordered.length>0&&ordered.length<=2000&&candidate?.eligible===true&&ordered.filter(x=>x===candidate).length===1&&preview.candidates?.filter(x=>x===candidate).length===1,'Actual natural automatic selection queue required; no manual override');
 const s=settingsValid(preview.settings),h=hardwareRow?.payload;req(hardwareRow?.kind==='hardware'&&eq(h,preview.hardware),'Exact current hardware archive row required');hardwareFacts(h);
 const catalog=store.get(preview.catalogId),x=exactVariant(store,catalog,candidate.id),configuration=s.researchMode==='balanced'?choice?.configuration:null,fit=fitFacts(x.v,h,s,configuration);
 req(eq(candidate.variant,x.v)&&candidate.sha256===x.artifactSha&&candidate.installed===false&&candidate.source==='huggingface'&&!candidate.domainReacquisitionOnly&&!candidate.domainReacquisitionBlocked&&!candidate.resourceRotation?.cooldownUntil&&!candidate.acquired?.backoff&&(configuration?candidate.configurations?.some(c=>eq(c,configuration))&&eq(configuration.fit,fit.ordinary):eq(candidate.fit,fit.ordinary)),'Actual selected candidate differs from independently admitted catalog fit or is blocked');
 const choiceScope=configuration?configurationScope(preview.scope,{binary:s.binary,version:h.runtimes[runtime].version,fitPolicy:s.fitPolicy,configuration}):preview.scope;
 req(choice&&choice.scope===choiceScope&&choice.key===researchArtifactKey(choiceScope,x.artifactSha)&&preview.scope===scopeFor(h,runtime,s,null),'Exact ordinary dispatch choice/scope unavailable');
 const queue=ordered.map(c=>c.id);req(queue.every(variantId)&&new Set(queue).size===queue.length,'Ambiguous selected queue');
 return {kind:DUAL_AUTO_DECISION,schema:1,catalog:ref(catalog),hardware:ref(hardwareRow),settings:{...s},runtime,ordinaryScope:preview.scope,selectedId:candidate.id,selectedIndex:ordered.indexOf(candidate),orderedIds:queue,selectedVariantDigest:stableHash(x.v),choiceKey:choice.key,choiceScope,configuration,ordinaryFitDigest:stableHash(fit.ordinary),ratingFitDigest:stableHash(fit.rating),stagingDigest:stableHash(fit.staging)};
}
function decisionFacts(row,store){
 const p=row?.payload;req(row?.kind==='plan'&&row.schema===1&&exact(p,['kind','schema','catalog','hardware','settings','runtime','ordinaryScope','selectedId','selectedIndex','orderedIds','selectedVariantDigest','choiceKey','choiceScope','configuration','ordinaryFitDigest','ratingFitDigest','stagingDigest'])&&p.kind===DUAL_AUTO_DECISION&&p.schema===1&&p.runtime===runtime&&Array.isArray(p.orderedIds)&&p.orderedIds.length>0&&p.orderedIds.length<=2000&&new Set(p.orderedIds).size===p.orderedIds.length&&p.orderedIds.every(variantId)&&Number.isInteger(p.selectedIndex)&&p.orderedIds[p.selectedIndex]===p.selectedId,'Missing code-owned exact automatic decision receipt');
 const hrow=read(store,p.hardware),h=hrow.payload;req(hrow.kind==='hardware','Invalid hardware evidence');const hp=hardwareFacts(h);
 const s=settingsValid(p.settings),x=exactVariant(store,read(store,p.catalog),p.selectedId),f=fitFacts(x.v,h,s,p.configuration),choiceScope=p.configuration?configurationScope(p.ordinaryScope,{binary:s.binary,version:h.runtimes[runtime].version,fitPolicy:s.fitPolicy,configuration:p.configuration}):p.ordinaryScope;
 req(p.selectedVariantDigest===stableHash(x.v)&&p.ordinaryScope===scopeFor(h,runtime,s,null)&&p.choiceScope===choiceScope&&p.choiceKey===researchArtifactKey(choiceScope,x.artifactSha)&&p.ordinaryFitDigest===stableHash(f.ordinary)&&p.ratingFitDigest===stableHash(f.rating)&&p.stagingDigest===stableHash(f.staging),'Automatic fit or selection identity changed');
 return {...x,hardware:h,hardwareDigest:stableHash(hp),cap:f.cap};
}
// Internal natural Python opportunity replay uses the same actual automatic decision proof.
export function resolveDualAutomaticDecision(row,store){return decisionFacts(row,store);}
function validateNativeInputs(p){
 req(exact(p,['kind','schema','hardware','sourceProof','capability','engine','help','devices','sandbox','alias'])&&p.kind===DUAL_NATIVE_PLAN&&p.schema===1&&sourceValid(p.sourceProof)&&verifiedLfm3Capability(p.capability)&&exact(p.engine,['executable','libraries'])&&p.engine.executable===p.capability.executableSha256&&Array.isArray(p.engine.libraries)&&p.engine.libraries.length>0&&p.engine.libraries.length<=32&&p.engine.libraries.every(l=>exact(l,['name','sha256'])&&/^lib(?:llama|ggml)[A-Za-z0-9_.-]*\.so(?:\.[A-Za-z0-9_.-]+)*$/.test(l.name)&&hex(l.sha256))&&new Set(p.engine.libraries.map(l=>l.name)).size===p.engine.libraries.length&&p.engine.libraries.filter(l=>/^libllama\.so(?:\.|$)/.test(l.name)&&l.sha256===p.capability.librarySha256).length===1,'Exact installed native fingerprint/source proof unavailable');
 req(typeof p.help==='string'&&p.help.length>0&&p.help.length<=2*1024*1024&&typeof p.devices==='string'&&p.devices.length<=65536&&typeof p.alias==='string'&&/^[A-Za-z0-9 ._():+-]{1,180}$/.test(p.alias)&&exact(p.sandbox,['verified','adapter','imageId','memoryMiB','cpus','maxPids'])&&p.sandbox.verified===true&&p.sandbox.adapter==='rootless-podman'&&/^sha256:[a-f0-9]{64}$/.test(p.sandbox.imageId)&&p.sandbox.memoryMiB===256&&p.sandbox.cpus===1&&p.sandbox.maxPids===64,'Exact reference sandbox or static runtime flags unavailable');
}
function nativeFacts(row,store){
 const p=row?.payload;req(row?.kind==='plan'&&row.schema===1,'Exact native plan archive row required');validateNativeInputs(p);
 const h=read(store,p.hardware),hp=hardwareFacts(h.payload);req(h.kind==='hardware'&&eq(p.capability,h.payload.runtimes[runtime].lfm3ArchitectureEvidence)&&p.capability.version===hp.runtimeVersion,'Static native evidence mismatches actual detected hardware');
 const config=agenticLaunchConfig(),strict=strictCudaDeviceArgs(p.help,p.devices,config);
 req(strict[strict.indexOf('--device')+1]==='CUDA0'&&strict[strict.indexOf('--fit')+1]==='off'&&['--host','--port','--api-key','--alias','--parallel','--offline'].every(f=>has(p.help,f)),'Exact pinned native single CUDA0 launch flags unavailable');
 generalNativeLaunchArgs(p.help,strict,config); // validate all fixed closed-book flags, no execution
 const args=['-m','<-m omitted>','--host','127.0.0.1','--port','<--port omitted>','--api-key','<--api-key omitted>',...(has(p.help,'--jinja')?['--jinja']:[]),'--parallel','1','--alias',p.alias,...strict,'--offline',...buildLaunchArgs('llama.cpp',p.help,config)];
 const engine={...p.engine,version:p.capability.version,id:'llama.cpp'};
 const lanes={general:{protocol:GENERAL_PROTOCOL,configDigest:GENERAL_CONFIG_DIGEST,runtimeDigest:stableHash({engine:p.engine,defaults:generalDefaults,launchConfig:config}),expected:54},agentic:{protocol:AGENTIC_PROTOCOL,configDigest:stableHash({protocol:AGENTIC_PROTOCOL,caseFingerprints:buildAgenticCases().map(c=>({id:c.id,sha256:stableHash(c)})),budget:agenticDomainBudget(),adapter:{kind:runtime,model:p.alias,framework:'reference',frameworkVersion:null},sandbox:p.sandbox}),runtimeDigest:stableHash({engine,launchConfig:config,actualConfig:config,args,residency:'gpu-reported-full'}),expected:54}};
 return {hardwareDigest:stableHash(hp),sourceDigest:stableHash(p.sourceProof),lanes,alias:p.alias};
}
/** Static read-only installed fingerprint. The trusted caller must supply
 * current hardware row and an explicitly approved existing local sandbox
 * image. The actual PodmanSandbox.verify() probe runs locally (no image pull
 * and no external network); no model launch or weight transfer here. The
 * archive prediction is never evidence of actual post-load mapped libraries. */
export async function collectDualStaticNativePlan({store,hardwareRow,binary,sourceProof,sandboxImage,alias,signal}={}){
 req(process.platform==='linux'&&process.arch==='x64'&&path.isAbsolute(binary)&&hardwareRow?.kind==='hardware'&&eq(store.get(hardwareRow.id),hardwareRow),'Exact local hardware/runtime context required');
 const h=hardwareRow.payload,profile=hardwareFacts(h),stop=AbortSignal.any([AbortSignal.timeout(90000),...(signal?[signal]:[])]),env=closedBookNativeEnvironment(binary);
 const text=async(file,args)=>{const r=await exec(file,args,{encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024,env,signal:stop});return String(r.stdout??'')+'\n'+String(r.stderr??'');};
 const actualSource=await verifyRunnerSource({signal:stop});req(sourceValid(actualSource)&&eq(actualSource,sourceProof),'Current runner source drift');
 const capability=await detectLfm3Capability({binary,version:profile.runtimeVersion,platform:process.platform,architecture:process.arch,cuda:true,exec:text});req(verifiedLfm3Capability(capability),'Pinned official native capability unavailable');
 const exe=await fs.realpath(binary),exeHash=await lockedHash(exe,{signal:stop,maxBytes:64*MIB});req(exeHash===capability.executableSha256,'Installed executable changed');
 const links=await text('ldd',[exe]);req(!/=>\s*not found/i.test(links),'Unresolved native libraries');
 const all=[...links.matchAll(/^\s*(lib(?:llama|ggml)[^\s]*\.so(?:\.[^\s]*)*)\s+=>\s+(\/[^\r\n]+?)\s+\(0x[0-9a-f]+\)\s*$/gim)];
 req(all.length>0&&all.length<=32,'Bounded installed engine library list unavailable');
 const files=[];for(const a of all){const real=await fs.realpath(a[2]);req(path.dirname(real)===path.dirname(exe),'Engine dependency outside exact approved installation');files.push(real);}
 const unique=[...new Set(files)].sort(),remaining={bytes:3*GIB},libraries=[],proofs=[];req(unique.length===files.length,'Ambiguous engine library mapping');
 for(const f of unique){const proof=await lockedHash(f,{signal:stop,maxBytes:2*GIB,remaining,returnProof:true});proofs.push(proof);libraries.push({name:path.basename(f),sha256:proof.sha256});}
 const help=await inspectExecutable(exe,{environment:env,execImpl:(f,a,o)=>exec(f,a,{...o,signal:stop})}),devices=await text(exe,['--list-devices']);
 await verifyHashProofs(proofs,stop);
 req(await lockedHash(exe,{signal:stop,maxBytes:64*MIB})===exeHash&&eq(await verifyRunnerSource({signal:stop}),sourceProof),'Installed runtime or source changed during read-only preflight');
 req(typeof sandboxImage==='string'&&sandboxImage.length>0&&sandboxImage.length<=512,'Explicit approved local sandbox image required');
 const sandbox=await new PodmanSandbox({image:sandboxImage}).verify();stop.throwIfAborted();req(eq(await verifyRunnerSource({signal:stop}),sourceProof),'Runner source changed during sandbox verification');
 const payload={kind:DUAL_NATIVE_PLAN,schema:1,hardware:ref(hardwareRow),sourceProof,capability,engine:{executable:exeHash,libraries},help,devices,sandbox,alias};validateNativeInputs(payload);return payload;
}
/** Verify the already acquired, exact sole Badgr-owned regular file. No
 * download: downloader dry-run only provides canonical managed destination.
 * Caller must pass the live owned ledger entry under locks. */
export async function collectDualOwnedLocalProof({store,decision,managed,owned,signal}={}){
 const d=decisionFacts(decision,store),r=d.reference;
 req(path.isAbsolute(managed)&&owned?.sha256===d.artifactSha&&!owned.deletedAt&&owned.sourceVariant?.id===d.v.id&&eq(owned.sourceVariant,d.v)&&typeof owned.file==='string','Exact currently owned immutable selected artifact required');
 signal?.throwIfAborted();
 const plan=await downloadHfGguf({repo:r.repository,revision:d.revision,filename:r.filename,sizeBytes:r.sizeBytes,sha256:d.artifactSha,destinationRoot:managed,maxDownloadBytes:r.sizeBytes,maxTransferBytes:r.sizeBytes,minDiskBytes:2*GIB,dryRun:true});
 req(canonicalPathEqual(plan.output,owned.file),'Owned path differs from exact publisher managed location');
 const before=await exactStat(o=>fs.lstat(plan.output,o));
 const fp=await verifyNewDomainArtifact({managed,plan:{expectedOutput:plan.output,transferBytes:r.sizeBytes,artifactSha:d.artifactSha},download:{output:plan.output},signal});
 req(eq(metadataIdentity(fp),metadataIdentity(owned))&&sameMetadata(before,fp)&&sameFullMetadata(before,await exactStat(o=>fs.lstat(fp.path,o))),'Owned file identity changed');
 const modelProof=verifyGeneralModel({store,candidate:{generalModel:r,revision:d.revision,sha256:d.artifactSha},info:{size:fp.size},computedSha256:fp.sha256,metadata:await readGgufMetadata(fp.path,{maxBytes:64*MIB})});
 req(sameFullMetadata(before,await exactStat(o=>fs.lstat(fp.path,o)))&&canonicalPathEqual(await fs.realpath(fp.path),fp.path),'Owned file changed after native metadata proof');
 signal?.throwIfAborted();
 return {kind:DUAL_LOCAL_PROOF,schema:1,decision:ref(decision),model:modelProof.model,modelEvidence:modelProof.evidence,fileIdentityDigest:stableHash(metadataIdentity(fp)),ownedIdentityDigest:stableHash(metadataIdentity(owned))};
}
function localFacts(row,decision,store){
 const p=row?.payload;req(row?.kind==='plan'&&row.schema===1&&exact(p,['kind','schema','decision','model','modelEvidence','fileIdentityDigest','ownedIdentityDigest'])&&p.kind===DUAL_LOCAL_PROOF&&p.schema===1&&eq(p.decision,ref(decision))&&hex(p.fileIdentityDigest)&&p.fileIdentityDigest===p.ownedIdentityDigest,'Exact already-local owned artifact proof required');
 req(revalidateGeneralModelEvidence({store,model:p.model,evidence:p.modelEvidence}),'Exact local publisher and native file type evidence unavailable');
 return p.model;
}
export function dualModelAlias(v){
 const base=v.repo.split('/').at(-1)+' '+v.quantization;
 req(/^[A-Za-z0-9 ._():+-]{1,160}$/.test(base),'Unsafe exact dual display alias');
 return base+(lfm3ArtifactModality(v.files[0].sha256,v.revision)==='text-only-decoder'?' (text-only decoder)':'');
}
function selectionFacts(row,store){
 const p=row?.payload;req(row?.kind==='plan'&&row.schema===1&&exact(p,['kind','schema','decision','native','local'])&&p.kind===DUAL_SELECTION&&p.schema===1,'Exact code-owned dual selection receipt required');
 const decision=read(store,p.decision),d=decisionFacts(decision,store),n=nativeFacts(read(store,p.native),store),model=localFacts(read(store,p.local),decision,store);const {ggufFileType,...descriptor}=model;req(stableHash(descriptor)===d.descriptorDigest,'Already-local artifact differs from selected exact descriptor');req(d.hardwareDigest===n.hardwareDigest,'Automatic selection and static native hardware differ');
 // Candidate alias comes from existing automatic selected repository; VL
 // decoder-only suffix must be the scheduler's own exact alias when used.
 req(n.alias===dualModelAlias(d.v),'Native plan alias differs from automatic selected model');
 const facts={artifactSha:d.artifactSha,revision:d.revision,descriptorDigest:d.descriptorDigest,sourceDigest:n.sourceDigest,hardwareDigest:n.hardwareDigest,lanes:n.lanes};
 return {facts:{...facts,scope:dualRatingScope(facts),eligible:true},reference:d.reference,catalogEvidence:d.catalogEvidence};
}
export function createDualSelectionPayload({store,decision,native,local}={}){
 const payload={kind:DUAL_SELECTION,schema:1,decision:ref(decision),native:ref(native),local:ref(local)};selectionFacts({kind:'plan',schema:1,payload},store);return payload;
}
export function resolveDualSelection(row,_expect,store){return selectionFacts(row,store).facts;}
export function createDualReservationPayload({store,selection,dispatchId,lane,batchOrdinal,batchCaseIds,expectedCohortId=null,retryContext=null}={}){
 const s=selectionFacts(selection,store),f=s.facts;
 req(hex(dispatchId)&&['general','agentic'].includes(lane)&&Number.isInteger(batchOrdinal)&&batchOrdinal>=1&&batchOrdinal<=54&&Array.isArray(batchCaseIds)&&batchCaseIds.length>=1&&batchCaseIds.length<=27&&new Set(batchCaseIds).size===batchCaseIds.length&&(expectedCohortId===null||hex(expectedCohortId))&&(batchOrdinal===1||expectedCohortId!==null||batchOrdinal===2&&retryContext),'Exact bounded next dispatch required');
 const roster=(lane==='general'?balancedGeneralPlan('placeholder'):buildAgenticCases()).map(c=>c.id);req(batchCaseIds.every(i=>roster.includes(i)),'Unknown reserved case');
 const {eligible,...identity}=f,plan={...identity,lane,configDigest:f.lanes[lane].configDigest,runtimeDigest:f.lanes[lane].runtimeDigest,catalogReference:s.reference,catalogEvidence:s.catalogEvidence,expectedCohortId,batchOrdinal,batchCaseIds:[...batchCaseIds]};
 const retry=expectedCohortId===null&&batchOrdinal===2;
 req(retry?retryContext!==null:retryContext===null,'Retry requires exactly one prior settled scoreless failure');
 if(retry)plan.retryEvidence=createDualScorelessRetryEvidence({...retryContext,store,selection,dispatchId,plan});
 return {kind:DUAL_RESERVATION,schema:1,dispatchId,plan};
}
