import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openStore,envelope,boundedDomainHistory} from '../../src/enhanced/store.js';

async function fixture(fn){const home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-store-sort-'));let store;
 try{store=await openStore(home);await fn(store)}finally{store?.close();fs.rmSync(home,{recursive:true,force:true})}}
test('ID-first archive selection preserves ordered ties, limit/offset, filters, exact payload and lifecycle semantics',()=>fixture(async store=>{
 const at='2026-12-24T03:00:00Z',cohort='a'.repeat(64),schedule='run-1',identity='b'.repeat(64),large='x'.repeat(512*1024);
 const records=[
  envelope('catalog',{kind:'catalog',large},{id:'a-catalog',at}),
  envelope('plan',{kind:'scheduled-result',completed:false,automationIdentity:identity,scheduleRunId:schedule,large},{id:'b-life',at}),
  envelope('agent',{kind:'trial',large},{id:'c-trial',at}),
  envelope('agent',{kind:'run',large},{id:'d-run',at}),
  envelope('plan',{kind:'scheduled-result',completed:true,automationIdentity:identity,scheduleRunId:'run-2',large},{id:'e-life',at}),
  envelope('plan',{kind:'coverage-batch',cohortId:cohort,large},{id:'f-batch',at}),
  envelope('plan',{kind:'coverage-finalization',cohortId:cohort,large},{id:'g-final',at}),
  envelope('hardware',{large},{id:'newest',at:'2026-12-24T03:01:00Z'})
 ];
 store.ingest(records.reverse());
 const ordered=records.slice().sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));
 assert.deepEqual(store.list({limit:4,offset:2}),ordered.slice(2,6));
 assert.deepEqual(store.list({kind:'agent',runsOnly:true}),ordered.filter(r=>r.kind==='agent'&&r.payload.kind==='run'));
 assert.deepEqual(store.list({kind:'plan',payloadKind:'scheduled-result'}),ordered.filter(r=>r.kind==='plan'&&r.payload.kind==='scheduled-result'));
 assert.deepEqual(store.listScheduledAutomation(identity),[store.get('b-life'),store.get('e-life')]);
 assert.deepEqual(store.findLatestScheduledAutomation(identity),store.get('b-life'));
 assert.deepEqual(store.findCompletedAutomation(identity),store.get('e-life'));
 assert.deepEqual(store.findCoverageLifecycle(schedule),store.get('b-life'));
 assert.deepEqual(store.listCoverageBatches(cohort),[store.get('f-batch')]);
 assert.deepEqual(store.listCoverageFinalizations(cohort),[store.get('g-final')]);
 store.add(envelope('plan',{kind:'scheduled-result',scheduleRunId:schedule},{id:'duplicate',at}));
 assert.equal(store.findCoverageLifecycle(schedule),null);
}));
test('bounded categorical history projection retains all proof-relevant fields and full-history cardinality without raw data',()=>fixture(async store=>{
 const artifactId='sha256:'+'a'.repeat(64),protocol='professional-work-v1',large='z'.repeat(512*1024),at='2026-12-24T03:00:00Z';
 const ps=[{kind:'run',level:protocol},{kind:'coverage',fixtureProtocol:protocol},{kind:'batch',manifest:{fixtureProtocol:protocol}},{kind:'link',domainBackfill:{fixtureProtocol:protocol}},{kind:'domain-reacquisition-intent-v1',fixtureProtocol:protocol},{kind:'unrelated'}];
 const records=ps.map((p,i)=>envelope(i%2?'agent':'plan',{...p,artifactId,scheduleRunId:'run-'+i,automationIdentity:'identity-'+i,planId:'plan-'+i,large},{id:'r-'+i,at}));
 store.ingest(records);
 const projected=boundedDomainHistory(store);
 assert.equal(projected.length,records.length);
 const relevant=r=>r.payload.artifactId===artifactId&&(r.payload.level===protocol||r.payload.fixtureProtocol===protocol||r.payload.manifest?.fixtureProtocol===protocol||r.payload.domainBackfill?.fixtureProtocol===protocol);
 assert.deepEqual(projected.filter(relevant).map(r=>r.id).sort(),records.filter(relevant).map(r=>r.id).sort());
 for(const r of projected){const full=store.get(r.id);for(const field of ['kind','artifactId','scheduleRunId','automationIdentity','planId'])assert.equal(r.payload[field],full.payload[field]);assert(!('large' in r.payload));}
 // A complete absence proof still refuses the exact 10000-row sentinel
 // across all kinds, not merely historical or matching artifacts.
 store.ingest(Array.from({length:10000-records.length},(_,i)=>envelope('hardware',{kind:'irrelevant'},{id:'fill-'+i,at})));
 assert.equal(boundedDomainHistory(store).length,10000);
}));
