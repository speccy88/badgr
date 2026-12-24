// SPDX-License-Identifier: Apache-2.0
// Code-owned reserved native lane admission. No acquisition, state mutation,
// external commands or scheduling; actual executor retains every existing guard.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {stableHash} from './store.js';
import {inspectDualObligations} from './dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,resolveDualReservation,DUAL_RESERVATION} from './dual-rating-evidence.js';
import {planDualRatingNext} from './dual-rating-plan.js';
import {agenticLaunchConfig,dualModelAlias,resolveDualSelection} from './dual-rating-selection.js';
import {hardwareProfile,lockedHash,verifyHashProofs} from './coverage-resume.js';
import {validSourceProof} from './coverage-finalization.js';
import {metadataIdentity,exactStat,sameMetadata,sameFullMetadata} from './file-identity.js';
import {verifiedLfm3Capability} from './lfm3-capability.js';
import {quarantineIdleState} from './domain-quarantine-evidence.js';
import {domainReacquisitionBlocks} from './domain-reacquisition.js';
import {inspectCompletionOrphan} from './coverage-completion-hold.js';
const GIB=2**30, MIB=2**20, runtime='llama.cpp-cuda';
const req=(v,m)=>{if(!v)throw Error(m);},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const ref=r=>({id:r.id,digest:stableHash(r)}),readRef=(store,r)=>{req(exact(r,['id','digest'])&&typeof r.id==='string'&&hex(r.digest),'Exact dispatch evidence reference required');const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Missing or changed dispatch evidence');return row;};
const privateStat=st=>st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o077)===0;
async function readPrivate(file,max){
 const named=await fs.lstat(file);req(privateStat(named)&&named.size>0&&named.size<=max,'Unsafe private scheduler state');const fd=await fs.open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const start=await fd.stat();req(privateStat(start)&&sameFullMetadata(start,named),'Private state changed before read');const buffer=Buffer.alloc(start.size+1);let measured=0;while(measured<buffer.length){const {bytesRead}=await fd.read(buffer,measured,buffer.length-measured,measured);if(!bytesRead)break;measured+=bytesRead;}const data=buffer.subarray(0,measured);const last=await fd.stat(),after=await fs.lstat(file);req(data.length===start.size&&sameFullMetadata(start,last)&&sameFullMetadata(start,after)&&privateStat(after),'Private state changed while read');return JSON.parse(data.toString('utf8'));}finally{await fd.close();}
}
async function ownedPrivateDir(dir){const real=await fs.realpath(dir),st=await fs.lstat(dir);req(real===dir&&st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o022)===0,'Unsafe private managed directory');return real;}
function ownLock(lock){return lock?.pid===process.pid&&lock.host===os.hostname()&&typeof lock.token==='string'&&/^[a-f0-9-]{36}$/.test(lock.token);}
export function validateDualWorkflow(config,candidates,s){
 if(config.dualRating===undefined)return null;
 req(process.platform==='linux'&&process.arch==='x64'&&typeof process.getuid==='function','Dual native reference requires private Linux x64 CUDA home');
 const d=config.dualRating,c=candidates[0];
 req(exact(d,['schema','obligation','dispatchId'])&&d.schema===1&&hex(d.obligation)&&hex(d.dispatchId)&&candidates.length===1&&config.automationIdentity===d.dispatchId&&config.profile?.id==='dual-'+d.dispatchId,'Exact exclusive dual reservation required');
 const mode=config.benchmarkMode;req(['agent','general-intelligence'].includes(mode)&&c.backend.kind===runtime&&path.isAbsolute(c.backend.binary)&&!c.backend.optimization&&eq(c.backend.config,agenticLaunchConfig())&&!config.allowDownloads&&!config.coverageOnly&&!config.coverageExpectedCohort&&!config.domainBackfill&&!config.practicalFollowup&&!config.captureQuickBaselineProof&&!s.study&&!s.domainStudy&&!s.promote&&!s.aiJudge&&!config.allowBattery,'Dual native lane cannot use ordinary, historical, SSD, downloaded or mixed workload');
 req(s.fitPolicy==='safe-fit'&&s.maxMemoryBytes<=8*GIB&&s.minDiskBytes>=2*GIB&&s.minRamBytes>=2*GIB&&s.minVramBytes>=768*MIB&&s.maxHostLoad<=.8&&s.maxGpuUtilization<=10&&s.maxTemperatureC<=75&&s.contextTokens===4096&&s.taskTimeoutMs===60000&&s.requestTimeoutMs===30000&&s.maxTokens===(mode==='agent'?768:256)&&s.seed===(mode==='agent'?42:47381)&&(!config.benchmark?.sampling||Object.keys(config.benchmark.sampling).length===0)&&config.limits?.maxCandidates===1,'Dual lane requires fixed reference settings and existing safe resource limits');
 req(mode==='general-intelligence'?!!config.generalIntelligence&&config.sandboxImage==null:typeof config.sandboxImage==='string'&&config.sandboxImage.length>0,'Exact native reference lane prerequisites required');
 return {...d,lane:mode==='general-intelligence'?'general':'agentic'};
}
/** Reserved dispatch namespace cannot be repurposed through ordinary config.
 * Existing unrelated ordinary identities retain their previous behavior. */
export function assertNoDualFallback(config,store){
 req(!String(config.profile?.id??'').startsWith('dual-'),'Reserved dual profile requires exact code-owned lane');
 if(!hex(config.automationIdentity))return;
 req(typeof store?.list==='function','Exact reservation archive index unavailable');const rows=store.list({kind:'plan',payloadKind:DUAL_RESERVATION,limit:1001});
 req(Array.isArray(rows)&&rows.length<=1000&&!rows.some(r=>r.payload?.dispatchId===config.automationIdentity),'Reserved dual dispatch cannot execute an ordinary workflow');
}
/** Fresh under the existing current-process automation and scheduler locks.
 * A typed config is not authorization: exact state, active obligation, selection,
 * reservation, immutable owned file and source evidence must all agree. */
export async function loadDualDispatch({home,dual,candidate,config,settings,store,now,sourceProof,signal}={}){
 req(process.platform==='linux'&&process.arch==='x64'&&typeof process.getuid==='function'&&path.isAbsolute(home),'Dual native reference requires private Linux x64 CUDA home');signal?.throwIfAborted();
 await ownedPrivateDir(home);await ownedPrivateDir(path.join(home,'schedule'));const managed=await ownedPrivateDir(path.join(home,'managed-models'));
 const lock=await readPrivate(path.join(home,'run.lock'),4096),scheduleLock=await readPrivate(path.join(home,'schedule','run.lock'),4096);req(ownLock(lock)&&ownLock(scheduleLock)&&lock.token!==scheduleLock.token,'Dual dispatch requires current-process automation and scheduler locks');
 const state=await readPrivate(path.join(home,'automation-state.json'),64*MIB);req(state.schema===1&&state.owned&&typeof state.owned==='object'&&!Array.isArray(state.owned)&&state.attempts&&typeof state.attempts==='object'&&!Array.isArray(state.attempts)&&state.dualRatingHeads,'Exact durable dual journal state unavailable');
 const blocks=domainReacquisitionBlocks(state,store),old=inspectCompletionOrphan(state,store);req(quarantineIdleState(state)&&!state.stagedStudy?.active&&!state.coverageCompletion?.active&&old.status==='none'&&!blocks.unknown&&!blocks.globalUnsettled&&!blocks.retirementUnsettled&&!blocks.blocked.has(candidate.sha256),'Existing active or unresolved work prevents exclusive dual dispatch');
 const snap=inspectDualObligations({store,heads:state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}),g=snap.groups.get(dual.obligation),lane=g?.lanes?.[dual.lane];
 req(!snap.unknown&&g&&!g.closed&&lane&&!lane.closed&&now>=g.at&&now<g.spec.expiresAt&&lane.starts.length===lane.settled.length+1&&lane.starts.at(-1).dispatchId===dual.dispatchId,'Exact unexpired pending dual obligation unavailable');
 const next=planDualRatingNext({store,heads:state.dualRatingHeads,now,remainingMs:0});req(next.action==='hold'&&next.reason==='awaiting-exact-lifecycle'&&next.obligation===dual.obligation&&next.lane===dual.lane,'Pending dispatch already has evidence or ambiguous archive');
 const reservation=resolveDualReservation(store,dual.dispatchId),p=reservation.plan,selection=readRef(store,g.spec.selection),facts=resolveDualSelection(selection,null,store),decision=readRef(store,selection.payload.decision),native=readRef(store,selection.payload.native),local=readRef(store,selection.payload.local),hardwareRow=readRef(store,decision.payload.hardware),catalog=store.get(p.catalogReference.catalogId),variant=catalog?.payload?.variants?.filter(v=>v.id===p.catalogReference.variantId);
 req(reservation.planDigest===lane.starts.at(-1).planDigest&&p.scope===g.spec.scope&&p.lane===dual.lane&&p.artifactSha===candidate.sha256&&p.revision===candidate.revision&&p.catalogReference.variantId===candidate.id&&facts.artifactSha===p.artifactSha&&variant?.length===1&&candidate.modelName===dualModelAlias(variant[0]),'Exact reserved artifact, alias or lane differs');
 req(validSourceProof(sourceProof)&&stableHash(sourceProof)===p.sourceDigest&&eq(sourceProof,native.payload.sourceProof),'Current verified runner source differs');
 const maxMemoryBytes=Math.floor(decision.payload.settings.maxMemoryGiB*GIB);req(settings.maxMemoryBytes<=maxMemoryBytes&&settings.cudaLoadMarginBytes>=decision.payload.settings.cudaLoadMarginMiB*MIB&&settings.maxModelBytes<=Math.floor(decision.payload.settings.maxModelGiB*GIB),'Dual resource limits exceed approved automatic selection');
 if(dual.lane==='general')req(eq(candidate.generalModel,p.catalogReference)&&config.generalIntelligence.batchId===dual.dispatchId&&config.generalIntelligence.batchCap===p.batchCaseIds.length&&(config.generalIntelligence.expectedCohortId??null)===p.expectedCohortId,'Exact General reservation roster differs');
 else req(config.sandboxImage===native.payload.sandbox.imageId,'Exact pre-approved Agentic sandbox image differs');
 const own=state.owned[p.artifactSha];req(own?.sha256===p.artifactSha&&!own.deletedAt&&!['intent','uncertain'].includes(own.cacheEviction?.phase)&&eq(own.sourceVariant,variant[0])&&own.file===candidate.modelPath&&stableHash(metadataIdentity(own))===local.payload.ownedIdentityDigest,'Exact durable Badgr ownership differs');
 const actual=await fs.realpath(own.file),relative=path.relative(managed,actual),stat=await exactStat(o=>fs.lstat(actual,o));req(actual===own.file&&relative&&relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative)&&stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.uid===process.getuid()&&(stat.mode&0o022)===0&&sameMetadata(stat,own)&&stat.size===p.catalogReference.sizeBytes&&stableHash(metadataIdentity(stat))===local.payload.fileIdentityDigest,'Exact canonical Badgr-owned file inode changed');
 for(let dir=path.dirname(actual);dir!==managed;dir=path.dirname(dir)){req(dir!==path.dirname(dir),'Owned path escaped managed root');await ownedPrivateDir(dir);}
 // Recheck state and both tokens after all asynchronous reads; no guessed stale snapshot.
 req(eq(await readPrivate(path.join(home,'run.lock'),4096),lock)&&eq(await readPrivate(path.join(home,'schedule','run.lock'),4096),scheduleLock)&&eq(await readPrivate(path.join(home,'automation-state.json'),64*MIB),state),'Dual dispatch state or lock changed');signal?.throwIfAborted();
 return {reservation,plan:p,native:native.payload,hardwareRow,sourceProof,owned:own,expiresAt:g.spec.expiresAt,lease:{home,lock,scheduleLock,stateDigest:stableHash(state)}};
}
export async function assertDualLease(admission,signal){
 const l=admission.lease;signal?.throwIfAborted();req(ownLock(l.lock)&&ownLock(l.scheduleLock)&&eq(await readPrivate(path.join(l.home,'run.lock'),4096),l.lock)&&eq(await readPrivate(path.join(l.home,'schedule','run.lock'),4096),l.scheduleLock)&&stableHash(await readPrivate(path.join(l.home,'automation-state.json'),64*MIB))===l.stateDigest,'Dual dispatch lease changed');signal?.throwIfAborted();
}
export function assertDualHardware(admission,hardware){req(hardware?.source==='detected'&&hardware.platform==='linux'&&hardware.architecture==='x64'&&verifiedLfm3Capability(hardware.runtimes?.[runtime]?.lfm3ArchitectureEvidence)&&eq(hardware.runtimes[runtime].lfm3ArchitectureEvidence,admission.native.capability)&&stableHash(hardwareProfile(hardware,runtime))===admission.plan.hardwareDigest,'Current native hardware/capability differs from exact reservation');}
/** Hash approved binary and native direct library closure BEFORE any execution.
 * Actual mapped library identity is independently verified after guarded load. */
export async function verifyDualNativeFiles({binary,admission,signal}={}){
 const actual=await fs.realpath(binary);req(actual===binary&&path.isAbsolute(binary),'Dual native executable must be canonical');const dir=path.dirname(actual),dirStat=await fs.lstat(dir);req(dirStat.isDirectory()&&!dirStat.isSymbolicLink()&&(dirStat.mode&0o022)===0,'Unsafe native installation directory');const expected=admission.native.engine,remaining={bytes:3*GIB};
 const stop=AbortSignal.any([AbortSignal.timeout(30000),...(signal?[signal]:[])]),exe=await lockedHash(actual,{signal:stop,maxBytes:64*MIB,remaining,returnProof:true});req(exe.sha256===expected.executable&&(exe.stat.mode&0o022n)===0n,'Dual native executable checksum differs or writable by others');const proofs=[exe];
 for(const lib of expected.libraries){req(/^lib(?:llama|ggml)[A-Za-z0-9_.-]*\.so(?:\.[A-Za-z0-9_.-]+)*$/.test(lib.name),'Invalid native library identity');const file=path.join(dir,lib.name);req(await fs.realpath(file)===file,'Dual native library must be canonical');const proof=await lockedHash(file,{signal:stop,maxBytes:2*GIB,remaining,returnProof:true});req(proof.sha256===lib.sha256&&(proof.stat.mode&0o022n)===0n,'Dual native library checksum differs or writable by others');proofs.push(proof);}
 await verifyHashProofs(proofs,stop);return {engine:expected,proofs};
}
