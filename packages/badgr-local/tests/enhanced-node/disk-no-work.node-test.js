import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diskPressure,diskNoWork,diskBackoffAt} from '../../src/enhanced/disk-no-work.js';
const reserve=2*2**30;
test('fresh actual Athena-like observed 209MB headroom is low but not critical; state temp headroom scales',()=>{
 const d=diskPressure(2356338688,1024*1024);
 assert.equal(d.low,true);assert.equal(d.critical,false);
 assert.equal(diskPressure(2356338688,128*2**20).critical,true);
 assert.equal(diskPressure(null),null);
 assert.equal(diskPressure(reserve-1).critical,true);
 assert.equal(diskPressure(reserve+300*2**20).low,false);
});
test('disk no-work requires currently ineligible exact reserve reason; no false claim for unknown, backoff, local or owned',()=>{
 const evidence=diskPressure(reserve+200*2**20),blocked={installed:false,eligible:false,reason:'Outside guarded disk headroom (2 GiB reserve; downloader rechecks actual disk and resumable bytes)'};
 assert.equal(diskNoWork([blocked],evidence).blockedCandidates,1);
 assert.equal(diskNoWork([blocked,{eligible:true,installed:true}],evidence),null);
 assert.equal(diskNoWork([blocked,{eligible:true,acquired:{owned:true}}],evidence),null);
 assert.equal(diskNoWork([{...blocked,reason:'Exact partial transfer waiting for normal backoff'}],evidence),null);
 assert.equal(diskNoWork([{...blocked,acquired:{owned:true}}],evidence),null);
 assert.equal(diskNoWork([blocked],null),null);
 assert.equal(diskNoWork([blocked],diskPressure(reserve+300*2**20)),null);
 const date=Date.UTC(2026,11,24,4);
 assert.equal(Date.parse(diskBackoffAt(date,.05))-date,1800000);
 assert.equal(Date.parse(diskBackoffAt(date,1))-date,3600000);
});
