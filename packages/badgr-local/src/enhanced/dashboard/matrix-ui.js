import {appendModelCardLinks} from './model-card.js';
/** Accessible, read-only comparison matrix. All values are server projections. */
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined&&value!==null)n.textContent=String(value);if(cls)n.className=cls;return n};
const state={group:'all',search:'',status:'all',showEmpty:false,sort:new Map(),expanded:new Set(),data:null,target:null,endpoint:'/api/matrix',demo:false,overviewSort:null,overviewMetric:null,overviewDirection:'desc',overviewPage:0,protocolPage:0};
const number=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
export function formatMatrixValue(value,format='number'){
 if(!Number.isFinite(value))return '—';
 if(format==='percent')return new Intl.NumberFormat(undefined,{style:'percent',maximumFractionDigits:1}).format(value);
 if(format==='gib')return number.format(value/2**30);
 if(format==='integer')return new Intl.NumberFormat(undefined,{maximumFractionDigits:0}).format(value);
 return number.format(value);
}
export function sortMatrixRows(rows,key,direction='desc'){
 if(!key||key==='rank')return [...rows].sort((a,b)=>{if(!Number.isFinite(a.rank))return Number.isFinite(b.rank)?1:0;if(!Number.isFinite(b.rank))return -1;return direction==='desc'?b.rank-a.rank:a.rank-b.rank});
 return [...rows].sort((a,b)=>{
  if(key==='model')return (direction==='asc'?1:-1)*a.model.localeCompare(b.model);
  if(key==='at')return (direction==='asc'?1:-1)*String(a.at??'').localeCompare(String(b.at??''));
  const av=a.metrics?.[key],bv=b.metrics?.[key];
  if(!Number.isFinite(av))return Number.isFinite(bv)?1:0;
  if(!Number.isFinite(bv))return -1;
  return (direction==='asc'?av-bv:bv-av)||((a.rank??Infinity)-(b.rank??Infinity)||0);
 });
}
function summaryCard(title,main,sub){
 const card=el('div',null,'bm-stat');card.append(el('span',title),el('strong',main),el('small',sub));return card;
}
function field(label,control){const l=el('label',label);l.append(control);return l;}
function opt(value,label){const o=el('option',label);o.value=value;return o}
function details(row,group){
 const panel=el('div',null,'bm-details');panel.append(el('h3','Run details: '+row.model),el('p',[row.status,row.protocol,row.artifactId?'Artifact '+row.artifactId:'Artifact identity unrecorded'].filter(Boolean).join(' · ')),el('p','Record '+row.id+(row.at?' · '+new Date(row.at).toLocaleString():'')+' · '+(row.config||'Launch configuration not recorded')));
 if(Object.keys(row.categories??{}).length){
  const badges=el('div',null,'bm-breakdown');
  Object.entries(row.categories).forEach(([name,c])=>badges.append(el('span',name.replaceAll('_',' ')+': '+c.strict+'/'+c.measured+(c.attempted!==c.measured?' ('+c.attempted+' attempted)':''))));
  panel.append(badges);
 }
 if(row.details?.length){
  const table=el('table',null,'bm-detail-table'),head=el('tr');
  for(const h of ['Case / stage','Outcome','Strict','Elapsed s','Tool calls','Prompt / generation t/s','Notes'])head.append(el('th',h));table.append(head);
  for(const d of row.details){const tr=el('tr');
   const notes=[d.detail,d.reason,d.recordId?'Record '+d.recordId:null,d.archiveIds?.length?'Archives '+d.archiveIds.join(', '):null,d.samples?.length?'Samples '+d.samples.map(x=>formatMatrixValue(x)).join(', '):null,d.score!=null?'Score '+formatMatrixValue(d.score):null,d.seed!=null?'Seed '+d.seed:null].filter(Boolean).join(' · ');
   tr.append(el('td',d.caseId??(d.stage!=null?'Stage '+d.stage+' · '+(d.config||'Candidate'):'Run summary')),el('td',d.status??'—'),el('td',d.strictSuccess===true?'Pass':d.strictSuccess===false?'Fail':'—'),el('td',formatMatrixValue(d.elapsedSeconds)),el('td',formatMatrixValue(d.toolCalls,'integer')),el('td',formatMatrixValue(d.promptRate)+' / '+formatMatrixValue(d.generationRate)),el('td',notes||'—'));
   table.append(tr);
  }
  const wrap=el('div',null,'bm-detail-scroll');wrap.append(table);panel.append(wrap);
 }else panel.append(el('p','No per-trial detail was recorded; summary values are preserved.'));
 if(row.detailsOmitted)panel.append(el('p',row.detailsOmitted+' additional trial detail(s) remain in archived history.'));
 return panel;
}
function groupView(group,rows){
 const card=el('article',null,'bm-group');const bar=el('div',null,'bm-group-head'),intro=el('div');
 intro.append(el('h2',group.title),el('p',[group.hardware,group.runtime,group.protocol].filter(Boolean).join(' · ')));
 const badge=el('span',group.rankable?(group.totalRows>1?'MATCHED RANKING':'SINGLE MATCHED RUN'):'UNMATCHED / NO RANK','bm-tag '+(group.rankable?'bm-match':'bm-unmatched'));
 bar.append(intro,badge);card.append(bar);
 if(group.reason)card.append(el('p',group.reason,'bm-reason'));
 const active=state.sort.get(group.key)??{key:'rank',direction:'asc'};
 const columns=group.columns.filter(c=>state.showEmpty||rows.some(r=>Number.isFinite(r.metrics?.[c.key])));
 const ordered=sortMatrixRows(rows,active.key,active.direction);
 const wrap=el('div',null,'bm-scroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable benchmark results table');
 const table=el('table',null,'bm-table');table.setAttribute('aria-label',group.title+' comparison');
 const head=el('thead'),hr=el('tr');
 function heading(label,key,direction,cls){
  const th=el('th',null,cls);th.scope='col';th.setAttribute('aria-sort',active.key===key?(active.direction==='asc'?'ascending':'descending'):'none');
  const button=el('button',label+(active.key===key?(active.direction==='asc'?' ↑':' ↓'):''),'bm-sort');
  button.type='button';button.setAttribute('aria-label','Sort by '+label);
  button.addEventListener('click',()=>{const previous=state.sort.get(group.key);state.sort.set(group.key,{key,direction:previous?.key===key?(previous.direction==='asc'?'desc':'asc'):direction});renderGroups()});
  th.append(button);return th;
 }
 hr.append(heading('Rank','rank','asc','bm-rankcol'),heading('Model / configuration','model','asc','bm-modelcol'));
 for(const c of columns)hr.append(heading(c.label,c.key,c.direction));
 hr.append(heading('Run date','at','desc'),el('th','Details'));head.append(hr);table.append(head);
 const body=el('tbody');
 const bestByKey=new Map();
 if(group.rankable)for(const c of columns){
  const values=ordered.map(r=>r.metrics?.[c.key]).filter(Number.isFinite);
  if(values.length>=2)bestByKey.set(c.key,c.direction==='asc'?Math.min(...values):Math.max(...values));
 }
 for(const row of ordered){
  const tr=el('tr',null,row.rank===1&&group.rankable&&group.totalRows>1?'bm-winner':'');
  tr.append(el('td',row.rank===null?'—':String(row.rank),'bm-rankcol'));
  const model=el('td',null,'bm-modelcol');model.append(el('strong',row.model),el('small',[row.config,row.framework||'',row.status].filter(Boolean).join(' · ')));appendModelCardLinks(model,state.data?.modelCards?.[row.modelCardArtifactId??row.artifactId]);tr.append(model);
  for(const c of columns){
   const val=row.metrics?.[c.key],td=el('td',formatMatrixValue(val,c.format),'bm-number');
   if(!Number.isFinite(val))td.classList.add('bm-missing');
   else if(bestByKey.has(c.key)&&bestByKey.get(c.key)===val)td.classList.add('bm-best');
   if(c.key==='strictRate'&&Number.isFinite(row.metrics?.strictSuccesses)&&Number.isFinite(row.metrics?.measured))td.append(el('small',row.metrics.strictSuccesses+' / '+row.metrics.measured,'bm-count'));
   if(c.key.startsWith('category:')){
    const cat=row.categories?.[c.key.slice(9)];if(cat)td.append(el('small',cat.strict+' / '+cat.measured,'bm-count'));
   }
   tr.append(td);
  }
  tr.append(el('td',row.at&&Number.isFinite(Date.parse(row.at))?new Date(row.at).toLocaleDateString():'—'));
  const more=el('td'),button=el('button',state.expanded.has(row.id)?'Hide':'Inspect','bm-inspect');button.type='button';button.setAttribute('aria-expanded',String(state.expanded.has(row.id)));button.addEventListener('click',()=>{if(state.expanded.has(row.id))state.expanded.delete(row.id);else state.expanded.add(row.id);renderGroups()});more.append(button);tr.append(more);body.append(tr);
  if(state.expanded.has(row.id)){const dr=el('tr',null,'bm-detail-row'),td=el('td');td.colSpan=columns.length+4;td.append(details(row,group));dr.append(td);body.append(dr)}
 }
 table.append(body);wrap.append(table);card.append(wrap);
 if(group.omittedRows)card.append(el('p',group.omittedRows+' beyond display cap; all archives remain in SQLite.'));
 return card;
}
function overviewView(data){
 const overview=data.overview;
 if(!overview?.rows?.length)return el('article','No cross-suite observations available.','bm-group');
 const q=state.search.trim().toLocaleLowerCase();
 const card=el('article',null,'bm-group bm-overview');card.append(el('h2','All benchmark results side by side'),el('p',overview.warning));
 const activeProtocols=overview.protocols.filter(g=>state.status==='all'||(state.status==='ranked')===g.rankable);
 const protocolSelector=el('select');protocolSelector.append(opt('','Model name (no cross-protocol rank)'));for(const protocol of activeProtocols.filter(g=>g.rankable))protocolSelector.append(opt(protocol.key,'Best overall within: '+protocol.label+' · '+protocol.runtime));
 if(state.overviewSort===null)state.overviewSort=overview.defaultProtocol??'';
 if(![...protocolSelector.options].some(o=>o.value===state.overviewSort))state.overviewSort='';
 protocolSelector.value=state.overviewSort;protocolSelector.addEventListener('change',()=>{state.overviewSort=protocolSelector.value;state.overviewMetric=null;state.overviewPage=0;renderGroups()});
 const sortInfo=el('small',state.overviewSort?'Matched group rank sets row order; other columns remain separate.':'No overall ordering across different benchmark protocols.','muted');
 const actions=el('div',null,'bm-overview-actions');actions.append(field('Order by benchmark',protocolSelector),sortInfo);card.append(actions);
 let rows=overview.rows.filter(x=>(state.group==='all'||x.protocols[state.group])&&(!q||[x.model,x.hardware,x.identity,...Object.values(x.protocols).map(y=>y.config)].some(y=>String(y??'').toLocaleLowerCase().includes(q)))&&(state.status==='all'||activeProtocols.some(g=>x.protocols[g.key])));
 rows=[...rows].sort((a,b)=>{
  const key=state.overviewSort;
  if(key){
   const aa=a.protocols[key],bb=b.protocols[key];const m=state.overviewMetric;
   const av=m?aa?.metrics?.[m]:aa?.rank,bv=m?bb?.metrics?.[m]:bb?.rank;
   if(Number.isFinite(av)&&Number.isFinite(bv)&&av!==bv)return (m&&state.overviewDirection==='desc'?bv-av:av-bv);
   if(Number.isFinite(av)!==Number.isFinite(bv))return Number.isFinite(av)?-1:1;
  }
  return a.model.localeCompare(b.model)||a.key.localeCompare(b.key);
 });
 const protocols=activeProtocols.filter(p=>state.group==='all'||p.key===state.group);
 const perProtocolPage=8,perRowPage=100;
 state.protocolPage=Math.max(0,Math.min(state.protocolPage,Math.max(0,Math.ceil(protocols.length/perProtocolPage)-1)));
 state.overviewPage=Math.max(0,Math.min(state.overviewPage,Math.max(0,Math.ceil(rows.length/perRowPage)-1)));
 const cols=protocols.slice(state.protocolPage*perProtocolPage,(state.protocolPage+1)*perProtocolPage);
 const pager=(label,current,total,per,update)=>{
  const d=el('div',null,'bm-pager');d.append(el('span',label+' '+(total?current*per+1:0)+'–'+Math.min(total,(current+1)*per)+' / '+total));
  const prev=el('button','‹','bm-inspect'),next=el('button','›','bm-inspect');prev.type=next.type='button';prev.disabled=current===0;next.disabled=(current+1)*per>=total;prev.setAttribute('aria-label','Previous '+label);next.setAttribute('aria-label','Next '+label);prev.addEventListener('click',()=>update(current-1));next.addEventListener('click',()=>update(current+1));d.append(prev,next);return d;
 };
 const pages=el('div',null,'bm-overview-actions');pages.append(pager('Protocol columns',state.protocolPage,protocols.length,perProtocolPage,n=>{state.protocolPage=n;renderGroups()}),pager('Model rows',state.overviewPage,rows.length,perRowPage,n=>{state.overviewPage=n;renderGroups()}));card.append(pages);
 const wrap=el('div',null,'bm-scroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','All benchmark protocols side by side');
 const table=el('table',null,'bm-table bm-overview-table'),head=el('thead'),r1=el('tr'),r2=el('tr');
 const modelHead=el('th','Model / hardware','bm-modelcol');modelHead.rowSpan=2;modelHead.scope='col';r1.append(modelHead);
 for(const protocol of cols){
  const h=el('th',protocol.label,'bm-protocol-head');h.colSpan=protocol.columns.length;h.scope='colgroup';h.append(el('small',[protocol.runtime,protocol.rankable?'Matched':'Unmatched'].filter(Boolean).join(' · '),'bm-count'));r1.append(h);
  for(const c of protocol.columns){
   const th=el('th');th.scope='col';
   const btn=el('button',c.label,'bm-sort');btn.type='button';btn.title='Sort observations within this one protocol only';
   btn.addEventListener('click',()=>{const same=state.overviewSort===protocol.key&&state.overviewMetric===c.key;state.overviewSort=protocol.key;state.overviewMetric=c.key;state.overviewDirection=same?(state.overviewDirection==='asc'?'desc':'asc'):c.direction;state.overviewPage=0;renderGroups()});
   // Unmatched protocol cells are descriptive; they may not be ranked by a column.
   btn.disabled=!protocol.rankable;th.append(btn);
   th.setAttribute('aria-sort',state.overviewSort===protocol.key&&state.overviewMetric===c.key?(state.overviewDirection==='asc'?'ascending':'descending'):'none');r2.append(th);
  }
 }
 head.append(r1,r2);table.append(head);
 const body=el('tbody');
 for(const row of rows.slice(state.overviewPage*perRowPage,(state.overviewPage+1)*perRowPage)){
  const tr=el('tr'),model=el('td',null,'bm-modelcol');
  model.append(el('strong',row.model),el('small',row.hardware),el('small',row.identity+' · '+row.observations+' observation(s)'));
  appendModelCardLinks(model,state.data?.modelCards?.[row.modelCardArtifactId??row.artifactId]);
  const rank=row.protocols[state.overviewSort]?.rank;if(Number.isFinite(rank))model.append(el('small','Matched rank #'+rank,'bm-ranklabel'));
  tr.append(model);
  for(const protocol of cols){
   const cell=row.protocols[protocol.key];
   for(let i=0;i<protocol.columns.length;i++){
    const c=protocol.columns[i],val=cell?.metrics?.[c.key],td=el('td',formatMatrixValue(val,c.format),'bm-number');
    if(!Number.isFinite(val))td.classList.add('bm-missing');
    if(i===0&&cell){
     td.append(el('small',cell.runCount>1?'Latest of '+cell.runCount+' runs':'1 run','bm-count'));
     td.append(el('small',cell.config||'Configuration unrecorded','bm-count'));
     const inspect=el('button','Inspect','bm-inspect');inspect.type='button';inspect.addEventListener('click',()=>{state.group=protocol.key;state.expanded.add(cell.id);state.search='';state.overviewPage=0;render();state.target.querySelector('.bm-groups')?.scrollIntoView({block:'start'})});td.append(inspect);
    }
    tr.append(td);
   }
  }
  body.append(tr);
 }
 table.append(body);wrap.append(table);card.append(wrap);
 if(!rows.length)card.append(el('p','No matching model rows.'));
 return card;
}
function renderGroups(){
 const container=state.target?.querySelector('.bm-groups');if(!container||!state.data)return;
 const q=state.search.trim().toLocaleLowerCase();
 const groups=state.data.groups.filter(g=>(state.group==='all'||g.key===state.group)&&(state.status==='all'||(state.status==='ranked')===g.rankable));
 const children=[];
 if(state.data.overview)children.push(overviewView(state.data));
 for(const group of groups){
  const rows=group.rows.filter(r=>!q||[r.model,r.config,r.hardware,r.runtime,r.status,r.protocol].some(x=>String(x??'').toLocaleLowerCase().includes(q)));
  if(rows.length)children.push(groupView(group,rows));
 }
 container.replaceChildren(...(children.length?children:[el('div','No matching benchmark runs. Change search or group to see available observations.','empty')]));
}
function render(){
 const root=state.target,d=state.data;if(!root||!d)return;
 const stats=el('div',null,'bm-stats');const matched=d.groups.filter(g=>g.rankable),rows=d.summary?.displayedRows??0;
 stats.append(summaryCard('Tested observations',rows+' / '+(d.summary?.runRows??rows),'Run and cycle summary rows'),summaryCard('Matched groups',matched.length,matched.reduce((n,g)=>n+g.rows.length,0)+' rankable runs'),summaryCard('Unmatched groups',d.groups.length-matched.length,'Shown without an overall rank'));
 const guidance=el('p',d.warning,'bm-notice');
 const limits=[];
 if(d.summary?.omittedRows)limits.push(d.summary.omittedRows+' older/overflow rows not in this view');
 if(d.summary?.inputTotal!=null&&d.summary.inputTotal>d.summary.inputRecords)limits.push('Loaded '+d.summary.inputRecords+' of '+d.summary.inputTotal+' archived records');
 else if(d.summary?.inputLimit&&d.summary.inputRecords>=d.summary.inputLimit)limits.push('Source scan limit '+d.summary.inputLimit+' records');
 if(limits.length)guidance.append(el('span',' '+limits.join(' · ')+'. Raw history stays in your local store.'));
 const controls=el('div',null,'bm-controls'),search=el('input');search.type='search';search.placeholder='Model, runtime or configuration…';search.value=state.search;search.setAttribute('aria-label','Search matrix model or configuration');search.addEventListener('input',()=>{state.search=search.value;state.overviewPage=0;renderGroups()});
 const group=el('select');group.append(opt('all','All benchmark groups'));for(const g of d.groups)group.append(opt(g.key,g.title+' · '+g.protocol+' · '+g.rows.length+' run(s)'));
 if(![...group.options].some(o=>o.value===state.group))state.group='all';group.value=state.group;group.addEventListener('change',()=>{state.group=group.value;state.protocolPage=0;state.overviewPage=0;renderGroups()});
 const status=el('select');for(const [v,l] of [['all','All observations'],['ranked','Only matched / ranked'],['unranked','Only unmatched']])status.append(opt(v,l));status.value=state.status;status.addEventListener('change',()=>{state.status=status.value;state.protocolPage=0;state.overviewPage=0;renderGroups()});
 const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=state.showEmpty;checkbox.addEventListener('change',()=>{state.showEmpty=checkbox.checked;renderGroups()});
 const check=el('label','Show empty metrics','bm-check');check.prepend(checkbox);
 controls.append(field('Search',search),field('Comparison group',group),field('Evidence',status),check);
 const groupContainer=el('div',null,'bm-groups');
 root.replaceChildren(stats,guidance,controls,groupContainer);renderGroups();
}
export async function refreshBenchmarkMatrix(){
 if(!state.target)return;
 try{
  const r=await fetch(state.endpoint,{cache:'no-store'});const data=await r.json();
  if(!r.ok)throw Error(data.error??r.statusText);
  if(data.schema!==1||!Array.isArray(data.groups))throw Error('Unexpected matrix schema');
  state.data=data;render();
 }catch(e){state.target.replaceChildren(el('div','Matrix could not load: '+String(e.message??e),'empty'))}
}
export async function initBenchmarkMatrix({demo=false,endpoint='/api/matrix',target='matrix-results'}={}){
 state.demo=demo;state.endpoint=endpoint;state.target=typeof target==='string'?document.getElementById(target):target;
 if(!state.target)return;
 if(!state.data)state.target.replaceChildren(el('div','Loading benchmark matrix…','empty'));
 await refreshBenchmarkMatrix();
}
