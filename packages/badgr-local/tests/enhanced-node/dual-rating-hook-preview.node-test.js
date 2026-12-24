// SPDX-License-Identifier: Apache-2.0
// Source-only simulation using synthetic archive rows, never a model or child.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {stableHash,envelope} from '../../src/enhanced/store.js';
import {previewDualDecision,previewDualSelection,previewDualSchedulerHook,previewDualPostLoad} from '../../src/enhanced/dual-rating-hook-preview.js';
import {nextDualHeads,inspectDualObligations,dualRetentionDecision} from '../../src/enhanced/dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers} from '../../src/enhanced/dual-rating-evidence.js';
import {runCoverageBatch} from '../../src/enhanced/coverage-resume.js';
import {finalizeCoverageBatch} from '../../src/enhanced/coverage-finalization.js';
import {DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
import {syntheticAgenticEvidence} from './fixtures/agentic-evidence.mjs';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
const ref=r=>({id:r.id,digest:stableHash(r)}),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const archiveDigest=store=>stableHash([...store.map]);
function noMutation(store,fn){const before=archiveDigest(store),r=fn();assert.equal(archiveDigest(store),before);assert.equal(r.dryRun,true);assert.equal(r.runtimeStarted,false);assert.equal(r.measured,false);assert.equal(r.archiveMutation,false);assert.equal(r.retentionMutation,false);assert.equal(r.config,undefined);assert.equal(r.enabled,undefined);return r;}
test('natural decision and local/native joins exactly reproduce immutable selection without writes or manual override',()=>{
 const f=syntheticDualSelection(),{store,decisionInput,decision,native,local,selection}=f;
 const d=noMutation(store,()=>previewDualDecision(decisionInput));assert.equal(d.action,'decision-receipt');assert.deepEqual(d.proposedPayload,decision.payload);
 const s=noMutation(store,()=>previewDualSelection({store,decision:ref(decision),native:ref(native),local:ref(local)}));assert.equal(s.action,'selection-receipt');assert.deepEqual(s.proposedPayload,selection.payload);
 for(const extra of [{manualForce:true},{manualModelId:'forced'},{candidate:{...f.candidate}}])assert.equal(noMutation(store,()=>previewDualDecision({...decisionInput,...extra})).action,'hold');
 assert.equal(noMutation(store,()=>previewDualSelection({store,decision:ref(decision),native:ref(native),local:{...ref(local),digest:'a'.repeat(64)}})).action,'hold');
});
test('read-only hook proposal -> synthetic archive-first open/reserve -> post-load proof -> actual native finalizer -> settle; no fake score or duplicate',async()=>{
 const f=syntheticDualSelection(),{store}=f;let heads={},now=1000,i=0;const expiresAt=10000000;
 const preview=(extra={})=>noMutation(store,()=>previewDualSchedulerHook({store,heads,now,remainingMs:275000,...extra}));
 function append(event){const row=envelope('plan',event,{id:'hook-fixture-'+(++i),at:new Date(1766577600000+i*1000).toISOString()});heads=nextDualHeads({store,heads,verify:dualArchiveEvidenceVerifiers,row});store.map.set(row.id,row);now=Math.max(now,event.at)+1;}
 const open=preview({selection:ref(f.selection),expiresAt});assert.equal(open.action,'open');assert.equal(open.proposedPayloads.length,1);append(open.proposedPayloads[0]);
 assert.equal(preview({selection:ref(f.selection),expiresAt}).action,'hold');
 const reserve=preview();assert.equal(reserve.action,'reserve');assert.equal(reserve.contract.benchmarkMode,'agentic-reference-only');assert.equal(reserve.contract.requiresDedicatedLane,true);assert.equal(reserve.contract.batchCaseIds.length,9);assert.equal(reserve.proposedPayloads.length,2);assert.deepEqual(preview(),reserve);
 const [receipt,event]=reserve.proposedPayloads;assert.equal(event.planDigest,stableHash(receipt.plan));
 assert.equal(noMutation(store,()=>previewDualPostLoad({store,dispatchId:reserve.dispatchId,cohort:f.agentic,sourceProof:f.source})).action,'hold');
 store.add(receipt);assert.equal(preview().action,'hold');append(event);assert.equal(preview().reason,'awaiting-exact-lifecycle');
 const post=noMutation(store,()=>previewDualPostLoad({store,dispatchId:reserve.dispatchId,cohort:f.agentic,sourceProof:f.source}));assert.equal(post.action,'postload-proof');assert.deepEqual(post.evidence.batchCaseIds,reserve.contract.batchCaseIds);
 assert.equal(noMutation(store,()=>previewDualPostLoad({store,dispatchId:reserve.dispatchId,cohort:f.general,sourceProof:f.source})).action,'hold');
 const m=f.agentic.manifest,common={scheduled:true,benchmarkMode:'agent',scheduleRunId:'hook-native-fixture',automationIdentity:reserve.dispatchId,artifactId:'sha256:'+f.artifactSha,model:f.alias,hardware:f.hardware};
 const payload=await runCoverageBatch({identity:f.agentic,store,adapter:m.adapter,sandbox:f.sandbox,batchCap:9,maxStudyMs:270000,record:(kind,q)=>store.add({...common,...q},kind).id,suite:async({cases})=>({results:cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:hash(c),fixtureHash:hash(c.fixture),...(c.priorMessages?{priorMessagesHash:hash(c.priorMessages)}:{}),budget:{...DEFAULT_BUDGET,...c.budget,...m.budget},adapter:m.adapter.kind,model:f.alias,framework:'reference',frameworkVersion:null,isolation:f.sandbox,status:'model_failure',strictSuccess:false,functionalSuccess:false,elapsedSeconds:2,stats:{iterations:2,toolCalls:2},...syntheticAgenticEvidence(c,2)}))})});
 const batch=store.add({...common,...payload}),life=store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:f.guard,engineEvidence:{version:f.version},reportIds:[batch.id]});
 // Completed lifecycle alone does not authorize settlement before finalization.
 assert.equal(preview().action,'hold');const final=await finalizeCoverageBatch({store,batchId:batch.id,lifecycleId:life.id,verifySource:async()=>f.source});store.add({...common,...final});
 const settle=preview();assert.equal(settle.action,'settle');append(settle.proposedPayloads[0]);const next=preview({remainingMs:320000});assert.equal(next.action,'reserve');assert.equal(next.contract.benchmarkMode,'general-intelligence');assert.equal(next.contract.expectedCohortId,null);
 const snapshot=inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers});assert.equal(dualRetentionDecision({snapshot,artifactSha:f.artifactSha,terminalProof:true}).allowed,false);
 const close=preview({now:expiresAt});assert.equal(close.action,'close');assert.equal(close.proposedPayloads[0].measuredCases,9);append(close.proposedPayloads[0]);const empty=preview({now:expiresAt});assert.equal(empty.action,'record-empty-cutoff');store.add(empty.proposedPayloads[0]);const closeEmpty=preview({now:expiresAt});assert.equal(closeEmpty.action,'close');assert.equal(closeEmpty.proposedPayloads[0].measuredCases,0);append(closeEmpty.proposedPayloads[0]);assert.equal(preview({now:expiresAt}).action,'idle');
});
test('invalid or overlong horizon, malformed ledger and unknown archive hold; no launch contract',()=>{
 const f=syntheticDualSelection(),base={store:f.store,heads:{},now:1000,remainingMs:1000000,selection:ref(f.selection)};
 for(const extra of [{expiresAt:1000},{expiresAt:1000+49*3600000},{expiresAt:10000,heads:{bad:1}},{expiresAt:10000,selection:{id:'absent',digest:'a'.repeat(64)}}]){const r=noMutation(f.store,()=>previewDualSchedulerHook({...base,...extra}));assert.equal(r.action,'hold');assert.equal(r.contract,undefined);assert.deepEqual(r.proposedPayloads,[]);}
});
