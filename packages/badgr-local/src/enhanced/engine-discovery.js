// Bounded, read-only public metadata discovery. Nothing here grants launch,
// install, benchmark, deletion, model download, or external API authority.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {constants as FS} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {ENGINE_CATALOG_SEED} from './engine-catalog-seed.js';
import {canonicalPathEqual,exactStat,sameFullMetadata,normalWindowsPath} from './file-identity.js';

const GITHUB = 'https://api.github.com';
const HF = 'https://huggingface.co';
const ARXIV = 'https://export.arxiv.org';
const MAX_BODY = 1 << 20, MAX_CACHE = 3 << 20, MAX_SOURCES = 120, MAX_CANDIDATES = 128;
const CACHE_FILE = 'engine-discovery-v1.json';
const repoPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const topicPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const labelPattern = /^[A-Za-z0-9][A-Za-z0-9._+/!-]{0,99}$/;
const publicIdPattern = /^[A-Za-z0-9._:/@+!-]{1,300}$/;
const licensePattern = /^[A-Za-z0-9][A-Za-z0-9.+-]{0,79}$/;
const shaPattern = /^[a-f0-9]{40}$/;
const isObject = v => v!==null && typeof v==='object' && !Array.isArray(v);
const iso = ms => new Date(ms).toISOString();
const time = v => {
  if(typeof v!=='string'||v.length>70||!Number.isFinite(Date.parse(v)))return null;
  return iso(Date.parse(v));
};
const text = (v,n=180) => typeof v==='string' ? v.replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n) : '';
const list = (arr,limit,filter) => Array.isArray(arr) ? [...new Set(arr.filter(filter))].slice(0,limit) : [];
const boundedInt = (v,def,min,max) => {
  if(v===undefined)return def;
  if(!Number.isInteger(v)||v<min||v>max)throw new Error('Invalid discovery bound');
  return v;
};

// This explicit origin list is part of code, not discovered metadata. A caller
// may select an official feed on one of these public documentation sites; a
// source cannot extend the list or redirect a fetch to another destination.
const OFFICIAL_ORIGINS = new Set([
  'https://github.com','https://huggingface.co','https://pytorch.org',
  'https://onnxruntime.ai','https://ml-explore.github.io','https://llm.mlc.ai',
  'https://docs.vllm.ai','https://docs.sglang.io','https://docs.mistralrs.dev',
  'https://developer.nvidia.com','https://docs.nvidia.com','https://ai.google.dev',
  'https://blog.lmcache.ai','https://flashinfer.ai','https://opennmt.net',
]);
const LEAD_ORIGINS = new Set([...OFFICIAL_ORIGINS,'https://arxiv.org','https://export.arxiv.org','https://www.reddit.com','https://news.ycombinator.com','https://api.github.com']);
const safePublicUrl = (v,allowed=LEAD_ORIGINS,{query=false}={}) => {
  try {
    if(typeof v!=='string'||v.length>500)return null;
    const u = new URL(v);
    if(u.protocol!=='https:'||u.username||u.password||u.port||!allowed.has(u.origin)||!u.pathname.startsWith('/')||u.hash||(!query&&u.search))return null;
    if(/(?:^|\/)(?:\.\.?|%2e(?:%2e)?)(?:\/|$)/i.test(u.pathname))return null;
    return u.href;
  } catch{return null;}
};
const ghRepo = v => typeof v==='string'&&repoPattern.test(v)?v:null;
const keyOfRepo = v => v.toLowerCase();
const ghUrl = (repo,suffix='') => 'https://github.com/'+repo+suffix;
const trustedTerm = v => typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,69}$/.test(v);

export function normalizeEngineDiscoveryOptions(input={}) {
  if(!isObject(input))throw Error('Invalid discovery options');
  const topics=input.githubTopics??['llm-inference','inference-engine','llm-serving'];
  const hfTerms=input.hfTerms??[],arxivTerms=input.arxivTerms??[],feeds=input.officialFeeds??[],community=input.communityLeads??[];
  const validateList=(a,limit,pred)=>{if(!Array.isArray(a)||a.length>limit||a.some(x=>!pred(x)))throw Error('Invalid discovery source list');return [...new Set(a)];};
  const officialFeeds=validateList(feeds,2,f=>isObject(f)&&safePublicUrl(f.url,OFFICIAL_ORIGINS)&&['json','rss','atom'].includes(f.format)).map(f=>({url:safePublicUrl(f.url,OFFICIAL_ORIGINS),format:f.format}));
  const communityLeads=validateList(community,16,x=>isObject(x)&&safePublicUrl(x.url)&&typeof x.title==='string'&&x.title.length<=180).map(x=>({url:safePublicUrl(x.url),title:text(x.title)}));
  return {
    enabled:input.enabled===true, force:input.force===true,
    intervalMinutes:boundedInt(input.intervalMinutes,1440,15,10080),
    maxRequests:boundedInt(input.maxRequests,16,1,24), maxDurationMs:boundedInt(input.maxDurationMs,120000,1000,180000),
    requestTimeoutMs:boundedInt(input.requestTimeoutMs,12000,100,15000),
    releaseChecks:boundedInt(input.releaseChecks,6,0,8), pinChecks:boundedInt(input.pinChecks,3,0,4),
    githubTopics:validateList(topics,4,x=>typeof x==='string'&&topicPattern.test(x)),
    hfTerms:validateList(hfTerms,2,trustedTerm),arxivTerms:validateList(arxivTerms,1,trustedTerm),
    officialFeeds,communityLeads,
  };
}
const identity = e => e.id.toLowerCase();

function normalizeItem(v) {
  if(!isObject(v)||typeof v.id!=='string'||!publicIdPattern.test(v.id)||
    !['github-repository','github-release','github-commit','hf-model','hf-space','arxiv-paper','official-article','community-lead'].includes(v.kind)||
    !safePublicUrl(v.sourceUrl))return null;
  const item = {
    id:v.id,kind:v.kind,sourceUrl:safePublicUrl(v.sourceUrl),
    repository:ghRepo(v.repository),title:text(v.title),tag:typeof v.tag==='string'&&labelPattern.test(v.tag)?v.tag:null,
    revision:typeof v.revision==='string'&&shaPattern.test(v.revision)?v.revision:null,
    engineId:typeof v.engineId==='string'&&/^[a-z0-9][a-z0-9._-]{0,80}$/.test(v.engineId)?v.engineId:null,
    branch:typeof v.branch==='string'&&labelPattern.test(v.branch)?v.branch:null,
    license:typeof v.license==='string'&&licensePattern.test(v.license)?v.license:null,
    archived:typeof v.archived==='boolean'?v.archived:null,fork:typeof v.fork==='boolean'?v.fork:null,
    activityAt:time(v.activityAt),publishedAt:time(v.publishedAt),topics:list(v.topics,16,x=>typeof x==='string'&&topicPattern.test(x)),
    provenance:typeof v.provenance==='string'&&['github-search','github-release','github-commit','huggingface-api','arxiv-api','official-feed','community-unverified'].includes(v.provenance)?v.provenance:null,
  };
  const repo=item.repository,repoKey=repo?keyOfRepo(repo):null;
  if(item.kind==='github-repository'&&(!repo||item.id!=='github:'+repoKey||item.sourceUrl!==ghUrl(repo)||item.provenance!=='github-search'))return null;
  if(item.kind==='github-release'&&(!repo||!item.tag||item.id!=='github-release:'+repoKey+'@'+item.tag||item.sourceUrl!==ghUrl(repo,'/releases/tag/'+encodeURIComponent(item.tag))||item.provenance!=='github-release'))return null;
  if(item.kind==='github-commit'&&(!repo||!item.revision||item.id!=='github-commit:'+repoKey+'@'+item.revision||item.sourceUrl!==ghUrl(repo,'/commit/'+item.revision)||item.provenance!=='github-commit'))return null;
  if(item.kind==='hf-model'||item.kind==='hf-space'){
    const prefix=item.kind==='hf-space'?HF+'/spaces/':HF+'/',name=item.sourceUrl.startsWith(prefix)?item.sourceUrl.slice(prefix.length):null;
    if(!ghRepo(name)||item.id!==item.kind+':'+name.toLowerCase()||item.provenance!=='huggingface-api'||repo)return null;
  }
  const expected={'arxiv-paper':'arxiv-api','official-article':'official-feed','community-lead':'community-unverified'}[item.kind];
  if(expected&&(item.provenance!==expected||repo||item.revision||item.tag||new URL(item.sourceUrl).origin!=='https://arxiv.org'&&item.kind==='arxiv-paper'||item.kind==='official-article'&&!safePublicUrl(item.sourceUrl,OFFICIAL_ORIGINS)))return null;
  return item;
}
const SOURCE_ORIGINS=new Set([...OFFICIAL_ORIGINS,GITHUB,HF,ARXIV]);
const cacheKeySafe = s => typeof s==='string'&&s.length<=500&&/^[a-z][a-z0-9-]+:[A-Za-z0-9 ._:/@+!?%&=\-]+$/.test(s);
function safeSourceUrl(v) {
  try{const u=new URL(v);if(!safePublicUrl(v,SOURCE_ORIGINS,{query:true}))return null;
    const knownQuery=['q','sort','order','per_page','search','limit','direction','search_query','start','max_results','sortBy','sortOrder'];
    if([...u.searchParams.keys()].some(k=>!knownQuery.includes(k)))return null;
    return u.href;
  }catch{return null;}
}
function normalizeSource(v) {
  if(!isObject(v)||!cacheKeySafe(v.key)||!safeSourceUrl(v.url)||!time(v.fetchedAt)||!Array.isArray(v.items)||v.items.length>30)return null;
  // URL is used only as cache identity, never directly fetched from cache.
  const items=v.items.map(normalizeItem);if(items.some(x=>!x))return null;
  const expected=v.key.startsWith('github-topic:')?'github-repository':v.key.startsWith('github-release:')?'github-release':v.key.startsWith('github-pin:')?'github-commit':v.key.startsWith('hf-model:')?'hf-model':v.key.startsWith('hf-space:')?'hf-space':v.key.startsWith('arxiv:')?'arxiv-paper':v.key.startsWith('feed:')?'official-article':null;
  if(!expected||items.some(x=>x.kind!==expected))return null;
  const etag=typeof v.etag==='string'&&/^(?:W\/)?"[\x21\x23-\x7e]{1,150}"$/.test(v.etag)?v.etag:null;
  return {key:v.key,url:safeSourceUrl(v.url),etag,fetchedAt:time(v.fetchedAt),checkedAt:time(v.checkedAt)??time(v.fetchedAt),items};
}
const cleanCache = prior => Array.isArray(prior?.sources)?prior.sources.map(normalizeSource).filter(Boolean).slice(0,MAX_SOURCES):[];
export function engineDiscoveryDue(state,now=Date.now()) {
  return !time(state?.nextDueAt)||Date.parse(state.nextDueAt)<=now;
}
const githubRepository = v => {
  const repo=ghRepo(v?.full_name);if(!repo||v.private===true||v.visibility&&v.visibility!=='public')return null;
  return normalizeItem({id:'github:'+keyOfRepo(repo),kind:'github-repository',sourceUrl:ghUrl(repo),repository:repo,title:repo,branch:v.default_branch,
    license:v.license?.spdx_id,archived:v.archived,fork:v.fork,activityAt:v.pushed_at,topics:v.topics,provenance:'github-search'});
};
const githubRelease=(v,engine) => {
  if(!isObject(v)||v.draft!==false||v.prerelease!==false||typeof v.tag_name!=='string'||!labelPattern.test(v.tag_name))return null;
  const repo=engine.repository,tag=v.tag_name;
  return normalizeItem({id:'github-release:'+keyOfRepo(repo)+'@'+tag,kind:'github-release',sourceUrl:ghUrl(repo,'/releases/tag/'+encodeURIComponent(tag)),repository:repo,title:repo+' '+tag,tag,engineId:engine.id,license:engine.upstream?.license,archived:engine.upstream?.archived,publishedAt:v.published_at,provenance:'github-release'});
};
const githubCommit=(v,repo,ref) => {
  if(!isObject(v)||typeof v.sha!=='string'||!shaPattern.test(v.sha))return null;
  return normalizeItem({id:'github-commit:'+keyOfRepo(repo)+'@'+v.sha,kind:'github-commit',sourceUrl:ghUrl(repo,'/commit/'+v.sha),repository:repo,title:repo,revision:v.sha,activityAt:v.commit?.committer?.date,branch:ref,provenance:'github-commit'});
};
function hfItem(v,kind) {
  const id=ghRepo(v?.id??v?.modelId);if(!id||v.private===true)return null;
  return normalizeItem({id:'hf-'+kind+':'+keyOfRepo(id),kind:'hf-'+kind,sourceUrl:HF+'/'+(kind==='space'?'spaces/':'')+id,title:id,
    revision:v.sha,activityAt:v.lastModified,topics:v.tags,provenance:'huggingface-api'});
}
const decodeXml = s => text(String(s??'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]{0,200}>/g,' ').replace(/&(amp|lt|gt|quot|apos);/g,(_,v)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[v])));
const xmlField=(s,tag)=>new RegExp('<'+tag+'(?:\\s[^>]{0,200})?>([\\s\\S]*?)<\\/'+tag+'>','i').exec(s)?.[1];
function feedItems(raw,kind) {
  const rows=[];
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Unsafe feed markup');
  for(const match of raw.matchAll(/<(entry|item)(?:\s[^>]{0,200})?>([\s\S]*?)<\/\1>/gi)){
    const s=match[2],title=decodeXml(xmlField(s,'title')),link=xmlField(s,'link')??/<link\s[^>]{0,300}href=["']([^"']{1,500})["']/i.exec(s)?.[1]??xmlField(s,'id');
    const linkText=decodeXml(link),url=safePublicUrl(kind==='arxiv-paper'?linkText.replace(/^http:\/\/arxiv\.org\//,'https://arxiv.org/'):linkText,kind==='arxiv-paper'?new Set(['https://arxiv.org']):OFFICIAL_ORIGINS);
    if(!url)continue;
    const id=kind+':'+new URL(url).hostname+new URL(url).pathname;
    const item=normalizeItem({id,kind,sourceUrl:url,title,publishedAt:decodeXml(xmlField(s,'published')??xmlField(s,'updated')??xmlField(s,'pubDate')),provenance:kind==='arxiv-paper'?'arxiv-api':'official-feed'});
    if(item)rows.push(item);if(rows.length>=20)break;
  }
  return rows;
}
function jsonFeed(raw) {
  const parsed=JSON.parse(raw);if(!Array.isArray(parsed?.items))throw Error('Unsupported official JSON feed');
  return parsed.items.slice(0,30).flatMap(x=>{
    const url=safePublicUrl(x?.url,OFFICIAL_ORIGINS);if(!url)return [];
    const id='official-article:'+new URL(url).hostname+new URL(url).pathname;
    const item=normalizeItem({id,kind:'official-article',sourceUrl:url,title:x.title,publishedAt:x.date_published??x.publishedAt,provenance:'official-feed'});
    return item?[item]:[];
  });
}
const parseJson = (raw,fn) => fn(JSON.parse(raw));
function abortable(value,signal){
  if(signal.aborted)return Promise.reject(Error('Discovery aborted'));
  return new Promise((resolve,reject)=>{
    const abort=()=>{signal.removeEventListener('abort',abort);reject(Error('Discovery aborted'));};
    signal.addEventListener('abort',abort,{once:true});
    Promise.resolve(value).then(result=>{signal.removeEventListener('abort',abort);resolve(result);},error=>{signal.removeEventListener('abort',abort);reject(error);});
  });
}
async function boundedBody(response) {
  const len=Number(response.headers?.get?.('content-length'));if(Number.isFinite(len)&&len>MAX_BODY)throw Error('Response size exceeds bound');
  if(!response.body?.getReader){const str=await response.text();if(Buffer.byteLength(str)>MAX_BODY)throw Error('Response size exceeds bound');return str;}
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error('Response size exceeds bound');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock?.();}
  return Buffer.concat(chunks,size).toString('utf8');
}
const ageDays=(at,now)=>at?Math.max(0,(now-Date.parse(at))/86400000):Infinity;
function priorityFor(item,seed,hardware,now) {
  const entry=item.engineId?seed.engines.find(e=>e.id===item.engineId):seed.engines.find(e=>e.repository?.toLowerCase()===item.repository?.toLowerCase());
  const detectedBackend=Array.isArray(hardware?.backends)?hardware.backends:[];
  const os=typeof hardware?.platform==='string'?hardware.platform:null;
  // Documented broad platform overlap is NOT proof of ISA/driver/runtime fit.
  const declaredOverlap=entry?.declared.platforms.includes(os)&&entry.declared.backends.some(x=>detectedBackend.includes(x))?3:0;
  const innovation=item.topics.filter(x=>['llm-inference','inference-engine','llm-serving','quantization','speculative-decoding','kv-cache','inference'].includes(x)).length+(entry?.declared.optimizations.length??0);
  const usefulLicense=['MIT','Apache-2.0','BSD-3-Clause','BSD-2-Clause','MPL-2.0','AGPL-3.0'].includes(item.license)?2:0;
  const reproducibility=item.revision?3:item.tag?1:0;
  const age=ageDays(item.activityAt??item.publishedAt,now),activity=age<=30?2:age<=180?1:0;
  const independent=entry?.independence==='native'?1:0;
  const security=0; // No vulnerability/license clearance is inferred from metadata or popularity.
  const score=declaredOverlap+Math.min(3,innovation)+usefulLicense+reproducibility+activity+independent+security;
  return {score,declaredOverlap,compatibility:'unverified',innovation:Math.min(3,innovation),license:usefulLicense,reproducibility,activity,independent,security,securityStatus:'not-reviewed',confidence:item.kind==='community-lead'?'unverified':item.revision?'pinned-metadata':'metadata-only',launchAuthorized:false};
}
const makeCandidate = (item, seed,hardware,now,source) => ({
  ...item,status:'discovered',observedAt:source?.fetchedAt??iso(now),checkedAt:source?.checkedAt??iso(now),pinnedAt:time(item.pinnedAt),
  priority:priorityFor(item,seed,hardware,now),launchAuthorized:false,
});
const scoreNumber=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
function normalizeProjection(v){
  const item=normalizeItem(v);if(!item)return null;
  const p=v.priority??{},priority={score:scoreNumber(p.score,16),declaredOverlap:scoreNumber(p.declaredOverlap,3),compatibility:'unverified',innovation:scoreNumber(p.innovation,3),license:scoreNumber(p.license,2),reproducibility:scoreNumber(p.reproducibility,3),activity:scoreNumber(p.activity,2),independent:scoreNumber(p.independent,1),security:0,securityStatus:'not-reviewed',confidence:item.kind==='community-lead'?'unverified':item.revision?'pinned-metadata':'metadata-only',launchAuthorized:false};
  return {...item,status:'discovered',observedAt:time(v.observedAt),checkedAt:time(v.checkedAt),pinnedAt:time(v.pinnedAt),priority,launchAuthorized:false};
}
function normalizeAttempts(v){
  return Array.isArray(v)?v.filter(x=>isObject(x)&&cacheKeySafe(x.key)&&time(x.at)).map(x=>({key:x.key,at:time(x.at)})).slice(0,MAX_SOURCES):[];
}
function normalizeVersion(v){
  if(!isObject(v)||!ghRepo(v.repository)||!shaPattern.test(v.revision??'')||!time(v.observedAt)||v.tag!==null&&(!v.tag||!labelPattern.test(v.tag)))return null;
  const repo=v.repository,revision=v.revision,tag=v.tag??null;
  return {repository:repo,revision,tag,observedAt:time(v.observedAt),sourceUrl:ghUrl(repo,'/commit/'+revision),status:'discovered',launchAuthorized:false};
}
const versionKey=v=>keyOfRepo(v.repository)+'@'+(v.tag??'HEAD')+'@'+v.revision;
const normalizeBackoff = entries => Array.isArray(entries)?entries.filter(x=>isObject(x)&&SOURCE_ORIGINS.has(x.origin)&&time(x.until)).map(x=>({origin:x.origin,until:time(x.until)})).slice(0,30):[];
const safeState = state => ({
  schemaVersion:1,checkedAt:time(state?.checkedAt),lastSuccessfulAt:time(state?.lastSuccessfulAt),nextDueAt:time(state?.nextDueAt),
  status:['disabled','not-due','completed','partial','offline','aborted'].includes(state?.status)?state.status:'offline',
  sources:cleanCache(state),attempts:normalizeAttempts(state?.attempts),backoff:normalizeBackoff(state?.backoff),versionHistory:Array.isArray(state?.versionHistory)?state.versionHistory.map(normalizeVersion).filter(Boolean).slice(0,MAX_CANDIDATES):[],
  candidates:Array.isArray(state?.candidates)?state.candidates.map(normalizeProjection).filter(Boolean).slice(0,MAX_CANDIDATES):[],
});
/**
 * Explicitly enabled metadata-only collection. Independent of installed
 * runtime inventory; never executes a binary, imports packages or downloads
 * weights. A scheduler may call on due cadence under its existing lock.
 */
export async function collectEngineDiscovery({seed=ENGINE_CATALOG_SEED,prior=null,hardware={},options={},fetchImpl=globalThis.fetch,now=Date.now(),signal}={}) {
  const policy=normalizeEngineDiscoveryOptions(options);
  if(!Number.isFinite(now))throw Error('Invalid discovery clock');
  const old=safeState(prior?.schemaVersion===1?prior:null);
  if(!policy.enabled)return {...old,status:'disabled'};
  if(!policy.force&&!engineDiscoveryDue(old,now))return {...old,status:'not-due'};
  if(typeof fetchImpl!=='function')throw Error('Fetch implementation unavailable');
  const start=Date.now(),cache=new Map(old.sources.map(x=>[x.key,x])),stats={requests:0,successes:0,revalidated:0,failures:0,rateLimited:0,budgetSkipped:0};
  const blocked=new Map(old.backoff.filter(x=>Date.parse(x.until)>now).map(x=>[x.origin,Date.parse(x.until)])),attempted=new Map(old.attempts.map(x=>[x.key,x.at]));
  const request=async ({key,url,parse,accept='application/json',notFoundIsEmpty=false})=>{
    const origin=new URL(url).origin,previous=cache.get(key),priorSource=previous?.url===url?previous:null;
    const allowed=[GITHUB,HF,ARXIV].includes(origin)||OFFICIAL_ORIGINS.has(origin);
    if(!allowed||!safeSourceUrl(url)||!cacheKeySafe(key)||signal?.aborted||Date.now()-start>=policy.maxDurationMs||stats.requests>=policy.maxRequests||blocked.has(origin)){stats.budgetSkipped++;return priorSource?.items??[];}
    const controller=new AbortController(),abort=()=>controller.abort();
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,Math.min(policy.requestTimeoutMs,Math.max(1,policy.maxDurationMs-(Date.now()-start))));
    stats.requests++;attempted.set(key,iso(now));
    try{
      const headers={Accept:accept,'User-Agent':'Badgr-engine-metadata-discovery/1'};
      if(priorSource?.etag)headers['If-None-Match']=priorSource.etag;
      const response=await abortable(fetchImpl(url,{method:'GET',headers,redirect:'error',credentials:'omit',signal:controller.signal}),controller.signal);
      if(controller.signal.aborted)throw Error('Discovery request aborted');
      if(response.redirected||response.url&&response.url!==url)throw Error('Unexpected redirect');
      if(response.status===304&&priorSource){stats.revalidated++;cache.set(key,{...priorSource,checkedAt:iso(now)});return priorSource.items;}
      if(response.status===403||response.status===429){
        const retry=Number(response.headers?.get?.('retry-after')),reset=Number(response.headers?.get?.('x-ratelimit-reset'))*1000;
        const until=Math.max(now+60000,Number.isFinite(retry)?now+Math.min(retry*1000,24*3600000):0,Number.isFinite(reset)?Math.min(reset,now+24*3600000):0);
        blocked.set(origin,until);stats.rateLimited++;
      }
      if(response.status===404&&notFoundIsEmpty&&!priorSource?.items.length){const value=normalizeSource({key,url,etag:null,fetchedAt:iso(now),checkedAt:iso(now),items:[]});cache.set(key,value);stats.successes++;return []; }
      if(!response.ok)throw Error('Public metadata request failed');
      const raw=await abortable(boundedBody(response),controller.signal);
      if(controller.signal.aborted)throw Error('Discovery request aborted');
      const items=parse(raw);if(!Array.isArray(items)||items.length>30)throw Error('Invalid metadata response');
      const source=normalizeSource({key,url,etag:response.headers?.get?.('etag'),fetchedAt:iso(now),checkedAt:iso(now),items});
      if(!source)throw Error('Invalid sanitized metadata');
      cache.set(key,source);stats.successes++;return source.items;
    }catch{stats.failures++;return priorSource?.items??[];}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  };

  // Always bounded and fixed construction. A returned URL is never followed.
  for(const topic of policy.githubTopics){
    const q='topic:'+topic+' archived:false';
    await request({key:'github-topic:'+topic,url:GITHUB+'/search/repositories?'+new URLSearchParams({q,sort:'updated',order:'desc',per_page:'20'}),parse:raw=>parseJson(raw,d=>{
      if(!Array.isArray(d?.items)||d.incomplete_results===true)throw Error('Incomplete or invalid GitHub search response');return d.items.slice(0,20).map(githubRepository).filter(x=>x&&x.archived!==true);
    })});
  }
  // Rotate release checks by oldest successful check, not popularity.
  const known=seed.engines.filter(e=>ghRepo(e.repository)&&e.upstream?.archived!==true),knownRepos=new Map(known.map(e=>[keyOfRepo(e.repository),e]));
  const releaseKey=e=>'github-release:'+keyOfRepo(e.repository);
  const ordered=[...known].sort((a,b)=>(attempted.get(releaseKey(a))??cache.get(releaseKey(a))?.checkedAt??'').localeCompare(attempted.get(releaseKey(b))??cache.get(releaseKey(b))?.checkedAt??'')||a.id.localeCompare(b.id));
  for(const e of ordered.slice(0,policy.releaseChecks))await request({key:releaseKey(e),url:GITHUB+'/repos/'+e.repository+'/releases/latest',notFoundIsEmpty:true,parse:raw=>parseJson(raw,d=>[githubRelease(d,e)].filter(Boolean))});
  for(const term of policy.hfTerms)for(const kind of ['model','space']){
    const url=HF+'/api/'+kind+'s?'+new URLSearchParams({search:term,limit:'10',sort:'lastModified',direction:'-1'});
    await request({key:'hf-'+kind+':'+term,url,parse:raw=>parseJson(raw,d=>{if(!Array.isArray(d))throw Error('Invalid HF metadata');return d.slice(0,10).map(x=>hfItem(x,kind)).filter(Boolean);})});
  }
  for(const term of policy.arxivTerms){
    const url=ARXIV+'/api/query?'+new URLSearchParams({search_query:'all:"'+term+'"',start:'0',max_results:'10',sortBy:'submittedDate',sortOrder:'descending'});
    await request({key:'arxiv:'+term,url,accept:'application/atom+xml',parse:raw=>feedItems(raw,'arxiv-paper')});
  }
  for(const feed of policy.officialFeeds)await request({key:'feed:'+feed.url,url:feed.url,accept:feed.format==='json'?'application/json':'application/xml',parse:feed.format==='json'?jsonFeed:raw=>feedItems(raw,'official-article')});

  const discovered=new Map();
  for(const source of cache.values())for(const item of source.items){
    if(item.kind==='github-commit')continue;
    if(item.kind==='github-repository'&&knownRepos.has(keyOfRepo(item.repository)))continue;
    if(item.kind==='github-release'&&knownRepos.get(keyOfRepo(item.repository))?.upstream?.latestRelease?.tag===item.tag)continue;
    const oldRow=discovered.get(identity(item));if(!oldRow||source.fetchedAt>oldRow.source.fetchedAt)discovered.set(identity(item),{item:{...item},source});
  }
  for(const lead of policy.communityLeads){
    const u=new URL(lead.url),item=normalizeItem({id:'community-lead:'+u.hostname+u.pathname,kind:'community-lead',sourceUrl:lead.url,title:lead.title,provenance:'community-unverified'});
    if(item&&!discovered.has(identity(item)))discovered.set(identity(item),{item,source:null});
  }
  // Pinned versions are separate from a known seed release or branch.
  // Only GitHub repo identities from canonical metadata may be queried.
  const candidates=[...discovered.values()].sort((a,b)=>priorityFor(b.item,seed,hardware,now).score-priorityFor(a.item,seed,hardware,now).score||a.item.id.localeCompare(b.item.id));
  const pinJobs=candidates.filter(({item})=>item.repository&&['github-repository','github-release'].includes(item.kind)&&(item.kind==='github-release'?item.tag:item.branch));
  let pinned=0;const versionHistory=new Map(old.versionHistory.map(x=>[versionKey(x),x]));
  for(const {item,source} of pinJobs){
    const ref=item.kind==='github-release'?'tags/'+item.tag:item.branch,key='github-pin:'+keyOfRepo(item.repository)+':'+ref+':'+(item.kind==='github-release'?item.publishedAt??'':item.activityAt??'');
    const oldPin=cache.get(key)?.items?.[0];let result=oldPin?[oldPin]:[];
    if(!oldPin&&pinned<policy.pinChecks){pinned++;result=await request({key,url:GITHUB+'/repos/'+item.repository+'/commits/'+encodeURIComponent(ref),parse:raw=>parseJson(raw,d=>[githubCommit(d,item.repository,ref)].filter(Boolean))});}
    if(result[0]?.repository?.toLowerCase()===item.repository.toLowerCase()&&result[0].revision){
      item.revision=result[0].revision; // only a sanitized local candidate, never mutates seed or archive
      item.pinnedAt=cache.get(key)?.fetchedAt??null;
      const version=normalizeVersion({repository:item.repository,revision:item.revision,tag:item.tag??null,observedAt:item.pinnedAt??source?.fetchedAt});
      if(version&&!versionHistory.has(versionKey(version)))versionHistory.set(versionKey(version),version);
    }
  }
  // Bound durable metadata and preserve successful source snapshots.
  const sources=[...cache.values()].sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt)||a.key.localeCompare(b.key)).slice(0,MAX_SOURCES);
  const projected=candidates.map(({item,source})=>makeCandidate(item,seed,hardware,now,source)).sort((a,b)=>b.priority.score-a.priority.score||a.id.localeCompare(b.id)).slice(0,MAX_CANDIDATES);
  const successes=stats.successes+stats.revalidated;
  const status=signal?.aborted?'aborted':successes?(stats.failures||stats.budgetSkipped?'partial':'completed'):'offline';
  const next=Math.max(now+policy.intervalMinutes*60000,...blocked.values());
  return {schemaVersion:1,checkedAt:iso(now),lastSuccessfulAt:successes?iso(now):old.lastSuccessfulAt,nextDueAt:iso(next),status,
    sources,backoff:[...blocked].map(([origin,until])=>({origin,until:iso(until)})).slice(0,30),versionHistory:[...versionHistory.values()].sort((a,b)=>b.observedAt.localeCompare(a.observedAt)||versionKey(a).localeCompare(versionKey(b))).slice(0,MAX_CANDIDATES),attempts:[...attempted].map(([key,at])=>({key,at})).sort((a,b)=>b.at.localeCompare(a.at)||a.key.localeCompare(b.key)).slice(0,MAX_SOURCES),candidates:projected,stats,notice:'Metadata only; discovered candidates are unverified and cannot authorize installation, launches, benchmarks, or model downloads.'};
}

// NTFS may expose a real local directory in the OS temporary path using
// DOS 8.3 spelling. Match only that shape, then prove every component via
// native lstat/realpath. No junction, reparse symlink, or unrelated alias.
export function windowsShortDirectoryPrefixes(selected,canonical){
  const a=normalWindowsPath(selected),b=normalWindowsPath(canonical);
  if(!a||!b)return null;
  const ra=path.win32.parse(a).root,rb=path.win32.parse(b).root;
  if(ra.toLowerCase()!==rb.toLowerCase())return null;
  const aa=a.slice(ra.length).split('\\'),bb=b.slice(rb.length).split('\\');
  if(aa.length!==bb.length||aa.length>64||aa.some(x=>!x)||bb.some(x=>!x))return null;
  let changed=false;const pairs=[];
  for(let i=0;i<aa.length;i++){
    if(aa[i].toLowerCase()!==bb[i].toLowerCase()){
      if(!/^[A-Za-z0-9_$!#%&'()@^`{}-]{1,6}~[1-9][0-9]{0,5}(?:\.[A-Za-z0-9_$!#%&'()@^`{}-]{1,3})?$/i.test(aa[i])||aa[i].split('.')[0].length>8)return null;
      changed=true;
    }
    pairs.push([path.win32.join(ra,...aa.slice(0,i+1)),path.win32.join(rb,...bb.slice(0,i+1))]);
  }
  return changed?pairs:null;
}
export function windowsTemporaryDirectoryPrefixes(selected,canonical,tempRoot,canonicalTempRoot){
  const a=normalWindowsPath(selected),b=normalWindowsPath(canonical),root=normalWindowsPath(tempRoot),actualRoot=normalWindowsPath(canonicalTempRoot);
  if(!a||!b||!root||!actualRoot||!windowsShortDirectoryPrefixes(root,actualRoot))return null;
  const relative=path.win32.relative(root,a);
  if(!relative||path.win32.isAbsolute(relative)||relative==='..'||relative.startsWith('..\\')||!canonicalPathEqual(path.win32.join(actualRoot,relative),b,'win32'))return null;
  return windowsShortDirectoryPrefixes(a,b);
}
async function verifyWindowsShortDirectory(selected,canonical){
  const root=path.resolve(os.tmpdir()),actualRoot=await fs.realpath(root);
  const prefixes=windowsTemporaryDirectoryPrefixes(selected,canonical,root,actualRoot);
  if(!prefixes)return false;
  for(const [a,b] of prefixes){
    const x=await exactStat(o=>fs.lstat(a,o)),y=await exactStat(o=>fs.lstat(b,o));
    if(!x.isDirectory()||!y.isDirectory()||x.isSymbolicLink()||y.isSymbolicLink()||!sameFullMetadata(x,y)||!canonicalPathEqual(await fs.realpath(a),b))return false;
  }
  return true;
}
async function validateHome(home){
  if(typeof home!=='string'||!path.isAbsolute(home))throw Error('Discovery cache requires selected absolute app home');
  const resolved=path.resolve(home),st=await exactStat(o=>fs.lstat(resolved,o));
  const actual=await fs.realpath(resolved);
  // Darwin's OS-managed /var and /tmp aliases are legitimate, but no
  // arbitrary ancestor or selected-directory symlink is accepted. Windows
  // uses the shared local-drive canonical path normalization.
  const alias=process.platform==='darwin'&&/^\/(?:var|tmp)\//.test(resolved)&&actual==='/private'+resolved;
  const shortAlias=process.platform==='win32'&&!canonicalPathEqual(actual,resolved)&&await verifyWindowsShortDirectory(resolved,actual);
  if(!st.isDirectory()||st.isSymbolicLink()||!(canonicalPathEqual(actual,resolved)||alias||shortAlias))throw Error(process.platform==='win32'?'Unsafe discovery cache home: native local canonical path or temporary-directory alias unverified':'Unsafe discovery cache home');
  const target=await exactStat(o=>fs.lstat(actual,o));
  if(!target.isDirectory()||target.isSymbolicLink()||!sameFullMetadata(st,target)||!canonicalPathEqual(await fs.realpath(actual),actual))throw Error('Unsafe discovery cache home identity');
  if(process.platform!=='win32'&&(st.mode&0o022||typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('Unsafe discovery cache ownership');
  return actual;
}
export async function readEngineDiscoveryCache(home){
  const base=await validateHome(home),file=path.join(base,CACHE_FILE);let handle;
  try{
    const st=await exactStat(o=>fs.lstat(file,o));
    if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_CACHE||process.platform!=='win32'&&(st.mode&0o077||typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('Unsafe discovery cache');
    handle=await fs.open(file,FS.O_RDONLY|(FS.O_NOFOLLOW??0)|(FS.O_NONBLOCK??0));
    const f=await exactStat(o=>handle.stat(o));if(!sameFullMetadata(f,st)||!f.isFile()||f.size>MAX_CACHE)throw Error('Unsafe discovery cache');
    const buf=Buffer.alloc(MAX_CACHE+1),{bytesRead}=await handle.read(buf,0,buf.length,0);
    if(bytesRead>MAX_CACHE)throw Error('Discovery cache exceeds bound');
    const state=JSON.parse(buf.subarray(0,bytesRead).toString('utf8'));if(state.schemaVersion!==1||!time(state.checkedAt)||!Array.isArray(state.sources)||!Array.isArray(state.candidates)||!Array.isArray(state.attempts)||!Array.isArray(state.versionHistory)||!Array.isArray(state.backoff))throw Error('Unknown discovery cache schema');
    const safe=safeState(state);if(safe.sources.length!==state.sources.length||safe.candidates.length!==state.candidates.length||safe.attempts.length!==state.attempts.length||safe.versionHistory.length!==state.versionHistory.length||safe.backoff.length!==state.backoff.length)throw Error('Malformed discovery cache');
    return safe;
  }catch(e){if(e.code==='ENOENT')return null;throw e;}finally{await handle?.close();}
}
export async function writeEngineDiscoveryCache(home,state){
  const base=await validateHome(home),file=path.join(base,CACHE_FILE),temp=path.join(base,'.engine-discovery-'+randomUUID()+'.tmp');
  // Existing cache is validated, never replaced over a symlink/corrupt file.
  await readEngineDiscoveryCache(base);
  const clean=safeState(state);if(state?.schemaVersion!==1||!clean.checkedAt||!Array.isArray(state.sources)||!Array.isArray(state.candidates)||!Array.isArray(state.attempts)||clean.sources.length!==state.sources.length||clean.candidates.length!==state.candidates.length||clean.attempts.length!==state.attempts.length||!Array.isArray(state.versionHistory)||clean.versionHistory.length!==state.versionHistory.length||!Array.isArray(state.backoff)||clean.backoff.length!==state.backoff.length)throw Error('Invalid discovery cache state');
  const body=JSON.stringify(clean);if(Buffer.byteLength(body)>MAX_CACHE)throw Error('Discovery cache exceeds bound');
  let h;
  try{h=await fs.open(temp,'wx',0o600);await h.writeFile(body);await h.sync();await h.close();h=null;
    await fs.rename(temp,file);
  }finally{await h?.close();await fs.unlink(temp).catch(()=>{});}
}
