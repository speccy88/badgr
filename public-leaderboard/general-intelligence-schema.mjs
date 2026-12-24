import {validateGeneralModelDescriptor} from '../packages/badgr-local/src/enhanced/general-model-identity.js';
// SPDX-License-Identifier: Apache-2.0
// Separate General observation schema; never accepted by the existing text/Agentic
// leaderboard schema and never writes a contribution or publishes.
import {createHash} from 'node:crypto';
import {GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG_DIGEST,GENERAL_CASES,GENERAL_DOMAINS,GENERAL_DIFFICULTIES,buildGeneralRequest,generalCaseHash,generalRequestDigest} from '../packages/badgr-local/src/enhanced/general-intelligence.js';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const keys=(o,k)=>{req(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(','),'Unexpected General observation fields');};
const canon=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canon):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])]));
const hash=v=>createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
const equal=(a,b)=>hash(a)===hash(b);
const LAUNCHER='c444e4882c53324fe24f01a579023075b1dd463f12b53728521466bdc732b877';
const utc=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const ENGINE='0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',LIB='c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858',FILTER='343e6df508d2fd1e711a61986f6930315c199d0e05d6085a77c093609b9560e6';
const label=s=>typeof s==='string'&&/^[A-Za-z0-9 ._():+-]{1,180}$/.test(s);
function summary(rows){const n=rows.length,correct=rows.filter(r=>r.strictSuccess).length,earned=rows.reduce((v,r)=>v+r.earned,0);return {complete:true,strict:{correct,attempted:n,measured:n,total:n,fraction:correct/n},criteria:{earned,possible:2*n,observedPossible:2*n,fraction:earned/(2*n)}};}
export function generalObservationDigest(o){validateGeneralObservation(o);return hash(o);}
export function validateGeneralObservation(o,{filename}={}){
 keys(o,'schema,kind,protocol,protocolDigest,configDigest,cohortDigest,testedAt,testEvidence,testEvidenceDigest,model,runtime,hardware,closedBook,rating,complete,strict,criteria,domains,difficulty,cases');
 req(o.schema===1&&o.kind==='general-intelligence-observation'&&o.protocol===GENERAL_PROTOCOL&&o.protocolDigest===GENERAL_PROTOCOL_DIGEST&&o.configDigest===GENERAL_CONFIG_DIGEST&&hex(o.cohortDigest)&&o.complete===true,'Exact complete General protocol required');
 keys(o.model,'label,repository,quantization,filename,sizeBytes,artifactSha256,revision,ggufFileType,metadataDigest');
 const {label:modelLabel,metadataDigest,...descriptor}=o.model;
 req(label(modelLabel)&&validateGeneralModelDescriptor(descriptor)&&metadataDigest===hash(descriptor),'Exact public publisher model identity required');
 req(utc(o.testedAt)&&Array.isArray(o.testEvidence)&&o.testEvidence.length>0&&o.testEvidence.length<=54&&hex(o.testEvidenceDigest)&&o.testEvidenceDigest===hash(o.testEvidence),'Verified UTC test lifecycle evidence required');
 let measured=0;const seen=new Set();
 for(const e of o.testEvidence){keys(e,'lifecycleDigest,testedAt,measuredCases');req(hex(e.lifecycleDigest)&&!seen.has(e.lifecycleDigest)&&utc(e.testedAt)&&Number.isInteger(e.measuredCases)&&e.measuredCases>0&&e.measuredCases<=54,'Invalid contributing General test lifecycle');seen.add(e.lifecycleDigest);measured+=e.measuredCases;}
 const sorted=[...o.testEvidence].sort((a,b)=>a.testedAt.localeCompare(b.testedAt)||a.lifecycleDigest.localeCompare(b.lifecycleDigest));
 req(equal(sorted,o.testEvidence)&&o.testedAt===sorted.at(-1).testedAt&&measured===54,'Latest actual contributing record date or coverage mismatch');
 keys(o.runtime,'kind,executableSha256,librarySha256,identityDigest,sourceClosureDigest');req(o.runtime.kind==='llama.cpp-cuda'&&o.runtime.executableSha256===ENGINE&&o.runtime.librarySha256===LIB&&hex(o.runtime.identityDigest)&&hex(o.runtime.sourceClosureDigest),'Exact native General runtime required');
 keys(o.hardware,'identityDigest,gpus');req(hex(o.hardware.identityDigest)&&Array.isArray(o.hardware.gpus)&&o.hardware.gpus.length>0&&o.hardware.gpus.length<=16,'Exact detected hardware required');
 for(const g of o.hardware.gpus){keys(g,'name,vendor,totalBytes');req(label(g.name)&&label(g.vendor)&&Number.isSafeInteger(g.totalBytes)&&g.totalBytes>0,'Invalid public GPU identity');}
 keys(o.closedBook,'isolationDigest,filterSha256,launcherSha256,toolsExecuted,externalRequests,guardedSessions');req(hex(o.closedBook.isolationDigest)&&o.closedBook.filterSha256===FILTER&&o.closedBook.launcherSha256===LAUNCHER&&o.closedBook.toolsExecuted===0&&o.closedBook.externalRequests===0&&Number.isInteger(o.closedBook.guardedSessions)&&o.closedBook.guardedSessions>=o.testEvidence.length&&o.closedBook.guardedSessions<=512,'Closed-book isolation and clean sessions required');
 req(Array.isArray(o.cases)&&o.cases.length===54&&new Set(o.cases.map(c=>c.caseId)).size===54,'Complete exact case roster required');
 for(const c of o.cases){
  keys(c,'caseId,caseHash,requestDigest,strictSuccess,earned,possible,elapsedMs');
  req(GENERAL_CASES.some(x=>x.id===c.caseId)&&c.caseHash===generalCaseHash(c.caseId)&&c.requestDigest===generalRequestDigest(c.caseId,buildGeneralRequest(c.caseId,o.model.label)),'Exact case/request evidence mismatch');
  req(typeof c.strictSuccess==='boolean'&&Number.isInteger(c.earned)&&c.earned>=0&&c.earned<=2&&c.possible===2&&(!c.strictSuccess||c.earned===2)&&Number.isFinite(c.elapsedMs)&&c.elapsedMs>0,'Invalid General criterion evidence');
 }
 const expected=summary(o.cases);
 req(equal({complete:o.complete,strict:o.strict,criteria:o.criteria},expected)&&equal(o.rating,{kind:'semantic-criteria',fraction:expected.criteria.fraction}),'General rating does not recompute');
 const summarize=(key,values)=>values.map(v=>({[key]:v,...summary(o.cases.filter(c=>GENERAL_CASES.find(x=>x.id===c.caseId)[key]===v))}));
 req(equal(o.domains,summarize('domain',GENERAL_DOMAINS))&&equal(o.difficulty,summarize('difficulty',GENERAL_DIFFICULTIES)),'General domain or difficulty metrics do not recompute');
 if(filename!==undefined)req(filename===hash(o)+'.json','Noncanonical General observation filename');
 return true;
}
