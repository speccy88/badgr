// SPDX-License-Identifier: Apache-2.0
// Synthetic archive tests only. No installed native runtime, user data or model.
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateFitPolicy} from '../../src/enhanced/fit-policy.js';
import {scopeFor} from '../../src/enhanced/automation.js';
import {configurationScope,researchArtifactKey,planConfigurations} from '../../src/enhanced/config-research.js';
import {stableHash} from '../../src/enhanced/store.js';
import {createDualAutomaticDecision,createDualSelectionPayload,resolveDualSelection,createDualReservationPayload} from '../../src/enhanced/dual-rating-selection.js';
import {assertDualPostLoadIdentity,dualArchiveEvidenceVerifiers} from '../../src/enhanced/dual-rating-evidence.js';
import {createDualOpen,nextDualHeads,inspectDualObligations} from '../../src/enhanced/dual-rating-obligation.js';
import {balancedGeneralPlan} from '../../src/enhanced/general-runtime.js';
import {buildAgenticCases} from '../../src/enhanced/agentic-rating.js';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
const ref=r=>({id:r.id,digest:stableHash(r)}),H='a'.repeat(64);
test('code-owned exact natural candidate selection and independently recomputed fixed dual fit opens journal, no caller flag',()=>{
 const x=syntheticDualSelection(),{eligible,...facts}=x.facts,spec={...facts,selection:ref(x.selection),expiresAt:1000};
 assert.equal(eligible,true);const proposed=createDualOpen(spec,1),row={schema:1,kind:'plan',id:'open-test',at:'2026-12-24T13:00:00.000Z',payload:proposed};
 const heads=nextDualHeads({store:x.store,verify:dualArchiveEvidenceVerifiers,row});x.store.map.set(row.id,row);
 const snap=inspectDualObligations({store:x.store,heads,verify:dualArchiveEvidenceVerifiers});assert.equal(snap.unknown,false);assert.deepEqual([...snap.protectedShas],[x.artifactSha]);
 const changed={...spec,sourceDigest:H},other={...row,payload:createDualOpen(changed,1)};assert.throws(()=>nextDualHeads({store:syntheticDualSelection().store,verify:dualArchiveEvidenceVerifiers,row:other}));
});
test('automatic selector denies manual, forced model, clone-selected or stale fit/catalog/hardware, no compatibility substitution',()=>{
 const x=syntheticDualSelection(),p=x.decisionInput;
 for(const a of [{...p,manualModelId:p.candidate.id},{...p,manualForce:true},{...p,candidate:{...p.candidate}},{...p,ordered:[{...p.candidate}]},{...p,choice:{...p.choice,key:H}},{...p,hardwareRow:{...p.hardwareRow,payload:{...p.hardwareRow.payload,architecture:'arm64'}}}])assert.throws(()=>createDualAutomaticDecision(a));
 const fit=p.candidate.fit;p.candidate.fit={...fit,allowed:false};assert.throws(()=>createDualAutomaticDecision(p),/differs/);p.candidate.fit=fit;
 const cat=x.store.get(p.preview.catalogId),variant=cat.payload.variants[0];variant.shape.metadataComplete=false;
 assert.throws(()=>resolveDualSelection(x.selection,{eligible:true},x.store),/changed/);variant.shape.metadataComplete=true;
 const altered={...x.native,payload:{...x.native.payload,sourceProof:{...x.source,commit:'c'.repeat(40)}}};x.store.map.set(altered.id,altered);
 assert.throws(()=>resolveDualSelection(x.selection,{eligible:true},x.store),/changed/);
});
test('exact static native capability, sandbox and canonical alias are required; caller-declared eligibility cannot open',()=>{
 const x=syntheticDualSelection();
 for(const native of [{...x.native.payload,sandbox:{...x.sandbox,verified:false}},{...x.native.payload,help:x.native.payload.help.replace('--reasoning-budget','--unknown')},{...x.native.payload,devices:'Available devices:\n CUDA1: Synthetic GPU'},{...x.native.payload,engine:{...x.native.payload.engine,executable:H}},{...x.native.payload,alias:'Different Model'}]){
  const r=x.store.add(native);assert.throws(()=>createDualSelectionPayload({store:x.store,decision:x.decision,native:r,local:x.local}));
 }
 assert.throws(()=>createDualSelectionPayload({store:x.store,decision:x.decision,native:x.native}),/archive row/);
 const wrongLocal=x.store.add({...x.local.payload,ownedIdentityDigest:'b'.repeat(64)});assert.throws(()=>createDualSelectionPayload({store:x.store,decision:x.decision,native:x.native,local:wrongLocal}),/already-local/);
 assert.throws(()=>resolveDualSelection({kind:'plan',schema:1,payload:{eligible:true}}, {eligible:true},x.store),/code-owned/);
});
test('reserved exact canonical next batch and actual post-load identity independently match both lane scopes',()=>{
 const x=syntheticDualSelection(),g=balancedGeneralPlan('placeholder').slice(0,9).map(c=>c.id),a=buildAgenticCases().slice(0,9).map(c=>c.id);
 for(const [lane,ids,cohort] of [['general',g,x.general],['agentic',a,x.agentic]]){
  const dispatchId=stableHash({lane,ordinal:1}),p=createDualReservationPayload({store:x.store,selection:x.selection,dispatchId,lane,batchOrdinal:1,batchCaseIds:ids});x.store.add(p);
  const r=assertDualPostLoadIdentity({store:x.store,dispatchId,cohort,sourceProof:x.source});assert.equal(r.planDigest,stableHash(p.plan));assert.equal(r.measuredBefore,0);assert.deepEqual(r.batchCaseIds,ids);
  assert.throws(()=>assertDualPostLoadIdentity({store:x.store,dispatchId,cohort,sourceProof:{...x.source,commit:'c'.repeat(40)}}),/source|identity/i);
 }
 const wrong=createDualReservationPayload({store:x.store,selection:x.selection,dispatchId:'b'.repeat(64),lane:'general',batchOrdinal:1,batchCaseIds:g.slice().reverse()});x.store.add(wrong);
 assert.throws(()=>assertDualPostLoadIdentity({store:x.store,dispatchId:wrong.dispatchId,cohort:x.general,sourceProof:x.source}),/roster/);
 assert.throws(()=>createDualReservationPayload({store:x.store,selection:x.selection,dispatchId:H,lane:'agentic',batchOrdinal:2,batchCaseIds:a}),/bounded/);
 assert.throws(()=>createDualReservationPayload({store:x.store,selection:x.selection,dispatchId:H,lane:'general',batchOrdinal:1,batchCaseIds:a}),/Unknown/);
});

test('natural maximum-capacity balanced ordinary configuration is independently revalidated, fixed rating fit stays safe',()=>{
 const x=syntheticDualSelection(),p=x.decisionInput,h=p.preview.hardware,v=p.candidate.variant;
 const settings={...p.preview.settings,fitPolicy:'maximum-capacity',researchMode:'balanced',researchKnobs:'all',maxResearchConfigs:4,binary:'/fixture/llama-server'};
 const configs=planConfigurations({model:v,hardware:h,runtime:'llama.cpp-cuda',help:x.native.payload.help,settings}),configuration=configs.find(c=>c.eligible);
 assert(configuration,'fixture has an exact eligible ordinary configuration');
 p.candidate.configurations=configs;p.candidate.fit=configuration.fit;
 const baseScope=scopeFor(h,'llama.cpp-cuda',settings,null),scope=configurationScope(baseScope,{binary:settings.binary,version:h.runtimes['llama.cpp-cuda'].version,fitPolicy:settings.fitPolicy,configuration});
 const input={...p,preview:{...p.preview,settings,scope:baseScope},choice:{scope,key:researchArtifactKey(scope,x.artifactSha),configuration}};
 const payload=createDualAutomaticDecision(input);
 assert.equal(payload.configuration.id,configuration.id);
 assert.equal(payload.ratingFitDigest,stableHash(evaluateFitPolicy(v,h,{runtime:'llama.cpp-cuda',contextTokens:4096,fitPolicy:'safe-fit',maxMemoryBytes:8*2**30,cacheTypeK:'f16',cacheTypeV:'f16',microbatch:256})));
 assert.throws(()=>createDualAutomaticDecision({...input,choice:{...input.choice,configuration:{...configuration,studyIdentity:'unapproved'}}}),/configuration/);
});
