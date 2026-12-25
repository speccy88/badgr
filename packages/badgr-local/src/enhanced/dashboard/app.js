import {appendModelCardLinks,catalogModelIdentity} from './model-card.js';
import {initAutomation} from './automation-ui.js';
import {loadEngineInventory} from './engine-ui.js';
import {isRun,hardwareLabel,inferenceView,latestMeasuredInference,agentView,tuningView} from './presentation.js';
import {initSimulator} from './simulator-ui.js';
import {chartWithExport,matchedPlot} from './charts.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const id=x=>document.getElementById(x);
let rows=[],counts={},modelCards={},demoMode=false,automationInitialized=false,matrixStarted=false;
const empty=text=>el('div',text,'empty');
const clear=node=>node.replaceChildren();
const fmt=x=>x==null?'—':typeof x==='number'?Number(x.toFixed(2)).toLocaleString():String(x);
async function json(url){const res=await fetch(url);const out=await res.json();if(!res.ok)throw new Error(out.error??res.statusText);return out;}
function short(r){return r.payload.model??r.payload.name??r.payload.label??r.payload.kind??r.id.slice(0,8);}
function details(r){
 const panel=el('details');const s=el('summary',r.kind+' · '+(typeof short(r)==='string'?short(r):r.id.slice(0,8))+' · '+new Date(r.at).toLocaleString(),'record-title');
 s.append(el('span',r.kind==='compatibility'?'Estimate':(r.kind==='performance'||r.kind==='agent')?(r.payload.kind==='trial'?'Trial record':'Run record'):'Record','badge'));panel.append(s);appendModelCardLinks(panel,modelCards[r.payload?.artifactId]);panel.append(el('pre',JSON.stringify(r.payload,null,2)));return panel;
}
function render(){
 clear(id('cards'));for(const [k,key,trialKey] of [['Hardware profiles','hardwareProfiles'],['Catalog snapshots','catalogSnapshots'],['Performance runs','performanceRuns','performanceTrials'],['Agent runs','agentRuns','agentTrials']]){const c=el('div',null,'card');c.append(el('strong',counts[key]??0),el('span',k));if(trialKey)c.append(el('small',fmt(counts[trialKey]??0)+' stored trial records','muted'));id('cards').append(c);}
 const h=rows.find(r=>r.kind==='hardware'&&r.payload.source==='detected')??rows.find(r=>r.kind==='hardware');const hardware=id('hardware');hardware.replaceChildren();
 if(h){const p=h.payload,tiles=el('div',undefined,'hardware-tiles'),gpus=(p.gpus??[]).map(g=>g.name).filter(Boolean);
 const vram=(p.gpus??[]).map(g=>g.totalBytes).filter(Number.isFinite),items=[['CPU',p.cpu?.model??(typeof p.cpu==='string'?p.cpu:'Unavailable')],['GPU',gpus.length?gpus.join(' + '):'Unavailable'],['RAM',Number.isFinite(p.memory?.totalBytes)?fmt(p.memory.totalBytes/2**30)+' GiB':'Unavailable'],['VRAM',p.memory?.unified?'Unified memory':vram.length?vram.map(b=>fmt(b/2**30)+' GiB').join(' + '):'Unavailable']];
 hardware.append(el('p',p.source==='detected'?'Detected hardware snapshot · '+new Date(h.at).toLocaleString():'Manual / unverified hardware profile'));
 for(const [k,v] of items){const tile=el('div',undefined,'hw-tile');tile.append(el('span',k),el('strong',v));tiles.append(tile);}hardware.append(tiles,details(h));}
 else hardware.append(empty('No profile stored. Run badgr enhance hardware first.'));
 const latest=latestMeasuredInference(rows);
 id('latest-title').textContent=demoMode?'Example throughput · fictional':latest?.generationRate===null?'Latest measured first response':'Latest measured throughput';
 const feature=id('latest-model');feature.replaceChildren();
 if(latest){feature.append(el('div',latest.model,'feature-name'),el('p',latest.runtime+' · '+latest.hardware),el('small',latest.protocol,'muted'));appendModelCardLinks(feature,modelCards[latest.artifactId]);const stats=el('div',undefined,'feature-metrics');for(const [label,v,unit,cls] of [['Tokens / sec',latest.generationRate,'','speed'],['First response',latest.ttft===null?null:latest.ttft/1000,' s','response'],['Prompt tok / sec',latest.promptRate,'','coding']]){const metric=el('div',undefined,'metric');metric.append(el('strong',v===null?'Unavailable':fmt(v)+unit,cls),el('span',label));stats.append(metric);}feature.append(stats);}
 else feature.append(empty('No observed inference results yet.'));
 id('recent').replaceChildren(...(rows.length?rows.slice(0,6).map(details):[empty('No records yet. Run the CLI to add real measurements.')]));
 for(const [select,kind] of [['hardware-select','hardware'],['catalog-select','catalog']]) {
   clear(id(select));for(const r of rows.filter(r=>r.kind===kind)){const opt=el('option',(kind==='hardware'?hardwareLabel(r.payload)+' · ':'')+new Date(r.at).toLocaleString()+' · '+r.id.slice(0,8));opt.value=r.id;id(select).append(opt);}
 }
 renderRuntimes();
 renderHistory();
 renderComparisons();
 initSimulator(rows,{demo:demoMode});
}
function makeTable(headings,entries){
 const outer=el('div',null,'table'),table=el('table'),head=el('tr');
 for(const label of headings)head.append(el('th',label));
 table.append(head);
 for(const values of entries){const tr=el('tr');for(const value of values)tr.append(value instanceof HTMLElement?value:el('td',value));table.append(tr);}
 outer.append(table);return outer;
}
function descriptiveCell(primary,secondary,identity){
 const td=el('td');td.append(el('strong',primary));if(secondary)td.append(el('small',secondary,'muted'));return appendModelCardLinks(td,identity);
}
function renderComparisons(){
 const target=id('comparison-results'),runs=rows.filter(isRun);
 if(!runs.length){target.replaceChildren(empty('No observed run records. Predictions are never inserted as scores.'));return;}
 const chart=el('article');chart.append(el('h2',demoMode?'Illustrative agent throughput (fictional values)':'Measured agent throughput (strict tasks/minute)'));
 const values=runs.map(agentView).filter(Boolean);
 if(!values.length)chart.append(empty('No measured agent throughput yet.'));
 else {
  const max=Math.max(1,...values.map(v=>v.throughput));
  chart.append(makeTable(['Model / framework','Hardware','Suite','Strict success','Correct tasks/minute'],values.map(v=>{
   const td=el('td'),progress=el('progress');progress.max=max;progress.value=v.throughput;progress.setAttribute('aria-label','Correct tasks per minute for '+v.model);td.append(progress,el('span',' '+fmt(v.throughput)));
   return [descriptiveCell(v.model,v.framework,modelCards[v.artifactId]),v.hardware,v.suite,fmt(v.strictSuccesses)+' / '+fmt(v.measured),td];
  })));
 }
 const perf=el('article');perf.append(el('h2',demoMode?'Illustrative inference (fictional values)':'Measured inference'));
 const measured=runs.map(inferenceView).filter(Boolean);
 if(!measured.length)perf.append(empty('No measured inference runs yet.'));
 else perf.append(makeTable(['Model / runtime','Hardware','Generation tok/s','Prompt tok/s','TTFT ms','Protocol / configuration'],measured.map(v=>[
  descriptiveCell(v.model,v.runtime,modelCards[v.artifactId]),v.hardware,fmt(v.generationRate),fmt(v.promptRate),fmt(v.ttft),descriptiveCell(v.protocol,[v.config,v.detail].filter(Boolean).join(' · '))
 ])));
 const tuned=el('article');tuned.append(el('h2',demoMode?'Example tuning candidates':'Measured tuning candidates'));
 const candidates=runs.map(tuningView).filter(Boolean);
 if(candidates.length)tuned.append(makeTable(['Model / runtime','Hardware','Objective','Launch configuration','Baseline (held out)','Selected (held out)','Validation'],candidates.map(v=>[
   descriptiveCell(v.model,v.runtime,modelCards[v.artifactId]),v.hardware,v.objective,v.config||'See run details',fmt(v.baseline),fmt(v.heldOut),v.validated?(v.improved?'Validated; improved':'Validated; no measured improvement'):'Not validated'
 ])));
 else tuned.append(empty('No selected measured tuning configurations yet.'));
 target.replaceChildren(chart,perf,tuned,...runs.map(details));
}
function renderRuntimes(){
 const sel=id('runtime'),old=sel.value,hardware=rows.find(r=>r.id===id('hardware-select').value)?.payload;
 sel.replaceChildren();const auto=el('option','Unspecified / unverified');auto.value='';sel.append(auto);
 for(const [kind,info] of Object.entries(hardware?.runtimes??{}).sort((a,b)=>Number(b[1]?.available===true)-Number(a[1]?.available===true))){
  const name=kind+' · '+(info?.available===true?'detected':info?.available===false?'unavailable':'unverified');
  const opt=el('option',name);opt.value=kind;opt.disabled=info?.available===false;sel.append(opt);
 }
 if([...sel.options].some(o=>o.value===old&&!o.disabled))sel.value=old;
 else {const candidate=[...sel.options].find(o=>o.value&&o.textContent.endsWith('detected'));if(candidate)sel.value=candidate.value;}
}
function renderHistory(){const kind=id('filter').value;const subset=rows.filter(r=>!kind||kind===r.kind);id('history').replaceChildren(...(subset.length?subset.map(details):[empty('No matching records.')]));}
id('engine-refresh')?.addEventListener('click',()=>void loadEngineInventory());
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('main>section'))x.hidden=x.id!==b.dataset.tab;for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('selected',x===b);if(b.dataset.tab==='matrix'){void loadMatrix();}if(b.dataset.tab==='engines'){void loadEngineInventory();}});
id('filter').addEventListener('change',renderHistory);
id('hardware-select').addEventListener('change',renderRuntimes);
id('recommend-form').addEventListener('submit',async ev=>{ev.preventDefault();const target=id('recommend-results');target.replaceChildren(empty('Calculating matched sets…'));try{
 const data=await json('/api/recommend?'+new URLSearchParams({workload:id('recommend-workload').value,sort:id('recommend-sort').value}));
 const blocks=[];for(const g of data.groups){const card=el('article');card.append(el('h2',(demoMode?'Illustrative matched ranking':g.comparative?'Matched ranking':'Single measured configuration')+' · '+g.matchedCases+' trials'));const table=el('table'),head=el('tr');for(const h of ['Model / framework','Hardware','Strict success','Correct/min','Median s','Pareto'])head.append(el('th',h));table.append(head);
 for(const r of g.rows){const row=el('tr');row.append(descriptiveCell(r.model??'Unknown model',r.framework,data.modelCards?.[r.artifactIdentity]),el('td',hardwareLabel(r.hardware)),el('td',r.strictSuccesses+'/'+r.cases),el('td',fmt(r.correctTasksPerMinute)),el('td',fmt(r.medianLatencySeconds)),el('td',g.paretoFrontier.includes(r.runId)?'Yes':'No'));table.append(row);}const wrap=el('div',undefined,'table');wrap.append(table);card.append(chartWithExport(matchedPlot(g,{demo:demoMode}),'badgr-matched-'+g.comparisonKey.slice(0,10),{demo:demoMode}),wrap);if(g.topTwoPaired)card.append(el('p','Top-two exact paired p-value: '+fmt(g.topTwoPaired.pValue)+' (conditional, no cross-group inference).'));blocks.push(card);}
 target.replaceChildren(...(blocks.length?blocks:[empty('No complete measured matching workload sets.')]),el('p',data.skipped.length+' run(s) excluded for incomplete/unmatched evidence. Ranking is conditional, not universal intelligence.'));
 }catch(e){target.replaceChildren(empty(e.message));}});
id('estimate').addEventListener('submit',async ev=>{ev.preventDefault();const target=id('ladder-results');target.replaceChildren(empty('Calculating…'));try{
 const qs=new URLSearchParams({hardware:id('hardware-select').value,catalog:id('catalog-select').value,context:id('context').value,runtime:id('runtime').value});
 const data=await json('/api/estimate?'+qs);const table=el('table'),head=el('tr');for(const h of ['Model','Quantization','Fit','Estimate details'])head.append(el('th',h));table.append(head);
 for(const r of data.rows){const tr=el('tr'),m=r.model,e=r.estimate;tr.append(descriptiveCell(m.id??m.modelId??m.name??'Model','',catalogModelIdentity(m)),el('td',m.quantization??m.quant??'—'),el('td',(e.placement??'Unknown')+' · '+(e.runtime?.state??e.status??'unverified runtime')));
 const more=el('td'),d=el('details'),summary=el('summary','Memory breakdown');if(Number.isFinite(e.totalBytes)&&e.totalBytes>0){for(const [label,n] of [['Weights',e.weightsBytes],['KV cache',e.kvBytes],['Overhead',e.overheadBytes]]){if(!Number.isFinite(n))continue;const line=el('div',label+' '+fmt(n/1073741824)+' GiB '),bar=el('progress');bar.max=e.totalBytes;bar.value=n;bar.setAttribute('aria-label',label);line.append(bar);d.append(line);}}d.prepend(summary);d.append(el('pre',JSON.stringify(e,null,2)));more.append(d);tr.append(more);table.append(tr);}
 const wrap=el('div',null,'table');wrap.append(table);target.replaceChildren(data.rows.length?wrap:empty('No model rows in selected catalog.'));
 }catch(e){target.replaceChildren(empty(e.message));}});
async function loadMatrix(){try{const m=await import('./matrix-ui.js');if(!matrixStarted){matrixStarted=true;await m.initBenchmarkMatrix({demo:demoMode});}else if(m.refreshBenchmarkMatrix)await m.refreshBenchmarkMatrix();}catch(e){id('matrix-results').textContent=e.message;}}
async function refresh(){try{const data=await json('/api/records');demoMode=data.demo===true;rows=data.records.filter(r=>demoMode||r.payload.source!=='synthetic-demo');counts=data.summary??{};modelCards=data.modelCards??{};id('demo-banner').hidden=!data.demo;if(demoMode){ id('comparison-eyebrow').textContent='FICTIONAL EXAMPLES';id('comparison-description').textContent='Fictional sample values demonstrate the layout and matched ranking. No actual model or hardware was measured.';id('rank-submit').textContent='Rank illustrative results';id('rank-description').textContent='Illustrative matched trial sets (fictional).';id('export').replaceChildren(el('h1','Demonstration data'),el('p','Exports are disabled in this isolated fictional demo.'));}render();if(!automationInitialized){automationInitialized=true;initAutomation({demo:demoMode,onRefresh:refresh});}id('error').textContent='';}catch(e){id('error').textContent=e.message;}}
function setTheme(value){document.documentElement.dataset.theme=value;id('theme-toggle').textContent=value==='light'?'Dark theme':'Light theme';try{localStorage.setItem('badgr-theme',value);}catch{}}
let theme='dark';try{if(localStorage.getItem('badgr-theme')==='light')theme='light';}catch{}setTheme(theme);id('theme-toggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
refresh();
