import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadContributions} from '../build.mjs';
import {loadArchitectureMetadata,validateArchitectureMetadata} from '../architecture-metadata.mjs';
test('verified historical metadata sidecar matches exact public artifacts, no duplicate/unsafe/unlinked evidence',async()=>{
 const rows=await loadContributions(),sidecar=await loadArchitectureMetadata(new URL('../architecture.json',import.meta.url),rows);
 assert.equal(sidecar.models.length,18);
 assert.equal(new Set(sidecar.models.map(m=>JSON.stringify([m.repository,m.revision,m.artifactSha256]))).size,18);
 const duplicate=structuredClone(sidecar);duplicate.models.push(duplicate.models[0]);assert.throws(()=>validateArchitectureMetadata(duplicate,rows),/Invalid/);
 const wrong=structuredClone(sidecar);wrong.models[0].artifactSha256='e'.repeat(64);assert.throws(()=>validateArchitectureMetadata(wrong,rows),/exact public/);
 const bad=structuredClone(sidecar);bad.models[0].evidence[0].sourceUrl='https://private.invalid/source';assert.throws(()=>validateArchitectureMetadata(bad,rows),/Invalid/);
 const guessed=structuredClone(sidecar);guessed.models[0].mtpCapability='supported';assert.throws(()=>validateArchitectureMetadata(guessed,rows),/Invalid/);
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-traits-'));try{
  const file=path.join(home,'architecture.json');assert.deepEqual(await loadArchitectureMetadata(file,rows),{schemaVersion:1,models:[]});await fs.writeFile(file,JSON.stringify(sidecar));await assert.rejects(loadArchitectureMetadata(file,rows),/canonical/);
 }finally{await fs.rm(home,{recursive:true,force:true});}
});

test('per-contribution metadata is admitted only by exact public ID/artifact, auto conflicts omitted and reviewed evidence immutable',async()=>{
 const {loadArchivedArchitectureMetadata}=await import('../architecture-metadata.mjs'),{buildSite}=await import('../build.mjs');
 const rows=await loadContributions(),evidence=await loadArchitectureMetadata(new URL('../architecture.json',import.meta.url),rows);
 const model=evidence.models.find(m=>rows.filter(c=>JSON.stringify(c.model.repository)===JSON.stringify(m.repository)&&c.model.revision===m.revision&&c.model.artifactSha256===m.artifactSha256).length>=2);
 assert.ok(model);
 const matched=rows.filter(c=>c.model.repository===model.repository&&c.model.revision===model.revision&&c.model.artifactSha256===model.artifactSha256).slice(0,2);
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-auto-traits-')),directory=path.join(home,'contributions'),folder=path.join(directory,'.architecture'),out=path.join(home,'site');
 const empty={schemaVersion:1,models:[]},registry=[{directory,observations:matched,idField:'contributionId'}];
 const write=async(c,m)=>fs.writeFile(path.join(folder,c.contributionId+'.architecture.json'),JSON.stringify({schemaVersion:1,contributionId:c.contributionId,model:m},null,2)+'\n');
 try{
  await fs.mkdir(folder,{recursive:true});for(const c of matched)await fs.writeFile(path.join(directory,c.contributionId+'.json'),JSON.stringify(c,null,2)+'\n');
  await write(matched[0],model);assert.deepEqual(await loadArchivedArchitectureMetadata(empty,registry),{schemaVersion:1,models:[model]});
  await write(matched[1],model);assert.deepEqual(await loadArchivedArchitectureMetadata(empty,registry),{schemaVersion:1,models:[model]});
  await buildSite({contributionDirectory:directory,outDirectory:out});const result=JSON.parse(await fs.readFile(path.join(out,'results.json'),'utf8'));assert.deepEqual(result.architecture,{schemaVersion:1,models:[model]});assert.deepEqual(result.contributions,await loadContributions(directory));
  const different=structuredClone(model);different.architectureKind='unknown';await write(matched[1],different);
  assert.deepEqual(await loadArchivedArchitectureMetadata(empty,registry),empty);assert.deepEqual(await loadArchivedArchitectureMetadata({schemaVersion:1,models:[model]},registry),{schemaVersion:1,models:[model]});
  const wrong=structuredClone(model);wrong.artifactSha256='e'.repeat(64);await write(matched[1],wrong);await assert.rejects(loadArchivedArchitectureMetadata(empty,registry),/exact contribution/);
  await write(matched[1],model);const bad=path.join(folder,'f'.repeat(64)+'.architecture.json');await fs.writeFile(bad,'{}\n');await assert.rejects(loadArchivedArchitectureMetadata(empty,registry),/orphan/);await fs.rm(bad);
  await fs.writeFile(path.join(folder,matched[1].contributionId+'.architecture.json'),'{}');await assert.rejects(loadArchivedArchitectureMetadata(empty,registry),/canonical/);
 }finally{await fs.rm(home,{recursive:true,force:true});}
});
