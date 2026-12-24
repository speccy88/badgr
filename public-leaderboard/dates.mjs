// Optional independently reviewed metadata. Never mutate contribution payloads or digests.
import fs from 'node:fs/promises';
const SHA=/^[a-f0-9]{64}$/,REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const require=(ok,msg)=>{if(!ok)throw Error('Invalid date metadata: '+msg)};
export const modelDateKey=m=>m.repository+'@'+m.revision;
export const observationDateKey=(id,protocol)=>id+'@'+protocol;
const validRepo=x=>typeof x==='string'&&REPO.test(x)&&!x.includes('..');
export function canonicalRecordedAt(value){
 if(typeof value!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return null;
 const t=new Date(value);if(!Number.isFinite(t.getTime()))return null;
 const iso=t.toISOString();return iso===(value.length===20?value.replace('Z','.000Z'):value)?iso:null;
}
function day(value){return typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&canonicalRecordedAt(value+'T00:00:00.000Z')!==null;}
function publisherUrl(value){
 if(typeof value!=='string'||value.length>400||!/^https:\/\/[a-z][a-z0-9.-]+\/[A-Za-z0-9._/-]+$/i.test(value)||value.includes('..'))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&!u.hostname.endsWith('.local')&&u.hostname!=='localhost'&&/\.[a-z]{2,}$/.test(u.hostname)&&!/(?:\/Users\/|\/home\/|\/private\/|\/secrets?\/|(?:sk-|gh[pousr]_|AKIA))/i.test(u.pathname);}catch{return false;}
}
export function emptyDateMetadata(){return {schemaVersion:1,releases:[],tests:[]};}
export function validateDateMetadata(data,contributions){
 require(exact(data,['schemaVersion','releases','tests'])&&data.schemaVersion===1&&Array.isArray(data.releases)&&Array.isArray(data.tests),'closed schema');
 require(data.releases.length<=10000&&data.tests.length<=100000,'bounded records');
 const models=new Set(contributions.map(c=>modelDateKey(c.model))),observations=new Map(contributions.flatMap(c=>c.results.map(r=>[observationDateKey(c.contributionId,r.protocolSha256),{c,r}]))),releases=new Map(),tests=new Set();
 for(const d of data.releases){
  require(exact(d,['repository','revision','model','releaseDate','sourceUrl','evidence'])&&validRepo(d.repository)&&REV.test(d.revision??'')&&validRepo(d.model)&&day(d.releaseDate)&&publisherUrl(d.sourceUrl)&&d.evidence==='publisher-release-announcement','publisher release');
  const key=modelDateKey(d);require(models.has(key)&&!releases.has(key),'unknown or duplicate model revision');releases.set(key,d);
 }
 for(const d of data.tests){
  require(exact(d,['contributionId','protocolSha256','recordedAt','evidence'])&&typeof d.contributionId==='string'&&SHA.test(d.contributionId)&&typeof d.protocolSha256==='string'&&SHA.test(d.protocolSha256)&&canonicalRecordedAt(d.recordedAt)===d.recordedAt,'test timestamp');
  const key=observationDateKey(d.contributionId,d.protocolSha256),match=observations.get(key);require(match&&!tests.has(key),'unknown or duplicate observation');
  require(d.evidence===(['coverage-resume-v1','agentic-rating-v1'].includes(match.r.protocol.suite)?'guarded-coverage-batch-record-at':'guarded-run-record-at'),'timestamp provenance');
  const release=releases.get(modelDateKey(match.c.model));require(!release||release.releaseDate<=d.recordedAt.slice(0,10),'test precedes release');
  tests.add(key);
 }
 return data;
}
export async function loadDateMetadata(file,contributions){
 let stat;try{stat=await fs.lstat(file)}catch(e){if(e.code==='ENOENT')return emptyDateMetadata();throw e;}
 require(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=32*1024*1024,'regular bounded file');
 const raw=await fs.readFile(file,'utf8');let value;try{value=JSON.parse(raw)}catch{throw Error('Malformed date metadata JSON');}
 require(raw===JSON.stringify(value,null,2)+'\n','canonical JSON required');
 return validateDateMetadata(value,contributions);
}
