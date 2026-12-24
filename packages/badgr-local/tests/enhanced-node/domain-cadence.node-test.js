import {test} from 'node:test';import assert from 'node:assert/strict';
import {nextHistoricalCadence,cadencePointer} from '../../src/enhanced/domain-cadence.js';
import {stableHash} from '../../src/enhanced/store.js';
function fixture(){
 const rows=[],state={},store={list:()=>rows.slice()},record=payload=>{const row={id:'r'+payload.ordinal,kind:'plan',payload};rows.push(row);return row;};
 return {rows,state,store,record};
}
test('periodic historical opportunity exactly one of three archive-backed natural cycles; disabled/manual caller does not write',()=>{
 const f=fixture(),slots=[];
 for(let i=1;i<=7;i++){
  const before=stableHash(f.state),x=nextHistoricalCadence({...f,now:i});assert(x.allowed);assert.equal(stableHash(f.state),before);
  slots.push(x.payload.historicalSlot);f.state.historicalDomainCadence=cadencePointer(f.record(x.payload));
 }
 assert.deepEqual(slots,[true,false,false,true,false,false,true]);
});
test('one interrupted archive/state transaction consumes rather than repeats the historical opportunity',()=>{
 const f=fixture(),a=nextHistoricalCadence(f);f.record(a.payload);
 const b=nextHistoricalCadence(f);assert.equal(b.payload.ordinal,2);assert.equal(b.payload.historicalSlot,false);
 f.state.historicalDomainCadence=cadencePointer(f.record(b.payload));
 const c=nextHistoricalCadence(f);f.record(c.payload);
 const d=nextHistoricalCadence(f);assert.equal(d.payload.ordinal,4);assert.equal(d.payload.historicalSlot,true);
});
test('cadence state/archive mismatch, duplicate ordinals or invalid slot never authorize priority; ordinary fallback',()=>{
 for(const mutate of [f=>f.state.historicalDomainCadence.archiveDigest='forged',f=>f.rows.push({...f.rows[0],id:'duplicate'}),f=>f.rows[0].payload.historicalSlot=false,f=>f.rows.length=0]){
  const f=fixture();f.state.historicalDomainCadence=cadencePointer(f.record(nextHistoricalCadence(f).payload));mutate(f);assert.equal(nextHistoricalCadence(f).allowed,false);
 }
});
