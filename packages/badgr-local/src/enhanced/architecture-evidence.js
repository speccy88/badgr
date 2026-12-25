// SPDX-License-Identifier: Apache-2.0
// Additive, metadata-only facts. Never changes fit, ranking, runtime or results.
import {createHash} from 'node:crypto';
import {stableHash} from './store.js';
import {pinnedHeaderDescriptor} from './header-rotation.js';
import {ggufRepositoryMetadataScope,artifactOnlyGguf,headerOnlyArchitectureEvidence,headerEvidenceMatchesArtifact} from './artifact-metadata-scope.js';
const HUB='https://huggingface.co',MAX_API=2**21,MAX_CONFIG=2**20,MAX_CARD=65536,TTL=30*86400000;
const SHA=/^[a-f0-9]{64}$/,REV=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,REPO=/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
const FAMILY=/^[A-Za-z0-9_.-]{1,100}$/,KIND=['dense','moe','hybrid-dense','hybrid-moe','unknown'],CAP=['supported','unsupported','unknown'],ROLE=['draft','target-declared','unknown'];
const FIELDS=['architectureFamily','architectureKind','totalParameters','activeParameters','parameterScope','expertCount','activeExperts','mtpCapability','dflashCapability','dflashRole'];
const evidenceKinds=['pinned-hf-api','pinned-config','pinned-card','gguf-header'];
const int=(v,min=1)=>Number.isSafeInteger(v)&&v>=min?v:null, hash=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b)=>stableHash(a??null)===stableHash(b??null), unique=a=>[...new Set(a)];
// Exact architecture enums, not model names. Unknown families or contradictory
// routed-expert evidence are never guessed. llama GGUF can contain MoE variants.
const FAMILY_KIND=Object.freeze({qwen2:'dense',qwen3:'dense',granite:'dense',qwen2moe:'moe',qwen3moe:'moe',qwen35:'hybrid-dense',qwen35moe:'hybrid-moe'});
const familyKind=a=>typeof a==='string'&&Object.hasOwn(FAMILY_KIND,a)?FAMILY_KIND[a]:undefined;
const CONFIG_KIND=Object.freeze({Qwen2ForCausalLM:'dense',Qwen3ForCausalLM:'dense',LlamaForCausalLM:'dense',GraniteForCausalLM:'dense',MistralForCausalLM:'dense',Lfm3ForCausalLM:'hybrid-dense',MixtralForCausalLM:'moe',Qwen2MoeForCausalLM:'moe',Qwen3MoeForCausalLM:'moe',Qwen3_5ForConditionalGeneration:'hybrid-dense',Qwen3_5MoeForConditionalGeneration:'hybrid-moe'});
const configKind=a=>typeof a==='string'&&Object.hasOwn(CONFIG_KIND,a)?CONFIG_KIND[a]:undefined;
const blank=d=>({schemaVersion:1,kind:'model-architecture-evidence-v1',repository:d.repo,revision:d.revision,artifactSha256:d.sha256,architectureFamily:null,architectureKind:'unknown',totalParameters:null,activeParameters:null,parameterScope:null,expertCount:null,activeExperts:null,mtpCapability:'unknown',dflashCapability:'unknown',dflashRole:'unknown',evidence:[]});
function pinnedUrl(s,kind,model){try{if(typeof s!=='string'||s.length>1200)return false;const u=new URL(s);if(u.origin!==HUB||u.username||u.password||u.hash)return false;const p=u.pathname.split('/').slice(1).map(decodeURIComponent);if(p.some(x=>!x||x==='.'||x==='..'||x.includes('\\')||x.includes('/')))return false;
 if(kind==='pinned-hf-api')return p[0]==='api'&&p[1]==='models'&&p.length===6&&p[2]+'/'+p[3]===model.repository&&p[4]==='revision'&&p[5]===model.revision&&u.search==='?blobs=true';
 if(!REPO.test(p[0]+'/'+p[1])||!REV.test(p[3]??'')||u.search)return false;
 if(kind==='pinned-config'||kind==='pinned-card')return p[2]==='raw'&&p.length===5&&p[4]===(kind==='pinned-config'?'config.json':'README.md');
 return kind==='gguf-header'&&p[0]+'/'+p[1]===model.repository&&p[3]===model.revision&&p[2]==='resolve'&&p.length>=5&&/\.gguf$/i.test(p.at(-1));}catch{return false;}}

export function validateModelArchitectureEvidence(x){try{
 const keys=['schemaVersion','kind','repository','revision','artifactSha256',...FIELDS,'evidence'].sort().join(',');
 if(!x||Object.keys(x).sort().join(',')!==keys||x.schemaVersion!==1||x.kind!=='model-architecture-evidence-v1'||!REPO.test(x.repository)||x.repository.length>180||!REV.test(x.revision)||!SHA.test(x.artifactSha256)||x.architectureFamily!==null&&!FAMILY.test(x.architectureFamily)||!KIND.includes(x.architectureKind)||!CAP.includes(x.mtpCapability)||!CAP.includes(x.dflashCapability)||!ROLE.includes(x.dflashRole)||!['repository-revision','artifact-header',null].includes(x.parameterScope)||!Array.isArray(x.evidence)||x.evidence.length>16)return false;
 for(const [f,min] of [['totalParameters',1],['activeParameters',1],['expertCount',0],['activeExperts',0]])if(x[f]!==null&&int(x[f],min)===null)return false;
 if((x.totalParameters!==null||x.activeParameters!==null)!==(x.parameterScope!==null)||x.activeParameters!==null&&x.totalParameters!==null&&x.activeParameters>x.totalParameters||x.activeExperts!==null&&(x.expertCount===null||x.activeExperts>x.expertCount)||x.dflashRole!=='unknown'&&x.dflashCapability!=='supported')return false;
 const covered=new Set();for(const e of x.evidence){if(!e||Object.keys(e).sort().join(',')!=='fields,kind,sha256,sourceUrl'||!evidenceKinds.includes(e.kind)||!pinnedUrl(e.sourceUrl,e.kind,x)||e.sha256!==null&&!SHA.test(e.sha256)||['pinned-config','pinned-card'].includes(e.kind)&&!SHA.test(e.sha256??'')||!Array.isArray(e.fields)||e.fields.length<1||unique(e.fields).length!==e.fields.length||e.fields.some(f=>!FIELDS.includes(f)))return false;e.fields.forEach(f=>covered.add(f));}
 return FIELDS.every(f=>x[f]===null||x[f]==='unknown'||covered.has(f));
 }catch{return false;}}
function exactArtifact(d,info){if(info?.id!==d.repo||info.sha!==d.revision||info.private!==false||info.gated!==false||!Array.isArray(info.siblings))return false;const rows=info.siblings.filter(f=>(f.rfilename??f.path)===d.filename);return rows.length===1&&rows[0].size===d.bytes&&rows[0].lfs?.size===d.bytes&&(rows[0].lfs?.sha256??rows[0].lfs?.oid)===d.sha256;}
const repoPath=d=>d.repo.split('/').map(encodeURIComponent).join('/');
const apiUrl=d=>HUB+'/api/models/'+repoPath(d)+'/revision/'+d.revision+'?blobs=true';
const rawUrl=(d,name)=>HUB+'/'+repoPath(d)+'/raw/'+d.revision+'/'+name;
const headerUrl=d=>HUB+'/'+repoPath(d)+'/resolve/'+d.revision+'/'+d.filename.split('/').map(encodeURIComponent).join('/');
function verifiedRaw(d,info,name,b){if(!Buffer.isBuffer(b)||!b.length||b.length>(name==='config.json'?MAX_CONFIG:MAX_CARD))return null;const f=info.siblings.filter(x=>(x.rfilename??x.path)===name);if(f.length!==1||f[0].size!==b.length||!(/^[a-f0-9]{40}$/.test(f[0].blobId??'')))return null;const git=createHash('sha1').update(Buffer.from('blob '+b.length+'\0')).update(b).digest('hex');return git===f[0].blobId?{text:new TextDecoder('utf-8',{fatal:true}).decode(b),source:{kind:name==='config.json'?'pinned-config':'pinned-card',sourceUrl:rawUrl(d,name),sha256:hash(b)}}:null;}
function cardFacts(text){const facts={},conflicts=new Set();const put=(k,v)=>{if(v==null||conflicts.has(k))return;if(k in facts&&!same(facts[k],v)){delete facts[k];conflicts.add(k);}else facts[k]=v;};let fenced=false;for(const line of text.split(/\r?\n/)){if(/^\s*(?:```|~~~)/.test(line)){fenced=!fenced;continue;}if(fenced)continue;const s=line.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g,'').trim();
 let m=/^(?:Model )?Architecture\s*:\s*(dense|moe|mixture.of.experts|hybrid.dense|hybrid.moe)\s*$/i.exec(s);if(m){const v=m[1].toLowerCase().replace(/[ ._-]+/g,'-');put('architectureKind',v==='mixture-of-experts'?'moe':v);}
 m=/^(?:Number of |Total )?Parameters\s*:\s*([0-9][0-9, ]*)\s*$/i.exec(s);if(m)put('totalParameters',int(Number(m[1].replace(/[, ]/g,''))));
 m=/^Active Parameters\s*:\s*([0-9][0-9, ]*)\s*$/i.exec(s);if(m)put('activeParameters',int(Number(m[1].replace(/[, ]/g,''))));
 m=/^(?:MTP|Multi.token prediction)\s*:\s*(supported|unsupported)\s*$/i.exec(s);if(m)put('mtpCapability',m[1].toLowerCase());
 m=/^DFlash\s*:\s*(supported|unsupported)\s*$/i.exec(s);if(m)put('dflashCapability',m[1].toLowerCase());
 m=/^DFlash role\s*:\s*(draft|target)\s*$/i.exec(s);if(m)put('dflashRole',m[1].toLowerCase()==='target'?'target-declared':'draft');
 }if(facts.dflashCapability!=='supported')delete facts.dflashRole;return facts;}
const explicitCount=(o,keys,min=0)=>{const vals=unique(keys.map(k=>int(o?.[k],min)).filter(v=>v!==null));return vals.length===1?vals[0]:null;};
function configFacts(raw){const c=raw.text_config??raw,expertCount=explicitCount(c,['num_local_experts','num_experts','n_routed_experts'],0),activeExperts=explicitCount(c,['num_experts_per_tok','num_experts_per_token'],0),nextn=explicitCount(c,['num_nextn_predict_layers','num_nextn_layers','mtp_num_layers'],0),architectureKind=Array.isArray(raw.architectures)&&raw.architectures.length===1?configKind(raw.architectures[0]):undefined;
 const hybrid=Array.isArray(c.layer_types)&&c.layer_types.some(t=>['linear_attention','conv','recurrent','mamba','ssm'].includes(t))&&c.layer_types.some(t=>['full_attention','attention','sliding_attention'].includes(t));
 const hybridKind=hybrid||architectureKind?.startsWith('hybrid-');const gemma=Array.isArray(raw.architectures)&&raw.architectures.length===1&&raw.architectures[0]==='Gemma4ForConditionalGeneration'&&c.enable_moe_block===false;const type=expertCount>1?(hybridKind?'hybrid-moe':'moe'):expertCount===0?(hybridKind?'hybrid-dense':'dense'):gemma?'dense':architectureKind;
 return {architectureKind:type,totalParameters:explicitCount(c,['num_parameters','total_parameters'],1),activeParameters:explicitCount(c,['active_parameters','num_active_parameters'],1),expertCount,activeExperts,mtpCapability:nextn===null?undefined:nextn>0?'supported':'unsupported'};
}
function headerFacts(h){if(h?.complete!==true||!h.kv)return null;const k=h.kv,a=k['general.architecture'];if(typeof a!=='string'||!FAMILY.test(a))return null;const experts=int(k[a+'.expert_count'],0),activeExperts=int(k[a+'.expert_used_count'],0),nextn=int(k[a+'.nextn_predict_layers'],0),hybrid=int(k[a+'.shortconv.l_cache'])!==null||int(k[a+'.ssm.state_size'])!==null||int(k[a+'.recurrent_layer_count'])!==null;const family=familyKind(a),type=experts>1?(hybrid||family==='hybrid-moe'?'hybrid-moe':'moe'):experts===0?(hybrid||family==='hybrid-dense'?'hybrid-dense':'dense'):family;
 return {architectureFamily:a,architectureKind:type,expertCount:experts,activeExperts,totalParameters:int(k['general.parameter_count']),activeParameters:int(k['general.active_parameter_count']),mtpCapability:nextn===null?undefined:nextn>0?'supported':'unsupported',dflashCapability:a==='dflash'?'supported':undefined,dflashRole:a==='dflash'?'draft':undefined};}
/** Pure reduction for exact public pinned metadata; caller must have obtained
 * header from existing bounded exact-pin Range and API bytes from exact URL.
 * Conflicting facts are left unknown. No absence-based capability assertions. */
export function deriveModelArchitectureEvidence(v,{info,apiSha256=null,configBytes=null,cardBytes=null,header=null,headerSha256=null}={}){
 const d=pinnedHeaderDescriptor(v);if(!d||!exactArtifact(d,info))return null;const out=blank(d),sources=[];
 const a=info.gguf?.architecture,hf=headerFacts(header);
 const scope=ggufRepositoryMetadataScope(info.siblings,d.filename,{complete:true});
 // Exact artifact header beats a contradictory family declaration; no repo
 // parameter, config, card or capability survives such a scope mismatch.
 const repositoryAllowed=scope.scope==='repository-revision'&&!artifactOnlyGguf(v)&&!(hf?.architectureFamily&&typeof a==='string'&&a!==hf.architectureFamily);
 if(repositoryAllowed){
  const apiFacts={architectureFamily:typeof a==='string'&&FAMILY.test(a)?a:undefined,architectureKind:familyKind(a),totalParameters:int(info.gguf?.total)??int(info.safetensors?.total),activeParameters:int(info.gguf?.active_parameters),dflashCapability:a==='dflash'?'supported':undefined,dflashRole:a==='dflash'?'draft':undefined};
  sources.push({facts:apiFacts,record:{kind:'pinned-hf-api',sourceUrl:apiUrl(d),sha256:SHA.test(apiSha256??'')?apiSha256:null},scope:'repository-revision'});
  try{const c=verifiedRaw(d,info,'config.json',configBytes);if(c)sources.push({facts:configFacts(JSON.parse(c.text)),record:c.source,scope:'repository-revision'});}catch{}
  try{const c=verifiedRaw(d,info,'README.md',cardBytes);if(c)sources.push({facts:cardFacts(c.text),record:c.source,scope:'repository-revision'});}catch{}
 }
 if(hf&&(repositoryAllowed||SHA.test(headerSha256??'')&&header.prefixSha256===headerSha256))sources.push({facts:hf,record:{kind:'gguf-header',sourceUrl:headerUrl(d),sha256:SHA.test(headerSha256??'')?headerSha256:null},scope:'artifact-header'});
 // Scope parameter totals independently; do not conflate a repo-level
 // declaration with exact artifact count or infer active from expert ratios.
 const paramScope=sources.some(s=>s.scope==='artifact-header'&&(s.facts.totalParameters!=null||s.facts.activeParameters!=null))?'artifact-header':'repository-revision';
 for(const f of FIELDS.filter(k=>k!=='parameterScope')){const found=sources.filter(s=>s.facts[f]!=null&&(!['totalParameters','activeParameters'].includes(f)||s.scope===paramScope));const vals=found.map(s=>s.facts[f]);if(vals.length&&vals.every(v=>same(v,vals[0])))out[f]=vals[0];}
 if(out.activeExperts!==null&&(out.expertCount===null||out.activeExperts>out.expertCount))out.activeExperts=null;
 if(out.activeParameters!==null&&out.totalParameters!==null&&out.activeParameters>out.totalParameters)out.activeParameters=null;
 if(out.dflashCapability!=='supported')out.dflashRole='unknown';
 if(out.totalParameters!==null||out.activeParameters!==null)out.parameterScope=paramScope;
 for(const s of sources){const fields=FIELDS.filter(f=>f!=='parameterScope'&&out[f]!==null&&out[f]!=='unknown'&&same(out[f],s.facts[f])&&(!['totalParameters','activeParameters'].includes(f)||s.scope===paramScope));if(fields.some(f=>['totalParameters','activeParameters'].includes(f)))fields.push('parameterScope');if(fields.length)out.evidence.push({...s.record,fields});}
 return validateModelArchitectureEvidence(out)?out:null;
}
/** Separate flags: public contribution launch config is requested, never an
 * observed backend feature. Effective values remain unknown without a future
 * reviewed native proof format. No existing contribution hash is changed. */
export function modelRuntimeSettingsEvidence(contribution){const r=contribution?.runtime??{},f=r.flashAttention;return {schemaVersion:1,kind:'runtime-settings-evidence-v1',contributionId:SHA.test(contribution?.contributionId??'')?contribution.contributionId:null,flashAttentionRequested:f===true?'on':f===false?'off':['on','off','auto'].includes(f)?f:null,flashAttentionEffective:'unknown',mtpRequested:'unknown',mtpEffective:'unknown',dflashRequested:'unknown',dflashEffective:'unknown'};}

/** Automatic metadata-only collection for an exact known descriptor. Cache is
 * caller-owned, bounded and exact-pin keyed. No model payload is fetched here;
 * optional complete header must originate from the existing guarded metadata
 * Range workflow. Unknown facts remain unknown on network/schema failure. */
export async function collectModelArchitectureEvidence(v,{fetchImpl=fetch,signal,timeoutMs=20000,cache=new Map(),now=Date.now(),header=null,headerSha256=null,contribution=null}={}){
 let d=pinnedHeaderDescriptor(v);const m=contribution?.model;
 if(!d&&m&&typeof m.repository==='string'&&REPO.test(m.repository)&&m.repository.length<=180&&REV.test(m.revision??'')&&SHA.test(m.artifactSha256??''))d={repo:m.repository,revision:m.revision,sha256:m.artifactSha256};
 if(!d||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>20000||!(cache instanceof Map)||!Number.isSafeInteger(now))return null;
 const key=stableHash({descriptor:d,scopePolicy:2}),prior=cache.get(key);if(!header&&prior?.at<=now&&now-prior.at<TTL&&validateModelArchitectureEvidence(prior.value)&&prior.value.repository===d.repo&&prior.value.revision===d.revision&&prior.value.artifactSha256===d.sha256&&(!artifactOnlyGguf(v)||headerOnlyArchitectureEvidence(prior.value)))return structuredClone(prior.value);
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]),expires=performance.now()+timeoutMs;
 const read=async(url,max)=>{deadline.throwIfAborted();const r=await fetchImpl(url,{headers:{accept:'application/json, text/plain','accept-encoding':'identity'},redirect:'error',signal:deadline});
  if(r.status!==200||r.url&&r.url!==url||Number(r.headers?.get('content-length'))>max){await r.body?.cancel().catch(()=>{});throw Error('Metadata response not bounded or exact');}
  const reader=r.body?.getReader();if(!reader)throw Error('Metadata stream unavailable');let n=0,b=[];try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)throw Error('Metadata response exceeds bound');b.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  deadline.throwIfAborted();if(performance.now()>expires)throw Error('Metadata deadline');return Buffer.concat(b);};
 try{const raw=await read(apiUrl(d),MAX_API),info=JSON.parse(raw.toString('utf8'));
  // Public benchmark records carry repository/revision/artifact SHA, not the
  // filename or weight size. Recover exactly one matching publisher LFS entry.
  if(!d.filename){if(info?.id!==d.repo||info.sha!==d.revision||info.private!==false||info.gated!==false||!Array.isArray(info.siblings))return null;const rows=info.siblings.filter(f=>(f.lfs?.sha256??f.lfs?.oid)===d.sha256&&typeof (f.rfilename??f.path)==='string'&&/\.gguf$/i.test(f.rfilename??f.path));if(rows.length!==1)return null;const f=rows[0],filename=f.rfilename??f.path;v={repo:d.repo,revision:d.revision,source:'huggingface',format:'gguf',complete:true,gated:false,private:false,stem:filename,id:d.repo+'@'+d.revision+':'+filename,weightBytes:f.size,files:[{path:filename,sizeBytes:f.size,sha256:d.sha256}]};d=pinnedHeaderDescriptor(v);}
  if(!d||!exactArtifact(d,info))return null;const extras={};
  if(ggufRepositoryMetadataScope(info.siblings,d.filename,{complete:true}).scope==='repository-revision'&&!artifactOnlyGguf(v))for(const [name,max,field] of [['config.json',MAX_CONFIG,'configBytes'],['README.md',MAX_CARD,'cardBytes']]){const files=info.siblings.filter(x=>(x.rfilename??x.path)===name);if(files.length!==1||!Number.isSafeInteger(files[0].size)||files[0].size<1||files[0].size>max||!(/^[a-f0-9]{40}$/.test(files[0].blobId??'')))continue;try{extras[field]=await read(rawUrl(d,name),files[0].size);}catch{}}
  const value=deriveModelArchitectureEvidence(v,{info,apiSha256:hash(raw),header,headerSha256,...extras});if(value){cache.set(key,{at:now,value:structuredClone(value)});while(cache.size>128)cache.delete(cache.keys().next().value);}return value;
 }catch{return null;}
}
/** Explicit additive export, never mutates or rehashes benchmark contributions.
 * Supply already-known exact variants (not arbitrary user URLs). Bounded batch
 * with a shared cache; returns missing facts rather than fabricating rows. */
export async function collectArchitectureSidecar(variants,{fetchImpl=fetch,signal,cache=new Map(),now=Date.now(),headersByArtifact=new Map()}={}){
 if(!Array.isArray(variants)||variants.length>32)throw Error('Metadata sidecar batch limited to 32 exact artifacts');const models=[],seen=new Set();
 for(const v of variants){if(signal?.aborted)break;const d=pinnedHeaderDescriptor(v);if(!d)continue;const key=stableHash(d);if(seen.has(key))continue;seen.add(key);const header=headersByArtifact.get(key)??null;const evidence=await collectModelArchitectureEvidence(v,{fetchImpl,signal,cache,now,header,headerSha256:header?.prefixSha256??null});if(evidence)models.push(evidence);}
 return {schemaVersion:1,models};
}

/** Read-only benchmark archive metadata export: derive unique exact public model
 * pins straight from existing contributions. No caller supplies manual file
 * names, parameter counts or capabilities; existing hashes remain untouched. */
export async function collectArchitectureFromContributions(contributions,{fetchImpl=fetch,signal,cache=new Map(),now=Date.now(),limit=32}={}){
 if(!Array.isArray(contributions)||contributions.length>10000||!Number.isSafeInteger(limit)||limit<1||limit>32)throw Error('Malformed bounded contribution inventory');const models=[],seen=new Map();
 for(const c of contributions){const m=c?.model;if(!m||typeof m.repository!=='string'||!REPO.test(m.repository)||!REV.test(m.revision??'')||!SHA.test(m.artifactSha256??''))continue;const key=stableHash({repo:m.repository,revision:m.revision,sha256:m.artifactSha256});if(!seen.has(key))seen.set(key,c);}
 for(const c of [...seen.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([,c])=>c)){if(signal?.aborted)break;const value=await collectModelArchitectureEvidence(null,{contribution:c,fetchImpl,signal,cache,now});if(value)models.push(value);}
 return {schemaVersion:1,models};
}
export function validateArchitectureSidecar(value){return !!value&&Object.keys(value).sort().join(',')==='models,schemaVersion'&&value.schemaVersion===1&&Array.isArray(value.models)&&value.models.length<=10000&&value.models.every(validateModelArchitectureEvidence)&&new Set(value.models.map(x=>stableHash([x.repository,x.revision,x.artifactSha256]))).size===value.models.length;}

/** Extract already archived, exact catalog-bound metadata for one verified
 * public contribution; no network or source archive mutation. Duplicate
 * identical evidence is fine, conflicting automatic receipts remain unknown. */
export function architectureMetadataFromArchive(records,contribution){try{
 if(!Array.isArray(records)||records.length>100000||!SHA.test(contribution?.contributionId??''))return null;const m=contribution.model;if(!m||!REPO.test(m.repository??'')||!REV.test(m.revision??'')||!SHA.test(m.artifactSha256??''))return null;const found=new Map();
 for(const row of records){const p=row?.payload;if(row?.schema!==1||row?.kind!=='catalog'||p?.automationCatalog!==true||!Array.isArray(p.variants)||p.variants.length>2000||!Array.isArray(p.headerRotation?.entries)||p.headerRotation.entries.length>512)continue;
  for(const v of p.variants){if(v?.repo!==m.repository||v.revision!==m.revision||v.files?.[0]?.sha256!==m.artifactSha256||v.headerProbe?.status!=='complete')continue;const d=pinnedHeaderDescriptor(v),e=v.modelArchitectureEvidence;if(!d||!validateModelArchitectureEvidence(e)||e.repository!==m.repository||e.revision!==m.revision||e.artifactSha256!==m.artifactSha256||!headerEvidenceMatchesArtifact(e,d,{requireHeaderDigest:artifactOnlyGguf(v)})||artifactOnlyGguf(v)&&!headerOnlyArchitectureEvidence(e))continue;
   const matches=p.headerRotation.entries.filter(x=>x?.key===stableHash(d));if(matches.length!==1)continue;const entry=matches[0],digest=stableHash(e);if(entry.status!=='complete'||entry.metadataScopePolicy!==2&&!headerOnlyArchitectureEvidence(e)||!same(entry.descriptor,d)||entry.shape?.metadataComplete!==true||entry.shapeDigest!==stableHash(entry.shape)||entry.modelArchitectureEvidenceDigest!==digest||!same(entry.modelArchitectureEvidence,e))continue;found.set(digest,e);
  }
 }
 return found.size===1?{schemaVersion:1,contributionId:contribution.contributionId,model:structuredClone(found.values().next().value)}:null;
 }catch{return null;}
}
