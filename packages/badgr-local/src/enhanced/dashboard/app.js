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
 const runs=rows.filter(r=>r.kind==='performance'||r.kind==='agent'||r.kind==='tuning');id('comparison-results').replaceChildren(...(runs.length?runs.map(details):[empty('No observed run records. Predictions are never inserted as scores.')]));
}
function renderHistory(){const kind=id('filter').value;const subset=rows.filter(r=>!kind||kind===r.kind);id('history').replaceChildren(...(subset.length?subset.map(details):[empty('No matching records.')]));}
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('main>section'))x.hidden=x.id!==b.dataset.tab;for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('selected',x===b);});
id('filter').addEventListener('change',renderHistory);
id('estimate').addEventListener('submit',async ev=>{ev.preventDefault();const target=id('ladder-results');target.replaceChildren(empty('Calculating…'));try{
 const qs=new URLSearchParams({hardware:id('hardware-select').value,catalog:id('catalog-select').value,context:id('context').value,runtime:id('runtime').value});
 const data=await json('/api/estimate?'+qs);const table=el('table'),head=el('tr');for(const h of ['Model','Quantization','Fit','Estimate details'])head.append(el('th',h));table.append(head);
 for(const r of data.rows){const tr=el('tr'),m=r.model,e=r.estimate;tr.append(el('td',m.id??m.modelId??m.name??'Model'),el('td',m.quantization??m.quant??'—'),el('td',e.category??e.status??'Unknown'));
 const more=el('td'),d=el('details'),summary=el('summary','Memory breakdown');d.append(summary,el('pre',JSON.stringify(e,null,2)));more.append(d);tr.append(more);table.append(tr);}
 const wrap=el('div',null,'table');wrap.append(table);target.replaceChildren(data.rows.length?wrap:empty('No model rows in selected catalog.'));
 }catch(e){target.replaceChildren(empty(e.message));}});
async function refresh(){try{rows=(await json('/api/records')).records;render();id('error').textContent='';}catch(e){id('error').textContent=e.message;}}
refresh();
