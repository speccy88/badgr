// Private-only verification. Never return raw cohort IDs, case IDs or manifests.
// Export intentionally blocked until cohort-wide publication provenance is versioned.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {stableHash} from './schema.mjs';
const require=createRequire(import.meta.url);
const assert=(x,m)=>{if(!x)throw Error(m)};
const files=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'];
export function verifyPrivateCoverageArchive(records,{runId,revision,artifactSha256}={}){
 assert(Array.isArray(records)&&records.length<=100000,'Invalid private coverage archive');
 const byId=new Map();for(const r of records){assert(r?.schema===1&&typeof r.id==='string'&&!byId.has(r.id),'Malformed or duplicate coverage archive record');byId.set(r.id,r)}
 const selected=byId.get(runId),g=selected?.payload;
 assert(selected?.kind==='plan'&&g?.kind==='scheduled-result'&&g.scheduled===true&&Array.isArray(g.reportIds),'Select exact scheduled coverage lifecycle');
 const linked=g.reportIds.map(id=>byId.get(id)).filter(r=>r?.kind==='plan'&&r.payload?.kind==='coverage-batch');
 assert(linked.length===1,'Expected one exact coverage batch');const target=linked[0],p=target.payload,m=p.manifest;
 assert(m?.protocol==='coverage-resume-v1'&&['domain-scorecard-v1','professional-work-v1'].includes(m.fixtureProtocol)&&p.cohortId===stableHash(m)&&m.artifactSha256===artifactSha256&&m.revision===revision&&g.artifactId==='sha256:'+artifactSha256,'Coverage manifest/artifact/revision mismatch');
 // Verify running source fingerprints against this exact trusted checkout.
 for(const file of files){const bytes=fs.readFileSync(new URL('../packages/badgr-local/src/enhanced/'+file,import.meta.url));assert(bytes.length<=4*2**20&&createHash('sha256').update(bytes).digest('hex')===m.runnerHashes?.[file],'Coverage runner source cannot be reproduced from trusted checkout');}
 const {recoverCoverage,summarizeCoverage}=require('../packages/badgr-local/src/enhanced/coverage-resume.js');
 const batches=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='coverage-batch'&&r.payload.cohortId===p.cohortId);
 assert(batches.length<=100&&batches.every(r=>typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))),'Missing or excessive chronological coverage evidence');
 batches.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));const idx=batches.findIndex(x=>x.id===target.id);assert(idx>=0,'Coverage target not in cohort history');
 const prefix=[];let prior=0,previous=null,maxPeak=0,minHost=Infinity,minGpu=Infinity,samples=0;
 const identity={cohortId:p.cohortId,manifest:m},findLife=id=>{const rows=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='scheduled-result'&&r.payload.scheduleRunId===id);return rows.length===1?rows[0]:null};
 const store={listCoverageBatches:()=>prefix,findCoverageLifecycle:findLife,get:id=>byId.get(id)};
 const guardSettings=x=>({kind:x.kind,ceilingBytes:x.ceilingBytes,hostReserveBytes:x.hostReserveBytes,gpuReserveBytes:x.gpuReserveBytes,sampleIntervalMs:x.sampleIntervalMs});
 let settings;
 for(const batch of batches.slice(0,idx+1)){
  const b=batch.payload,life=findLife(b.scheduleRunId),l=life?.payload,s=l?.memorySafety;
  assert(l?.scheduled===true&&l.completed===true&&!l.failure&&l.artifactId===g.artifactId&&l.reportIds?.filter(i=>i===batch.id).length===1&&s?.breach===null&&s.cleanup?.confirmed===true&&s.killRequested===false&&s.swapoutDelta===0,'Cumulative coverage requires every reused lifecycle to be completed and pressure-free');
  assert(l.engineEvidence?.version===m.engine.version&&s.residency===m.residency&&l.hardware?.platform===m.hardware.platform&&l.hardware?.architecture===m.hardware.architecture&&l.hardware?.release===m.hardware.release&&l.hardware?.memory?.totalBytes===m.hardware.memory.totalBytes&&l.hardware?.cpu?.model===m.hardware.cpu.model,'Coverage lifecycle hardware/runtime disagrees with manifest');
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
 // raw case content or case IDs leave the private verifier.
 return {protocol:'coverage-resume-v1',fixtureProtocol:m.fixtureProtocol,batches:prefix.length,expected:previous.expected,measured:previous.measured,complete:previous.complete,strictSuccesses:previous.strictSuccesses,memory:{...settings,peakBytes:maxPeak,minHostAvailableBytes:minHost,minGpuFreeBytes:Number.isFinite(minGpu)?minGpu:null,samples},publishable:false,reason:'cohort-publication-provenance-not-versioned'};
}
