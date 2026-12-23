// Pure rendering: no HTML injection, cookies or external requests. All user fields are text.
const byId=id=>document.getElementById(id),GIB=2**30;
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:2}):'—';
const gib=n=>Number.isFinite(n)?fmt(n/GIB)+' GiB':'—';
const element=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
const hwKey=h=>[h.kind,h.device,h.deviceMemoryBytes,h.systemMemoryBytes,h.platform,h.architecture].join('|');
const modelKey=m=>m.repository+'@'+m.revision;
const quality=r=>r.result.kind==='agent'?100*r.result.metrics.strictSuccesses/r.result.metrics.measured:null;
const useful=r=>r.result.kind==='agent'?60*r.result.metrics.strictSuccesses/r.result.metrics.elapsedSeconds:null;
const speed=r=>r.result.kind==='performance'?r.result.metrics.generationTokensPerSecond:null;
let rows=[],hardwareRows=[];
// This key ignores runner commit strictly for informational grouping. It is not a
// comparison identity and must never enable a score ranking.
const workloadKey=r=>JSON.stringify([r.result.kind,Object.entries(r.result.protocol).sort(([a],[b])=>a.localeCompare(b))]);
const filterIds=['hardware','model','backend','version','quantization','context','suite','workload','protocol'];
const field={hardware:r=>hwKey(r.hardware),model:r=>r.model.repository,backend:r=>r.runtime.backend,version:r=>r.runtime.version,quantization:r=>r.model.quantization,context:r=>String(r.runtime.contextTokens),suite:r=>r.result.protocol.suite,workload:workloadKey,protocol:r=>r.result.protocolSha256};
function optionList(id,items,labelFn=x=>x){const target=byId(id);target.replaceChildren(new Option('All',''));for(const v of items)target.append(new Option(labelFn(v),v));}
function hardwareText(h){return h.device+' · '+gib(h.deviceMemoryBytes)+(h.kind==='dedicated-gpu'?' VRAM':h.kind==='unified-memory'?' unified':' RAM')}
function protocolText(id){const r=rows.find(x=>x.result.protocolSha256===id);return r.result.protocol.suite+' · '+id.slice(0,12)+' · '+(r.result.comparable?'matched':'informational')}
function workloadText(key){const group=rows.filter(r=>workloadKey(r)===key),p=group[0].result.protocol;const count=new Set(group.map(r=>r.provenance.badgrCommit)).size;return p.suite+' · '+p.samples+' cases · '+p.contextTokens+' ctx · '+p.maxTokens+' max tokens · seed '+p.seed+' · '+(p.framework??'inference')+' · cases '+p.caseSetSha256.slice(0,10)+' · '+count+' source version'+(count===1?'':'s')+' (informational)'}
function hardwareCards(){
 const root=byId('hardware-cards');root.replaceChildren();
 if(!hardwareRows.length){root.append(element('p','No submitted hardware yet. Contribute a verified run to populate the registry.','empty'));return}
 for(const {key,h,count} of hardwareRows){const b=element('button','','hardware-tile');b.type='button';b.setAttribute('aria-pressed',String(byId('hardware').value===key));b.append(element('strong',h.device),element('small',gib(h.deviceMemoryBytes)+' '+(h.kind==='dedicated-gpu'?'VRAM':h.kind==='unified-memory'?'unified':'RAM')+' · '+count+' observations'));b.addEventListener('click',()=>{byId('hardware').value=byId('hardware').value===key?'':key;render()});root.append(b);}
}
const numeric=id=>{const v=byId(id).value;return v===''?null:Number(v)};
function cell(tr,main,detail='',cls=''){const td=element('td');td.append(element('strong',main,cls));if(detail)td.append(element('span',detail,'muted'));tr.append(td);return td}
function render(){
 hardwareCards();
 const chosen=byId('protocol').value,group=byId('workload').value,scope=chosen?rows.filter(r=>r.result.protocolSha256===chosen):[];
 const matched=scope.length>0&&scope.every(r=>r.result.comparable===true),agent=matched&&scope.every(r=>r.result.kind==='agent'),perf=matched&&scope.every(r=>r.result.kind==='performance');
 for(const value of ['speed','quality','useful'])byId('sort').querySelector('option[value="'+value+'"]').disabled=value==='speed'?!perf:!agent;
 if(byId('sort').selectedOptions[0]?.disabled)byId('sort').value='hardware';
 byId('min-quality').disabled=!agent;if(!agent)byId('min-quality').value='';
 byId('match-note').textContent=agent?'Matched quality protocol selected. Scores use the same case set, seed, context and workload budget.':perf?'Matched generation workload selected. Throughput rankings use identical output-length protocol.':group?'Similar recorded workload: side-by-side observations across source versions are informational, not proven equivalent. Select an exact protocol to rank.':'Select one matched protocol to enable rankings. Mixed and informational observations are listed, not ranked by quality or speed.';
 const maxPeak=numeric('max-peak'),maxLimit=numeric('max-limit'),minSpeed=numeric('min-speed'),minQuality=numeric('min-quality');
 const filtered=rows.filter(r=>filterIds.every(id=>!byId(id).value||field[id](r)===byId(id).value)&&
 (maxPeak===null||r.memory.peakBytes<=maxPeak*GIB)&&(maxLimit===null||r.memory.ceilingBytes<=maxLimit*GIB)&&
 (minSpeed===null||speed(r)!==null&&speed(r)>=minSpeed)&&(minQuality===null||agent&&quality(r)!==null&&quality(r)>=minQuality));
 const order=byId('sort').value;
 function tie(a,b){return a.model.repository.localeCompare(b.model.repository)||a.hardware.device.localeCompare(b.hardware.device)||a.result.protocolSha256.localeCompare(b.result.protocolSha256)}
 filtered.sort((a,b)=>order==='speed'?(speed(b)??-1)-(speed(a)??-1)||tie(a,b):order==='quality'?(quality(b)??-1)-(quality(a)??-1)||tie(a,b):order==='useful'?(useful(b)??-1)-(useful(a)??-1)||tie(a,b):order==='peak'?a.memory.peakBytes-b.memory.peakBytes||tie(a,b):order==='limit'?b.memory.ceilingBytes-a.memory.ceilingBytes||tie(a,b):order==='model'?tie(a,b):a.hardware.device.localeCompare(b.hardware.device)||tie(a,b));
 byId('shown').textContent=filtered.length+' of '+rows.length+' observations';
 const body=byId('results');body.replaceChildren();
 for(const r of filtered){
  const tr=element('tr'),p=r.result.protocol,m=r.result.metrics,rt=r.runtime;
  cell(tr,r.hardware.device,gib(r.hardware.deviceMemoryBytes)+' '+r.hardware.kind+' · '+r.hardware.platform+' · '+gib(r.hardware.systemMemoryBytes)+' system RAM');
  const td=element('td'),link=element('a',r.model.repository);link.href='https://huggingface.co/'+r.model.repository+'/tree/'+r.model.revision;link.rel='noopener noreferrer';link.target='_blank';td.append(link,element('span',r.model.quantization+' · rev '+r.model.revision.slice(0,10),'muted'),element('span','SHA '+r.model.artifactSha256.slice(0,12),'muted'));tr.append(td);
  cell(tr,rt.backend+' '+rt.version,fmt(rt.contextTokens)+' ctx · K/V '+(rt.cacheTypeK??'default')+'/'+(rt.cacheTypeV??'default')+' · FA '+(rt.flashAttention??'default')+' · batch '+(rt.batchSize??'default')+'/'+(rt.microbatchSize??'default')+' · '+rt.optimization);
  const pt=cell(tr,p.suite,p.samples+' cases · '+r.result.protocolSha256.slice(0,12)+' · Badgr '+r.provenance.badgrCommit.slice(0,8));pt.append(element('span',r.result.comparable?(matched?'Matched protocol':'Exact group available'):'Informational','badge'));
  cell(tr,fmt(speed(r)),r.result.kind==='performance'&&Number.isFinite(m.endToEndOutputTokensPerSecond)?'End-to-end '+fmt(m.endToEndOutputTokensPerSecond):'','speed');
  cell(tr,fmt(m.promptTokensPerSecond));cell(tr,Number.isFinite(m.ttftMs)?fmt(m.ttftMs)+' ms':'—');
  cell(tr,quality(r)===null?'—':fmt(quality(r))+'%',r.result.kind==='agent'?m.strictSuccesses+'/'+m.measured+' strict · '+m.functionalSuccesses+'/'+m.measured+' functional':'','quality');
  cell(tr,fmt(useful(r)),r.result.kind==='agent'?fmt(m.elapsedSeconds)+' s total':'','quality');
  cell(tr,gib(r.memory.peakBytes)+' / '+gib(r.memory.ceilingBytes),r.memory.scope+' · '+r.memory.samples+' samples · '+r.memory.samplingIntervalMs+' ms');
  body.append(tr);
 }
 byId('empty').hidden=filtered.length>0;byId('empty').textContent=rows.length?'No results match these filters.':'No public benchmark summaries yet. Fictional examples are not published.';
}
function init(data){
 if(data.schemaVersion!==1||!Array.isArray(data.contributions))throw new Error('Invalid results registry');
 rows=data.contributions.flatMap(c=>c.results.map(result=>({...c,result})));
 const hMap=new Map();for(const r of rows){const key=hwKey(r.hardware),prior=hMap.get(key);hMap.set(key,{key,h:r.hardware,count:(prior?.count??0)+1})}hardwareRows=[...hMap.values()].sort((a,b)=>a.h.device.localeCompare(b.h.device));
 byId('count-hardware').textContent=hardwareRows.length;byId('count-models').textContent=new Set(rows.map(r=>modelKey(r.model))).size;byId('count-results').textContent=rows.length;byId('count-submissions').textContent=data.contributions.length;
 for(const id of filterIds){const opts=[...new Set(rows.map(field[id]))].sort((a,b)=>id==='context'?Number(a)-Number(b):a.localeCompare(b));optionList(id,opts,id==='hardware'?key=>hardwareText(hMap.get(key).h):id==='protocol'?protocolText:id==='workload'?workloadText:x=>x)}
 for(const id of [...filterIds,'max-peak','max-limit','min-speed','min-quality','sort'])byId(id).addEventListener('input',render);
 byId('workload').addEventListener('input',()=>{byId('protocol').value='';render()});
 byId('protocol').addEventListener('input',()=>{const chosen=byId('protocol').value;if(chosen&&byId('workload').value&&!rows.some(r=>r.result.protocolSha256===chosen&&workloadKey(r)===byId('workload').value))byId('workload').value='';render()});
 byId('all-hardware').addEventListener('click',()=>{byId('hardware').value='';render()});
 byId('reset').addEventListener('click',()=>{for(const id of [...filterIds,'max-peak','max-limit','min-speed','min-quality'])byId(id).value='';byId('sort').value='hardware';render()});
 render();
}
fetch('./results.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Registry unavailable');return r.json()}).then(init).catch(()=>{byId('shown').textContent='Results unavailable';byId('empty').hidden=false;byId('empty').textContent='Could not load the public registry. Refresh later.'});
