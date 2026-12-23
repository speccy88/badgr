import {verifyRunnerSource} from './coverage-finalization.js';
// Append-only exact-cohort coverage study. Apache-2.0.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {stableHash} from './store.js';
import {buildDomainCases,summarizeDomainScorecard,DOMAIN_PROTOCOL} from './domain-scorecard.js';
import {buildProfessionalCases,summarizeProfessionalScorecard,PROFESSIONAL_PROTOCOL} from './professional-work.js';
import {DEFAULT_BUDGET,buildCases} from './fixtures/suites.js';
import {runSuite} from './agent.js';
export const COVERAGE_PROTOCOL='coverage-resume-v1';
const HEX=/^[a-f0-9]{64}$/;
const REV=/^[a-f0-9]{40}$/;
const rawHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const measured=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
const universe=protocol=>protocol===DOMAIN_PROTOCOL?buildDomainCases():protocol===PROFESSIONAL_PROTOCOL?buildProfessionalCases():null;
const codeFiles=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'];
async function lockedHash(file,{signal,maxBytes=512*2**20}={}){
 const st=await fs.stat(file);if(!st.isFile()||st.size<=0||st.size>maxBytes)throw Error('Unverified runtime file');
 const h=createHash('sha256');let count=0;
 for await(const b of createReadStream(file,{signal,highWaterMark:1024*1024})){count+=b.length;if(count>st.size)throw Error('Runtime file grew');h.update(b);}
 const after=await fs.stat(file);
 if(count!==st.size||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino||after.dev!==st.dev)throw Error('Runtime file changed');
 return h.digest('hex');
}
async function privateInstance(home){
 const file=path.join(home,'coverage-instance-id');
 try{const fd=await fs.open(file,'wx',0o600);try{await fd.writeFile(randomUUID()+'\n');}finally{await fd.close();}}catch(e){if(e.code!=='EEXIST')throw e;}
 const stat=await fs.lstat(file);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>80||(process.platform!=='win32'&&(stat.mode&0o077)))throw Error('Unsafe coverage instance ID');
 const id=(await fs.readFile(file,'utf8')).trim();if(!/^[0-9a-f-]{36}$/.test(id))throw Error('Unverified coverage instance ID');
 return rawHash(id);
}
async function engineHash({load,backend,signal}){
 // Linux can prove the actually running executable, not merely a binary on PATH.
 // On other OSes fail closed rather than infer exact engine identity from a label.
 if(process.platform!=='linux'||!Number.isSafeInteger(backend?.child?.pid)||backend.child.pid<2||!load?.command?.binary)throw Error('Verified running-engine fingerprint unavailable');
 const exe='/proc/'+backend.child.pid+'/exe';
 const digest=await lockedHash(exe,{signal});
 // Loaded engine-specific shared libraries may differ even with the same launcher.
 const maps=await fs.readFile('/proc/'+backend.child.pid+'/maps','utf8');
 const names=[...new Set(maps.split('\n').map(l=>l.match(/\s(\/[^\n]+)$/)?.[1]).filter(x=>x&&/\/(?:lib(?:llama|ggml)[^/]*\.so(?:\.[^/ ]+)*)$/.test(x)))].sort();
 if(names.length>32)throw Error('Engine library list exceeds bound');
 const libraries=[];
 for(const n of names)libraries.push({name:path.basename(n),sha256:await lockedHash(n,{signal})});
 return {executable:digest,libraries};
}
export function hardwareProfile(h,kind){
 if(!h||h.source!=='detected'||typeof h.platform!=='string'||typeof h.release!=='string'||typeof h.architecture!=='string'||typeof h.cpu?.model!=='string'||!Number.isInteger(h.cpu.logicalCores)||!Number.isFinite(h.memory?.totalBytes)||typeof h.memory.unified!=='boolean'||!Array.isArray(h.gpus)||typeof h.runtimes?.[kind]?.version!=='string')throw Error('Incomplete hardware/build evidence');
 const gpus=h.gpus.map(g=>({name:g.name??null,vendor:g.vendor??null,totalBytes:g.totalBytes??null,cores:g.cores??null,driverVersion:g.driverVersion??null,pcieGeneration:g.pcieGeneration??null,pcieWidth:g.pcieWidth??null,unified:g.unified??null}));
 if(kind==='llama.cpp-cuda'&&!gpus.some(g=>g.vendor==='nvidia'&&typeof g.driverVersion==='string'&&Number.isFinite(g.totalBytes)&&Number.isFinite(g.pcieGeneration)&&Number.isFinite(g.pcieWidth)))throw Error('Incomplete CUDA hardware evidence');
 return {platform:h.platform,release:h.release,architecture:h.architecture,cpu:{model:h.cpu.model,logicalCores:h.cpu.logicalCores,physicalCores:h.cpu.physicalCores??null,instructionSets:[...(h.cpu.instructionSets??[])].sort()},memory:{totalBytes:h.memory.totalBytes,unified:h.memory.unified},gpus,runtimeVersion:h.runtimes[kind].version};
}
function normalizeArgs(args){
 if(!Array.isArray(args)||!args.length||args.length>256||args.some(x=>typeof x!=='string'||x.length>4096))throw Error('Unverified actual runtime arguments');
 return args.map((v,i)=>['--port','--api-key','-m','--model'].includes(args[i-1])?'<'+args[i-1]+' omitted>':v);
}
function sandboxProfile(s){
 if(s?.verified!==true||s.adapter!=='rootless-podman'||!/^sha256:[a-f0-9]{64}$/.test(s.imageId??'')||!Number.isFinite(s.memoryMiB)||!Number.isFinite(s.cpus)||!Number.isInteger(s.maxPids))throw Error('Exact sandbox proof unavailable');
 return {verified:true,adapter:s.adapter,imageId:s.imageId,memoryMiB:s.memoryMiB,cpus:s.cpus,maxPids:s.maxPids};
}
export function coverageManifest({protocol,artifactSha256,revision,instance,engine,hardware,launchConfig,actualConfig,args,sandbox,budget,adapter,runnerHashes,residency,runnerSourceProof=null}){
 const cases=universe(protocol);
 if(!cases||!HEX.test(artifactSha256??'')||!REV.test(revision??'')||!HEX.test(instance??'')||!HEX.test(engine?.executable??'')||typeof engine?.version!=='string'||!engine.version||!Array.isArray(engine.libraries)||engine.libraries.some(x=>!HEX.test(x.sha256??''))||!hardware||!launchConfig||!actualConfig||!Number.isInteger(actualConfig.contextTokens)||actualConfig.contextTokens!==budget?.context||!adapter?.kind||!adapter?.model||!runnerHashes||codeFiles.some(k=>!HEX.test(runnerHashes[k]??''))||typeof residency!=='string'||residency==='unknown')throw Error('Exact coverage identity unavailable');
 const p={protocol:COVERAGE_PROTOCOL,fixtureProtocol:protocol,artifactSha256,revision,instance,engine,hardware,launchConfig,actualConfig,args:normalizeArgs(args),sandbox:sandboxProfile(sandbox),budget:{...DEFAULT_BUDGET,...budget},adapter:{kind:adapter.kind,model:adapter.model,framework:'reference',frameworkVersion:null},runnerHashes,residency,runnerSourceProof,caseFingerprints:cases.map(c=>({id:c.id,sha256:stableHash(c)}))};
 return {cohortId:stableHash(p),manifest:p};
}
export async function collectCoverageIdentity({protocol,candidate,hardware,launchConfig,load,backend,sandbox,budget,adapter,home,signal,hashEngine=engineHash,verifySource=verifyRunnerSource}){
 if(candidate.backend.optimization)throw Error('Coverage resume with mutable SSD optimization is unsupported');
 if(!REV.test(candidate.revision??''))throw Error('Immutable publisher revision unavailable');
 if(signal?.aborted)throw Error('Coverage identity cancelled');
 const stop=AbortSignal.any([AbortSignal.timeout(15000),...(signal?[signal]:[])]);
 const instance=await privateInstance(home),proof=await hashEngine({backend,load,signal:stop});
 const runnerHashes={};for(const file of codeFiles)runnerHashes[file]=await lockedHash(fileURLToPath(new URL(file,import.meta.url)),{signal:stop,maxBytes:4*2**20});
 const s=await sandbox.verify(),runnerSourceProof=await verifySource({signal:stop});
 if(stop.aborted)throw Error('Coverage identity deadline');
 return coverageManifest({protocol,artifactSha256:candidate.sha256,revision:candidate.revision,instance,engine:{...proof,version:load?.engine?.version,id:load?.engine?.id??null},hardware:hardwareProfile(hardware,candidate.backend.kind),launchConfig,actualConfig:load?.config,args:load?.command?.args,sandbox:s,budget,adapter,runnerHashes,residency:load?.residency,runnerSourceProof});
}
// Reuse existing read-only running-runtime proof collector. No domain cases are run,
 // scored or added to coverage history by this helper.
export async function collectQuickExecutionProof({seed,...args}){
 const {manifest}=await collectCoverageIdentity({protocol:DOMAIN_PROTOCOL,...args});
 const {protocol,fixtureProtocol,caseFingerprints,...execution}=manifest;
 return {...execution,quickRawHashes:Object.fromEntries(buildCases('quick',seed).map(c=>[c.id,rawHash(c)]))};
}
function validTrial(identity,c,t){
 const m=identity.manifest;
 return !!(t&&t.id===c.id&&t.version===c.version&&t.category===c.category&&t.mode===c.mode&&t.seed===c.seed&&t.model===m.adapter.model&&t.adapter===m.adapter.kind&&t.framework==='reference'&&t.frameworkVersion===null&&t.fixtureHash===rawHash(c.fixture)&&(!c.priorMessages||t.priorMessagesHash===rawHash(c.priorMessages))&&stableHash(t.budget??null)===stableHash({...DEFAULT_BUDGET,...c.budget,...m.budget})&&(c.mode!=='agent'||stableHash(t.isolation??null)===stableHash(m.sandbox))&&measured.has(t.status)&&typeof t.strictSuccess==='boolean'&&(t.status==='completed')===t.strictSuccess&&Number.isFinite(t.elapsedSeconds)&&t.elapsedSeconds>0);
}
function exactBatch(identity,row,store){
 const p=row?.payload;if(row?.kind!=='plan'||p?.kind!=='coverage-batch'||p.cohortId!==identity.cohortId||stableHash(p.manifest??null)!==identity.cohortId||p.artifactId!=='sha256:'+identity.manifest.artifactSha256||!Array.isArray(p.trialRefs)||p.trialRefs.length>27||!Array.isArray(p.plannedCaseIds)||!Array.isArray(p.attemptedCaseIds)||p.plannedCaseIds.length>27||new Set(p.plannedCaseIds).size!==p.plannedCaseIds.length||new Set(p.attemptedCaseIds).size!==p.attemptedCaseIds.length||p.attemptedCaseIds.some(id=>!p.plannedCaseIds.includes(id))||p.trialRefs.some(r=>!p.attemptedCaseIds.includes(r.caseId)))throw Error('Malformed coverage batch');
 const life=store.findCoverageLifecycle(p.scheduleRunId);
 if(life?.kind!=='plan'||life.payload.artifactId!==p.artifactId||!Array.isArray(life.payload.reportIds)||!life.payload.reportIds.includes(row.id))throw Error('Missing enclosing lifecycle evidence');
 return life.payload.completed===true&&life.payload.memorySafety?.breach===null&&life.payload.memorySafety?.cleanup?.confirmed===true;
}
export function recoverCoverage({store,identity}){
 if(!store?.listCoverageBatches||!store?.findCoverageLifecycle||!store?.get)throw Error('Exact coverage archive index unavailable');
 const rows=store.listCoverageBatches(identity.cohortId),cases=universe(identity.manifest.fixtureProtocol);
 // A bounded complete history is necessary, otherwise old measured IDs might be missed.
 if(!Array.isArray(rows)||rows.length>100)throw Error('Coverage history limit exceeded; no repeated work');
 const known=new Map(),rejected=[];
 for(const row of rows.slice().sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){
  if(!exactBatch(identity,row,store)){rejected.push(row.id);continue;}
  const p=row.payload,ids=new Set();
  for(const ref of p.trialRefs){
   const c=cases.find(x=>x.id===ref.caseId);
   if(!c||ids.has(ref.caseId)||ref.caseFingerprint!==stableHash(c))throw Error('Conflicting fixture archive; no repeated work');
   ids.add(ref.caseId);
   const rec=store.get(ref.trialId),q=rec?.payload,t=q?.trial;
   if(rec?.kind!=='agent'||q?.kind!=='coverage-trial'||q.cohortId!==identity.cohortId||q.scheduleRunId!==p.scheduleRunId||q.artifactId!==p.artifactId||!validTrial(identity,c,t))throw Error('Coverage archive evidence unavailable/corrupt');
   if(known.has(c.id))throw Error('Duplicate measured case in same cohort; no repeated work or ranking');
   known.set(c.id,{trialId:rec.id,batchId:row.id,caseId:c.id,caseFingerprint:ref.caseFingerprint,trial:t});
  }
 }
 return {cases,known,rejected};
}
export function planCoverage({store,identity,batchCap,remainingMs,minimumPerCaseMs=30000}){
 if(!Number.isInteger(batchCap)||batchCap<1||batchCap>27||!Number.isFinite(remainingMs)||!Number.isInteger(minimumPerCaseMs)||minimumPerCaseMs<1000)throw Error('Invalid bounded coverage request');
 const history=recoverCoverage({store,identity}),missing=history.cases.filter(c=>!history.known.has(c.id)),n=Math.max(0,Math.min(batchCap,Math.floor(remainingMs/minimumPerCaseMs)));
 return {...history,missing,selected:missing.slice(0,n),remainingMs};
}
export function summarizeCoverage({identity,cases,known}){
 const results=cases.flatMap(c=>known.has(c.id)?[known.get(c.id).trial]:[]),measured=results.length;
 const card=identity.manifest.fixtureProtocol===DOMAIN_PROTOCOL?summarizeDomainScorecard({cases,results,budget:identity.manifest.budget}):summarizeProfessionalScorecard({results,budget:identity.manifest.budget});
 return {protocol:COVERAGE_PROTOCOL,fixtureProtocol:identity.manifest.fixtureProtocol,cohortId:identity.cohortId,expected:cases.length,measured,unmeasured:cases.length-measured,complete:measured===cases.length,
  coverage:measured/cases.length,strictSuccesses:measured?results.filter(r=>r.strictSuccess).length:null,scorecard:card,refs:cases.flatMap(c=>known.has(c.id)?[(({trial,...meta})=>meta)(known.get(c.id))]:[])};
}
/** Only archive successful provenance-validated observations, not infrastructure/cancel records.
 * The batch becomes eligible for reuse only after its enclosing lifecycle passes final guards. */
export async function runCoverageBatch({identity,store,adapter,sandbox,batchCap,maxStudyMs,signal,record,suite=runSuite}){
 if(!Number.isInteger(maxStudyMs)||maxStudyMs<1000||maxStudyMs>3600000)throw Error('Invalid coverage time budget');
 const plan=planCoverage({store,identity,batchCap,remainingMs:maxStudyMs});
 const selected=plan.selected,refs=[],known=new Map(plan.known),actual=[];
 if(selected.length){
  const stop=AbortSignal.any([AbortSignal.timeout(maxStudyMs),...(signal?[signal]:[])]);
  const result=await suite({level:COVERAGE_PROTOCOL,cases:selected,adapter,sandbox,signal:stop,budget:identity.manifest.budget});
  for(const c of selected){
   const matches=(result.results??[]).filter(t=>t.id===c.id);
   if(matches.length!==1)continue;
   const t=matches[0];actual.push(c.id);
   if(!validTrial(identity,c,t))continue;
   const ref={caseId:c.id,caseFingerprint:stableHash(c),trialId:record('agent',{kind:'coverage-trial',cohortId:identity.cohortId,fixtureProtocol:identity.manifest.fixtureProtocol,trial:t})};
   refs.push(ref);known.set(c.id,{...ref,trial:t});
  }
 }
 return {kind:'coverage-batch',cohortId:identity.cohortId,manifest:identity.manifest,plannedCaseIds:selected.map(c=>c.id),attemptedCaseIds:actual,trialRefs:refs,priorMeasured:plan.known.size,newMeasured:refs.length,missingBefore:plan.missing.length,coverageReport:summarizeCoverage({identity,cases:plan.cases,known}),status:known.size===plan.cases.length?'complete':!selected.length?'deferred':'partial',rejectedHistoryCount:plan.rejected.length,rejectedHistoryIds:plan.rejected};
}
