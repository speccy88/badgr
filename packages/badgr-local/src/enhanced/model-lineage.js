// SPDX-License-Identifier: Apache-2.0
// Informational only. HF card metadata is a publisher/submitter declaration,
// not a proof of training, identical weights, capability, fit or local quality.
import {stableHash} from './store.js';
const REPO=/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const safeRepo=x=>typeof x==='string'&&REPO.test(x)&&!x.includes('..');
const RELATIONS=Object.freeze({finetune:'fine-tuned',quantized:'quantized',adapter:'adapter',merge:'merged',distilled:'distilled',distillation:'distilled',pruned:'pruned',pruning:'pruned'});
const relation=x=>typeof x==='string'&&Object.hasOwn(RELATIONS,x)?RELATIONS[x]:null;
const date=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x?x:null;
const own=(x,k)=>x&&typeof x==='object'&&Object.hasOwn(x,k);
const cardUrl=(repo,revision)=>'https://huggingface.co/'+repo+'/blob/'+revision+'/README.md';
// Optional reviewed publisher card evidence, keyed by exact immutable child
// revision only; no broad name matching, no score, no activation. See docs.
import {reviewedModelCardFacts} from './reviewed-model-card-facts.js';
export function deriveModelLineage(info,{repo,revision,hasReadme=false}={}){
 if(!safeRepo(repo)||!REV.test(revision??'')||info?.sha!==revision||info?.id!==repo||info.private!==false||info.gated!==false)return null;
 const cd=info.cardData&&typeof info.cardData==='object'&&!Array.isArray(info.cardData)?info.cardData:null;
 const raw=cd?.base_model,cardParents=raw===undefined||raw===null?[]:typeof raw==='string'?[raw]:Array.isArray(raw)?raw:null;
 const tags=Array.isArray(info.tags)&&info.tags.length<=512?info.tags:null;
 let invalid=cardParents===null||cardParents.length>8||cardParents.some(x=>!safeRepo(x)||x===repo)||tags===null&&info.tags!==undefined;
 const declaredParents=new Map();
 if(!invalid)for(const p of cardParents)declaredParents.set(p,new Set());
 const typedCard=relation(cd?.base_model_relation);
 if(typedCard)for(const rs of declaredParents.values())rs.add(typedCard);
 const tagged=new Map();
 if(tags)for(const t of tags){if(typeof t!=='string'||!t.startsWith('base_model:'))continue;const m=/^base_model:(?:([a-z-]+):)?(.+)$/.exec(t);if(!m||!safeRepo(m[2])||m[2]===repo){invalid=true;continue;}const p=m[2],set=tagged.get(p)??new Set();if(m[1]){const r=relation(m[1]);if(r)set.add(r);else invalid=true;}tagged.set(p,set);}
 if(tagged.size>8)invalid=true;
 // Both declarative channels must agree on the parent roster when present;
 // conflicting typed claims fail closed, not an automatic inference.
 if(declaredParents.size&&tagged.size&&([...declaredParents.keys()].some(p=>!tagged.has(p))||[...tagged.keys()].some(p=>!declaredParents.has(p))))invalid=true;
 for(const [p,rs] of tagged){const set=declaredParents.get(p)??new Set();for(const r of rs)set.add(r);declaredParents.set(p,set);}
 if([...declaredParents.values()].some(rs=>rs.size>1))invalid=true;
 if(own(cd,'base_model_relation')&&cd.base_model_relation!=null&&!typedCard)invalid=true;
 const facts=hasReadme?reviewedModelCardFacts(repo,revision):null;
 const edges=invalid?[]:[...declaredParents].sort(([a],[b])=>a.localeCompare(b)).map(([p,r])=>({parentRepo:p,parentRevision:null,relation:[...r][0]??'unspecified',source:'hf-declared-base-model'}));
 return {schemaVersion:1,repo,revision,scope:'repository-revision',declarationStatus:invalid?'conflicting-or-invalid':edges.length?'declared':'unavailable',edges,modelCardUrl:hasReadme?cardUrl(repo,revision):null,repositoryCreatedAt:date(info.createdAt),repositoryModifiedAt:date(info.lastModified),releaseDate:facts?.releaseDate??null,releaseDateSource:facts?.releaseDate?cardUrl(repo,revision):null,reviewedCardFacts:facts,reasoningDeclared:tags?.includes('reasoning')===true?true:null,measured:false,fitVerified:false};
}
const keys=(x,list)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===list.split(',').sort().join(',');
export function validModelLineageEvidence(e){
 if(!keys(e,'schemaVersion,repo,revision,scope,declarationStatus,edges,modelCardUrl,repositoryCreatedAt,repositoryModifiedAt,releaseDate,releaseDateSource,reviewedCardFacts,reasoningDeclared,measured,fitVerified')||e.schemaVersion!==1||!safeRepo(e.repo)||!REV.test(e.revision??'')||e.scope!=='repository-revision'||!['declared','unavailable','conflicting-or-invalid'].includes(e.declarationStatus)||!Array.isArray(e.edges)||e.edges.length>8||(e.declarationStatus==='declared')!==(e.edges.length>0)||e.modelCardUrl!==null&&e.modelCardUrl!==cardUrl(e.repo,e.revision)||e.repositoryCreatedAt!==null&&date(e.repositoryCreatedAt)!==e.repositoryCreatedAt||e.repositoryModifiedAt!==null&&date(e.repositoryModifiedAt)!==e.repositoryModifiedAt||!(e.reasoningDeclared===null||e.reasoningDeclared===true)||e.measured!==false||e.fitVerified!==false)return false;
 const seen=new Set();for(const x of e.edges){if(!keys(x,'parentRepo,parentRevision,relation,source')||!safeRepo(x.parentRepo)||x.parentRepo===e.repo||seen.has(x.parentRepo)||x.parentRevision!==null||(!Object.values(RELATIONS).includes(x.relation)&&x.relation!=='unspecified')||x.source!=='hf-declared-base-model')return false;seen.add(x.parentRepo);}
 const f=e.modelCardUrl?reviewedModelCardFacts(e.repo,e.revision):null;return stableHash(e.reviewedCardFacts)===stableHash(f)&&e.releaseDate===(f?.releaseDate??null)&&e.releaseDateSource===(f?.releaseDate?cardUrl(e.repo,e.revision):null);
}
// Separate grouping by exact checkpoint repository/revision. Never equate
// siblings which share a base model. Existing discovery groups/priors unchanged.
export function groupLineageMetadata(variants){
 const groups=new Map();for(const v of variants){const e=v?.modelLineage;if(v.source!=='huggingface'||v.repositoryMetadataScope==='artifact-only'||v.headerProbe?.status==='conflict'||!validModelLineageEvidence(e)||e.repo!==v.repo||e.revision!==v.revision||!safeRepo(e.repo)||!REV.test(e.revision??'')||e.scope!=='repository-revision')continue;
 const key=e.repo+'@'+e.revision,old=groups.get(key);if(!old){if(groups.size>=1000)continue;groups.set(key,{repo:e.repo,revision:e.revision,modelLineage:e,variantCount:1,conflict:false});}else{old.variantCount++;if(stableHash(old.modelLineage)!==stableHash(e)){old.conflict=true;old.modelLineage=null;}}}
 return [...groups.values()].sort((a,b)=>a.repo.localeCompare(b.repo)||a.revision.localeCompare(b.revision));
}
