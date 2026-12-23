import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeGuardedArchive} from '../convert.mjs';
import {validateContribution,contributionDigest} from '../schema.mjs';
import {args} from './fixture.mjs';
import {domainFixture,professionalFixture} from './domain-fixture.mjs';
const result=r=>r.results.find(x=>x.protocol.suite==='domain-scorecard-v1');
const revalidate=r=>{r.contributionId=contributionDigest(r);return validateContribution(r)};
test('dedicated complete domain scorecard is aggregate-only, exact denominator and guarded source verified',()=>{
 const publicRow=summarizeGuardedArchive(domainFixture(),args),d=result(publicRow),c=d.domainScorecard;assert.equal(d.comparable,false);assert.equal(c.scope,'dedicated');assert.equal(c.complete,true);assert.equal(c.rows.length,9);assert.equal(c.expected,27);assert.equal(d.metrics.measured,27);assert.ok(c.rows.every(r=>r.status==='complete'&&r.measured===3&&r.fingerprint===r.observedFingerprint));assert.ok(!JSON.stringify(publicRow).includes('PRIVATE TRACE'));assert.ok(!JSON.stringify(publicRow).includes('DOMAIN-AGENT'));assert.equal(c.limitations,undefined);
});
test('partial and zero measured domain studies report coverage only; no complete comparison fingerprints',()=>{
 for(const measured of [5,0]){const publicRow=summarizeGuardedArchive(domainFixture({cap:9,completed:measured}),args),d=result(publicRow),c=d.domainScorecard;assert.equal(c.requested,9);assert.equal(c.complete,false);assert.equal(d.metrics.measured,measured);assert.equal(d.protocol.samples,9);assert.ok(c.rows.every(r=>r.fingerprint===null));assert.equal(c.rows.filter(r=>r.status==='not_measured').length,9-measured);}
});
test('legacy card is independently verified and never shows a complete domain fingerprint',()=>{
 const c=summarizeGuardedArchive(domainFixture({legacy:true}),args).results.find(x=>x.protocol.suite==='quick').domainScorecard;assert.equal(c.scope,'legacy-partial');assert.equal(c.complete,false);assert.ok(c.rows.some(r=>r.measured>0));assert.ok(c.rows.every(r=>r.fingerprint===null));
});
test('reject stale/forged archive cards, missing trials, changed profile and invalid public fields',()=>{
 for(const mutate of [rows=>rows.find(r=>r.id==='domain-run').payload.domainScorecard.rows[0].strictSuccesses=0,rows=>rows.splice(rows.findIndex(r=>r.id==='domain-trial-0'),1),rows=>rows.find(r=>r.id==='domain-run').payload.profileConfig.launchConfig.contextTokens=8192,rows=>rows.find(r=>r.id==='domain-run').payload.profileConfig.budget.timeoutMs+=1,rows=>rows.find(r=>r.id==='domain-promotion').payload.domainPromotion='partial',rows=>rows.find(r=>r.id==='domain-run').payload.caseIds.reverse()]){const rows=domainFixture();mutate(rows);assert.throws(()=>summarizeGuardedArchive(rows,args));}
 for(const mutate of [r=>result(r).domainScorecard.rows[0].extra='/private/file',r=>result(r).domainScorecard.rows[0].domain='unknown',r=>result(r).domainScorecard.rows[0].strictSuccessRate=.99,r=>result(r).domainScorecard.rows[0].fingerprint='f'.repeat(64),r=>result(r).domainScorecard.fingerprint='f'.repeat(64),r=>result(r).comparable=true,r=>result(r).domainScorecard.rows[0].measured=0]){const r=summarizeGuardedArchive(domainFixture(),args);mutate(r);assert.throws(()=>revalidate(r));}
});

const professional=r=>r.results.find(x=>x.protocol.suite==='professional-work-v1');
test('professional work is separate aggregate-only protocol, complete or balanced partial/zero with explicit capability omissions',()=>{
 for(const [cap,completed] of [[24,24],[8,5],[8,0]]){const row=summarizeGuardedArchive(professionalFixture({cap,completed}),args),r=professional(row),c=r.professionalScorecard;assert.equal(r.domainScorecard,undefined);assert.equal(r.comparable,false);assert.equal(c.protocol,'professional-work-v1');assert.equal(c.rows.length,8);assert.equal(c.expected,24);assert.equal(c.requested,cap);assert.equal(r.metrics.measured,completed);assert.equal(c.complete,completed===24);assert.ok(c.rows.every(d=>completed===24?d.fingerprint===d.observedFingerprint:d.fingerprint===null));assert.deepEqual(c.capabilities,{multimodal:'not_measured',native_xlsx:'not_measured',long_term_memory:'not_measured',live_web:'not_measured'});assert.ok(!JSON.stringify(row).includes('priorMessages'));}
});
test('professional provenance validates prior-turn context hash, exact profile, promotion and separate roster',()=>{
 for(const mutate of [rows=>rows.find(r=>r.id==='professional-run').payload.professionalScorecard.rows[0].strictSuccesses=0,rows=>rows.find(r=>r.kind==='agent'&&r.payload.trial?.priorMessagesHash).payload.trial.priorMessagesHash='e'.repeat(64),rows=>rows.find(r=>r.id==='professional-promotion').payload.protocol='domain-scorecard-v1',rows=>rows.find(r=>r.id==='professional-run').payload.profileConfig.budget.maxTokens=512,rows=>rows.find(r=>r.id==='professional-run').payload.caseIds.reverse()]){const rows=professionalFixture();mutate(rows);assert.throws(()=>summarizeGuardedArchive(rows,args));}
 for(const mutate of [r=>professional(r).professionalScorecard.rows[0].domain='python_coding',r=>professional(r).professionalScorecard.capabilities.native_xlsx='measured',r=>professional(r).professionalScorecard.capabilities.raw='PRIVATE',r=>professional(r).domainScorecard=professional(r).professionalScorecard,r=>professional(r).professionalScorecard.fingerprint='e'.repeat(64),r=>professional(r).comparable=true]){const row=summarizeGuardedArchive(professionalFixture(),args);mutate(row);assert.throws(()=>revalidate(row));}
});
