// SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {summarizePractical} from './practical-quality.js';
import {stableHash} from './store.js';
import {planPracticalFollowup,validQuickGuard} from './quick-baseline-proof.js';
const HEX=/^[a-f0-9]{64}$/, MAX=1000;
export async function selectPracticalFollowup({settings:p,state,store,candidates,hardware,runtime,sourceProof,retained,verifyOwned,now=Date.now(),remainingMs}){
 if(!p.practicalFollowup||p.benchmarkMode!=='agent'||p.promotionProtocol!=='badgr.synthetic.v1'||p.ssdMode!=='off'||!Array.isArray(candidates)||!Number.isFinite(remainingMs))return null;
 const ledger=state.practicalFollowups??{};
 if(Object.keys(ledger).length>=MAX||Object.values(ledger).some(r=>r.status==='unknown-cleanup'||r.status==='reserved'))return null;
 const finals=store.list({kind:'plan',payloadKind:'quick-baseline-finalization',limit:MAX+1});
 if(finals.length>MAX)return null;
 for(const f of finals){
  const proof=store.get(f.payload.proofId)?.payload,life=store.get(f.payload.lifecycleId)?.payload,sha=proof?.execution?.artifactSha256,key=life?.automationIdentity;
  if(!HEX.test(sha??'')||!key||state.attempts[key]?.status!=='completed'||state.attempts[key].sha256!==sha||!state.attempts[key].archiveIds?.includes(f.payload.lifecycleId))continue;
  const c=candidates.find(x=>x.sha256===sha&&!x.installed&&x.fit?.allowed===true&&x.hostLoading?.allowed!==false),owned=state.owned[sha];
  const retainedUntil=retained(sha);
  if(!c||!retainedUntil||!owned||owned.deletedAt||proof.execution.budget.context!==p.contextTokens||Object.values(ledger).some(x=>x.artifactSha===sha))continue;
  const plan=await planPracticalFollowup({finalization:f,store,candidate:c,owned,retainedUntil,sourceProof,hardware,runtime,launchConfig:proof.execution.launchConfig,cap:p.practicalFollowupCases,minimumStrict:p.promotionMinStrict,minimumCorrectPerMinute:p.promotionMinCorrectPerMinute,remainingMs,now,verifyOwned});
  if(plan)return {plan,candidate:c,owned,retainedUntil,deadline:now+plan.budgetMs};
 }
 return null;
}
export function reservePracticalFollowup(state,choice,{now=Date.now()}={}){
 const ledger=state.practicalFollowups??={},p=choice.plan;
 if(!HEX.test(p.identity??'')||ledger[p.identity]||Object.keys(ledger).length>=MAX||Object.values(ledger).some(r=>r.status==='unknown-cleanup'||r.status==='reserved'||r.artifactSha===p.artifactSha)||!(choice.deadline>now))throw Error('Practical follow-up reservation unavailable');
 const row={status:'reserved',identity:p.identity,artifactSha:p.artifactSha,baselineFinalizationId:p.baselineFinalizationId,cap:p.cap,minimumStrict:p.minimumStrict,minimumCorrectPerMinute:p.minimumCorrectPerMinute,startedAt:now,deadline:choice.deadline,retainedUntil:choice.retainedUntil===true?null:choice.retainedUntil};
 ledger[p.identity]=row;return row;
}
export function settlePracticalFollowup(state,identity,{store,executed,lifecycle,now=Date.now()}){
 const r=state.practicalFollowups?.[identity];if(!r||!['reserved','unknown-cleanup'].includes(r.status))return null;
 const p=lifecycle?.payload;
 let status='unknown-cleanup',measured=null,requested=r.cap;
 if(executed===0&&!lifecycle&&r.status==='reserved')status='not-admitted';
 else if(p?.automationIdentity===identity&&p.artifactId==='sha256:'+r.artifactSha&&p.memorySafety?.cleanup?.confirmed===true){
  const run=(p.reportIds??[]).map(id=>store.get(id)).find(x=>x?.payload?.level==='practical-heldout-v2'&&x.payload.kind==='run');
  const finals=store.list({kind:'plan',payloadKind:'practical-followup-finalization',limit:MAX+1});
  const matched=finals.filter(x=>x.payload.lifecycleId===lifecycle.id&&x.payload.identity===identity),final=matched.length===1&&finals.length<=MAX?matched[0]:null;
  const refs=final?.payload?.trials,baseline=store.get(r.baselineFinalizationId)?.payload;
  const trialsVerified=Array.isArray(refs)&&refs.length===r.cap&&new Set(refs.map(t=>t.id)).size===r.cap&&refs.every(t=>{const row=store.get(t.id);return row&&stableHash(row)===t.digest&&row.payload.scheduleRunId===p.scheduleRunId&&row.payload.runId===run?.payload.runId&&row.payload.artifactId===p.artifactId&&row.payload.level==='practical-heldout-v2'});

  const regenerated=trialsVerified?summarizePractical({results:refs.map(t=>store.get(t.id).payload.trial),cap:r.cap,budget:run.payload.profileConfig?.budget??{}}):null;
  if(validQuickGuard(lifecycle)&&regenerated?.complete===true&&stableHash(regenerated)===stableHash(run.payload.practicalScorecard)&&final?.payload.lifecycleDigest===stableHash(lifecycle)&&final.payload.baselineFinalizationId===r.baselineFinalizationId&&final.payload.guardDigest===stableHash(p.memorySafety)&&final.payload.sourceDigest===baseline?.sourceProofDigest&&run&&final.payload.runId===run.id&&final.payload.runDigest===stableHash(run)&&trialsVerified&&run?.payload?.practicalScorecard?.complete===true&&run.payload.practicalScorecard.requested===r.cap&&run.payload.practicalScorecard.measured===r.cap){status='completed';measured=r.cap}
  else status='unverified-or-incomplete';
 }else if(p?.resourceDeferral?.runtimeStarted===false)status='not-admitted';
 return state.practicalFollowups[identity]={...r,status,finishedAt:now,lifecycleId:lifecycle?.id??null,requested,measured};
}
// The nested scheduler is permitted only while the ordinary automation holds its
// current-process private lock, and the immutable reservation owns the artifact.
export async function loadPracticalReservation({home,identity,candidate,now=Date.now()}){
 const read=async(name,max)=>{const f=path.join(home,name),st=await fs.lstat(f);if(!st.isFile()||st.isSymbolicLink()||st.size>max||(process.platform!=='win32'&&(st.mode&0o077)))throw Error('Unsafe private reservation state');return JSON.parse(await fs.readFile(f,'utf8'))};
 const lock=await read('run.lock',4096),state=await read('automation-state.json',64*2**20);
 if(lock.host!==os.hostname()||lock.pid!==process.pid||typeof lock.token!=='string'||state.schema!==1)throw Error('Practical follow-up requires active automation lock');
 const r=state.practicalFollowups?.[identity],owned=state.owned?.[candidate.sha256];
 if(r?.status!=='reserved'||r.identity!==identity||r.artifactSha!==candidate.sha256||!Number.isFinite(r.deadline)||r.deadline<=now||(r.retainedUntil!==null&&r.retainedUntil<=now)||owned?.sha256!==candidate.sha256||owned.deletedAt||typeof owned.file!=='string'||owned.file!==candidate.modelPath)throw Error('Exact retained reservation unavailable');
 const root=await fs.realpath(path.join(home,'managed-models')),file=await fs.realpath(owned.file),relative=path.relative(root,file);
 if(!relative||relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative)||(await fs.lstat(owned.file)).isSymbolicLink())throw Error('Practical follow-up artifact not in canonical managed tree');
 return {reservation:r,owned};
}
