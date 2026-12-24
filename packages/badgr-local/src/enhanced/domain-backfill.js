// SPDX-License-Identifier: Apache-2.0
// Retained-only initial domain study. Historical scores are never reused.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {stableHash,boundedDomainHistory} from './store.js';
import {hardwareProfile} from './coverage-resume.js';
import {finalizeQuickProof,validQuickGuard} from './quick-baseline-proof.js';
import {validSourceProof} from './coverage-finalization.js';
const equal=(a,b)=>stableHash(a)===stableHash(b);
const fields=['kind','version','proofId','proofDigest','lifecycleId','lifecycleDigest','guardDigest','sourceProofDigest'];
const physical=m=>Object.fromEntries(['artifactSha256','revision','instance','engine','hardware','launchConfig','actualConfig','args','sandbox','adapter','residency'].map(k=>[k,m[k]]));
export function priorDomainBaseline(store,finalizationId){
 const f=store.get(finalizationId),q=store.get(f?.payload?.proofId),life=store.get(f?.payload?.lifecycleId),m=q?.payload?.execution;
 if(!m||f?.kind!=='plan'||!equal(finalizeQuickProof({proofRow:q,lifecycle:life,sourceProof:m.runnerSourceProof,store}),Object.fromEntries(fields.map(k=>[k,f.payload[k]]))))throw Error('Historical finalized quick proof mismatch');
 return {finalization:f,execution:m,life};
}
export function guardedDomainBaseline(store,lifecycleId){
 const life=store.get(lifecycleId),l=life?.payload;
 if(!validQuickGuard(life)||!Array.isArray(l.reportIds)||l.reportIds.length>100)throw Error('Prior guard unavailable');
 const rows=l.reportIds.map(id=>store.get(id));
 if(rows.some(r=>!r))throw Error('Incomplete prior lifecycle archive');
 const quick=rows.find(r=>r.kind==='agent'&&r.payload.kind==='run'&&r.payload.level==='quick'),q=quick?.payload,p=q?.profileConfig,b=p?.budget,t=q?.summary;
 if(q?.scheduled!==true||q.artifactId!==l.artifactId||q.scheduleRunId!==l.scheduleRunId||q.automationIdentity!==l.automationIdentity||q.requestedCases!==4||q.completedCases!==4||t?.attempted!==4||t.measured!==4||t.infrastructureFailures!==0||t.disabled!==0||t.cancelled!==0||p?.study||p?.optimization||p?.runtimeKind!==l.memorySafety.kind||!p.launchConfig||!b||!Number.isInteger(b.context)||!Number.isInteger(b.timeoutMs)||!Number.isInteger(b.maxTokens)||!Number.isInteger(b.requestTimeoutMs)||p.launchConfig.contextTokens!==b.context||typeof l.engineEvidence?.version!=='string'||!l.engineEvidence.version)throw Error('Prior exact launch profile unavailable');
 return {life,quick,execution:{artifactSha256:l.artifactId.slice(7),hardware:hardwareProfile(l.hardware,p.runtimeKind),adapter:{kind:p.runtimeKind},engine:{version:l.engineEvidence.version},launchConfig:p.launchConfig,budget:b}};
}
export function verifyDomainBackfillLink(store,link,manifest){
 if(link.kind!=='retained-domain-backfill-v1'||!validSourceProof(manifest.runnerSourceProof)||link.newRunnerSourceDigest!==stableHash(manifest.runnerSourceProof)||link.fixtureProtocol!==manifest.fixtureProtocol||link.revision!==manifest.revision)throw Error('Backfill source or revision mismatch');
 if(link.artifactOrigin!==undefined){
  const intent=store.get(link.reacquisitionIntentId),verified=store.get(link.reacquisitionVerifiedId),i=intent?.payload,v=verified?.payload;
  if(link.artifactOrigin!=='reacquired-exact-publisher'||intent?.kind!=='plan'||i?.kind!=='domain-reacquisition-intent-v1'||stableHash(intent)!==link.reacquisitionIntentDigest||verified?.kind!=='plan'||v?.kind!=='domain-reacquisition-verified'||stableHash(verified)!==link.reacquisitionVerifiedDigest||v.intentId!==intent.id||v.planId!==i.planId||v.artifactId!==i.artifactId||i.artifactId!=='sha256:'+manifest.artifactSha256||i.descriptor?.sha256!==manifest.artifactSha256||i.descriptor?.revision!==manifest.revision||i.fixtureProtocol!==manifest.fixtureProtocol||i.measured!==false||i.runtimeStarted!==false||i.baselineLifecycleId!==link.baselineLifecycleId||v.bytes!==i.descriptor?.sizeBytes||v.publisherShaVerified!==true||v.measured!==false||v.runtimeStarted!==false||v.priorOwnedDigest!==i.priorOwnedDigest)throw Error('Independent reacquired publisher provenance unavailable');
 }
 if(link.finalizationId){
  const {finalization,execution,life}=priorDomainBaseline(store,link.finalizationId);
  if(link.finalizationDigest!==stableHash(finalization)||link.baselineLifecycleDigest!==stableHash(life)||!equal(physical(execution),physical(manifest)))throw Error('Backfill physical provenance mismatch');
 }else{
  const {execution:m,life,quick}=guardedDomainBaseline(store,link.baselineLifecycleId);
  const checks=[['baseline-lifecycle',link.baselineLifecycleDigest===stableHash(life)],['baseline-quick',link.baselineQuickDigest===stableHash(quick)],['artifact-sha256',m.artifactSha256===manifest.artifactSha256],['hardware',equal(m.hardware,manifest.hardware)],['launch-config',equal(m.launchConfig,manifest.launchConfig)],['engine-version',m.engine.version===manifest.engine.version],['adapter-kind',m.adapter.kind===manifest.adapter.kind]];
  const mismatches=checks.filter(([,ok])=>!ok).map(([field])=>field);
  // The enclosing no-score lifecycle records these fixed categorical labels.
  // Do not expose raw runtime args, private paths, hardware dumps or secrets.
  if(mismatches.length)throw Error('Backfill historical configuration mismatch: '+mismatches.join(', '));
 }
 return true;
}
function noDomainHistory(store,sha,protocol,ownIntentId=null,rows=boundedDomainHistory(store)){
 return rows.length<10000&&!rows.some(r=>!(r.id===ownIntentId&&r.payload?.kind==='domain-reacquisition-intent-v1')&&r.payload?.artifactId==='sha256:'+sha&&(
 r.payload.level===protocol||r.payload.fixtureProtocol===protocol||r.payload.manifest?.fixtureProtocol===protocol||r.payload.domainBackfill?.fixtureProtocol===protocol));
}
export async function selectDomainBackfill({settings:p,state,store,candidates,hardware,runtime,sourceProof,retained,verifyOwned,now,remainingMs}){
 if(!p.domainBackfill||p.domainStudyPolicy!=='all-completed'||!p.domainResume||p.ssdMode!=='off'||!validSourceProof(sourceProof))return null;
 const protocol=p.domainTier==='professional'?'professional-work-v1':'domain-scorecard-v1',width=p.domainTier==='professional'?8:9;
 const rows=store.list({kind:'plan',payloadKind:'scheduled-result',limit:1001});if(rows.length>1000)return null;
 const history=boundedDomainHistory(store);if(history.length>=10000)return null;
 for(const f of rows)try{
  const {execution:m,life,quick}=guardedDomainBaseline(store,f.id),sha=m.artifactSha256,a=state.attempts[life.payload.automationIdentity],own=state.owned[sha],c=candidates.find(x=>x.sha256===sha&&!x.installed&&x.fit?.allowed===true&&x.hostLoading?.allowed!==false&&/^[a-f0-9]{40}$/.test(x.variant?.revision??''));
  if(!c||!own||own.deletedAt||a?.status!=='completed'||a.sha256!==sha||!a.archiveIds?.includes(life.id)||!a.configuration?.launchConfig||!Object.entries(a.configuration.launchConfig).every(([k,v])=>equal(v,m.launchConfig[k]))||runtime!==m.adapter.kind||!equal(hardwareProfile(hardware,runtime),m.hardware)||m.budget.context!==p.contextTokens||life.payload.memorySafety.ceilingBytes!==Math.floor(p.maxMemoryGiB*2**30)||!noDomainHistory(store,sha,protocol,null,history))continue;
  const id=stableHash({kind:'retained-domain-backfill-v1',sha,revision:c.variant.revision,protocol,baseline:f.id});
  if(state.coverageReuse?.[id]||Object.values(state.coverageReuse??{}).some(x=>x.artifactSha===sha&&x.backfillProtocol===protocol))continue;
  const r=retained(sha),expires=Math.min(r===true?Infinity:r||0,now+p.stagedStudyHours*3600000),budgetMs=Math.min(expires-now,remainingMs,p.domainMinutes*60000,p.maxJobMinutes?p.maxJobMinutes*60000:Infinity);
  if(budgetMs<width*Math.max(30000,m.budget.timeoutMs)+60000||!await verifyOwned(c,own))continue;
  return {cohortId:id,backfill:{kind:'retained-domain-backfill-v1',baselineLifecycleId:life.id,baselineQuickDigest:stableHash(quick),baselineLifecycleDigest:stableHash(life),revision:c.variant.revision,newRunnerSourceDigest:stableHash(sourceProof),fixtureProtocol:protocol},manifest:{budget:m.budget},artifactSha:sha,baselineKey:life.payload.automationIdentity,candidate:c,entry:own,known:0,expected:width*3,expires,launchConfig:m.launchConfig,budgetMs};
 }catch{}
 return null;
}
export async function loadDomainBackfillReservation({home,identity,candidate,store,hardware,now}){
 const read=async(name,max)=>{const f=path.join(home,name),s=await fs.lstat(f);if(!s.isFile()||s.isSymbolicLink()||s.size>max||(process.platform!=='win32'&&(s.mode&0o077)))throw Error('Unsafe backfill reservation');return JSON.parse(await fs.readFile(f,'utf8'))};
 const lock=await read('run.lock',4096),state=await read('automation-state.json',64*2**20);
 if(lock.host!==os.hostname()||lock.pid!==process.pid||typeof lock.token!=='string'||state.schema!==1)throw Error('Active automation lock required');
 const matches=Object.entries(state.coverageReuse??{}).filter(([_,r])=>r.pending===identity&&r.backfill),[reservationId,r]=matches[0]??[],owned=state.owned?.[candidate.sha256];
 const reacq=state.domainReacquisitions?.[reservationId],intent=reacq?store.get(reacq.intentId):null;
 const ownIntentId=reacq?.phase==='acquired'&&reacq.planId===reservationId&&reacq.artifactSha===candidate.sha256&&owned?.domainReacquisitionId===reservationId&&intent?.payload?.kind==='domain-reacquisition-intent-v1'&&intent.payload.planId===reservationId&&intent.payload.artifactId==='sha256:'+candidate.sha256&&intent.payload.fixtureProtocol===r?.backfill?.fixtureProtocol?intent.id:null;
 if(matches.length!==1||r.expires<=now||r.artifactSha!==candidate.sha256||owned?.file!==candidate.modelPath||owned.deletedAt||reacq&&!ownIntentId||!noDomainHistory(store,candidate.sha256,r.backfill.fixtureProtocol,ownIntentId))throw Error('No exact initial-domain reservation');
 const root=await fs.realpath(path.join(home,'managed-models')),file=await fs.realpath(owned.file),rel=path.relative(root,file);
 if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||(await fs.lstat(owned.file)).isSymbolicLink())throw Error('Noncanonical retained artifact');
 const {execution:m,life,quick}=guardedDomainBaseline(store,r.backfill.baselineLifecycleId);
 if(m.artifactSha256!==candidate.sha256||r.backfill.revision!==candidate.revision||r.backfill.baselineLifecycleDigest!==stableHash(life)||r.backfill.baselineQuickDigest!==stableHash(quick)||!equal(m.launchConfig,candidate.backend.config)||!equal(m.hardware,hardwareProfile(hardware,candidate.backend.kind)))throw Error('Historical configuration mismatch');
 return r.backfill;
}
