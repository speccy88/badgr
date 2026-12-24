// SPDX-License-Identifier: Apache-2.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {syntheticAgenticObservation,syntheticGeneralObservation} from './rating-fixtures.mjs';
import {validateContribution,contributionDigest,protocolDigest} from '../schema.mjs';
import {validateGeneralObservation,generalObservationDigest} from '../general-intelligence-schema.mjs';
import {buildSite,loadGeneralObservations} from '../build.mjs';
test('independent full objective rating schemas accept true zero and reject partial, wrong harness/protocol or tampered profile',()=>{
 const a=syntheticAgenticObservation(),g=syntheticGeneralObservation();
 assert.equal(a.results[0].agenticScorecard.rating,0);assert.equal(g.rating.fraction,0);
 assert.equal(syntheticAgenticObservation({earned:1}).results[0].agenticScorecard.rating,25);assert.equal(syntheticGeneralObservation({earned:1}).rating.fraction,.5);
 for(const mutate of [x=>x.results[0].agenticScorecard.complete=false,x=>x.results[0].agenticScorecard.measured=27,x=>x.results[0].protocol.framework='hermes',x=>x.results[0].protocol.suite='quick',x=>x.results[0].agenticScorecard.comparisonFingerprint='f'.repeat(64)]){
  const x=structuredClone(a);mutate(x);x.results[0].protocolSha256=protocolDigest(x.results[0].protocol,x.provenance.badgrCommit);x.contributionId=contributionDigest(x);assert.throws(()=>validateContribution(x));
 }
 for(const mutate of [x=>x.complete=false,x=>x.strict.measured=27,x=>x.protocolDigest='f'.repeat(64),x=>x.closedBook.toolsExecuted=1,x=>x.testedAt='2026-12-25T00:00:00.000Z',x=>x.rating.fraction=.5]){const x=structuredClone(g);mutate(x);assert.throws(()=>validateGeneralObservation(x));}
});
test('build keeps Agentic contribution and validated General registry distinct; missing is empty and duplicate cohorts fail closed',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-ratings-'));try{
  const input=path.join(dir,'contributions'),generals=path.join(dir,'general-contributions'),out=path.join(dir,'site');
  await fs.mkdir(input);const a=syntheticAgenticObservation({earned:1}),g=syntheticGeneralObservation({earned:0});
  await fs.writeFile(path.join(input,a.contributionId+'.json'),JSON.stringify(a,null,2)+'\n');
  await buildSite({contributionDirectory:input,outDirectory:out});let data=JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8'));assert.deepEqual(data.contributions,[a]);assert.deepEqual(data.generalObservations,[]);
  await fs.mkdir(generals);await fs.writeFile(path.join(generals,generalObservationDigest(g)+'.json'),JSON.stringify(g,null,2)+'\n');
  await buildSite({contributionDirectory:input,outDirectory:out});data=JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8'));assert.deepEqual(data.contributions,[a]);assert.deepEqual(data.generalObservations,[g]);
  const other=syntheticGeneralObservation({earned:2,date:'2026-12-24T12:00:00.000Z'});await fs.writeFile(path.join(generals,generalObservationDigest(other)+'.json'),JSON.stringify(other,null,2)+'\n');await assert.rejects(loadGeneralObservations(generals),/Duplicate General cohort/);
  await fs.unlink(path.join(generals,generalObservationDigest(other)+'.json'));await fs.writeFile(path.join(generals,'0'.repeat(64)+'.json'),JSON.stringify({...g,complete:false},null,2)+'\n');await assert.rejects(loadGeneralObservations(generals),/complete General protocol/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
