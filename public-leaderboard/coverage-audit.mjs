// Private-only verification. Never return raw cohort IDs, case IDs or manifests.
// Export intentionally blocked until cohort-wide publication provenance is versioned.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {stableHash} from './schema.mjs';
const require=createRequire(import.meta.url);
const assert=(x,m)=>{if(!x)throw Error(m)};
const files=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'];
export function verifyPrivateCoverageArchive(records,{runId,revision,artifactSha256,requireFinalized=false,badgrCommit,allowAgentic=false}={}){
 assert(Array.isArray(records)&&records.length<=100000,'Invalid private coverage archive');
 const byId=new Map();for(const r of records){assert(r?.schema===1&&typeof r.id==='string'&&!byId.has(r.id),'Malformed or duplicate coverage archive record');byId.set(r.id,r)}
 const selected=byId.get(runId),g=selected?.payload;
 assert(selected?.kind==='plan'&&g?.kind==='scheduled-result'&&g.scheduled===true&&Array.isArray(g.reportIds),'Select exact scheduled coverage lifecycle');
 const linked=g.reportIds.map(id=>byId.get(id)).filter(r=>r?.kind==='plan'&&r.payload?.kind==='coverage-batch');
 assert(linked.length===1,'Expected one exact coverage batch');const target=linked[0],p=target.payload,m=p.manifest;
 assert(m?.protocol==='coverage-resume-v1'&&(['domain-scorecard-v1','professional-work-v1'].includes(m.fixtureProtocol)||allowAgentic===true&&m.fixtureProtocol==='agentic-rating-v1')&&p.cohortId===stableHash(m)&&m.artifactSha256===artifactSha256&&m.revision===revision&&g.artifactId==='sha256:'+artifactSha256,'Coverage manifest/artifact/revision mismatch');
 // Verify running source fingerprints against this exact trusted checkout.
 for(const file of (m.fixtureProtocol==='agentic-rating-v1'?[...files,'agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js']:files)){const bytes=fs.readFileSync(new URL('../packages/badgr-local/src/enhanced/'+file,import.meta.url));assert(bytes.length<=4*2**20&&createHash('sha256').update(bytes).digest('hex')===m.runnerHashes?.[file],'Coverage runner source cannot be reproduced from trusted checkout');}
 const {recoverCoverage,summarizeCoverage}=require('../packages/badgr-local/src/enhanced/coverage-resume.js');
 if(m.fixtureProtocol==='agentic-rating-v1')assert(!p.domainBackfill,'Agentic study does not permit historical backfill');
 if(p.domainBackfill){const {verifyDomainBackfillLink}=require('../packages/badgr-local/src/enhanced/domain-backfill.js');assert(verifyDomainBackfillLink({get:id=>byId.get(id)},p.domainBackfill,m),'Invalid retained backfill link');}
 const batches=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='coverage-batch'&&r.payload.cohortId===p.cohortId);
 assert(batches.length<=100&&batches.every(r=>typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))),'Missing or excessive chronological coverage evidence');
 batches.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));const idx=batches.findIndex(x=>x.id===target.id);assert(idx>=0,'Coverage target not in cohort history');
 const prefix=[];let prior=0,previous=null,maxPeak=0,minHost=Infinity,minGpu=Infinity,samples=0;
 const identity={cohortId:p.cohortId,manifest:m},findLife=id=>{const rows=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='scheduled-result'&&r.payload.scheduleRunId===id);return rows.length===1?rows[0]:null};
 const store={listCoverageBatches:()=>prefix,findCoverageLifecycle:findLife,get:id=>byId.get(id)};
 if(requireFinalized){
  const proof=m.runnerSourceProof,limits=['packages/badgr-local/src','packages/shared','packages/badgr-local/package.json','package.json','package-lock.json'];
  const {validSourceProof,verifyFinalizationChain}=require('../packages/badgr-local/src/enhanced/coverage-finalization.js');
  assert(validSourceProof(proof)&&proof.commit===badgrCommit,'Exact archived source revision proof missing');
  const root=fileURLToPath(new URL('..',import.meta.url)),git=args=>execFileSync('git',['-C',root,...args],{timeout:10000,maxBuffer:16*2**20});
  try{git(['merge-base','--is-ancestor',proof.commit,'HEAD']);}catch{throw Error('Archived source commit is not reachable from trusted checkout');}
  const entries=git(['ls-tree','-r','-z',proof.commit,'--',...limits]).toString().split('\0').filter(Boolean).map(x=>{const q=x.match(/^100[67][45][45] blob ([a-f0-9]{40})\t(.+)$/s);assert(q,'Unsupported trusted closure blob');return {path:q[2],gitBlob:q[1]}}).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  assert(entries.length===proof.files.length,'Incomplete source closure proof');let bytesTotal=0;
  for(let i=0;i<entries.length;i++){const f=entries[i],archived=proof.files[i];assert(f.path===archived.path&&f.gitBlob===archived.gitBlob,'Archived closure blob identity mismatch');const bytes=git(['cat-file','blob',f.gitBlob]);bytesTotal+=bytes.length;assert(bytesTotal<=128*2**20&&createHash('sha256').update(bytes).digest('hex')===archived.sha256,'Archived closure content digest mismatch');}
  // Replay the actual trusted evaluator only if every closure file matches its
  // archived committed bytes, not simply the seven narrow runner hashes.
  for(const f of proof.files){const bytes=fs.readFileSync(new URL('../'+f.path,import.meta.url));assert(createHash('sha256').update(bytes).digest('hex')===f.sha256,'Trusted evaluator checkout differs from archived closure');}
  const finalizations=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='coverage-finalization'&&r.payload.cohortId===p.cohortId);
  const targetFinal=finalizations.find(r=>r.payload.batchId===target.id);assert(targetFinal,'Selected coverage batch lacks post-cleanup finalization');
  const chain=verifyFinalizationChain({...store,listCoverageFinalizations:()=>finalizations},p.cohortId);
  assert(chain.sequence===finalizations.length&&targetFinal.payload.sequence===idx+1&&chain.ordered.slice(0,idx+1).every((r,i)=>r.payload.batchId===batches[i].id),'Finalized chain disagrees with chronological coverage batches');
 }

 const guardSettings=x=>({kind:x.kind,ceilingBytes:x.ceilingBytes,hostReserveBytes:x.hostReserveBytes,gpuReserveBytes:x.gpuReserveBytes,sampleIntervalMs:x.sampleIntervalMs});
 let settings;
 for(const batch of batches.slice(0,idx+1)){
  const b=batch.payload,life=findLife(b.scheduleRunId),l=life?.payload,s=l?.memorySafety;
  assert(l?.scheduled===true&&l.completed===true&&!l.failure&&l.artifactId===g.artifactId&&l.reportIds?.filter(i=>i===batch.id).length===1&&s?.breach===null&&s.cleanup?.confirmed===true&&s.killRequested===false&&s.swapoutDelta===0,'Cumulative coverage requires every reused lifecycle to be completed and pressure-free');
  assert(l.engineEvidence?.version===m.engine.version&&s.residency===m.residency&&l.hardware?.platform===m.hardware.platform&&l.hardware?.architecture===m.hardware.architecture&&l.hardware?.release===m.hardware.release&&l.hardware?.memory?.totalBytes===m.hardware.memory.totalBytes&&l.hardware?.cpu?.model===m.hardware.cpu.model,'Coverage lifecycle hardware/runtime disagrees with manifest');
  if(requireFinalized){const h=l.hardware,expectedHardware={platform:h.platform,release:h.release,architecture:h.architecture,cpu:{model:h.cpu.model,logicalCores:h.cpu.logicalCores,physicalCores:h.cpu.physicalCores??null,instructionSets:[...(h.cpu.instructionSets??[])].sort()},memory:{totalBytes:h.memory.totalBytes,unified:h.memory.unified},gpus:h.gpus.map(g=>({name:g.name??null,vendor:g.vendor??null,totalBytes:g.totalBytes??null,cores:g.cores??null,driverVersion:g.driverVersion??null,pcieGeneration:g.pcieGeneration??null,pcieWidth:g.pcieWidth??null,unified:g.unified??null})),runtimeVersion:h.runtimes?.[s.kind]?.version};assert(stableHash(expectedHardware)===stableHash(m.hardware),'Exact hardware/driver/runtime manifest differs from lifecycle');}

  assert(Number.isSafeInteger(s.devicePeakBytes)&&s.devicePeakBytes>0&&s.devicePeakBytes<=s.ceilingBytes&&Number.isSafeInteger(s.processSamples)&&s.processSamples>=3&&s.minHostAvailableBytes>=s.hostReserveBytes,'Unverified cohort memory telemetry');
  if(s.kind==='llama.cpp-cuda')assert(s.strictCudaEvidence?.state==='verified'&&s.residency==='gpu-reported-full'&&s.devicePeakBytes===s.peakGpuProcessBytes&&s.minGpuFreeBytes>=s.gpuReserveBytes,'Incomplete strict CUDA coverage evidence');
  else if(s.kind==='llama.cpp-cpu')assert(s.devicePeakBytes===s.peakRssBytes,'Inconsistent CPU coverage evidence');else if(s.kind==='llama.cpp-metal')assert(s.devicePeakBytes===s.peakPhysicalFootprintBytes,'Inconsistent unified-memory coverage evidence');else throw Error('Unsupported coverage memory scope');
  if(settings)assert(stableHash(settings)===stableHash(guardSettings(s)),'Cohort memory limits/sampling changed');else settings=guardSettings(s);
  maxPeak=Math.max(maxPeak,s.devicePeakBytes);minHost=Math.min(minHost,s.minHostAvailableBytes);if(s.kind==='llama.cpp-cuda')minGpu=Math.min(minGpu,s.minGpuFreeBytes);samples+=s.processSamples;
  const before=recoverCoverage({store,identity}),missing=before.cases.filter(c=>!before.known.has(c.id));
  assert(b.priorMeasured===prior&&b.missingBefore===missing.length&&b.newMeasured===b.trialRefs?.length&&b.rejectedHistoryCount===0&&Array.isArray(b.plannedCaseIds)&&b.plannedCaseIds.every((id,i)=>id===missing[i]?.id),'Coverage batch does not match exact missing-case prefix');
  prefix.push(batch);const after=recoverCoverage({store,identity});const report=summarizeCoverage({identity,cases:after.cases,known:after.known});
  // The current batch ID cannot appear in its own pre-persisted report.
  // Recovered prior references DO carry immutable batch IDs.
  const prePersisted={...report,refs:report.refs.map(ref=>{if(ref.batchId!==batch.id)return ref;const {batchId,...rest}=ref;return rest})};
  assert(after.rejected.length===0&&after.known.size===prior+b.newMeasured&&stableHash(prePersisted)===stableHash(b.coverageReport),'Coverage cumulative report disagrees with immutable preceding batches');
  assert(b.status===(report.complete?'complete':b.plannedCaseIds.length?'partial':'deferred'),'Coverage batch status mismatch');prior=after.known.size;previous=report;
 }
 // No cohort ID, raw manifests, references, instance digest, executable paths,
 // raw case content or case IDs leave the private verifier. Agentic has a
 // richer private per-case/provenance record; reduce it before returning.
 let safeScorecard=previous.scorecard;
 if(m.fixtureProtocol==='agentic-rating-v1'){
  const s=previous.scorecard;
  const {cases,provenance,...rest}=s;
  safeScorecard={...rest,provenance:provenance?{framework:provenance.framework,frameworkVersion:provenance.frameworkVersion,fixtureSha256:provenance.fixtureSha256}:null};
 }
 return {protocol:'coverage-resume-v1',fixtureProtocol:m.fixtureProtocol,batches:prefix.length,expected:previous.expected,measured:previous.measured,complete:previous.complete,strictSuccesses:previous.strictSuccesses,memory:{...settings,peakBytes:maxPeak,minHostAvailableBytes:minHost,minGpuFreeBytes:Number.isFinite(minGpu)?minGpu:null,samples},publishable:requireFinalized,reason:requireFinalized?'verified-finalized-cohort':'cohort-publication-provenance-not-versioned',...(requireFinalized?{scorecard:safeScorecard,runnerCommit:badgrCommit}: {})};
}
