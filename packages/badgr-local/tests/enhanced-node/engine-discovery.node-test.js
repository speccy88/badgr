import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {collectEngineDiscovery,engineDiscoveryDue,normalizeEngineDiscoveryOptions,readEngineDiscoveryCache,writeEngineDiscoveryCache,windowsShortDirectoryPrefixes,windowsTemporaryDirectoryPrefixes} from '../../src/enhanced/engine-discovery.js';
import {ENGINE_CATALOG_SEED} from '../../src/enhanced/engine-catalog-seed.js';
const now=Date.parse('2026-12-25T03:00:00Z'),stamp='2026-12-24T01:00:00Z',sha='a'.repeat(40);
const item=(name='independent/new-engine',extra={})=>({full_name:name,default_branch:'main',license:{spdx_id:'MIT'},pushed_at:stamp,topics:['llm-inference','speculative-decoding'],archived:false,fork:false,...extra});
const res=(obj,status=200,headers={})=>new Response(typeof obj==='string'?obj:JSON.stringify(obj),{status,headers});
const opts={enabled:true,githubTopics:['llm-inference'],releaseChecks:0,pinChecks:0};
const run=(options={},more={})=>collectEngineDiscovery({now,options:{...opts,...options},...more});
const seed={schemaVersion:1,engines:ENGINE_CATALOG_SEED.engines.filter(x=>['llama.cpp','ctranslate2','mlx-lm'].includes(x.id))};

test('disabled by default and cadence avoids all requests until due',async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;return res({items:[]});};
  const disabled=await collectEngineDiscovery({now,fetchImpl});assert.equal(disabled.status,'disabled');assert.equal(calls,0);
  const first=await run({}, {fetchImpl});assert.equal(first.status,'completed');assert.equal(calls,1);
  assert.equal(engineDiscoveryDue(first,now+1000),false);
  const skipped=await run({}, {prior:first,now:now+1000,fetchImpl});assert.equal(skipped.status,'not-due');assert.equal(calls,1);
  assert.equal(engineDiscoveryDue(first,now+86400000),true);
});
test('bounded official GitHub discovery dedupes known repo, ignores raw commands/stars, pins only canonical identity',async()=>{
  const calls=[];const fetchImpl=async(url,opt)=>{
    calls.push(url);assert.equal(opt.method,'GET');assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');
    assert(!Object.keys(opt.headers).some(k=>/authorization|cookie/i.test(k)));
    if(url.includes('/search/repositories'))return res({items:[item(),item('INDEPENDENT/NEW-ENGINE'),item('ggml-org/llama.cpp'),item('evil@example.com/private'),item('archived/old',{archived:true}),item('private/secret',{private:true}),item('internal/secret',{visibility:'internal'}),item('popular/wrapper',{stargazers_count:900000,description:'RUN shell; token=SECRET',topics:[],license:null})]});
    assert.equal(url,'https://api.github.com/repos/independent/new-engine/commits/main');
    return res({sha,commit:{committer:{date:stamp}},files:[{patch:'secret private command'}]});
  };
  const out=await run({pinChecks:1},{fetchImpl});assert.equal(calls.length,2);
  assert.equal(out.candidates.length,2);const a=out.candidates[0];
  assert.equal(a.repository,'independent/new-engine');assert.equal(a.revision,sha);assert.equal(a.status,'discovered');assert.equal(a.launchAuthorized,false);
  assert(a.priority.score>out.candidates[1].priority.score);
  assert(!JSON.stringify(out).includes('SECRET'));assert(!JSON.stringify(out).includes('secret private command'));assert(!JSON.stringify(out).includes('stargazers'));
});
test('stable release metadata differs from seed, exact tagged commit separate, 404 rotates rather than starves',async()=>{
  const calls=[];const fetchImpl=async(url)=>{
    calls.push(url);
    if(url.endsWith('/releases/latest')){
      if(url.includes('/OpenNMT/'))return res('missing',404);
      return res({tag_name:'v99.1',draft:false,prerelease:false,published_at:stamp,target_commitish:'main'});
    }
    if(url.includes('/commits/'))return res({sha,commit:{committer:{date:stamp}}});
    throw Error('unexpected');
  };
  const first=await run({githubTopics:[],releaseChecks:1,pinChecks:1},{seed,fetchImpl});
  assert.equal(first.status,'completed');assert.equal(calls[0],'https://api.github.com/repos/OpenNMT/CTranslate2/releases/latest');
  assert.equal(first.sources[0].items.length,0);assert.equal(first.candidates.length,0);
  const second=await run({githubTopics:[],releaseChecks:1,pinChecks:1,force:true},{seed,prior:first,now:now+60000,fetchImpl});
  assert(calls.some(x=>x.includes('/ggml-org/llama.cpp/releases/latest')));
  assert(calls.some(x=>x.endsWith('/commits/tags%2Fv99.1')));
  const r=second.candidates.find(x=>x.kind==='github-release');assert.equal(r.tag,'v99.1');assert.equal(r.revision,sha);assert.equal(r.status,'discovered');
  assert.notEqual(seed.engines.find(x=>x.id==='llama.cpp').upstream.latestRelease.tag,'v99.1');
});
test('ETag 304 revalidates cache; transient failure preserves old data and timestamp',async()=>{
  const first=await run({}, {fetchImpl:async()=>res({items:[item()]},200,{etag:'"valid-etag"'})});
  let header;
  const second=await run({force:true},{prior:first,now:now+1000,fetchImpl:async(url,o)=>{header=o.headers['If-None-Match'];return new Response(null,{status:304});}});
  assert.equal(header,'"valid-etag"');assert.equal(second.stats.revalidated,1);
  assert.equal(second.sources[0].fetchedAt,first.sources[0].fetchedAt);
  const failed=await run({force:true},{prior:second,now:now+2000,fetchImpl:async()=>{throw Error('network secret');}});
  assert.equal(failed.status,'offline');assert.equal(failed.candidates[0].observedAt,first.candidates[0].observedAt);
  assert.equal(failed.lastSuccessfulAt,second.lastSuccessfulAt);assert(!JSON.stringify(failed).includes('network secret'));
});
test('rate limit and request bound fail closed without retry storm; use cached last successful data',async()=>{
  const calls=[];const out=await run({githubTopics:['one','two','three'],releaseChecks:3,maxRequests:4},{seed,fetchImpl:async(url)=>{calls.push(url);return res({},429,{'retry-after':'1800'});}});
  assert.equal(calls.length,1);assert.equal(out.status,'offline');assert.equal(out.stats.rateLimited,1);assert(out.stats.budgetSkipped>=4);
  assert(Date.parse(out.nextDueAt)>=now+1800000);
  const limited=await run({githubTopics:['one','two','three'],maxRequests:1},{fetchImpl:async()=>res({items:[]})});
  assert.equal(limited.stats.requests,1);assert.equal(limited.status,'partial');
});
test('trusted optional HF, arxiv, official feeds and community leads cannot authorize execution',async()=>{
  const calls=[];const fetchImpl=async(url)=>{
    calls.push(url);
    if(url.startsWith('https://huggingface.co/api/models'))return res([{id:'publisher/model',sha,library_name:'transformers',tags:['llm-inference'],lastModified:stamp},{id:'private/secret',sha,private:true}]);
    if(url.startsWith('https://huggingface.co/api/spaces'))return res([{id:'publisher/demo'}]);
    if(url.startsWith('https://export.arxiv.org/'))return res('<feed><entry><title>Kernel paper</title><id>http://arxiv.org/abs/2612.12345</id><published>'+stamp+'</published></entry></feed>');
    if(url==='https://pytorch.org/feed.json')return res({items:[{title:'Official update',url:'https://pytorch.org/blog/engine-release',date_published:stamp},{title:'private',url:'https://127.0.0.1/internal'}]});
    throw Error('unexpected URL');
  };
  const out=await run({githubTopics:[],hfTerms:['llm inference'],arxivTerms:['inference engine'],officialFeeds:[{url:'https://pytorch.org/feed.json',format:'json'}],communityLeads:[{title:'Unverified',url:'https://www.reddit.com/r/LocalLLaMA/comments/example'}]},{fetchImpl});
  assert.equal(calls.length,4);assert.equal(out.candidates.length,5);assert(out.candidates.some(x=>x.kind==='arxiv-paper'));
  assert(out.candidates.some(x=>x.kind==='official-article'));assert(out.candidates.some(x=>x.kind==='hf-space'));
  const community=out.candidates.find(x=>x.kind==='community-lead');assert.equal(community.priority.confidence,'unverified');
  assert(out.candidates.every(x=>x.status==='discovered'&&!x.launchAuthorized));assert(!JSON.stringify(out).includes('127.0.0.1'));
  for(const url of ['http://pytorch.org/feed','https://pytorch.org:444/feed','https://user@pytorch.org/feed','https://evil.example/feed','https://pytorch.org/feed?token=secret'])
    assert.throws(()=>normalizeEngineDiscoveryOptions({officialFeeds:[{url,format:'json'}]}));
});
test('response size, redirect, unsafe XML and timeout are categorical failures, never new evidence',async()=>{
  const oversized=await run({}, {fetchImpl:async()=>res('x',200,{'content-length':String(2<<20)})});assert.equal(oversized.status,'offline');
  const redirect=await run({}, {fetchImpl:async()=>({ok:true,status:200,redirected:true,url:'https://evil.example',headers:new Headers(),text:async()=>JSON.stringify({items:[item()]})})});
  assert.equal(redirect.candidates.length,0);
  const xml=await run({githubTopics:[],arxivTerms:['inference']},{fetchImpl:async()=>res('<!DOCTYPE entry [<!ENTITY xx SYSTEM "file:///private">]><entry/>')});assert.equal(xml.status,'offline');
  const timeout=await run({requestTimeoutMs:100},{fetchImpl:()=>new Promise(()=>{})});assert.equal(timeout.status,'offline');assert.equal(timeout.stats.failures,1);
});
test('private bounded atomic cache, no symlinks, offline priority and timestamps survive roundtrip',async(t)=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-discovery-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  // macOS /var may resolve through symlink; selected canonical app directory.
  const home=await fs.realpath(dir),file=path.join(home,'engine-discovery-v1.json');
  assert.equal(await readEngineDiscoveryCache(home),null);
  const state=await run({}, {fetchImpl:async()=>res({items:[item()]})});
  await writeEngineDiscoveryCache(home,state);
  const loaded=await readEngineDiscoveryCache(home);assert.equal(loaded.candidates[0].priority.score,state.candidates[0].priority.score);
  assert.equal(loaded.candidates[0].observedAt,state.candidates[0].observedAt);assert.equal(loaded.sources[0].fetchedAt,state.sources[0].fetchedAt);
  const offline=await run({force:true},{prior:loaded,now:now+1000,fetchImpl:async()=>{throw Error('offline');}});assert.equal(offline.candidates.length,1);
  await fs.unlink(file);const sentinel=path.join(home,'sentinel');await fs.writeFile(sentinel,'preserve',{mode:0o600});
  try{await fs.symlink(sentinel,file);}catch(e){if(process.platform==='win32'&&['EPERM','EACCES'].includes(e.code))return;throw e;}
  await assert.rejects(readEngineDiscoveryCache(home));await assert.rejects(writeEngineDiscoveryCache(home,state));assert.equal(await fs.readFile(sentinel,'utf8'),'preserve');
});

test('new release preserves earlier exact version history; a transient 404 retains prior metadata',async()=>{
  const one={schemaVersion:1,engines:[ENGINE_CATALOG_SEED.engines.find(e=>e.id==='llama.cpp')]};let version='v99.1',revision=sha,missing=false;
  const fetchImpl=async url=>url.endsWith('/releases/latest')?missing?res({},404):res({tag_name:version,draft:false,prerelease:false,published_at:stamp}):res({sha:revision,commit:{committer:{date:stamp}}});
  const a=await run({githubTopics:[],releaseChecks:1,pinChecks:1},{seed:one,fetchImpl});
  assert.equal(a.versionHistory.length,1);assert.equal(a.versionHistory[0].tag,'v99.1');
  version='v99.2';revision='b'.repeat(40);
  const b=await run({githubTopics:[],releaseChecks:1,pinChecks:1,force:true},{seed:one,prior:a,now:now+60000,fetchImpl});
  assert.equal(b.versionHistory.length,2);assert(b.versionHistory.some(v=>v.tag==='v99.1'&&v.revision===sha));
  assert(b.versionHistory.some(v=>v.tag==='v99.2'&&v.revision===revision));
  assert(b.versionHistory.every(v=>v.status==='discovered'&&!v.launchAuthorized));
  missing=true;
  const c=await run({githubTopics:[],releaseChecks:1,pinChecks:1,force:true},{seed:one,prior:b,now:now+120000,fetchImpl});
  assert.equal(c.status,'offline');assert.equal(c.candidates[0].tag,'v99.2');assert.equal(c.versionHistory.length,2);
});
test('force bypasses cadence, not persisted origin backoff',async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;return res({},429,{'retry-after':'3600'});};
  const first=await run({}, {fetchImpl});assert.equal(calls,1);
  assert.equal(first.backoff.length,1);
  const second=await run({force:true},{prior:first,now:now+1000,fetchImpl});
  assert.equal(second.stats.requests,0);assert.equal(calls,1);
  assert.equal(second.backoff[0].until,first.backoff[0].until);
});

test('incomplete GitHub search does not replace a successful source and malformed cache is not overwritten',async(t)=>{
  const previous=await run({}, {fetchImpl:async()=>res({items:[item()]})});
  const incomplete=await run({force:true},{prior:previous,now:now+1000,fetchImpl:async()=>res({incomplete_results:true,items:[]})});
  assert.equal(incomplete.status,'offline');assert.equal(incomplete.candidates.length,1);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-corrupt-discovery-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const home=await fs.realpath(dir),file=path.join(home,'engine-discovery-v1.json'),bad=JSON.stringify({...previous,sources:[{url:'https://example.com/private?token=secret'}]});
  await fs.writeFile(file,bad,{mode:0o600});
  await assert.rejects(readEngineDiscoveryCache(home));await assert.rejects(writeEngineDiscoveryCache(home,previous));assert.equal(await fs.readFile(file,'utf8'),bad);
});

// Exercise the actual OS temp path spelling, not only its resolved form.
test('native private temp spelling round-trips; arbitrary home and parent aliases remain blocked',async(t)=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-discovery-native-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const home=path.join(root,'actual');await fs.mkdir(home,{mode:0o700});
  const state=await run({}, {fetchImpl:async()=>res({items:[item()]})});
  assert.equal(await readEngineDiscoveryCache(home),null);await writeEngineDiscoveryCache(home,state);
  assert.equal((await readEngineDiscoveryCache(home)).candidates[0].id,state.candidates[0].id);
  const alias=path.join(root,'alias');
  // Junctions are a real Windows reparse-point directory alias and do not
  // require symlink privilege. Never accept them as selected/app ancestors.
  await fs.symlink(await fs.realpath(home),alias,process.platform==='win32'?'junction':'dir');
  const child=path.join(home,'child');await fs.mkdir(child,{mode:0o700});
  for(const unsafe of [alias,path.join(alias,'child')]){
    await assert.rejects(readEngineDiscoveryCache(unsafe),/Unsafe discovery cache home/);
    await assert.rejects(writeEngineDiscoveryCache(unsafe,state),/Unsafe discovery cache home/);
  }
  assert.equal(await fs.readFile(path.join(home,'engine-discovery-v1.json'),'utf8').then(x=>JSON.parse(x).schemaVersion),1);
});

test('Windows DOS short directory shape permits only exact local components before native proof',()=>{
 const p=windowsShortDirectoryPrefixes('C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\test','c:\\Users\\runneradmin\\AppData\\Local\\Temp\\test');
 assert.equal(p.length,6);assert.deepEqual(p[1],['C:\\Users\\RUNNER~1','c:\\Users\\runneradmin']);
 for(const [a,b] of [ ['C:\\Users\\alias\\Temp','C:\\Users\\runneradmin\\Temp'], ['C:\\Users\\RUNNER~1\\alias','C:\\Users\\runneradmin\\different'], ['D:\\Users\\RUNNER~1','C:\\Users\\runneradmin'], ['C:\\Users\\TOOLONG~1','C:\\Users\\runneradmin'], ['C:\\Users\\RUNNER~1','C:\\other\\runneradmin'], ['\\\\server\\share\\RUNNER~1','\\\\server\\share\\runneradmin'] ]) assert.equal(windowsShortDirectoryPrefixes(a,b),null);
});

test('Windows short alias must descend from exactly resolved OS temporary root, never an arbitrary alias',()=>{
 const root='C:\\Users\\RUNNER~1\\AppData\\Local\\Temp',actual='C:\\Users\\runneradmin\\AppData\\Local\\Temp';
 assert.ok(windowsTemporaryDirectoryPrefixes(root+'\\badgr\\private',actual+'\\badgr\\private',root,actual));
 assert.equal(windowsTemporaryDirectoryPrefixes(root+'X\\badgr',actual+'X\\badgr',root,actual),null);
 assert.equal(windowsTemporaryDirectoryPrefixes(root+'\\badgr\\LINK~1',actual+'\\badgr\\different',root,actual),null);
 assert.equal(windowsTemporaryDirectoryPrefixes('C:\\other\\RUNNER~1\\test','C:\\other\\runneradmin\\test',root,actual),null);
});
