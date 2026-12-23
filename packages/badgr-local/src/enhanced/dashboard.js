import http from 'node:http';
import fs from 'node:fs/promises';
import { openStore } from './store.js';
const assets=new Map([['/','index.html'],['/app.js','app.js'],['/presentation.js','presentation.js'],['/simulator-ui.js','simulator-ui.js'],['/charts.js','charts.js'],['/style.css','style.css']]);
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
export async function createDashboard({dir,port=8765,demo=false}={}){
  if(!Number.isInteger(port)||port<0||port>65535)throw new Error('Invalid port');
  const store=await openStore(dir);
  let actualPort=null;
  const server=http.createServer(async(req,res)=>{
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
    const reply=(status,type,data)=>{res.writeHead(status,{...headers,'Content-Type':type});res.end(data);};
    try{
      if(!['127.0.0.1:'+actualPort,'localhost:'+actualPort].includes(req.headers.host))return reply(403,'text/plain','Forbidden host');
      if(req.headers.origin&&!['http://127.0.0.1:'+actualPort,'http://localhost:'+actualPort].includes(req.headers.origin))return reply(403,'text/plain','Forbidden origin');
      if(req.method!=='GET')return reply(405,'text/plain','Read-only dashboard');
      const url=new URL(req.url,'http://127.0.0.1');
      if(assets.has(url.pathname)){
        const f=assets.get(url.pathname);return reply(200,types[f.split('.').pop()],await fs.readFile(new URL('./dashboard/'+f,import.meta.url)));
      }
      if(url.pathname==='/api/records'){
        const kind=url.searchParams.get('kind');
        const records=store.list({kind,limit:1000});
        return reply(200,'application/json',JSON.stringify({schema:1,demo,records,summary:store.countSummary(),historyLimit:1000}));
      }
      if(url.pathname==='/api/recommend'){
        const {recommendRuns}=await import('./recommendation.js');
        const workload=url.searchParams.get('workload')??'agent',sort=url.searchParams.get('sort')??'throughput';
        return reply(200,'application/json',JSON.stringify(recommendRuns(store.list({kind:'agent',limit:10000}),{workload,sort,allowDemo:demo})));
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
  return {server,url:'http://127.0.0.1:'+actualPort,close:()=>new Promise((resolve,reject)=>server.close(e=>{store.close();e?reject(e):resolve();}))};
}
