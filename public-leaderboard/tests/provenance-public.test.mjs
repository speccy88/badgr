import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicProvenance} from '../provenance-public.mjs';
import {fixture,args} from './fixture.mjs';
import {summarizeGuardedArchive} from '../convert.mjs';
test('public projection omits scores, private claims, hardware identities and unrecorded source links',()=>{
 const c=summarizeGuardedArchive(fixture(),args),date='2026-01-01T00:00:00.000Z';
 const output=publicProvenance({contributions:[c],dates:{tests:[{contributionId:c.contributionId,protocolSha256:c.results[0].protocolSha256,recordedAt:date}]},externalClaims:[{secret:'never-publish'}]});
 assert.equal(output.observations.length,2);
 assert.deepEqual(Object.keys(output).sort(),['observations','schemaVersion']);
 for(const o of output.observations){
  assert.equal(o.sourceCategory,'locally-measured');assert.equal(o.sourceUrl,null);assert.equal(o.independentlyAttested,false);assert.equal(o.statisticalValidity.poolingAllowed,false);assert.equal(o.comparison.rankEligible,false);
  assert.ok(!('model' in o)&&!('hardware' in o)&&!('settings' in o)&&!('metrics' in o));
  for(const m of o.metricSamples)assert.deepEqual(Object.keys(m).sort(),['available','metric','samples','statistic']);
 }assert.equal(output.observations[0].recordedAt,date);assert.equal(output.observations[1].recordedAt,null);
 assert.ok(!JSON.stringify(output).includes('never-publish'));
 assert.equal(output.observations[0].metricSamples.find(m=>m.metric==='generationTokensPerSecond').samples,null);
});
