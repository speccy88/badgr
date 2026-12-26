// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {nextRatingBatch,planDualRatingNext} from '../../src/enhanced/dual-rating-plan.js';
import {balancedGeneralPlan} from '../../src/enhanced/general-runtime.js';
import {buildAgenticCases} from '../../src/enhanced/agentic-rating.js';
const rosters={agentic:buildAgenticCases().map(c=>c.id),general:balancedGeneralPlan('fixture').map(c=>c.id)};
test('both independent rosters retain native balanced order, exact missing IDs and time bounds',()=>{
 for(const lane of ['agentic','general']){
  const ids=rosters[lane],per=lane==='agentic'?30000:35000;
  assert.equal(ids.length,54);assert.equal(new Set(ids).size,54);
  for(let n=1;n<=27;n++){assert.deepEqual(nextRatingBatch(lane,[],n*per+5000),ids.slice(0,n));assert.deepEqual(nextRatingBatch(lane,[],n*per+4999),ids.slice(0,n-1));}
  assert.deepEqual(nextRatingBatch(lane,[],10000000),ids.slice(0,27));
  assert.deepEqual(nextRatingBatch(lane,ids.slice(0,48),3*per+5000),ids.slice(48,51));
  assert.deepEqual(nextRatingBatch(lane,ids.slice(0,27),1000000),ids.slice(27));
  assert.deepEqual(nextRatingBatch(lane,ids.slice(0,53),1000000),ids.slice(53));
  assert.deepEqual(nextRatingBatch(lane,ids,1000000),[]);
  const scattered=ids.filter((_,i)=>i%2===0);assert.deepEqual(nextRatingBatch(lane,scattered,1000000),ids.filter((_,i)=>i%2));
 }
 assert.equal(rosters.agentic.filter(id=>rosters.general.includes(id)).length,0);
});
test('unknown/repeated cases, unsupported lane, negative/fractional budget fail closed',()=>{
 for(const known of [['unknown'],[rosters.agentic[0],rosters.agentic[0]]])assert.throws(()=>nextRatingBatch('agentic',known,1000000),/Unexpected/);
 for(const ms of [-1,Infinity,1.5])assert.throws(()=>nextRatingBatch('general',[],ms),/Invalid/);
 assert.throws(()=>nextRatingBatch('unsupported',[],1000000),/Invalid/);
});
test('idle and malformed journal or clock cannot propose physical dispatch',()=>{
 const store={list:()=>[],get:()=>null};
 assert.deepEqual(planDualRatingNext({store,heads:{},now:100,remainingMs:1000000}),{action:'idle',reason:'no-active-obligation',measured:false,runtimeStarted:false});
 for(const arg of [{heads:{bad:1}},{now:-1},{remainingMs:Infinity},{store:{list:()=>null}}]){
  const result=planDualRatingNext({store,heads:{},now:100,remainingMs:1000000,...arg});assert.equal(result.action,'hold');assert.equal(result.runtimeStarted,false);assert.equal(result.measured,false);assert.equal(result.event,undefined);
 }
});
test('archive-first reservation with missing journal head blocks rather than starts again',()=>{
 const store={get:()=>null,list:({payloadKind})=>payloadKind==='dual-rating-reservation-proof-v1'?[{id:'orphan',kind:'plan',schema:1,payload:{kind:'dual-rating-reservation-proof-v1',dispatchId:'a'.repeat(64),plan:{}}}]:[]};
 const result=planDualRatingNext({store,heads:{},now:100,remainingMs:1000000});assert.equal(result.action,'hold');assert.match(result.detail,/Orphan/);assert.equal(result.runtimeStarted,false);
});
