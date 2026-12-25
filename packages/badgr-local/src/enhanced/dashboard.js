import http from 'node:http';
import fs from 'node:fs/promises';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import { openStore } from './store.js';
import {archivedModelCards} from './dashboard/model-card.js';
const assets=new Map([['/','index.html'],['/app.js','app.js'],['/automation-ui.js','automation-ui.js'],['/matrix-ui.js','matrix-ui.js'],['/engine-ui.js','engine-ui.js'],['/matrix.css','matrix.css'],['/presentation.js','presentation.js'],['/model-card.js','model-card.js'],['/simulator-ui.js','simulator-ui.js'],['/charts.js','charts.js'],['/style.css','style.css']]);
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
const enc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function csvRecords(records){
  const cell=v=>{
    let s=typeof v==='object'?JSON.stringify(v):String(v??'');
    // Prevent spreadsheet formula execution on imported, untrusted text.
    if(/^[=+@\-\t\r]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  return ['id,kind,at,payload',...records.map(r=>[r.id,r.kind,r.at,r.payload].map(cell).join(','))].join('\r\n')+'\r\n';
}
export function htmlReport(records){
  return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Badgr private benchmark report</title><style>body{color:#f8fafc;background:radial-gradient(ellipse at top right,#142b60,transparent 55%),#0b101a;font:16px system-ui;max-width:80rem;margin:2rem auto;padding:1rem}h1{font-weight:900;letter-spacing:-1px;text-transform:uppercase;color:#7dd3fc}details{background:#111827;border:1px solid #263247;border-radius:12px;padding:14px;margin:12px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0b101a;color:#f8fafc;padding:1rem}summary{font-weight:800;color:#7dd3fc}</style><h1>Badgr private benchmark report</h1><p>Stored observations and estimates retain their record type. Do not share raw traces without review.</p>'+records.map(r=>'<details><summary>'+enc(r.kind+' · '+r.at+' · '+r.id)+'</summary><pre>'+enc(JSON.stringify(r.payload,null,2))+'</pre></details>').join('')+'</html>';
}
export function markdownReport(records){
  const clean=s=>String(s).replace(/\|/g,'\\|').replace(/[\r\n]/g,' ');
  return '# Badgr private benchmark report\n\n| Kind | UTC time | Record ID |\n|---|---|---|\n'+records.map(r=>'| '+[r.kind,r.at,r.id].map(clean).join(' | ')+' |').join('\n')+'\n\nDetailed raw observations remain in JSON.\n';
}
export function svgReport(records){
  const kinds=[...new Set(records.map(r=>r.kind))];
  const max=Math.max(1,...kinds.map(k=>records.filter(r=>r.kind===k).length));
  return '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+(100+48*kinds.length)+'" viewBox="0 0 900 '+(100+48*kinds.length)+'"><rect width="100%" height="100%" fill="#0b101a"/><g fill="#e9f2ff" font-family="system-ui,sans-serif"><text x="36" y="44" font-size="24" font-weight="bold">Badgr · Stored record inventory</text><text x="36" y="70" font-size="13">Counts only; not a performance comparison.</text>'+kinds.map((k,i)=>{const n=records.filter(r=>r.kind===k).length,y=90+i*48;return '<text x="36" y="'+(y+20)+'" font-size="15">'+enc(k)+'</text><rect x="240" y="'+y+'" width="'+(580*n/max)+'" height="26" fill="#38bdf8" rx="5"/><text x="850" y="'+(y+20)+'" text-anchor="end" font-size="14">'+n+'</text>';}).join('')+'</g></svg>';
}
export async function createDashboard({dir,port=8765,demo=false,automationApi}={}){
  if(!Number.isInteger(port)||port<0||port>65535)throw new Error('Invalid port');
  const store=await openStore(dir);
  let actualPort=null;
  const token=randomBytes(32).toString('hex');
  let job={active:false},jobController=null,jobPromise=null,discovering=false,engineInventoryCache=null,engineInventoryPromise=null;
  const sendJson=(reply,status,data)=>reply(status,'application/json',JSON.stringify(data));
  const authorized=req=>{
    const candidate=req.headers['x-badgr-token'];
    return typeof candidate==='string'&&/^[a-f0-9]{64}$/.test(candidate)&&timingSafeEqual(Buffer.from(candidate),Buffer.from(token))&&
      ['http://127.0.0.1:'+actualPort,'http://localhost:'+actualPort].includes(req.headers.origin)&&
      req.headers['content-type']?.split(';')[0]==='application/json';
  };
  async function body(req){
    const chunks=[];let n=0;
    for await(const part of req){n+=part.length;if(n>16384)throw Error('Request body too large');chunks.push(part);}
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Expected object');
    return data;
  }
  const server=http.createServer(async(req,res)=>{
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
    const reply=(status,type,data)=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(data);};
    try{
      if(!['127.0.0.1:'+actualPort,'localhost:'+actualPort].includes(req.headers.host))return reply(403,'text/plain','Forbidden host');
      if(req.headers.origin&&!['http://127.0.0.1:'+actualPort,'http://localhost:'+actualPort].includes(req.headers.origin))return reply(403,'text/plain','Forbidden origin');
      const url=new URL(req.url,'http://127.0.0.1');
      if(url.pathname.startsWith('/api/automation/')){
        const action=url.pathname.slice('/api/automation/'.length);
        if(demo){
          if(req.method!=='GET')return sendJson(reply,403,{error:'Automation is disabled in demonstration mode'});
          if(action==='status')return sendJson(reply,200,{active:false,automation:{settings:{enabled:false,mode:'automatic',fitPolicy:'safe-fit',benchmarkMode:'agent',discoveryRepos:12,discoveryPages:1,intervalHours:24,retention:'keep-best',runtime:'auto',maxModelGiB:8,maxMemoryGiB:8,ssdMode:'off',maxSsdGiB:1,ssdCachePath:'',maxCandidates:3,allowDownloads:false,localOnly:false,binary:'llama-server',modelRoots:[],sandboxImage:'auto',maxDownloadGiB:8,maxRunMinutes:60,contextTokens:4096,allowMissingTemperature:false},runtime:'fictional CUDA',completed:3,archives:[{status:'fictional completed cycle',finishedAt:'2026-01-01T12:00:00Z',best:{model:'Example Balanced 8B'},results:[{model:'Example Balanced 8B',status:'fictional completed',correctTasksPerMinute:5.25}]}]}});
          if(action==='preview')return sendJson(reply,200,{candidates:[{id:'fictional-1',model:'Example Tiny 2B',quantization:'Q4_K_M',bytes:1.2*2**30,installed:true,eligible:true},{id:'fictional-2',model:'Example New 7B',quantization:'Q4_K_M',bytes:4.4*2**30,source:'Fictional catalog',eligible:true},{id:'fictional-3',model:'Example Balanced 8B',quantization:'Q4_K_M',bytes:4.96*2**30,eligible:false,reason:'Example: already benchmarked'},{id:'fictional-4',model:'Example Large 70B',quantization:'Q4_K_M',bytes:42*2**30,eligible:false,reason:'Example: exceeds memory budget'}]});
          return sendJson(reply,403,{error:'Automation is disabled in demonstration mode'});
        }
        const {getAutomationStatus,configureAutomation,previewAutomation,runAutomation,watchAutomation}=automationApi??await import('./automation.js');
        if(req.method==='GET'){
          if(action==='status')return sendJson(reply,200,{token,automation:await getAutomationStatus({home:dir,store}),active:job.active||discovering,job});
          if(action==='preview')return sendJson(reply,200,await previewAutomation({home:dir,store,refresh:false}));
          return sendJson(reply,405,{error:'POST required'});
        }
        if(req.method!=='POST')return sendJson(reply,405,{error:'Unsupported method'});
        if(!authorized(req))return sendJson(reply,403,{error:'Local authorization required'});
        const data=await body(req);
        if(action==='cancel'){
          if(jobController)jobController.abort();
          return sendJson(reply,200,{cancelRequested:Boolean(jobController)});
        }
        if(job.active||discovering)return sendJson(reply,409,{error:'Another automation operation is active'});
        if(action==='settings'){
          const allowed=new Set(['mode','intervalHours','retention','ownedCachePolicy','runtime','minModelGiB','maxModelGiB','maxMemoryGiB','cudaLoadMarginMiB','ssdMode','maxSsdGiB','ssdCachePath','maxCandidates','query','enabled','binary','modelRoots','sandboxImage','maxDownloadGiB','maxRunMinutes','contextTokens','maxContextTokens','benchmarkMode','fitPolicy','discoveryRepos','discoveryPages','localOnly','allowDownloads','allowMissingTemperature','researchMode','researchKnobs','maxResearchConfigs','promotionMode','promotionProtocol','practicalFollowup','practicalFollowupCases','promotionCases','promotionMinStrict','promotionMinCorrectPerMinute','maxJobMinutes','aiResearch','aiModel','aiDailyCallLimit','aiJudge','aiJudgeModel','aiJudgeCases','policyMode','policyModel','policyDailyCallLimit','maxPendingDownloads','stabilizationSeconds','stabilizationWaitSeconds','deleteTerminalFailures','stagedStudy','stagedStudyHours','stagedStudyMinutes','domainStudy','domainStudyPolicy','domainCases','domainMinutes','domainTier','professionalCases','domainResume','domainBackfill','domainBackfillReacquire']);
          if(Object.keys(data).some(k=>!allowed.has(k)))return sendJson(reply,400,{error:'Unsupported preference'});
          return sendJson(reply,200,await configureAutomation({home:dir,updates:data}));
        }
        if(action==='discover'){
          discovering=true;jobController=new AbortController();
          try{return sendJson(reply,200,await previewAutomation({home:dir,store,refresh:true,signal:jobController.signal}));}
          finally{discovering=false;jobController=null;}
        }
        if(action==='watch'){
          const state=await getAutomationStatus({home:dir,store});
          if(job.active||discovering)return sendJson(reply,409,{error:'Another automation operation is active'});
          if(!state.settings?.enabled||state.settings.mode!=='automatic')return sendJson(reply,409,{error:'Enable automatic mode in preferences before starting session scheduling'});
          jobController=new AbortController();job={active:true,watching:true,startedAt:new Date().toISOString()};
          const signal=jobController.signal;
          jobPromise=Promise.resolve().then(()=>watchAutomation({home:dir,store,signal,onCycle:result=>{job={...job,result};}}))
            .then(()=>{job={...job,active:false,watching:false};},e=>{job={...job,active:false,watching:false,error:e.message};})
            .finally(()=>{jobController=null;jobPromise=null;});
          return sendJson(reply,202,{accepted:true});
        }
        if(action==='run'){
          if(Object.keys(data).some(k=>!['force','modelId'].includes(k))||(data.modelId!==undefined&&(typeof data.modelId!=='string'||data.modelId.length>1024)))return sendJson(reply,400,{error:'Invalid run options'});
          jobController=new AbortController();job={active:true,startedAt:new Date().toISOString()};
          jobPromise=Promise.resolve().then(()=>runAutomation({home:dir,store,force:data.force===true,modelId:data.modelId,signal:jobController.signal}))
            .then(result=>{job={...job,active:false,result};},e=>{job={...job,active:false,error:e.message};})
            .finally(()=>{jobController=null;jobPromise=null;});
          return sendJson(reply,202,{accepted:true});
        }
        return sendJson(reply,404,{error:'Unknown automation action'});
      }
      if(req.method!=='GET')return reply(405,'text/plain','Read-only dashboard');
      if(assets.has(url.pathname)){
        const f=assets.get(url.pathname);return reply(200,types[f.split('.').pop()],await fs.readFile(new URL('./dashboard/'+f,import.meta.url)));
      }
      if(url.pathname==='/api/engine-discovery'){
        if(demo)return sendJson(reply,200,{schemaVersion:1,status:'demonstration-disabled',candidateCount:0,versionCount:0,candidates:[],notice:'No actual discovery in demonstration mode.'});
        const {engineDiscoveryStatus}=await import('./engine-discovery-cycle.js');return sendJson(reply,200,await engineDiscoveryStatus({home:dir}));
      }
      if(url.pathname==='/api/engines'){
        if(demo)return sendJson(reply,200,{schemaVersion:1,records:[],scan:null,notice:'Demonstration mode does not inspect the host.'});
        if(!engineInventoryCache||Date.now()-engineInventoryCache.at>60000){
          engineInventoryPromise??=Promise.all([import('./engine-platform.js'),import('./engine-catalog-seed.js')]).then(([p,c])=>p.enginePlatformInventory({catalog:c.ENGINE_CATALOG_SEED})).then(value=>{engineInventoryCache={at:Date.now(),value};return value;}).finally(()=>{engineInventoryPromise=null;});
          return sendJson(reply,200,await engineInventoryPromise);
        }
        return sendJson(reply,200,engineInventoryCache.value);
      }
      if(url.pathname==='/api/records'){
        const kind=url.searchParams.get('kind');
        const records=store.list({kind,limit:1000});
        const artifactIds=records.map(r=>r.payload?.artifactId).filter(Boolean);
        const modelCards=demo||!artifactIds.length?{}:archivedModelCards(store,store.list({kind:'plan',payloadKind:'automation-cycle',limit:1000}),{wanted:artifactIds});
        return reply(200,'application/json',JSON.stringify({schema:1,demo,records,modelCards,summary:store.countSummary(),historyLimit:1000}));
      }
      if(url.pathname==='/api/matrix'){
        const {buildBenchmarkMatrix}=await import('./matrix.js');
        const runs=store.list({runsOnly:true,limit:10000});
        const more=store.list({runsOnly:true,limit:1,offset:10000}).length>0;
        // Prioritize run-level rows, then attach bounded trial detail from the
        // archive; individual trial records always remain available in history.
        const details=['performance','agent','tuning'].flatMap(kind=>store.list({kind,payloadKind:'trial',limit:10000}));
        const cycles=store.list({kind:'plan',payloadKind:'automation-cycle',limit:10000});
        const lifecycle=store.list({kind:'plan',payloadKind:'scheduled-result',limit:10000});
        const matrix=buildBenchmarkMatrix([...runs,...details,...cycles,...lifecycle],{allowDemo:demo,inputLimit:50000,displayLimit:10000});
        matrix.modelCards=demo?{}:archivedModelCards(store,cycles,{wanted:[...[...runs,...details,...lifecycle].map(r=>r.payload?.artifactId).filter(Boolean),...cycles.flatMap(c=>(c.payload?.results??[]).map(r=>typeof r?.sha256==='string'?'sha256:'+r.sha256:null).filter(Boolean))]});
        if(more)matrix.warning=[matrix.warning,'More than 10,000 runs are archived; this view displays the latest 10,000. Older rows remain available in the private store.'].filter(Boolean).join(' ');
        return sendJson(reply,200,matrix);
      }
      if(url.pathname==='/api/recommend'){
        const {recommendRuns}=await import('./recommendation.js');
        const workload=url.searchParams.get('workload')??'agent',sort=url.searchParams.get('sort')??'throughput';
        const recommendations=recommendRuns([...store.list({kind:'agent',limit:10000}),...store.list({kind:'plan',payloadKind:'scheduled-result',limit:10000})],{workload,sort,allowDemo:demo});
        const wanted=recommendations.groups.flatMap(g=>g.rows.map(r=>r.artifactIdentity).filter(Boolean));
        recommendations.modelCards=demo||!wanted.length?{}:archivedModelCards(store,store.list({kind:'plan',payloadKind:'automation-cycle',limit:1000}),{wanted});
        return reply(200,'application/json',JSON.stringify(recommendations));
      }
      if(url.pathname==='/api/simulate'){
        const catalog=store.list({kind:'catalog',limit:1000}).find(r=>r.id===url.searchParams.get('catalog'));
        if(!catalog)return reply(400,'application/json','{"error":"Unknown catalog snapshot"}');
        const raw=url.searchParams.get('profiles')??'';
        if(raw.length>16000)return reply(400,'application/json','{"error":"Profile input too large"}');
        const profiles=JSON.parse(raw);
        const {simulateCatalog}=await import('./simulator.js');
        const variants=catalog.payload.variants??catalog.payload.models??catalog.payload.items??[];
        const result=simulateCatalog({variants,profiles,contextTokens:Number(url.searchParams.get('context')??4096),cacheTypeK:url.searchParams.get('cacheK')??'f16',cacheTypeV:url.searchParams.get('cacheV')??'f16',query:url.searchParams.get('query')??'',quantization:url.searchParams.get('quantization')??''});
        return reply(200,'application/json',JSON.stringify(result));
      }
      if(url.pathname==='/api/estimate'){
        const hardware=store.list({kind:'hardware',limit:1000}).find(r=>r.id===url.searchParams.get('hardware'));
        const catalog=store.list({kind:'catalog',limit:1000}).find(r=>r.id===url.searchParams.get('catalog'));
        const context=Number(url.searchParams.get('context')||4096);
        if(!hardware||!catalog||!Number.isInteger(context)||context<128||context>1048576)return reply(400,'application/json','{"error":"Invalid hardware, catalog or context"}');
        const {estimateCompatibility}=await import('./compatibility.js');
        let models=catalog.payload.variants??catalog.payload.models??catalog.payload.items??[];
        if(!Array.isArray(models))models=[];
        const rows=models.slice(0,500).map(model=>({model,estimate:estimateCompatibility(model,hardware.payload,{contextTokens:context,runtime:url.searchParams.get('runtime')||undefined})}));
        return reply(200,'application/json',JSON.stringify({measurement:'estimated',rows}));
      }
      if(url.pathname.startsWith('/export/')){
        if(demo)return reply(403,'text/plain','Synthetic demonstration data cannot be exported.');
        const rows=store.list({limit:10000});
        switch(url.pathname.slice(8)){
        case 'json':return reply(200,'application/json',JSON.stringify({schema:1,records:rows},null,2));
        case 'csv':return reply(200,'text/csv; charset=utf-8',csvRecords(rows));
        case 'html':return reply(200,'text/html; charset=utf-8',htmlReport(rows));
        case 'md':return reply(200,'text/plain; charset=utf-8',markdownReport(rows));
        case 'svg':return reply(200,'image/svg+xml',svgReport(rows));
        }
      }
      return reply(404,'text/plain','Not found');
    }catch(e){return reply(400,'application/json',JSON.stringify({error:e.message}));}
  });
  try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});}
  catch(e){store.close();throw e;}
  actualPort=server.address().port;
  return {server,url:'http://127.0.0.1:'+actualPort,close:async()=>{jobController?.abort();await jobPromise;return new Promise((resolve,reject)=>server.close(e=>{store.close();e?reject(e):resolve();}));}};
}
