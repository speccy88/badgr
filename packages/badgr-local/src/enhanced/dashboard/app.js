const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const id=x=>document.getElementById(x);
let rows=[];
const empty=text=>el('div',text,'empty');
const clear=node=>node.replaceChildren();
const fmt=x=>x==null?'—':typeof x==='number'?Number(x.toFixed(2)).toLocaleString():String(x);
async function json(url){const res=await fetch(url);const out=await res.json();if(!res.ok)throw new Error(out.error??res.statusText);return out;}
function short(r){return r.payload.model??r.payload.name??r.payload.label??r.payload.kind??r.id.slice(0,8);}
function details(r){
 const panel=el('details');const s=el('summary',r.kind+' · '+(typeof short(r)==='string'?short(r):r.id.slice(0,8))+' · '+new Date(r.at).toLocaleString(),'record-title');
 s.append(el('span',r.kind==='compatibility'?'Estimate':r.kind==='performance'||r.kind==='agent'?'Run record':'Record','badge'));panel.append(s,el('pre',JSON.stringify(r.payload,null,2)));return panel;
}
function render(){
 clear(id('cards'));for(const [k,v] of [['Hardware profiles','hardware'],['Catalog snapshots','catalog'],['Performance runs','performance'],['Agent runs','agent']]){const c=el('div',null,'card');c.append(el('strong',rows.filter(r=>r.kind===v).length),el('span',k));id('cards').append(c);}
 const h=rows.find(r=>r.kind==='hardware');id('hardware').replaceChildren(h?details(h):empty('No profile stored. Run badgr enhance hardware first.'));
 id('recent').replaceChildren(...(rows.length?rows.slice(0,6).map(details):[empty('No records yet. Run the CLI to add real measurements.')]));
 for(const [select,kind] of [['hardware-select','hardware'],['catalog-select','catalog']]) {
   clear(id(select));for(const r of rows.filter(r=>r.kind===kind)){const opt=el('option',new Date(r.at).toLocaleString()+' · '+r.id.slice(0,8));opt.value=r.id;id(select).append(opt);}
 }
 renderHistory();
 renderComparisons();
}
function renderComparisons(){
 const target=id('comparison-results'),runs=rows.filter(r=>['performance','agent','tuning'].includes(r.kind)&&r.payload.kind!=='trial');
 if(!runs.length){target.replaceChildren(empty('No observed run records. Predictions are never inserted as scores.'));return;}
 const chart=el('article'),title=el('h2','Measured agent throughput (strict tasks/minute)');chart.append(title);
 const values=runs.filter(r=>r.kind==='agent'&&Number.isFinite(r.payload.summary?.correctTasksPerMinute));
 if(!values.length)chart.append(empty('No measured agent throughput yet.'));
 else {
  const table=el('table'),head=el('tr');for(const h of ['Model / suite','Strict success','Correct tasks/minute'])head.append(el('th',h));table.append(head);
  const max=Math.max(1,...values.map(r=>r.payload.summary.correctTasksPerMinute));
  for(const r of values){const summary=r.payload.summary,tr=el('tr'),value=summary.correctTasksPerMinute,td=el('td'),progress=el('progress');progress.max=max;progress.value=value;progress.setAttribute('aria-label','Correct tasks per minute for '+r.payload.model);td.append(progress,el('span',' '+fmt(value)));tr.append(el('td',(r.payload.model??'Local model')+' / '+(r.payload.level??'unknown suite')),el('td',fmt(summary.strictSuccesses)+' / '+fmt(summary.measured)),td);table.append(tr);}chart.append(table);
 }
 const perf=el('article');perf.append(el('h2','Measured inference'));
 const measured=runs.filter(r=>r.kind==='performance'&&(r.payload.summary||r.payload.tests));
 if(!measured.length)perf.append(empty('No measured inference runs yet.'));
 else {
  const table=el('table'),head=el('tr');for(const h of ['Model / runtime','Generation tok/s','Prompt tok/s','TTFT ms','Protocol / scope'])head.append(el('th',h));table.append(head);
  for(const r of measured){const p=r.payload,s=p.summary,tr=el('tr');const n=p.tests?.find(t=>t.test.startsWith('tg')),pp=p.tests?.find(t=>t.test.startsWith('pp'));tr.append(el('td',(p.model??'Local model')+' / '+(p.kind??'run')),el('td',fmt(s?.generationTokensPerSecond?.median??n?.rateTokensPerSecond)),el('td',fmt(s?.promptTokensPerSecond?.median??pp?.rateTokensPerSecond)),el('td',fmt(s?.ttftMs?.median)),el('td',p.benchmarkVersion??(p.tests?'llama-bench':'unknown')));table.append(tr);}perf.append(table);
 }
 target.replaceChildren(chart,perf,...runs.map(details));
}
function renderHistory(){const kind=id('filter').value;const subset=rows.filter(r=>!kind||kind===r.kind);id('history').replaceChildren(...(subset.length?subset.map(details):[empty('No matching records.')]));}
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('main>section'))x.hidden=x.id!==b.dataset.tab;for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('selected',x===b);});
id('filter').addEventListener('change',renderHistory);
id('recommend-form').addEventListener('submit',async ev=>{ev.preventDefault();const target=id('recommend-results');target.replaceChildren(empty('Calculating matched sets…'));try{
 const data=await json('/api/recommend?'+new URLSearchParams({workload:id('recommend-workload').value,sort:id('recommend-sort').value}));
 const blocks=[];for(const g of data.groups){const card=el('article');card.append(el('h2',(g.comparative?'Matched ranking':'Single measured configuration')+' · '+g.matchedCases+' trials'));const table=el('table'),head=el('tr');for(const h of ['Model','Strict success','Correct/min','Median s','Pareto'])head.append(el('th',h));table.append(head);
 for(const r of g.rows){const row=el('tr');row.append(el('td',r.model??'Unknown model'),el('td',r.strictSuccesses+'/'+r.cases),el('td',fmt(r.correctTasksPerMinute)),el('td',fmt(r.medianLatencySeconds)),el('td',g.paretoFrontier.includes(r.runId)?'Yes':'No'));table.append(row);}card.append(table);if(g.topTwoPaired)card.append(el('p','Top-two exact paired p-value: '+fmt(g.topTwoPaired.pValue)+' (conditional, no cross-group inference).'));blocks.push(card);}
 target.replaceChildren(...(blocks.length?blocks:[empty('No complete measured matching workload sets.')]),el('p',data.skipped.length+' run(s) excluded for incomplete/unmatched evidence. Ranking is conditional, not universal intelligence.'));
 }catch(e){target.replaceChildren(empty(e.message));}});
id('estimate').addEventListener('submit',async ev=>{ev.preventDefault();const target=id('ladder-results');target.replaceChildren(empty('Calculating…'));try{
 const qs=new URLSearchParams({hardware:id('hardware-select').value,catalog:id('catalog-select').value,context:id('context').value,runtime:id('runtime').value});
 const data=await json('/api/estimate?'+qs);const table=el('table'),head=el('tr');for(const h of ['Model','Quantization','Fit','Estimate details'])head.append(el('th',h));table.append(head);
 for(const r of data.rows){const tr=el('tr'),m=r.model,e=r.estimate;tr.append(el('td',m.id??m.modelId??m.name??'Model'),el('td',m.quantization??m.quant??'—'),el('td',e.category??e.status??'Unknown'));
 const more=el('td'),d=el('details'),summary=el('summary','Memory breakdown');if(Number.isFinite(e.totalBytes)&&e.totalBytes>0){for(const [label,n] of [['Weights',e.weightsBytes],['KV cache',e.kvBytes],['Overhead',e.overheadBytes]]){if(!Number.isFinite(n))continue;const line=el('div',label+' '+fmt(n/1073741824)+' GiB '),bar=el('progress');bar.max=e.totalBytes;bar.value=n;bar.setAttribute('aria-label',label);line.append(bar);d.append(line);}}d.prepend(summary);d.append(el('pre',JSON.stringify(e,null,2)));more.append(d);tr.append(more);table.append(tr);}
 const wrap=el('div',null,'table');wrap.append(table);target.replaceChildren(data.rows.length?wrap:empty('No model rows in selected catalog.'));
 }catch(e){target.replaceChildren(empty(e.message));}});
async function refresh(){try{rows=(await json('/api/records')).records;render();id('error').textContent='';}catch(e){id('error').textContent=e.message;}}
refresh();
