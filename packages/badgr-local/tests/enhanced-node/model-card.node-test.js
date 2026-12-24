import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {createDashboard} from '../../src/enhanced/dashboard.js';
import {modelCardUrls,catalogModelIdentity,archivedModelCards} from '../../src/enhanced/dashboard/model-card.js';
const sha='a'.repeat(64),revision='b'.repeat(40),artifact='sha256:'+sha,repository='fictional/model';
const identity={repository,revision};
function variant(){return {source:'huggingface',repo:repository,revision,id:'fixture',files:[{path:'model.gguf',sha256:sha}],urls:['https://huggingface.co/'+repository+'/resolve/'+revision+'/model.gguf']};}
function records(v=variant()){
 const catalog=envelope('catalog',{variants:[v]});
 const run=envelope('performance',{kind:'run',artifactId:artifact,model:'Fictional model',summary:{generationTokensPerSecond:{median:1}}});
 const life=envelope('plan',{kind:'scheduled-result',completed:true,artifactId:artifact,memorySafety:{breach:null,cleanup:{confirmed:true}},reportIds:[run.id]});
 const cycle=envelope('plan',{kind:'automation-cycle',catalogId:catalog.id,results:[{id:v.id,sha256:sha,status:'completed',archiveIds:[life.id,run.id]}]});
 return {catalog,run,life,cycle};
}
test('exact public discovery URLs only, no guessing from private, gated, mutable or local identities',()=>{
 assert.deepEqual(modelCardUrls(identity),{card:'https://huggingface.co/fictional/model',pinned:'https://huggingface.co/fictional/model/tree/'+revision});
 for(const repository of ['../../x','https://example.com','a/../b','a/b.','a/evil?url','a/b--c'])assert.equal(modelCardUrls({repository,revision}),null);
 assert.equal(modelCardUrls({repository,revision:'main'}),null);
 assert.deepEqual(catalogModelIdentity(variant()),identity);
 for(const changes of [{source:'local'},{gated:true},{private:true},{urls:[]},{urls:['https://evil.example/model']},{files:[{path:'../model.gguf',sha256:sha}]}])assert.equal(catalogModelIdentity({...variant(),...changes}),null);
});
test('archive join requires exact completed guarded lifecycle and exact candidate checksum; conflicting aliases omitted',()=>{
 const a=records(),all=[...Object.values(a)],store={get:id=>all.find(x=>x.id===id)};
 assert.deepEqual(archivedModelCards(store,[a.cycle]),{[artifact]:identity});
 assert.deepEqual(archivedModelCards(store,[a.cycle],{wanted:['missing']}),{});
 a.life.payload.memorySafety.cleanup.confirmed=false;assert.deepEqual(archivedModelCards(store,[a.cycle]),{});a.life.payload.memorySafety.cleanup.confirmed=true;
 a.catalog.payload.variants[0].files[0].sha256='c'.repeat(64);assert.deepEqual(archivedModelCards(store,[a.cycle]),{});a.catalog.payload.variants[0].files[0].sha256=sha;
 const other=variant();other.repo='fictional/other';other.urls=['https://huggingface.co/fictional/other/resolve/'+revision+'/model.gguf'];const b=records(other);all.push(...Object.values(b));
 assert.deepEqual(archivedModelCards(store,[a.cycle,b.cycle]),{});
});
test('actual dashboard HTTP projects model links from archive and leaves unknown models unlinked',async()=>{
 const home=mkdtempSync(join(tmpdir(),'badgr-model-card-'));let store,dashboard;
 try{store=await openStore(home);const a=records();store.ingest([...Object.values(a),envelope('performance',{kind:'run',artifactId:'sha256:'+'c'.repeat(64),model:'Unknown local'})]);store.close();store=null;
  dashboard=await createDashboard({dir:home,port:0});
  const data=await fetch(dashboard.url+'/api/records').then(r=>r.json());assert.deepEqual(data.modelCards,{[artifact]:identity});
  const matrix=await fetch(dashboard.url+'/api/matrix').then(r=>r.json());assert.deepEqual(matrix.modelCards,{[artifact]:identity});
  assert.equal((await fetch(dashboard.url+'/model-card.js')).status,200);
 }finally{store?.close();await dashboard?.close();rmSync(home,{recursive:true,force:true});}
});
