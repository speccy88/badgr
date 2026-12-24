// Public Badgr contribution schema, SPDX-License-Identifier: Apache-2.0
import {createHash} from 'node:crypto';
export const SCHEMA_VERSION=1, MAX_FILE_BYTES=64*1024;
export const DOMAINS=Object.freeze(['python_coding','programming','terminal','mathematics','science','web','engineering','design_functional','office']);
export const PROFESSIONAL_DOMAINS=Object.freeze(['data_analytics','spreadsheet_tabular','accounting','agent_memory_state','reasoning_instruction','multilingual_fr_en','code_maintenance','document_synthesis']);
// Versioned canonical 54-case suite, including rubric and exact fixture content.
// A changed fixture requires a new protocol version, not a different self-asserted hash.
export const AGENTIC_V1_FIXTURE_SHA256='88b770986d7f08ac709fee83b8704be01b66a231312de3a39ee066028127d3cc';
const SHA=/^[a-f0-9]{64}$/;
const REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const COMMIT=/^[a-f0-9]{40}$/;
const REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const QUANT=/^(?:(?:UD-)?I?Q[1-8](?:_[A-Z0-9]{1,8}){0,5}|TQ[12]_0|MXFP4|F16|F32|FP16|FP32|BF16|FP8|INT[248]|NF4|TERNARY)$/;
const HARDWARE=/^(?:NVIDIA (?:GeForce |Quadro |Tesla |RTX |TITAN |[A-Z][0-9])|AMD (?:Radeon |Instinct |Ryzen |EPYC |Athlon )|Intel (?:Arc |Core |Xeon |Pentium |Celeron )|Apple M[0-9]|ARM Cortex-|Qualcomm Snapdragon )[A-Za-z0-9 -]{0,75}$/;
const SECRET=/(?:\b(?:sk-|gh[pousr]_|xox[baprs]-|AKIA|AIza)|Bearer\s|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|(?:\d{1,3}\.){3}\d{1,3}|localhost|\.local\b|@|https?:|\\|\/home\/|\/Users\/)/i;
const fields=(value,expected,name)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype||Object.keys(value).length!==expected.length||expected.some(k=>!Object.hasOwn(value,k)))throw Error('Invalid or extra field in '+name);};
const one=(v,list,name)=>{if(!list.includes(v))throw Error('Invalid '+name);};
const str=(v,pattern,name)=>{if(typeof v!=='string'||!pattern.test(v)||SECRET.test(v)||v.includes('..')||v.includes('--/'))throw Error('Invalid '+name);};
const num=(v,min,max,name,{integer=false,nullable=false}={})=>{if(v===null&&nullable)return;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))throw Error('Invalid '+name);};
const bytes=(v,name,nullable=false)=>num(v,1,2**46,name,{integer:true,nullable});
const small=(v,name,nullable=false)=>num(v,1,1048576,name,{integer:true,nullable});
const metric=(v,name)=>num(v,0,1e8,name,{nullable:true});
export function stableHash(value){
 const canonical=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
export function protocolDigest(p,commit){return stableHash({schemaVersion:1,badgrCommit:commit,protocol:p});}
export function contributionDigest(record){const {contributionId,...payload}=record;return stableHash(payload);}
export function normalizeDevice(value){
 if(typeof value!=='string')throw Error('Hardware model unavailable');
 const s=value.replace(/\(R\)|\(TM\)|®|™/gi,'').replace(/\s+CPU\s*@\s*.*$/i,'').replace(/\s+@\s*.*$/i,'').replace(/\s+CPU$/i,'').replace(/\s+/g,' ').trim();
 str(s,HARDWARE,'public hardware model');return s;
}
export function normalizeRuntimeVersion(value){
 if(typeof value!=='string')throw Error('Runtime version unavailable');
 // Keep only a native public numeric build and optional short source revision.
 // Compiler, executable paths, machine names, arbitrary suffixes are discarded.
 const fork=/^\s*(?:version\s*:?\s*)?(\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:dev|alpha\d*|beta\d*|rc\d*))?)\s*\(build\s+(\d{1,9}),\s*commit\s+([a-f0-9]{7,40})\)/i.exec(value);
 if(fork)return fork[1].toLowerCase()+'-b'+fork[2]+'-'+fork[3].toLowerCase();
 const m=/^\s*(?:version\s*:?\s*|b)?(\d{1,9})(?=\s|$|[-(])(?:\s*\(([a-f0-9]{7,40})\)|[- ]([a-f0-9]{7,40}))?/i.exec(value);
 if(!m)throw Error('Unrecognized llama.cpp version');
 return 'b'+m[1]+((m[2]??m[3])?'-'+(m[2]??m[3]).toLowerCase():'');
}
function validateProtocol(p,kind){
 fields(p,['version','suite','caseSetSha256','samples','seed','contextTokens','maxTokens','timeoutMs','requestTimeoutMs','repetitions','warmups','framework','frameworkVersion','temperature','topP','topK','thinking'],'protocol');
 one(p.version,['automation-inference-v1','runtime-smoke-v1','badgr-agent-case-v1'],'protocol.version');
 one(p.suite,['inference-128','runtime-smoke','quick','standard-heldout','standard-heldout-screening','standard','extended','research','domain-scorecard-v1','professional-work-v1','coverage-resume-v1','agentic-rating-v1'],'protocol.suite');
 str(p.caseSetSha256,SHA,'protocol.caseSetSha256');small(p.samples,'protocol.samples');
 num(p.seed,0,2**32-1,'protocol.seed',{integer:true});small(p.contextTokens,'protocol.contextTokens');small(p.maxTokens,'protocol.maxTokens');
 num(p.timeoutMs,1,86400000,'protocol.timeoutMs',{integer:true,nullable:true});num(p.requestTimeoutMs,1,86400000,'protocol.requestTimeoutMs',{integer:true,nullable:true});
 num(p.repetitions,1,10000,'protocol.repetitions',{integer:true});num(p.warmups,0,10000,'protocol.warmups',{integer:true});
 one(p.framework,[null,'reference','pi','nanobot','hermes'],'protocol.framework');
 if(p.frameworkVersion!==null)str(p.frameworkVersion,/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/,'protocol.frameworkVersion');
 num(p.temperature,0,10,'protocol.temperature',{nullable:true});num(p.topP,0,1,'protocol.topP',{nullable:true});num(p.topK,0,100000,'protocol.topK',{integer:true,nullable:true});
 one(p.thinking,[null,true,false],'protocol.thinking');
 if(kind==='agent'&&(p.version!=='badgr-agent-case-v1'||!p.framework||['inference-128','runtime-smoke'].includes(p.suite)))throw Error('Invalid agent protocol');
 if(kind==='performance'&&(p.framework!==null||p.frameworkVersion!==null||!['inference-128','runtime-smoke'].includes(p.suite)))throw Error('Invalid performance protocol');
}
// Optional aggregate-only scorecard. No raw trials, arbitrary descriptions or
// case IDs are accepted. Existing contribution v1 checksums stay unchanged.
export function validateDomainScorecard(card,{dedicated=false,professional=false}={}){
 if(professional&&!dedicated)throw Error('Professional study cannot be legacy partial');
 const roster=professional?PROFESSIONAL_DOMAINS:DOMAINS;
 fields(card,['protocol','scope','fingerprint','seed','rows','requested','expected','complete',...(professional?['capabilities']:[])],'domainScorecard');
 one(card.protocol,[professional?'professional-work-v1':'domain-scorecard-v1'],'domain protocol');
 if(professional){fields(card.capabilities,['multimodal','native_xlsx','long_term_memory','live_web'],'professional capabilities');for(const v of Object.values(card.capabilities))one(v,['not_measured'],'professional capability status');}one(card.scope,[dedicated?'dedicated':'legacy-partial'],'domain scope');str(card.fingerprint,SHA,'domain fingerprint');
 if(dedicated)one(card.seed,[professional?6317:2718],'domain seed');else one(card.seed,[null],'legacy domain seed');
 one(card.complete,[true,false],'domain complete');if(!Array.isArray(card.rows)||card.rows.length!==roster.length)throw Error('Domain rows must include exact protocol roster');
 let expected=0,requested=0,measured=0,strict=0,elapsed=0;
 for(const [i,r] of card.rows.entries()){
  fields(r,['domain','status','expected','requested','measured','strictSuccesses','elapsedSeconds','strictSuccessRate','correctTasksPerMinute','fingerprint','plannedFingerprint','observedFingerprint'],'domain row');
  one(r.domain,[roster[i]],'domain');one(r.status,['complete','partial','not_measured'],'domain status');
  num(r.expected,0,dedicated?3:1024,'domain expected',{integer:true});if(dedicated&&r.expected!==3)throw Error('Dedicated domain requires three fixed cases');num(r.requested,0,r.expected,'domain requested',{integer:true});num(r.measured,0,r.requested,'domain measured',{integer:true});
  for(const k of ['fingerprint','plannedFingerprint','observedFingerprint'])if(r[k]!==null)str(r[k],SHA,'domain '+k);
  if((r.expected>0)!==(r.plannedFingerprint!==null)||(r.measured>0)!==(r.observedFingerprint!==null))throw Error('Domain fingerprint coverage mismatch');
  const complete=dedicated&&r.measured===3,expectedStatus=!r.measured?'not_measured':complete?'complete':'partial';
  if(r.status!==expectedStatus||r.fingerprint!==(complete?r.observedFingerprint:null))throw Error('Domain completeness/fingerprint mismatch');
  if(r.measured===0){for(const k of ['strictSuccesses','elapsedSeconds','strictSuccessRate','correctTasksPerMinute'])if(r[k]!==null)throw Error('Unmeasured domain must have null metrics');}
  else{num(r.strictSuccesses,0,r.measured,'domain strict successes',{integer:true});num(r.elapsedSeconds,.000001,86400000,'domain elapsed');num(r.strictSuccessRate,0,1,'domain strict rate');num(r.correctTasksPerMinute,0,1e8,'domain correct/min');if(Math.abs(r.strictSuccessRate-r.strictSuccesses/r.measured)>1e-9||Math.abs(r.correctTasksPerMinute-60*r.strictSuccesses/r.elapsedSeconds)>1e-6)throw Error('Domain metric denominator mismatch');}
  expected+=r.expected;requested+=r.requested;measured+=r.measured;strict+=r.strictSuccesses??0;elapsed+=r.elapsedSeconds??0;
 }
 if(card.expected!==expected||card.requested!==requested||card.complete!==(dedicated&&card.rows.every(r=>r.status==='complete'))||card.fingerprint!==stableHash(professional?card.rows.map(r=>r.plannedFingerprint):{protocol:card.protocol,scope:card.scope,rows:card.rows.map(r=>r.plannedFingerprint)}))throw Error('Domain aggregate/fingerprint mismatch');
 if(dedicated&&(!(professional?[8,16,24]:[9,18,27]).includes(requested)||!card.rows.every(r=>r.requested===requested/roster.length)))throw Error('Dedicated domain request must cover balanced fixed corpus');
 return {expected,requested,measured,strict,elapsed};
}
// New independently matched Agentic protocol: only complete guarded cohorts.
export function validateAgenticScorecard(card,p,metrics){
 fields(card,['protocol','batches','expected','measured','complete','criteriaEarned','criteriaPossible','strictSuccesses','rating','fixtureSha256','comparisonFingerprint','domains','difficulty','diagnostics'],'agentic scorecard');
 one(card.protocol,['agentic-rating-v1'],'agentic protocol');num(card.batches,1,100,'agentic batches',{integer:true});
 if(card.expected!==54||card.measured!==54||card.complete!==true||card.criteriaPossible!==216||p.samples!==54||p.framework!=='reference'||p.frameworkVersion!==null||p.seed!==61429||p.repetitions!==1||p.warmups!==0)throw Error('Incomplete or unmatched Agentic rating');
 num(card.criteriaEarned,0,216,'earned',{integer:true});num(card.strictSuccesses,0,54,'strict',{integer:true});
 if(card.rating!==100*card.criteriaEarned/216||card.criteriaEarned<4*card.strictSuccesses)throw Error('Inconsistent Agentic rating');
 str(card.fixtureSha256,SHA,'agentic fixture');if(card.fixtureSha256!==AGENTIC_V1_FIXTURE_SHA256)throw Error('Unknown canonical Agentic v1 fixture/rubric digest');str(card.comparisonFingerprint,SHA,'agentic comparison');
 if(p.caseSetSha256!==stableHash({fixtureSha256:card.fixtureSha256,comparisonFingerprint:card.comparisonFingerprint}))throw Error('Agentic protocol/profile digest mismatch');
 const check=(rows,names,key,count)=>{
  if(!Array.isArray(rows)||rows.length!==names.length)throw Error('Agentic grouping mismatch');
  let earned=0,strict=0;
  for(let i=0;i<names.length;i++){
   const r=rows[i];fields(r,[key,'measured','criteriaEarned','criteriaPossible','strictSuccesses'],'agentic group');
   if(r[key]!==names[i]||r.measured!==count||r.criteriaPossible!==4*count)throw Error('Agentic balanced denominator mismatch');
   num(r.criteriaEarned,0,4*count,'agentic group earned',{integer:true});num(r.strictSuccesses,0,count,'agentic group strict',{integer:true});
   if(r.criteriaEarned<4*r.strictSuccesses)throw Error('Agentic group strict exceeds criteria');earned+=r.criteriaEarned;strict+=r.strictSuccesses;
  }
  if(earned!==card.criteriaEarned||strict!==card.strictSuccesses)throw Error('Agentic grouped totals mismatch');
 };
 check(card.domains,DOMAINS,'domain',6);check(card.difficulty,['basic','intermediate','advanced'],'difficulty',18);
 fields(card.diagnostics,['measured','nativeToolUsed','requiredToolsCompleted','formatCompliant','workspaceSafe'],'agentic diagnostics');
 if(card.diagnostics.measured!==54)throw Error('Agentic diagnostic denominator');
 for(const k of ['nativeToolUsed','requiredToolsCompleted','formatCompliant','workspaceSafe'])num(card.diagnostics[k],0,54,k,{integer:true});
 if(['nativeToolUsed','requiredToolsCompleted','formatCompliant','workspaceSafe'].some(k=>card.diagnostics[k]<card.strictSuccesses))throw Error('Strict success requires native tool, format and policy checks');
 fields(metrics,['measured','strictSuccesses','functionalSuccesses','elapsedSeconds'],'agentic metrics');if(metrics.measured!==54||metrics.strictSuccesses!==card.strictSuccesses||metrics.functionalSuccesses!==null)throw Error('Agentic metric totals mismatch');
 num(metrics.elapsedSeconds,.000001,86400000,'agentic elapsed');
}
export function validateContribution(row,{filename=null}={}){
 fields(row,['schemaVersion','contributionId','provenance','hardware','model','runtime','memory','results'],'contribution');
 one(row.schemaVersion,[SCHEMA_VERSION],'schemaVersion');str(row.contributionId,SHA,'contributionId');
 if(filename!==null&&filename!==row.contributionId+'.json')throw Error('Contribution filename must match its digest');
 fields(row.provenance,['badgrCommit','evidence','artifactCheck','modelMetadata'],'provenance');
 str(row.provenance.badgrCommit,COMMIT,'badgrCommit');one(row.provenance.evidence,['completed-guarded-lifecycle','completed-guarded-coverage-cohort'],'evidence');
 one(row.provenance.artifactCheck,['sha256-verified-by-workflow'],'artifactCheck');one(row.provenance.modelMetadata,['operator-declared-public-revision'],'modelMetadata');
 const h=row.hardware;
 fields(h,['kind','platform','architecture','device','deviceMemoryBytes','systemMemoryBytes'],'hardware');
 one(h.kind,['dedicated-gpu','unified-memory','cpu'],'hardware.kind');one(h.platform,['linux','darwin','win32'],'hardware.platform');one(h.architecture,['x64','arm64','arm','ia32','riscv64'],'hardware.architecture');
 str(h.device,HARDWARE,'hardware.device');bytes(h.deviceMemoryBytes,'deviceMemoryBytes');bytes(h.systemMemoryBytes,'systemMemoryBytes');
 if(h.kind!=='dedicated-gpu'&&h.deviceMemoryBytes!==h.systemMemoryBytes)throw Error('Unified/CPU memory is one physical pool');
 if(h.kind==='unified-memory'&&(!h.device.startsWith('Apple M')||h.platform!=='darwin'))throw Error('Unsupported unified hardware schema');
 fields(row.model,['repository','revision','quantization','artifactSha256'],'model');
 str(row.model.repository,REPO,'model.repository');str(row.model.revision,REV,'model.revision');str(row.model.quantization,QUANT,'model.quantization');str(row.model.artifactSha256,SHA,'model.artifactSha256');
 const r=row.runtime;fields(r,['backend','version','contextTokens','cacheTypeK','cacheTypeV','flashAttention','batchSize','microbatchSize','threads','optimization'],'runtime');
 one(r.backend,['llama.cpp-cuda','llama.cpp-metal','llama.cpp-cpu'],'runtime.backend');
 str(r.version,/^(?:\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:dev|alpha\d*|beta\d*|rc\d*))?-)?b\d{1,9}(?:-[a-f0-9]{7,40})?$/,'runtime.version');small(r.contextTokens,'contextTokens');
 for(const k of ['cacheTypeK','cacheTypeV'])one(r[k],[null,'f16','f32','bf16','q8_0','q4_0','q4_1','iq4_nl','q5_0','q5_1'],'runtime.'+k);
 one(r.flashAttention,[null,'on','off','auto'],'flashAttention');for(const k of ['batchSize','microbatchSize','threads'])small(r[k],k,true);
 one(r.optimization,['none','ngram-static','ngram-dynamic','ngram-cache'],'optimization');
 if((r.backend==='llama.cpp-cuda'&&h.kind!=='dedicated-gpu')||(r.backend==='llama.cpp-metal'&&h.kind!=='unified-memory')||(r.backend==='llama.cpp-cpu'&&h.kind!=='cpu'))throw Error('Runtime/hardware placement mismatch');
 const m=row.memory;fields(m,['scope','peakBytes','ceilingBytes','hostReserveBytes','gpuReserveBytes','minHostAvailableBytes','minGpuFreeBytes','samples','samplingIntervalMs'],'memory');
 one(m.scope,['cuda-process-vram','macos-process-physical-footprint','linux-process-rss-high-water'],'memory.scope');
 if(m.scope!==({'llama.cpp-cuda':'cuda-process-vram','llama.cpp-metal':'macos-process-physical-footprint','llama.cpp-cpu':'linux-process-rss-high-water'}[r.backend]))throw Error('Memory scope/runtime mismatch');
 for(const k of ['peakBytes','ceilingBytes','hostReserveBytes','minHostAvailableBytes'])bytes(m[k],k);for(const k of ['gpuReserveBytes','minGpuFreeBytes'])bytes(m[k],k,r.backend!=='llama.cpp-cuda');
 if(m.peakBytes>m.ceilingBytes||m.peakBytes>h.deviceMemoryBytes||m.minHostAvailableBytes<m.hostReserveBytes)throw Error('Guarded memory evidence outside recorded bounds');
 if(r.backend==='llama.cpp-cuda'&&(m.gpuReserveBytes===null||m.minGpuFreeBytes===null||m.minGpuFreeBytes<m.gpuReserveBytes))throw Error('Missing or crossed GPU reserve');
 if(r.backend!=='llama.cpp-cuda'&&(m.gpuReserveBytes!==null||m.minGpuFreeBytes!==null))throw Error('Incorrect dedicated GPU evidence on non-CUDA backend');
 num(m.samples,3,1e8,'memory.samples',{integer:true});num(m.samplingIntervalMs,50,2000,'memory.samplingIntervalMs',{integer:true});
 if(!Array.isArray(row.results)||row.results.length<1||row.results.length>8)throw Error('Invalid results count');
 const seen=new Set();
 for(const x of row.results){
  fields(x,['kind','protocol','protocolSha256','comparable','metrics',...(Object.hasOwn(x,'domainScorecard')?['domainScorecard']:[]),...(Object.hasOwn(x,'professionalScorecard')?['professionalScorecard']:[]),...(Object.hasOwn(x,'coverageScorecard')?['coverageScorecard']:[]),...(Object.hasOwn(x,'agenticScorecard')?['agenticScorecard']:[])],'result');
  one(x.kind,['performance','agent'],'result.kind');one(x.comparable,[true,false],'result.comparable');validateProtocol(x.protocol,x.kind);
  if(x.protocol.contextTokens!==r.contextTokens||x.protocolSha256!==protocolDigest(x.protocol,row.provenance.badgrCommit))throw Error('Protocol digest/context mismatch');
  if(seen.has(x.protocolSha256))throw Error('Duplicate matched protocol within contribution');seen.add(x.protocolSha256);
  if(x.kind==='agent'){
   if(x.protocol.suite==='agentic-rating-v1'){
    if(row.provenance.evidence!=='completed-guarded-coverage-cohort'||row.results.length!==1||x.comparable!==true||Object.hasOwn(x,'domainScorecard')||Object.hasOwn(x,'professionalScorecard')||Object.hasOwn(x,'coverageScorecard'))throw Error('Agentic rating requires distinct complete guarded cohort');
    validateAgenticScorecard(x.agenticScorecard,x.protocol,x.metrics);continue;
   }
   if(Object.hasOwn(x,'agenticScorecard'))throw Error('Agentic scorecard cannot relabel another protocol');
   const cumulative=x.protocol.suite==='coverage-resume-v1';
   if(cumulative){
    if(row.provenance.evidence!=='completed-guarded-coverage-cohort'||row.results.length!==1||x.comparable||Object.hasOwn(x,'domainScorecard')||Object.hasOwn(x,'professionalScorecard'))throw Error('Coverage has a distinct contribution and protocol scope');
    const c=x.coverageScorecard;fields(c,['protocol','fixtureProtocol','batches','expected','measured','complete','scorecard'],'coverage scorecard');one(c.protocol,['coverage-resume-v1'],'coverage protocol');one(c.fixtureProtocol,['domain-scorecard-v1','professional-work-v1'],'coverage fixture');num(c.batches,1,100,'coverage batches',{integer:true});
    const totals=validateDomainScorecard(c.scorecard,{dedicated:true,professional:c.fixtureProtocol==='professional-work-v1'});
    if(c.expected!==totals.expected||c.measured!==totals.measured||c.complete!==c.scorecard.complete||totals.requested!==totals.expected||x.protocol.samples!==totals.expected||x.protocol.seed!==c.scorecard.seed)throw Error('Coverage aggregate mismatch');
    fields(x.metrics,['measured','strictSuccesses','functionalSuccesses','elapsedSeconds'],'coverage metrics');
    if(x.metrics.measured!==totals.measured||x.metrics.strictSuccesses!==totals.strict||x.metrics.functionalSuccesses!==null||Math.abs(x.metrics.elapsedSeconds-totals.elapsed)>1e-6)throw Error('Coverage metrics mismatch');
    num(x.metrics.elapsedSeconds,0,86400000,'coverage elapsed');continue;
   }
   if(Object.hasOwn(x,'coverageScorecard')||row.provenance.evidence==='completed-guarded-coverage-cohort')throw Error('Coverage scorecard cannot relabel another result');

   const professional=x.protocol.suite==='professional-work-v1',dedicated=x.protocol.suite==='domain-scorecard-v1'||professional;
   if(Object.hasOwn(x,'professionalScorecard')!==professional||professional&&Object.hasOwn(x,'domainScorecard'))throw Error('Professional result must use its distinct scorecard field');
   const card=professional?x.professionalScorecard:x.domainScorecard;if((Object.hasOwn(x,'domainScorecard')||Object.hasOwn(x,'professionalScorecard'))&&!card)throw Error('Scorecard must be a validated aggregate object');
   if(dedicated&&(x.comparable||!card)||!dedicated&&!x.comparable)throw Error('Unmatched quality results are not publishable');
   const totals=card?validateDomainScorecard(card,{dedicated,professional}):null;
   fields(x.metrics,['measured','strictSuccesses','functionalSuccesses','elapsedSeconds'],'agent metrics');
   num(x.metrics.measured,dedicated?0:1,1048576,'measured',{integer:true});for(const k of ['strictSuccesses','functionalSuccesses'])num(x.metrics[k],0,x.metrics.measured,k,{integer:true});
   if(dedicated){if(x.protocol.samples!==totals.requested||x.protocol.seed!==card.seed||x.metrics.measured!==totals.measured||x.metrics.strictSuccesses!==totals.strict||Math.abs(x.metrics.elapsedSeconds-totals.elapsed)>1e-6)throw Error('Dedicated domain summary disagrees with aggregate');}
   else if(x.metrics.measured!==x.protocol.samples||totals&&(totals.measured>x.metrics.measured||totals.strict>x.metrics.strictSuccesses||totals.elapsed>x.metrics.elapsedSeconds+1e-6))throw Error('Quality denominator does not match protocol');
   num(x.metrics.elapsedSeconds,dedicated&&x.metrics.measured===0?0:.000001,86400000,'elapsedSeconds');if(dedicated&&x.metrics.measured===0&&x.metrics.elapsedSeconds!==0)throw Error('Unmeasured scorecard elapsed must be zero');
  }else{
   if(row.provenance.evidence==='completed-guarded-coverage-cohort'||Object.hasOwn(x,'coverageScorecard')||Object.hasOwn(x,'domainScorecard')||Object.hasOwn(x,'professionalScorecard')||Object.hasOwn(x,'agenticScorecard'))throw Error('Performance results cannot carry domain scorecards');
   fields(x.metrics,['completed','generationTokensPerSecond','promptTokensPerSecond','ttftMs','endToEndOutputTokensPerSecond'],'performance metrics');
   num(x.metrics.completed,1,x.protocol.samples,'completed',{integer:true});
   for(const k of ['generationTokensPerSecond','promptTokensPerSecond','ttftMs','endToEndOutputTokensPerSecond'])metric(x.metrics[k],k);
   if(x.metrics.generationTokensPerSecond===null&&x.metrics.endToEndOutputTokensPerSecond===null)throw Error('No observed throughput');
   if(x.comparable&&(x.protocol.version!=='automation-inference-v1'||x.protocol.suite!=='inference-128'||x.metrics.completed!==x.protocol.samples||x.metrics.generationTokensPerSecond===null))throw Error('Invalid matched performance claim');
  }
 }
 if(row.contributionId!==contributionDigest(row))throw Error('Contribution checksum does not match canonical content');
 return row;
}
