// SPDX-License-Identifier: Apache-2.0
// Synthetic private temporary lock/state fixture only. No model file/unlink.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from '../../src/enhanced/store.js';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
import {previewDualSchedulerHook} from '../../src/enhanced/dual-rating-hook-preview.js';
import {nextDualHeads} from '../../src/enhanced/dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers} from '../../src/enhanced/dual-rating-evidence.js';
import {freshDualMutationVeto,freshUnionRetentionVeto} from '../../src/enhanced/dual-rating-retention.js';
import {createDualFailureWitness} from '../../src/enhanced/dual-rating-failure.js';
const ref=r=>({id:r.id,digest:stableHash(r)}),OTHER='b'.repeat(64);
const ops=['ordinary-retention','terminal-research-retention','cache-eviction','historical-reacquisition-transfer','historical-reacquisition-retention','owner-weight-release','failed-cohort-retirement','domain-quarantine-retirement','ordinary-acquisition'];
test('both actual synthetic locks, fresh durable state and archive veto late unsettled failure on every path; no authority even after closure',()=>{
 const f=syntheticDualSelection(),{store}=f,home=mkdtempSync(join(tmpdir(),'badgr-dual-hook-')),schedule=join(home,'schedule'),stateFile=join(home,'state.json');let releaseHome,releaseSchedule,now=1000,n=0;
 const state={schema:1,attempts:{},owned:{},dualRatingHeads:{}};const current=()=>JSON.parse(readFileSync(stateFile,'utf8'));
 const veto=(artifactSha,operation,all=false)=>(all?freshUnionRetentionVeto:freshDualMutationVeto)({store,state:current(),artifactSha,operation});
 function append(event){const row=envelope('plan',event,{id:'retention-hook-'+(++n),at:new Date(1766577600000+n*1000).toISOString()}),old=current();old.dualRatingHeads=nextDualHeads({store,heads:old.dualRatingHeads,verify:dualArchiveEvidenceVerifiers,row});store.map.set(row.id,row);atomicPrivateJson(stateFile,old);now=Math.max(now,event.at)+1;}
 const expiresAt=10000000,preview=(extra={})=>previewDualSchedulerHook({store,heads:current().dualRatingHeads,now,remainingMs:275000,...extra});
 try{
  releaseHome=acquireLock(home);releaseSchedule=acquireLock(schedule);assert.throws(()=>acquireLock(home),/lock exists/);assert.throws(()=>acquireLock(schedule),/lock exists/);atomicPrivateJson(stateFile,state);
  const open=preview({selection:ref(f.selection),expiresAt});assert.equal(open.action,'open');append(open.proposedPayloads[0]);
  for(const op of ops){assert.equal(veto(f.artifactSha,op).veto,true);const b=veto(OTHER,op);assert.equal(b.veto,false);assert.equal(b.mutationAuthorized,false);}
  const p=preview(),[receipt,event]=p.proposedPayloads;assert.equal(p.action,'reserve');const archived=store.add(receipt);
  for(const op of ops)assert.equal(veto(OTHER,op).veto,true);append(event);
  const profile={id:'dual-'+p.dispatchId,settings:{}},variantId=f.catalogRef.variantId,key=stableHash([variantId,profile]),w=createDualFailureWitness({store,dispatchId:p.dispatchId,sourceProof:f.source,hardwareRow:f.decisionInput.hardwareRow,profile});w.guardEntered();w.guardRefused('preflight-fit-denied');
  const priorState=current(),proof=store.add(w.finish({schedulerResult:{schema:1,dryRun:false,permanentScheduleInstalled:false,interrupted:0,decisions:[{id:variantId,key,action:'benchmark-local'}],results:[],executed:0,stopped:'safety guard denied or unavailable'}}));
  assert.deepEqual(current(),priorState); // late archive receipt, no ledger change yet
  for(const op of ops){assert.equal(veto(OTHER,op).veto,true,op);assert.equal(veto(OTHER,op,true).mutationAuthorized,false);}
  const settled=preview();assert.equal(settled.action,'settle');append(settled.proposedPayloads[0]);assert.ok(store.get(proof.id)&&store.get(archived.id));
  for(const op of ops){assert.equal(veto(OTHER,op).veto,false);assert.equal(veto(f.artifactSha,op).veto,true);}
  const close=preview({now:expiresAt});assert.equal(close.action,'close');append(close.proposedPayloads[0]);const empty=preview({now:expiresAt});assert.equal(empty.action,'record-empty-cutoff');store.add(empty.proposedPayloads[0]);for(const op of ops)assert.equal(veto(OTHER,op).veto,true);const end=preview({now:expiresAt});assert.equal(end.action,'close');append(end.proposedPayloads[0]);
  for(const op of ops){const v=veto(f.artifactSha,op,true);assert.equal(v.veto,false);assert.equal(v.mutationAuthorized,false);}
  // A stale/corrupted durable ledger after full proof cannot authorize anything.
  atomicPrivateJson(stateFile,state);for(const op of ops)assert.equal(veto(f.artifactSha,op).veto,true);
 }finally{releaseSchedule?.();releaseHome?.();rmSync(home,{recursive:true,force:true});}
});
