/** Metadata-only discovery. No model weights are downloaded or executable code imported.
 * HF Hub API and local cache support; custom providers supply normalized rows.
 */
import fs from 'node:fs/promises';
import {publicEvaluationHints,sanitizePublicEvaluations,singlePublicBase} from './public-evaluation.js';
import path from 'node:path';
import {readGgufMetadata,parseGgufBuffer,fromGguf,fromConfig} from './gguf.js';
const HUB='https://huggingface.co';
const REPO=/^[\w.-]+\/[\w.-]+$/;
const SAFE_SHA=/^[a-f0-9]{40,64}$/i;
const ANCILLARY=/(?:^|[-_.\/])(?:mmproj|projector|adapter|lora|controlvector|imatrix|importance-matrix|tokenizer|vocab|mtp|draft|dspark|dflash|embed|reranker)(?:[-_.\/]|$)/i;
const SPLIT_GGUF=/^(.*)-(\d{5})-of-(\d{5})\.gguf$/i;
const SPLIT_SAFE=/^(.*)-(\d{5})-of-(\d{5})\.safetensors$/i;
const QUANT=/(?:^|[-.])((?:I?Q[1-8](?:_[A-Z0-9]+)*|MXFP4|TQ[12]_0|BF16|F16|F32|FP16|FP32|FP8|INT[248]|TERNARY|UD-IQ[1-8](?:_[A-Z0-9]+)*|UD-Q[1-8](?:_[A-Z0-9]+)*))(?=$|[-.])/i;
const bytes=f=>Number.isSafeInteger(f?.sizeBytes)&&f.sizeBytes>=0?f.sizeBytes:null;
const sum=arr=>arr.every(x=>bytes(x)!==null)?arr.reduce((n,x)=>n+x.sizeBytes,0):null;
const normalizeFile=f=>({path:f.path??f.rfilename,sizeBytes:f.size??f.sizeBytes??f.lfs?.size??null,sha256:f.lfs?.oid??f.lfs?.sha256??null});
function validFile(p){return typeof p==='string'&&p.length<4096&&!p.startsWith('/')&&!p.split('/').some(x=>x==='..'||x==='.'||!x)&&!p.includes('\\');}
function quantOf(f){return QUANT.exec(f.split('/').pop())?.[1]?.toUpperCase()??null;}
function quantLabel(f,config){const q=config?.quantization?.bits??config?.quantization_config?.bits;return quantOf(f)??(Number.isInteger(q)?'INT'+q:null);}
function isMLX(repo,config,tags=[]){return tags.includes('mlx')||config?.quantization_config?.quant_method==='mlx'||/^mlx-community\//i.test(repo);}
export function groupWeightFiles(rawFiles,{repo='',config={},tags=[],treeComplete=true}={}){
 let files=rawFiles.map(normalizeFile).filter(f=>validFile(f.path)).filter(f=>!ANCILLARY.test(f.path));
 const groups=new Map();
 for(const f of files){
  if(!/\.(gguf|safetensors)$/i.test(f.path))continue;
  const format=/\.gguf$/i.test(f.path)?'gguf':isMLX(repo,config,tags)?'mlx':'safetensors';
  const m=(format==='gguf'?SPLIT_GGUF:SPLIT_SAFE).exec(f.path);
  const id=m?format+':'+m[1]+':'+m[3]:format+':'+f.path;
  const g=groups.get(id)??{format,files:[],expectedParts:m?Number(m[3]):1,split:!!m,stem:m?m[1]:f.path};
  g.files.push({...f,part:m?Number(m[2]):1});groups.set(id,g);
 }
 const result=[];
 for(const g of groups.values()){
  g.files.sort((a,b)=>a.part-b.part||a.path.localeCompare(b.path));
  const complete=g.files.length===g.expectedParts&&g.files.every((f,i)=>f.part===i+1&&bytes(f)!==null&&bytes(f)>0)&&(!g.split||treeComplete);
  result.push({format:g.format,quantization:quantLabel(g.stem.replace(/\.(gguf|safetensors)$/i,''),config),files:g.files,weightBytes:complete?sum(g.files):null,
   complete,expectedParts:g.expectedParts,missingParts:g.expectedParts<=10000?Array.from({length:g.expectedParts},(_,i)=>i+1).filter(i=>!g.files.some(f=>f.part===i)):null,stem:g.stem});
 }
 return result.sort((a,b)=>(a.weightBytes??Infinity)-(b.weightBytes??Infinity)||a.stem.localeCompare(b.stem));
}
export function nextLink(link){
 const m=/<([^>]+)>\s*;\s*rel="?next"?/i.exec(String(link??''));if(!m)return null;
 const url=new URL(m[1],HUB);if(url.origin!==HUB||!url.pathname.startsWith('/api/models'))throw new Error('untrusted pagination link');
 return url.href;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const boundedInt=(n,def,max)=>Number.isSafeInteger(n)&&n>0?Math.min(n,max):def;
async function getJSON(url,opts){
 const {fetchImpl=fetch,maxRetries=2,wait=sleep,maxBytes=8*1024*1024}=opts;
 const cache=opts.metadataCache;
 const cached=cache?.get(url);
 if(cached&&Date.now()-cached.at<(opts.cacheTTLms??300000))return cached.value;
 let err;
 for(let i=0;i<=maxRetries;i++){
   try{
    const r=await fetchImpl(url,{headers:{accept:'application/json','user-agent':'badgr-enhanced-discovery'},redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(20000),...(opts.signal?[opts.signal]:[])])});
    if(r.url&&new URL(r.url).origin!==HUB)throw new Error('remote redirect outside HF Hub');
    if(r.status===429||r.status===503){err=new Error('Hugging Face HTTP '+r.status);if(i<maxRetries){const s=Number(r.headers?.get('retry-after'));await wait(Math.min(30000,Math.max(500,(s||2**i)*1000)));continue;}throw err;}
    if(!r.ok)throw new Error('Hugging Face HTTP '+r.status);
    const clen=Number(r.headers?.get('content-length'));if(clen>maxBytes)throw new Error('metadata response too large');
    // bounded stream reading when real fetch supplies a reader; mocks may support .json()
    let data;
    if(r.body?.getReader){const reader=r.body.getReader();let count=0,chunks=[];
      try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>maxBytes)throw new Error('metadata response too large');chunks.push(Buffer.from(value));}data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}finally{await reader.cancel().catch(()=>{});}
    }else data=await r.json();
    const value={data,next:nextLink(r.headers?.get('link'))};
    if(cache){cache.set(url,{at:Date.now(),value});while(cache.size>128)cache.delete(cache.keys().next().value);}
    return value;
   }catch(e){err=e;if(!/HTTP (429|503)/.test(e.message))throw e;}
 }
 throw err;
}
async function paginate(start,opts,maxPages){
 let url=start,rows=[],seen=new Set(),pages=0;
 while(url&&pages<maxPages){if(seen.has(url))throw new Error('repeated HF pagination link');seen.add(url);
   const {data,next}=await getJSON(url,opts);if(!Array.isArray(data))throw new Error('malformed HF listing');
   rows.push(...data);pages++;url=next;
 }
 return {rows,pages,complete:!url,next:url};
}
const encodedRepo=repo=>{if(!REPO.test(repo)||repo.includes('..'))throw new Error('invalid repository');return repo.split('/').map(encodeURIComponent).join('/');};
function baseOf(data){const tags=data.tags??[];return data.cardData?.base_model??tags.map(t=>/^base_model:(?:(?:quantized|finetune|merge|adapter):)?(.+)$/.exec(t)?.[1]).find(Boolean)??null;}
function shapeFromHub(data,config){
 const shape=fromConfig(config??data.config??{});
 const gg=data.gguf??{};
 return {...shape,architecture:gg.architecture??shape.architecture,contextLength:gg.context_length??shape.contextLength,totalParameters:gg.total??data.safetensors?.total??null};
}
export async function fetchRemoteGgufHeader(repo,revision,file,opts={}){
 if(!SAFE_SHA.test(revision)||!validFile(file)||!/\.gguf$/i.test(file))throw new Error('GGUF metadata probe requires immutable revision and safe file path');
 const limit=boundedInt(opts.maxHeaderBytes,1024*1024,8*1024*1024);
 const expectedBytes=opts.expectedBytes;
 if(expectedBytes!==undefined&&(!Number.isSafeInteger(expectedBytes)||expectedBytes<24))throw Error('Invalid expected artifact byte length');
 let url=HUB+'/'+encodedRepo(repo)+'/resolve/'+revision+'/'+file.split('/').map(encodeURIComponent).join('/');
 const fetchImpl=opts.fetchImpl??fetch;
 for(let i=0;i<5;i++){
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||!(parsed.hostname==='huggingface.co'||parsed.hostname.endsWith('.huggingface.co')||parsed.hostname.endsWith('.hf.co')||parsed.hostname.endsWith('.xethub.hf.co')))throw new Error('untrusted artifact redirect');
  const r=await fetchImpl(url,{headers:{Range:'bytes=0-'+(limit-1)},redirect:'manual',signal:AbortSignal.any([AbortSignal.timeout(20000),...(opts.signal?[opts.signal]:[])])});
  if(r.status>=300&&r.status<400){const to=r.headers.get('location');await r.body?.cancel().catch(()=>{});if(!to)throw new Error('missing artifact location');url=new URL(to,url).href;continue;}
  const range=/^bytes 0-(\d+)\/(\d+|\*)$/.exec(r.headers.get('content-range')??'');
  if(r.status!==206||!range||Number(range[1])+1>limit||expectedBytes!==undefined&&(Number(range[2])!==expectedBytes||Number(range[1])+1>expectedBytes)){await r.body?.cancel().catch(()=>{});throw new Error('server did not honor bounded Range request');}
  const reader=r.body?.getReader();if(!reader)throw new Error('stream unavailable');let n=0,buf=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit)throw new Error('GGUF header response exceeds bound');buf.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  if(n!==Number(range[1])+1)throw new Error('truncated GGUF range');
  return parseGgufBuffer(Buffer.concat(buf));
 }
 throw new Error('too many artifact redirects');
}
/** Read only an explicitly selected immutable single-file descriptor. The
 * publisher's LFS SHA is checked freshly from the exact revision; it is not
 * a checksum of the returned prefix, which never authorizes loading weights. */
export function manualHeaderDescriptor(v){
 const f=v?.files?.[0];
 if(v?.source!=='huggingface'||v.format!=='gguf'||v.complete!==true||v.gated===true||v.private===true||v.split===true||v.files?.length!==1||
   typeof v.repo!=='string'||!REPO.test(v.repo)||v.repo.includes('..')||!SAFE_SHA.test(v.revision??'')||
   !validFile(f?.path)||!f.path.endsWith('.gguf')||SPLIT_GGUF.test(f.path)||ANCILLARY.test(f.path)||
   !Number.isSafeInteger(v.weightBytes)||v.weightBytes<24||f.sizeBytes!==v.weightBytes||!(/^[a-f0-9]{64}$/i.test(f.sha256??''))||
   v.stem!==f.path||v.id!==v.repo+'@'+v.revision+':'+v.stem)return null;
 return {repo:v.repo,revision:v.revision,filename:f.path,sha256:f.sha256.toLowerCase(),bytes:v.weightBytes};
}
export async function fetchManualPinnedGgufHeader(v,{fetchImpl=fetch,signal,timeoutMs=20000}={}){
 const d=manualHeaderDescriptor(v);
 if(!d)throw Error('Exact public selected GGUF descriptor required');
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>20000)throw Error('Invalid selected metadata timeout');
 const deadline=AbortSignal.any([AbortSignal.timeout(timeoutMs),...(signal?[signal]:[])]);
 const opts={fetchImpl,signal:deadline,maxRetries:0,maxBytes:8*2**20,maxHeaderBytes:8*2**20,expectedBytes:d.bytes};
 deadline.throwIfAborted();
 const info=(await getJSON(HUB+'/api/models/'+encodedRepo(d.repo)+'/revision/'+d.revision+'?blobs=true',opts)).data;
 const rows=Array.isArray(info?.siblings)?info.siblings.filter(x=>(x.path??x.rfilename)===d.filename):[];
 const f=rows.length===1?normalizeFile(rows[0]):null;
 if(info?.sha!==d.revision||info?.id!==d.repo||info?.private!==false||info?.gated!==false||!f||typeof f.sha256!=='string'||f.sha256.toLowerCase()!==d.sha256||f.sizeBytes!==d.bytes||rows[0].lfs?.size!==undefined&&rows[0].lfs.size!==d.bytes)throw Error('Selected immutable publisher metadata differs from catalog');
 deadline.throwIfAborted();
 const header=await fetchRemoteGgufHeader(d.repo,d.revision,d.filename,opts);
 deadline.throwIfAborted();
 return header;
}
export async function discoverHfRepo(repo,opts={}){
 const id=encodedRepo(repo);
 const info=(await getJSON(HUB+'/api/models/'+id+'?blobs=true',opts)).data;
 if(!info||typeof info!=='object'||Array.isArray(info))throw new Error('invalid HF repository metadata');
 const revision=SAFE_SHA.test(info.sha??'')?info.sha:null;
 const rev=revision??'main';
 let files=Array.isArray(info.siblings)?info.siblings:[];
 let treeComplete=false;
 if(!info.gated&&!info.private){
  const tree=await paginate(HUB+'/api/models/'+id+'/tree/'+encodeURIComponent(rev)+'?recursive=true&expand=false&limit=1000',opts,boundedInt(opts.maxTreePages,20,100));
  files=tree.rows.filter(f=>f.type==='file'||f.type===undefined);treeComplete=tree.complete;
 }
 let config=null;
 if(!info.gated&&!info.private&&opts.enrich!==false&&files.some(f=>(f.path??f.rfilename)==='config.json')){
   try{config=(await getJSON(HUB+'/'+id+'/raw/'+encodeURIComponent(rev)+'/config.json',{...opts,maxBytes:1024*1024})).data;}catch{/* unknown shape remains unknown */}
 }
 const base=singlePublicBase(baseOf(info));
 let qualityHints=publicEvaluationHints(info,{repo});
 // Optional source-config read when GGUF repo omitted architecture shape. No model repository code.
 if(!config&&opts.enrichBaseConfig===true&&typeof base==='string'&&REPO.test(base)&&!info.private&&!info.gated){
  try{const bi=(await getJSON(HUB+'/api/models/'+encodedRepo(base),opts)).data;
    if(SAFE_SHA.test(bi?.sha??'')&&!bi.private&&!bi.gated){
      qualityHints=[...qualityHints,...publicEvaluationHints(bi,{repo:base,subject:'declared-base'})];
      config=(await getJSON(HUB+'/'+encodedRepo(base)+'/raw/'+bi.sha+'/config.json',{...opts,maxBytes:1024*1024})).data;
      config={...config,_metadataSource:'base-model-config@'+bi.sha};
    }
  }catch{/* unknown */}
 }
 qualityHints=sanitizePublicEvaluations(qualityHints,{repo,revision,baseModel:base});
 const shape=shapeFromHub(info,config);if(config?._metadataSource)shape.metadataSource=config._metadataSource;
 const variants=groupWeightFiles(files,{repo,config:config??info.config,tags:info.tags,treeComplete});
 const enriched=[];let headerProbes=0;
 const headerTarget=Number.isFinite(opts.headerTargetBytes)&&opts.headerTargetBytes>0?opts.headerTargetBytes:null;
 const probeOrder=headerTarget?variants.filter(v=>v.format==='gguf'&&v.complete&&v.files?.length===1&&v.weightBytes<=(opts.headerCeilingBytes??headerTarget))
    .sort((a,b)=>Math.abs(Math.log(a.weightBytes/headerTarget))-Math.abs(Math.log(b.weightBytes/headerTarget))||String(a.stem).localeCompare(String(b.stem))):variants;
 const probeSet=new Set(probeOrder.filter(v=>v.format==='gguf'&&v.complete).slice(0,opts.maxHeaderProbes??probeOrder.length));
 // GGUF headers, optional and explicitly bounded. Never downloads an entire model.
 for(const v of variants){
  let vshape=shape;
  if(opts.enrichGgufHeaders===true&&probeSet.has(v)&&headerProbes<(opts.maxHeaderProbes??Infinity)&&v.format==='gguf'&&revision&&v.complete&&!info.gated&&!info.private&&v.files[0]?.path){
   headerProbes++;try{const header=await fetchRemoteGgufHeader(repo,revision,v.files[0].path,opts);vshape={...shape,...Object.fromEntries(Object.entries(fromGguf(header)).filter(([,val])=>val!==null&&val!==undefined))};}catch{/* repository metadata survives unavailable header */}
  }
  enriched.push({...v,shape:vshape});
 }
 return {repo,revision,source:'huggingface',publicEvaluationHints:qualityHints,baseModel:baseOf(info),publisher:repo.split('/')[0],license:info.cardData?.license??info.tags?.find(t=>t.startsWith('license:'))?.slice(8)??null,
  createdAt:info.createdAt??null,modifiedAt:info.lastModified??null,downloads:info.downloads??null,likes:info.likes??null,gated:!!info.gated,private:!!info.private,pipeline:info.pipeline_tag??null,
  totalParameters:shape.totalParameters,activeParameters:null,toolCalling:info.tags?.some(t=>/^(tool-calling|function-calling)$/.test(t))?'declared':null,
  reasoning:info.tags?.includes('reasoning')?'declared':null,multimodal:/image-text|any-to-any|audio-text/.test(info.pipeline_tag??'')?'declared':null,chatTemplate:info.gguf?.chat_template?'declared':null,
  treeComplete,shape,variants:enriched.map(v=>({...v,repo,revision,publicEvaluationHints:qualityHints,baseModel:baseOf(info),publisher:repo.split('/')[0],license:info.cardData?.license??info.tags?.find(t=>t.startsWith('license:'))?.slice(8)??null,
    createdAt:info.createdAt??null,modifiedAt:info.lastModified??null,downloads:info.downloads??null,likes:info.likes??null,pipeline:info.pipeline_tag??null,
    totalParameters:shape.totalParameters,activeParameters:null,toolCalling:info.tags?.some(t=>/^(tool-calling|function-calling)$/.test(t))?'declared':null,
    reasoning:info.tags?.includes('reasoning')?'declared':null,multimodal:/image-text|any-to-any|audio-text/.test(info.pipeline_tag??'')?'declared':null,
    chatTemplate:info.gguf?.chat_template?'declared':null,source:'huggingface',id:repo+'@'+(revision??'unresolved')+':'+v.stem,
    urls:revision&&!info.gated&&!info.private?v.files.map(f=>HUB+'/'+id+'/resolve/'+revision+'/'+f.path.split('/').map(encodeURIComponent).join('/')):[],gated:!!info.gated}))};
}
export async function discoverHuggingFace(opts={}){
 const {query='',maxPages=3,pageSize=100,maxRepos=25,sort='lastModified',formats=['gguf','mlx'],repositories=[],since=null,pipelineTag=null}=opts;
 const byId=new Map(),pagination=[],errors=[],laneRepos=new Map();
 for(const repo of repositories){if(REPO.test(repo))byId.set(repo,{id:repo});}
 for(const format of formats){
  if(!['gguf','mlx','safetensors'].includes(format))continue;
  const orders=sort==='auto'?['lastModified','downloads']:[sort],lists=[];
  const lanes=Array.isArray(opts.searchLanes)&&opts.searchLanes.length>0?opts.searchLanes.slice(0,10):orders.map(sort=>({sort,query,pageSize,maxPages}));
  for(const lane of lanes){
   const order=lane.sort,q=lane.query??query,laneKey=typeof lane.key==='string'?lane.key:null;
   if(!['lastModified','downloads','likes','trendingScore','createdAt'].includes(order)||typeof q!=='string'||q.length>160){errors.push({provider:'huggingface',format,error:'invalid search lane'});continue;}
   const p=new URLSearchParams({filter:format,sort:order,direction:'-1',limit:String(boundedInt(lane.pageSize,100,1000))});if(q)p.set('search',q);if(pipelineTag)p.set('pipeline_tag',pipelineTag);
   if(typeof lane.cursor==='string'&&lane.cursor.length<=16000)p.set('cursor',lane.cursor);
   try{const result=await paginate(HUB+'/api/models?'+p,opts,boundedInt(lane.maxPages,3,100));
    const nextCursor=result.next?new URL(result.next).searchParams.get('cursor'):null;
    const repos=result.rows.map(m=>m.id??m.modelId).filter(repo=>REPO.test(repo??''));
    if(laneKey)laneRepos.set(laneKey,repos);
    pagination.push({format,sort:order,query:q,laneKey,pages:result.pages,complete:result.complete,next:result.next,nextCursor});lists.push(result.rows);
   }catch(e){errors.push({provider:'huggingface',format,sort:order,query:q,laneKey,error:e.message});
    pagination.push({format,sort:order,query:q,laneKey,failed:true,invalidCursor:!!lane.cursor&&/HTTP (400|404|422)/.test(e.message)});
   }
  }
  // Round-robin preserves fresh releases and well-used repositories within the same cap.
  const max=Math.max(0,...lists.map(x=>x.length));
  for(let i=0;i<max;i++)for(const list of lists){const m=list[i];if(!m)continue;const repo=m.id??m.modelId;if(REPO.test(repo??'')&&!m.private&&(!since||!m.lastModified||Date.parse(m.lastModified)>=Date.parse(since)))byId.set(repo,m);}
 }
 const ids=[...byId.keys()].slice(0,boundedInt(maxRepos,25,1000));
 const repos=[];
 for(let i=0;i<ids.length;i+=4){
  const batch=await Promise.allSettled(ids.slice(i,i+4).map(id=>discoverHfRepo(id,opts)));batch.forEach((b,j)=>{if(b.status==='fulfilled')repos.push(b.value);else errors.push({repo:ids[i+j],error:b.reason.message});});
 }
 const success=new Set(repos.map(r=>r.repo));
 for(const p of pagination){if(p.laneKey&&!p.failed){const listed=laneRepos.get(p.laneKey)??[];
    // Skip only known filtering decisions; failed or unprocessed relevant repos must not be lost.
    p.processed=listed.every(id=>!byId.has(id)||success.has(id));}}
 return {repositories:repos,variants:repos.flatMap(r=>r.variants),pagination,discoveredRepositories:byId.size,processedRepositories:ids.length,incomplete:ids.length<byId.size||pagination.some(p=>!p.complete)||errors.length>0,errors};
}
async function localScan(root,{maxFiles=20000,maxDepth=12}={}){
 const out=[];let incomplete=false,visited=0;
 async function walk(dir,depth){
   if(depth>maxDepth||out.length>=maxFiles||visited>=maxFiles*10){incomplete=true;return;}
   let entries;try{entries=await fs.readdir(dir,{withFileTypes:true});}catch{return;}
   for(const ent of entries){
     if(out.length>=maxFiles||visited++>=maxFiles*10){incomplete=true;return;}
     if(ent.name.startsWith('.')||ent.name==='blobs'||ent.name==='refs')continue;
     const full=path.join(dir,ent.name);
     if(ent.isDirectory())await walk(full,depth+1);
     else if(ent.isFile()||ent.isSymbolicLink()){
       if(!/\.(gguf|safetensors)$/i.test(ent.name))continue;
       // HF snapshots are symlinks to immutable cache blobs. Accept only within explicitly scanned root.
       try{const target=await fs.realpath(full),relative=path.relative(root,target);if(relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative))continue;
        const st=await fs.stat(target);if(st.isFile())out.push({path:full,sizeBytes:st.size});}catch{/* incomplete download */}
     }
   }
 }
 const base=await fs.realpath(root);await walk(base,0);return {files:out,incomplete};
}
export async function discoverLocalModels(roots=[],opts={}){
 const variants=[],errors=[];const seen=new Set();
 for(const root of roots){
  try{
   const actual=await fs.realpath(root),res=await localScan(actual,opts),byDir=new Map();
   for(const f of res.files){const dir=path.dirname(f.path),lst=byDir.get(dir)??[];lst.push({...f,path:path.basename(f.path)});byDir.set(dir,lst);}
   for(const [dir,files] of byDir){
    let config={};try{const file=path.join(dir,'config.json'),target=await fs.realpath(file),relative=path.relative(actual,target);if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw new Error('outside selected root');const st=await fs.stat(target);if(st.size<=1024*1024)config=JSON.parse(await fs.readFile(target,'utf8'));}catch{}
    const rel=path.relative(actual,dir).split(path.sep).join('/'),match=/models--([^/]+)--([^/]+)\/snapshots\/([a-f0-9]{40,64})(?:\/|$)/i.exec(rel);
    const repo=match?match[1]+'/'+match[2]:path.basename(dir),revision=match?.[3]??null;
    const tags=opts.mlxRoots?.some(r=>path.resolve(r)===path.resolve(root))?['mlx']:[];
    for(const v of groupWeightFiles(files,{repo,config,tags,treeComplete:!res.incomplete})){
      const absoluteFiles=v.files.map(f=>({...f,path:path.join(dir,f.path)}));
      const realFiles=await Promise.all(absoluteFiles.map(f=>fs.realpath(f.path)));
      absoluteFiles.forEach((f,i)=>{const b=path.basename(realFiles[i]);if(/^[a-f0-9]{64}$/i.test(b)&&realFiles[i].includes(path.sep+'blobs'+path.sep))f.sha256=b;});
      const key=realFiles.join('|');if(seen.has(key))continue;seen.add(key);
      let shape=fromConfig(config);
      let headerWarning=null;
      if(v.format==='gguf'){try{const h=await readGgufMetadata(absoluteFiles[0].path);shape=fromGguf(h);headerWarning=h.warning;}catch(e){errors.push({model:v.stem,error:e.message});v.complete=false;v.weightBytes=null;headerWarning=e.message;}}
      variants.push({...v,files:absoluteFiles,id:repo+'@'+(revision??'local')+':'+v.stem,repo,revision,installed:v.complete,source:'local',shape,headerWarning});
    }
   }
   if(res.incomplete)errors.push({root,error:'local scan budget exceeded'});
  }catch(e){errors.push({root,error:e.message});}
 }
 return {variants,errors,incomplete:errors.length>0};
}
// Local Ollama content-addressed manifests. Caller explicitly supplies a models root.
// Never inspect process env, credentials, or download registry blobs.
export async function discoverOllamaManifests(roots=[],{maxManifests=10000}={}){
 const variants=[],errors=[];
 for(const requestedRoot of roots){
  try{
   const root=await fs.realpath(requestedRoot), manifestRoot=path.join(root,'manifests'),blobs=path.join(root,'blobs');
   const manifestReal=await fs.realpath(manifestRoot),blobReal=await fs.realpath(blobs);
   const contained=(child,parent)=>{const rel=path.relative(parent,child);return rel!==''&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);};
   if(!contained(manifestReal,root)||!contained(blobReal,root))throw new Error('manifest or blob store outside selected root');
   const max=boundedInt(maxManifests,10000,50000);let count=0,visited=0;
   async function walk(dir,depth){
    if(depth>10||count>=max||visited>=max*10)return;
    for(const entry of await fs.readdir(dir,{withFileTypes:true})){
      if(count>=max||visited++>=max*10)return;
      if(entry.isSymbolicLink())continue;
      const file=path.join(dir,entry.name);
      if(entry.isDirectory()){await walk(file,depth+1);continue;}
      if(!entry.isFile())continue;count++;
      try{
       const st=await fs.stat(file);if(st.size>1024*1024)throw new Error('manifest too large');
       const raw=JSON.parse(await fs.readFile(file,'utf8')),layers=raw.layers;
       if(!Array.isArray(layers)||layers.length>512)throw new Error('malformed Ollama manifest');
       const parts=path.relative(manifestReal,file).split(path.sep);
       if(parts.length<3)throw new Error('manifest path is not a model tag');
       const tag=parts.pop(),repo=parts.join('/'),name=repo+':'+tag;
       const weights=layers.filter(l=>l?.mediaType==='application/vnd.ollama.image.model');
       if(weights.length!==1)throw new Error('Ollama manifest has unsupported model-layer count');
       let complete=true, auxiliaryBytes=0, shape={},quantization=null;
       const entries=[];
       for(const l of layers.filter(v=>/application\/vnd\.ollama\.image\.(model|projector|adapter)$/.test(v?.mediaType??''))){
        if(!/^sha256:[a-f0-9]{64}$/i.test(l.digest??'')){complete=false;continue;}
        const ref=path.join(blobReal,l.digest.replace(':','-'));let b=null;
        try{const real=await fs.realpath(ref);if(!contained(real,blobReal))throw new Error('blob path outside selected store');const bstat=await fs.stat(real);if(bstat.isFile())b={path:real,sizeBytes:bstat.size,sha256:l.digest.slice(7),mediaType:l.mediaType};}catch{}
        if(!b||!Number.isSafeInteger(l.size)||l.size!==b.sizeBytes){complete=false;continue;}
        entries.push(b);
        if(l===weights[0]){try{const h=await readGgufMetadata(b.path);shape=fromGguf(h);quantization=h.kv['general.file_type']===undefined?null:'gguf-type-'+h.kv['general.file_type'];}catch{complete=false;}}
        else auxiliaryBytes+=b.sizeBytes;
       }
       const weight=entries.find(b=>b.mediaType==='application/vnd.ollama.image.model');
       variants.push({id:name,repo,tag,revision:weights[0].digest??null,format:'ollama',weightBytes:complete&&weight?weight.sizeBytes+auxiliaryBytes:null,
        auxiliaryBytes,quantization,shape,files:entries,installed:complete,complete,source:'ollama-manifest'});
      }catch(e){errors.push({manifest:path.relative(manifestReal,file),error:e.message});}
    }
   }
   await walk(manifestReal,0);
   if(count>=max||visited>=max*10)errors.push({source:'ollama-manifest',error:'manifest scan budget exceeded'});
  }catch(e){errors.push({source:'ollama-manifest',error:e.message});}
 }
 return {variants,errors,incomplete:errors.length>0};
}

export async function discoverOllama({url='http://127.0.0.1:11434',fetchImpl=fetch}={}){
 // Local service only; do not forward auth or arbitrary URLs.
 const u=new URL(url);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||!['http:','https:'].includes(u.protocol)||u.username||u.password)throw new Error('Ollama discovery requires loopback endpoint');
 const r=await fetchImpl(new URL('/api/tags',u),{redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw new Error('Ollama HTTP '+r.status);
 const data=await r.json();if(!Array.isArray(data.models))throw new Error('invalid Ollama tags');
 return data.models.map(m=>({id:m.name,repo:m.name,revision:m.digest??null,format:'ollama',weightBytes:m.size??null,quantization:m.details?.quantization_level??null,shape:{architecture:m.details?.family??null},source:'ollama',installed:true,complete:true,files:[],modifiedAt:m.modified_at??null}));
}
export function groupVariants(variants){
 const groups=new Map();
 for(const v of variants){const label=v.baseModel??v.repo??v.id,key=Array.isArray(label)?JSON.stringify(label):String(label);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);}
 // Group quantizations by underlying model while retaining every publisher and
 // revision. Size/name equality is never taken as proof of identical content.
 return [...groups.values()].map(group=>({baseModel:group[0].baseModel??group[0].repo??group[0].id,
   formats:[...new Set(group.map(v=>v.format))],quantizations:[...new Set(group.map(v=>v.quantization))],
   variants:group.sort((a,b)=>(a.weightBytes??Infinity)-(b.weightBytes??Infinity)||String(a.id).localeCompare(String(b.id)))}));
}
export async function discoverModels(options={}){
 let cache=options.metadataCache??new Map();
 if(options.metadataCachePath){try{const st=await fs.stat(options.metadataCachePath);if(st.size<=16*1024*1024){const a=JSON.parse(await fs.readFile(options.metadataCachePath,'utf8'));if(Array.isArray(a))cache=new Map(a.filter(([k,v])=>typeof k==='string'&&k.startsWith(HUB)&&Number.isFinite(v?.at)).slice(-128));}}catch{}}
 options={...options,metadataCache:cache};
 const variants=[],errors=[],sources=[];
 if(options.huggingFace!==false){const h=await discoverHuggingFace(options);variants.push(...h.variants);errors.push(...h.errors);sources.push({source:'huggingface',pagination:h.pagination,incomplete:h.incomplete,repositories:h.discoveredRepositories});}
 if(options.localRoots?.length||options.mlxRoots?.length){const l=await discoverLocalModels([...new Set([...(options.localRoots??[]),...(options.mlxRoots??[])])],options);variants.push(...l.variants);errors.push(...l.errors);sources.push({source:'local',incomplete:l.incomplete});}
 if(options.ollamaRoots?.length){const l=await discoverOllamaManifests(options.ollamaRoots,options);variants.push(...l.variants);errors.push(...l.errors);sources.push({source:'ollama-manifest',incomplete:l.incomplete});}
 if(options.ollama){try{variants.push(...await discoverOllama(options));sources.push({source:'ollama',incomplete:false});}catch(e){errors.push({source:'ollama',error:e.message});}}
 for(const [name,p] of Object.entries(options.providers??{})){try{const rows=await p(options);if(!Array.isArray(rows))throw new Error('invalid provider response');variants.push(...rows.map(v=>({...v,source:name})));sources.push({source:name,incomplete:false});}catch(e){errors.push({source:name,error:e.message});}}
 if(options.metadataCachePath){try{const tmp=options.metadataCachePath+'.tmp-'+process.pid;await fs.mkdir(path.dirname(options.metadataCachePath),{recursive:true});const value=JSON.stringify([...cache]);if(Buffer.byteLength(value)<=16*1024*1024){await fs.writeFile(tmp,value,{mode:0o600});await fs.rename(tmp,options.metadataCachePath);}}catch(e){errors.push({source:'metadata-cache',error:e.code??'cache write failed'});}}
 return {schemaVersion:1,createdAt:new Date().toISOString(),variants,groups:groupVariants(variants),sources,errors,incomplete:errors.length>0||sources.some(s=>s.incomplete)};
}
