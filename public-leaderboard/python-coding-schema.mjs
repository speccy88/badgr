// SPDX-License-Identifier: Apache-2.0
// Separate coding protocol. This validator checks canonical sanitized evidence,
// not an attestation of a physical run. Only guarded private archive replay
// may produce a candidate observation; no registry/build routing yet.
import {stableHash as hash} from '../packages/badgr-local/src/enhanced/store.js';
import {validateGeneralModelDescriptor} from '../packages/badgr-local/src/enhanced/general-model-identity.js';
import {CLOSED_BOOK_FILTER_SHA,CLOSED_BOOK_LAUNCHER_SHA} from '../packages/badgr-local/src/enhanced/general-isolation.js';
import {PYTHON_ENGINE,PYTHON_LIBRARY} from '../packages/badgr-local/src/enhanced/python-coding-archive.js';
import {PYTHON_PROTOCOL,PYTHON_PROTOCOL_DIGEST,PYTHON_CONFIG_DIGEST,PYTHON_CASES,pythonCaseHash,pythonCodingRequestDigest,buildPythonCodingRequest} from '../packages/badgr-local/src/enhanced/python-coding.js';
const req=(x,msg)=>{if(!x)throw Error(msg)};
const keys=(v,k)=>req(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k.split(',').sort().join(','),'Unexpected Python observation fields');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const label=v=>typeof v==='string'&&/^[A-Za-z0-9 ._():+-]{1,180}$/.test(v);
const utc=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(+new Date(v))&&new Date(v).toISOString()===v;
const equal=(a,b)=>hash(a)===hash(b);
export function validatePythonObservation(o,{filename}={}){
 keys(o,'schema,kind,protocol,protocolDigest,configDigest,cohortDigest,testedAt,testEvidence,testEvidenceDigest,model,runtime,hardware,closedBook,sandbox,complete,strict,groups,format,cases');
 req(o.schema===1&&o.kind==='python-coding-observation'&&o.protocol===PYTHON_PROTOCOL&&o.protocolDigest===PYTHON_PROTOCOL_DIGEST&&o.configDigest===PYTHON_CONFIG_DIGEST&&hex(o.cohortDigest)&&o.complete===true,'Complete exact Python coding protocol required');
 keys(o.model,'label,repository,quantization,filename,sizeBytes,artifactSha256,revision,ggufFileType,metadataDigest');const {label:modelLabel,metadataDigest,...descriptor}=o.model;
 req(label(modelLabel)&&validateGeneralModelDescriptor(descriptor)&&metadataDigest===hash(descriptor),'Exact public publisher model required');
 keys(o.runtime,'kind,executableSha256,librarySha256,identityDigest,sourceClosureDigest');req(o.runtime.kind==='llama.cpp-cuda'&&o.runtime.executableSha256===PYTHON_ENGINE&&o.runtime.librarySha256===PYTHON_LIBRARY&&hex(o.runtime.identityDigest)&&hex(o.runtime.sourceClosureDigest),'Exact native coding runtime required');
 keys(o.hardware,'identityDigest,gpus');req(hex(o.hardware.identityDigest)&&Array.isArray(o.hardware.gpus)&&o.hardware.gpus.length===1,'Single detected CUDA GPU required');for(const g of o.hardware.gpus){keys(g,'name,vendor,totalBytes');req(label(g.name)&&g.vendor==='nvidia'&&Number.isSafeInteger(g.totalBytes)&&g.totalBytes>0,'Invalid public GPU');}
 keys(o.closedBook,'isolationDigest,filterSha256,launcherSha256,toolsExecuted,externalRequests');req(o.closedBook.isolationDigest===hash({protocol:'linux-x64-seccomp-outbound-deny-v1',filterSha256:CLOSED_BOOK_FILTER_SHA,launcherSha256:CLOSED_BOOK_LAUNCHER_SHA})&&o.closedBook.filterSha256===CLOSED_BOOK_FILTER_SHA&&o.closedBook.launcherSha256===CLOSED_BOOK_LAUNCHER_SHA&&o.closedBook.toolsExecuted===0&&o.closedBook.externalRequests===0,'Exact closed-book execution required');
 keys(o.sandbox,'imageId,identityDigest,memoryMiB,cpus,maxPids');const s=o.sandbox;req(/^sha256:[a-f0-9]{64}$/.test(s.imageId)&&s.identityDigest===hash({verified:true,adapter:'rootless-podman',imageId:s.imageId,memoryMiB:256,cpus:1,maxPids:64})&&s.memoryMiB===256&&s.cpus===1&&s.maxPids===64,'Exact isolated judge required');
 req(utc(o.testedAt)&&Array.isArray(o.testEvidence)&&o.testEvidence.length>=1&&o.testEvidence.length<=12&&hash(o.testEvidence)===o.testEvidenceDigest,'Exact guarded test evidence required');let n=0,g=0;const life=new Set();for(const e of o.testEvidence){keys(e,'lifecycleDigest,testedAt,measuredCases,measuredGroups');req(hex(e.lifecycleDigest)&&!life.has(e.lifecycleDigest)&&utc(e.testedAt)&&Number.isInteger(e.measuredCases)&&e.measuredCases>=1&&e.measuredCases<=12&&e.measuredGroups===e.measuredCases*3,'Invalid verified lifecycle coverage');life.add(e.lifecycleDigest);n+=e.measuredCases;g+=e.measuredGroups;}
 const sorted=[...o.testEvidence].sort((a,b)=>a.testedAt.localeCompare(b.testedAt)||a.lifecycleDigest.localeCompare(b.lifecycleDigest));req(equal(sorted,o.testEvidence)&&o.testedAt===sorted.at(-1).testedAt&&n===12&&g===36,'Actual date or complete measured roster mismatch');
 req(Array.isArray(o.cases)&&o.cases.length===12,'Complete coding case roster required');const receipts=new Set(),responses=new Set();let strict=0,passed=0,format=0;
 for(const [i,c] of o.cases.entries()){
  keys(c,'caseId,caseHash,requestDigest,responseDigest,nativeReceiptDigest,sourceDigest,format,formatCompliant,strictSuccess,elapsedMs,groups');req(c.caseId===PYTHON_CASES[i].id&&c.caseHash===pythonCaseHash(c.caseId)&&c.requestDigest===pythonCodingRequestDigest(c.caseId,buildPythonCodingRequest(c.caseId,modelLabel))&&hex(c.responseDigest)&&hex(c.nativeReceiptDigest)&&!responses.has(c.nativeReceiptDigest)&&typeof c.strictSuccess==='boolean'&&Number.isFinite(c.elapsedMs)&&c.elapsedMs>0,'Exact case/request/response evidence mismatch');responses.add(c.nativeReceiptDigest);
  const validSource=hex(c.sourceDigest)&&['raw-python','single-python-fence'].includes(c.format)&&typeof c.formatCompliant==='boolean'&&(c.format!=='raw-python'||c.formatCompliant===true);req(validSource||c.sourceDigest===null&&c.format===null&&c.formatCompliant===null,'Invalid source/format evidence');
  req(Array.isArray(c.groups)&&c.groups.length===3,'Missing exact groups');for(const [j,r] of c.groups.entries()){keys(r,'index,receiptDigest,passed,disposition');req(r.index===j&&hex(r.receiptDigest)&&!receipts.has(r.receiptDigest)&&typeof r.passed==='boolean'&&(validSource?r.disposition==='executed':r.disposition==='invalid-answer'&&!r.passed),'Invalid group receipt/disposition');receipts.add(r.receiptDigest);passed+=Number(r.passed);}
  req(c.strictSuccess===c.groups.every(r=>r.passed),'Strict case outcome differs from groups');strict+=Number(c.strictSuccess);format+=Number(c.formatCompliant===true);
 }
 req(equal(o.strict,{correct:strict,attempted:12,measured:12,total:12,fraction:strict/12})&&equal(o.groups,{passed,measured:36,total:36,fraction:passed/36})&&equal(o.format,{compliant:format,total:12}),'Python score or formatting diagnostic does not recompute');
 if(filename!==undefined)req(filename===hash(o)+'.json','Noncanonical Python observation filename');return true;
}
export function pythonObservationDigest(o){validatePythonObservation(o);return hash(o);}
// Same exact protocol, native runtime/config, source, hardware and judge only.
// Quantization/model artifact is the comparison candidate and not the profile.
export function pythonComparisonProfile(o){validatePythonObservation(o);return hash({protocol:o.protocolDigest,config:o.configDigest,runtime:o.runtime,hardware:o.hardware,closedBook:o.closedBook,sandbox:o.sandbox});}
