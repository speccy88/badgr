import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fixture,args} from './fixture.mjs';
import {main,summarizeGuardedArchive,summarizeGuardedDateMetadata} from '../convert.mjs';
import {validateDateMetadata,validateArtifactDates,canonicalRecordedAt,emptyDateMetadata} from '../dates.mjs';
import {buildSite} from '../build.mjs';
const checked=()=>summarizeGuardedArchive(fixture(),args);
function metadata(row=checked()){
 return {schemaVersion:1,releases:[{repository:row.model.repository,revision:row.model.revision,model:'example-org/FICTIONAL-model-original',releaseDate:'2025-12-31',sourceUrl:'https://example.org/releases/fictional',evidence:'publisher-release-announcement'}],tests:row.results.map(r=>({contributionId:row.contributionId,protocolSha256:r.protocolSha256,recordedAt:'2026-01-01T12:00:00.000Z',evidence:'guarded-run-record-at'}))};
}
test('date metadata has a closed, bounded schema and exact artifact/revision and observation associations',()=>{
 const row=checked(),data=metadata(row);assert.deepEqual(validateDateMetadata(data,[row]),data);
 for(const modify of [
  d=>d.releases.push(d.releases[0]),d=>d.tests.push(d.tests[0]),d=>d.releases[0].revision='d'.repeat(40),
  d=>d.tests[0].protocolSha256='f'.repeat(64),d=>d.tests[0].contributionId='f'.repeat(64),
  d=>d.tests[0].recordedAt='2026-02-29T12:00:00.000Z',d=>d.tests[0].recordedAt='2026-01-01T12:00:00+00:00',
  d=>d.releases[0].releaseDate='2026-01-02',d=>d.releases[0].releaseDate='2025-02-30',
  d=>d.tests[0].evidence='guarded-coverage-batch-record-at',d=>d.tests[0].privatePath='/home/user',
  d=>d.releases[0].sourceUrl='https://example.org/releases?token=secret',
  d=>d.releases[0].sourceUrl='https://username@example.org/releases/fictional',
  d=>d.releases[0].sourceUrl='https://host.local/releases',
  d=>d.releases[0].sourceUrl='javascript:alert(1)',d=>d.releases[0].sourceUrl='https://example.org/Users/private',
  d=>d.releases[0].evidence='repository-created-at',
 ]){const bad=structuredClone(data);modify(bad);assert.throws(()=>validateDateMetadata(bad,[row]),/Invalid date metadata/);}
 assert.equal(canonicalRecordedAt('2026-01-01T12:00:00Z'),'2026-01-01T12:00:00.000Z');
 assert.equal(canonicalRecordedAt('2026-04-31T12:00:00.000Z'),null);
 assert.deepEqual(validateDateMetadata(emptyDateMetadata(),[row]),emptyDateMetadata());
});
test('date-only converter projects linked run record time, never cycle/publish time or private fields',()=>{
 const records=fixture();records[0].at='2026-01-01T12:01:00.000Z';records[1].at='2026-01-01T12:00:05.123Z';records[2].at='2026-01-01T12:00:35.234Z';
 const row=summarizeGuardedArchive(records,args),d=summarizeGuardedDateMetadata(records,args);
 assert.equal(d.tests.length,2);for(const [i,at] of [[0,records[1].at],[1,records[2].at]])assert.equal(d.tests.find(x=>x.protocolSha256===row.results[i].protocolSha256).recordedAt,at);
 assert.equal(d.tests.every(x=>x.contributionId===row.contributionId),true);assert.doesNotMatch(JSON.stringify(d),/PRIVATE|\/Users\/|private-uuid|case-one/);
 records[1].at='2026-01-01T12:02:00.000Z';records[2].at='not-a-date';assert.equal(summarizeGuardedDateMetadata(records,args).tests.length,0);
 records[0].payload.memorySafety.cleanup.confirmed=false;assert.throws(()=>summarizeGuardedDateMetadata(records,args));
});
test('static build keeps exact contribution content unchanged while validating canonical optional dates',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-dates-'));
 try{
  const input=path.join(dir,'contributions'),out=path.join(dir,'dist'),file=path.join(dir,'dates.json'),row=checked();
  await fs.mkdir(input);await fs.writeFile(path.join(input,row.contributionId+'.json'),JSON.stringify(row,null,2)+'\n');
  const dates=metadata(row);await fs.writeFile(file,JSON.stringify(dates,null,2)+'\n');await buildSite({contributionDirectory:input,outDirectory:out});
  const registry=JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8'));assert.deepEqual(registry.contributions,[row]);assert.deepEqual(registry.dates,dates);
  await fs.writeFile(file,JSON.stringify(dates));await assert.rejects(buildSite({contributionDirectory:input,outDirectory:out}),/canonical/);
  await fs.unlink(file);await fs.symlink(path.join(input,row.contributionId+'.json'),file);await assert.rejects(buildSite({contributionDirectory:input,outDirectory:out}),/regular bounded file/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('actual public converter CLI accepts optional separate date output without changing old contribution ID',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-date-cli-'));
 try{
  const source=path.join(dir,'private-fixture.json'),output=path.join(dir,'contribution'),dates=path.join(dir,'review-dates');
  const records=fixture(),expected=checked();await fs.writeFile(source,JSON.stringify({schema:1,records}));
  const cli=['--input',source,'--run-id',args.runId,'--model-repo',args.modelRepo,'--revision',args.revision,'--quantization',args.quantization,'--badgr-commit',args.badgrCommit,'--output',output,'--dates-output',dates];
  const result=main(cli);assert.deepEqual(JSON.parse(await fs.readFile(result,'utf8')),expected);
  const review=JSON.parse(await fs.readFile(path.join(dates,expected.contributionId+'.dates.json'),'utf8'));assert.equal(review.tests.length,2);
  assert.throws(()=>main(cli));
  const combined=path.join(dir,'same-output');const same=cli.map(x=>x===output||x===dates?combined:x);assert.throws(()=>main(same),/separate/);assert.deepEqual(await fs.readdir(combined),[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('artifact release sidecar requires exact known unique identity and legacy review, unknown sibling does not inherit date',()=>{
 const a=checked(),b=structuredClone(a);b.model.artifactSha256='f'.repeat(64);const legacy=metadata(a),release={...legacy.releases[0],artifactSha256:a.model.artifactSha256,evidence:'legacy-reviewed-publisher-release-link'},data={schemaVersion:1,artifacts:[release]};
 assert.equal(validateArtifactDates(data,[a,b],legacy),data);
 for(const edit of [d=>d.artifacts.push(d.artifacts[0]),d=>d.artifacts[0].artifactSha256='e'.repeat(64),d=>d.artifacts[0].model='fixture/unrelated',d=>d.artifacts[0].releaseDate='2026-01-03',d=>d.artifacts[0].sourceUrl='https://example.org/changed',d=>d.artifacts[0].evidence='repository-created-at']){const invalid=structuredClone(data);edit(invalid);assert.throws(()=>validateArtifactDates(invalid,[a,b],legacy),/Invalid date metadata/);}
 const identity={...release,releaseDate:null,sourceUrl:'https://huggingface.co/'+release.repository+'/resolve/'+release.revision+'/README.md',evidence:'pinned-artifact-model-identity'};
 assert.equal(validateArtifactDates({schemaVersion:1,artifacts:[identity]},[a,b],legacy).artifacts[0].releaseDate,null);
});
