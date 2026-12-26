// Static, data-only view. Never merge records from distinct contribution IDs.
const byId=id=>document.getElementById(id),GIB=2**30;
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:2}):'—';
const gib=n=>Number.isFinite(n)?fmt(n/GIB)+' GiB':'—';
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
const hwKey=h=>[h.kind,h.device,h.deviceMemoryBytes,h.systemMemoryBytes,h.platform,h.architecture].join('|');
const modelKey=m=>m.repository+'@'+m.revision;
const architectureKey=m=>modelKey(m)+'@'+m.artifactSha256;
let architectureEvidence=new Map();
const architectureFor=m=>architectureEvidence.get(architectureKey(m));
const architectureNames={'dense':'Dense','moe':'MoE','hybrid-dense':'Hybrid · dense','hybrid-moe':'Hybrid · MoE','unknown':'Unknown'};
function architectureLabel(m){return architectureNames[architectureFor(m)?.architectureKind??'unknown']??'Unknown';}
function modelTraits(td,m){
 const a=architectureFor(m);const label=architectureLabel(m);
 const badge=el('span','Architecture: '+label+(a?.totalParameters!=null?' · '+fmt(a.totalParameters/1e9)+'B total'+(a.parameterScope==='repository-revision'?' (repo)':''):'') ,'architecture-badge');
 td.append(badge);
 const detail=el('details','','run-details');detail.append(el('summary','Model capabilities'));
 detail.append(el('span','Family: '+(a?.architectureFamily??'Unknown'),'muted'),el('span','Architecture: '+label,'muted'),el('span','Total parameters: '+(a?.totalParameters==null?'Unknown':a.totalParameters.toLocaleString('en')+' ('+(a.parameterScope==='repository-revision'?'publisher repository/revision':'artifact')+')'),'muted'),el('span','Active parameters: '+(a?.activeParameters==null?'Unknown':a.activeParameters.toLocaleString('en')),'muted'),el('span','Experts: '+(a?.expertCount??'Unknown')+' · active '+(a?.activeExperts??'Unknown'),'muted'),el('span','MTP capability: '+(a?.mtpCapability==='supported'?'Declared supported':a?.mtpCapability==='unsupported'?'Declared unsupported':'Unknown'),'muted'),el('span','DFlash capability: '+(a?.dflashCapability==='supported'?'Declared supported'+(a.dflashRole==='target-declared'?' (target)':a.dflashRole==='draft'?' (draft)':''):a?.dflashCapability==='unsupported'?'Declared unsupported':'Unknown'),'muted'));
 for(const e of a?.evidence??[]){if(typeof e.sourceUrl!=='string'||!e.sourceUrl.startsWith('https://huggingface.co/'))continue;const link=el('a','Source: '+e.kind+' ↗');link.href=e.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';detail.append(link);}
 if(!a)detail.append(el('span','No verified evidence for this exact artifact.','muted'));
 td.append(detail);return td;
}
function runtimeTraits(td,rt){const f=rt?.flashAttention;const requested=f===true||f==='on'?'On':f===false||f==='off'?'Off':f==='auto'?'Auto':'Default';td.append(el('span','FA requested: '+requested,'architecture-badge'));const d=el('details','','run-details');d.append(el('summary','Runtime settings'),el('span','Flash Attention requested: '+requested,'muted'),el('span','Flash Attention effective: Unknown (not independently recorded)','muted'),el('span','MTP used: Unknown · DFlash used: Unknown','muted'));td.append(d);}

/** Links are presentation-only, built from the exact archived artifact repo.
 * No inference from display aliases or base model names, no per-render lookup. */
function modelCardUrls(m){
 const repo=m?.repository,revision=m?.revision;
 if(typeof repo!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(repo)||repo.includes('..')||repo.includes('--')||repo.split('/').some(x=>/[.-]$/.test(x))||typeof revision!=='string'||!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision))return null;
 const root='https://huggingface.co/'+repo.split('/').map(encodeURIComponent).join('/');
 return {card:root,pinned:root+'/tree/'+encodeURIComponent(revision)};
}
function modelCardLinks(td,m){
 const urls=modelCardUrls(m);if(!urls)return td;const identity=exactArtifactDate(m);if(identity)td.append(el('span',identity.model,'muted'));
 const links=el('span','','model-card-links');
 for(const [label,url,title] of [['Model card ↗',urls.card,'Hugging Face model card for the exact artifact repository (publisher contents can change)'],['Pinned revision ↗',urls.pinned,'Files at the immutable archived model revision']]){
  const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.title=title;links.append(a);
 }td.append(links);return td;
}
const workloadKey=r=>JSON.stringify([r.result.kind,Object.entries(r.result.protocol).sort(([a],[b])=>a.localeCompare(b))]);
const isAgentic=r=>r?.protocol?.suite==='agentic-rating-v1';
const quality=r=>r?.kind==='agent'&&!isAgentic(r)?100*r.metrics.strictSuccesses/r.metrics.measured:null;
const useful=r=>r?.kind==='agent'&&!isAgentic(r)?60*r.metrics.strictSuccesses/r.metrics.elapsedSeconds:null;
const bucket=r=>r.kind==='performance'?'perf':r.protocol.suite==='quick'?'quick':r.protocol.suite.startsWith('standard-heldout')?'heldout':r.protocol.suite==='domain-scorecard-v1'?'domain':r.protocol.suite==='professional-work-v1'?'professional':r.protocol.suite==='coverage-resume-v1'?'coverage':isAgentic(r)?'agentic':'other';
const bucketNames={perf:'Runtime',quick:'Quick screening',heldout:'Held-out',other:'Other quality',domain:'Domain study',professional:'Professional work',coverage:'Cumulative coverage',agentic:'Agentic rating'};
const protocolDesc=r=>r.protocol.suite+' · '+r.protocol.samples+' cases · '+r.protocolSha256.slice(0,12)+(r.comparable?' · exact protocol':' · informational');
let releaseDates=new Map(),testDates=new Map(),artifactDates=new Map(),artifactDateRevisions=new Set(),revisionArtifacts=new Map();
const exactArtifactDate=m=>artifactDates.get(architectureKey(m))??null;
const releaseFor=g=>{const m=g.model,k=modelKey(m);return exactArtifactDate(m)??(!artifactDateRevisions.has(k)&&revisionArtifacts.get(k)?.size===1?releaseDates.get(k)??null:null)};
const sourceFor=(g,r)=>g.observationSources?.get(r)??g;
const testFor=(g,r)=>testDates.get(sourceFor(g,r).contributionId+'@'+r.protocolSha256)??null;
function latestTest(g){const dated=g.results.map(r=>testFor(g,r)).filter(Boolean).sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt));return {date:dated[0]??null,known:dated.length,total:g.results.length};}
const utcText=d=>d?.recordedAt?.replace('T',' ').slice(0,19)+' UTC';
let contributions=[],observations=[],hardwareRows=[],sortKey='auto',sortDirection='desc',secondary='none';
const filterIds=['hardware','model','backend','version','quantization','architecture','context','suite','workload','protocol'];
const field={hardware:r=>hwKey(r.hardware),model:r=>r.model.repository,backend:r=>r.runtime.backend,version:r=>r.runtime.version,quantization:r=>r.model.quantization,architecture:r=>architectureFor(r.model)?.architectureKind??'unknown',context:r=>String(r.runtime.contextTokens),suite:r=>r.result.protocol.suite,workload:workloadKey,protocol:r=>r.result.protocolSha256};
const metric=(g,k,m)=>g.parts[k].length===1?g.parts[k][0].metrics[m]??null:null;
const one=(g,k)=>g.parts[k].length===1?g.parts[k][0]:null;
const score=(g,k)=>quality(one(g,k));const correct=(g,k)=>useful(one(g,k));
const domains={python_coding:'Python tasks (strict)',programming:'Programming',terminal:'Terminal',mathematics:'Mathematics',science:'Science',web:'Web (offline)',engineering:'Engineering',design_functional:'Design (functional)',office:'Office',data_analytics:'Data analytics',spreadsheet_tabular:'Spreadsheet / tabular',accounting:'Accounting',agent_memory_state:'Agent memory / state',reasoning_instruction:'Reasoning / instruction',multilingual_fr_en:'Multilingual (FR/EN)',code_maintenance:'Code maintenance',document_synthesis:'Document synthesis'};
const resultCard=r=>r?.kind==='agent'?(r.protocol.suite==='coverage-resume-v1'&&r.coverageScorecard?.protocol==='coverage-resume-v1'?{...r.coverageScorecard.scorecard,protocol:'coverage-resume-v1',fixtureProtocol:r.coverageScorecard.fixtureProtocol,cumulativeComplete:r.coverageScorecard.complete,batches:r.coverageScorecard.batches}:r.protocol.suite==='professional-work-v1'&&r.professionalScorecard?.protocol==='professional-work-v1'?r.professionalScorecard:r.domainScorecard?.protocol==='domain-scorecard-v1'?r.domainScorecard:null):null;
const scorecards=results=>results.map(resultCard).filter(Boolean);
const pythonTaskNote='The dedicated domain-scorecard-v1 Python tasks require a native write_file tool action, a saved Python file passing independent hidden tests, and the exact final reply DONE. Missing any requirement means strict failure. A 0% strict task score does not establish whether a model can write correct Python in a direct chat response; that separate capability was not measured by this protocol.';
const pythonAgentCard=c=>c?.scope==='dedicated'&&(c.protocol==='domain-scorecard-v1'||c.protocol==='coverage-resume-v1'&&c.fixtureProtocol==='domain-scorecard-v1');
const domainRow=(card,key)=>card?.rows?.find(r=>r.domain===key);
const domainKey=(card,row,commit)=>card?.scope==='dedicated'&&(card.protocol!=='coverage-resume-v1'||card.cumulativeComplete===true)&&row?.status==='complete'&&typeof row.fingerprint==='string'?card.protocol+'@'+row.fingerprint+'@'+commit:null;
function domainEvidence(g){const key=byId('domain').value;if(!key)return {row:null,reason:'Choose a domain'};
 const observations=g.results.map(r=>({r,card:resultCard(r)})).filter(x=>domainRow(x.card,key)),dedicated=observations.filter(x=>x.card.scope==='dedicated'),pool=dedicated.length?dedicated:observations.filter(x=>domainRow(x.card,key)?.measured>0);
 let selected=pool[0];if(pool.length>1){if(!g.decision)return {row:null,reason:'Multiple protocols'};const latest=selectObserved(pool.map(x=>sourceFor(g,x.r)));if(!latest)return {row:null,reason:'Multiple reports; latest unverified'};selected=pool.find(x=>x.r===latest.result);}
 const card=selected?.card,row=domainRow(card,key);return {card,row,record:selected?.r,count:pool.length,reason:row?'Not measured':scorecards(g.allResults).some(c=>domainRow(c,key))&&!observations.length?'Filtered out':'Not measured'};
}
const rankableDomain=(card,row)=>card?.scope==='dedicated'&&row?.status==='complete'&&(card.protocol!=='coverage-resume-v1'||card.cumulativeComplete===true);

const domainValue=(g,metric)=>{const {card,row}=domainEvidence(g);return rankableDomain(card,row)&&row?.measured>0&&Number.isFinite(row[metric])?row[metric]*(metric==='strictSuccessRate'?100:1):null;};
const selectedDomainProtocol=()=>byId('domain-protocol').value;
function domainProtocolOptions(){const key=byId('domain').value,options=new Set();if(key)for(const r of observations){const c=resultCard(r.result),d=domainKey(c,domainRow(c,key),r.provenance.badgrCommit);if(d)options.add(d)}optionList('domain-protocol',[...options].sort(),d=>{const [protocol,fingerprint,commit]=d.split('@');return (protocol==='professional-work-v1'?'Professional':protocol==='coverage-resume-v1'?'Cumulative':'Domain')+' complete '+fingerprint.slice(0,12)+' · Badgr '+commit.slice(0,8)});byId('domain-protocol').disabled=!key||!options.size;}
function activeColumn(c){return c.scope!=='domain'||!!byId('domain').value;}
function syncSortOptions(){const opts=columns.filter(activeColumn);byId('sort').replaceChildren(new Option(byId('view')?.value==='decision'?'Measured decision order (not an overall rank)':'Best overall (informational unless matched)','auto'),...opts.map(c=>new Option(c.label,c.key)));byId('secondary').replaceChildren(new Option('None','none'),...opts.map(c=>new Option(c.label,c.key)));if(!opts.some(c=>c.key===sortKey))sortKey='auto';if(!opts.some(c=>c.key===secondary))secondary='none';byId('sort').value=sortKey;byId('secondary').value=secondary;}
// Evidence tier prevents quick-only scores from outranking measured held-out
// observations in the informative overall view; screening is a distinct tier.
const evidenceTier=g=>g.parts.heldout.some(r=>r.protocol.suite==='standard-heldout')?4:g.parts.heldout.length?3:g.parts.quick.length?2:g.parts.other.length?1:0;
const columns=[
 {key:'hardware',label:'Hardware',value:g=>g.hardware.device},
 {key:'model',label:'Model / artifact',value:g=>g.model.repository},
 {key:'runtime',label:'Runtime / configuration',value:g=>[g.runtime.backend,g.runtime.version,g.runtime.optimization,g.runtime.contextTokens,g.runtime.cacheTypeK,g.runtime.cacheTypeV,g.runtime.flashAttention,g.runtime.batchSize,g.runtime.microbatchSize,g.runtime.threads].join(' · ')},
 {key:'coverage',label:'Measured coverage / protocols',value:g=>g.allResults.length},
 {key:'speed',label:'Generation tok/s',value:g=>metric(g,'perf','generationTokensPerSecond'),scope:'perf'},
 {key:'prompt',label:'Prompt tok/s',value:g=>metric(g,'perf','promptTokensPerSecond'),scope:'perf'},
 {key:'ttft',label:'TTFT (ms)',value:g=>metric(g,'perf','ttftMs'),scope:'perf',low:true},
 {key:'e2e',label:'End-to-end tok/s',value:g=>metric(g,'perf','endToEndOutputTokensPerSecond'),scope:'perf'},
 {key:'quickQuality',label:'Quick screening strict %',value:g=>score(g,'quick'),scope:'quick'},
 {key:'quickUseful',label:'Quick screening correct/min',value:g=>correct(g,'quick'),scope:'quick'},
 {key:'heldoutQuality',label:'Held-out strict %',value:g=>score(g,'heldout'),scope:'heldout'},
 {key:'heldoutUseful',label:'Held-out correct/min',value:g=>correct(g,'heldout'),scope:'heldout'},
 {key:'otherQuality',label:'Other strict %',value:g=>score(g,'other'),scope:'other'},
 {key:'otherUseful',label:'Other correct/min',value:g=>correct(g,'other'),scope:'other'},
 {key:'peak',label:'Peak memory (GiB)',value:g=>g.memory?.peakBytes??null,low:true},
 {key:'limit',label:'Memory ceiling (GiB)',value:g=>g.memory?.ceilingBytes??null,low:true},
 {key:'utilization',label:'Ceiling utilization %',value:g=>g.memory?100*g.memory.peakBytes/g.memory.ceilingBytes:null},
 {key:'headroom',label:'Ceiling headroom (GiB)',value:g=>g.memory?g.memory.ceilingBytes-g.memory.peakBytes:null},
 {key:'domainQuality',label:'Domain strict %',value:g=>domainValue(g,'strictSuccessRate'),scope:'domain'},
 {key:'domainUseful',label:'Domain correct/min',value:g=>domainValue(g,'correctTasksPerMinute'),scope:'domain'},
 {key:'releaseDate',label:'Model release date',value:g=>releaseFor(g)?.releaseDate??null},
 {key:'testDate',label:'Test recorded (UTC)',value:g=>latestTest(g).date?.recordedAt??null}
];
const col=k=>columns.find(c=>c.key===k);
const dateColumnOrder=shown=>[...shown.filter(c=>['hardware','model'].includes(c.key)),...shown.filter(c=>['releaseDate','testDate'].includes(c.key)),...shown.filter(c=>!['hardware','model','releaseDate','testDate'].includes(c.key))];
const presets={core:['hardware','model','runtime','coverage','speed','ttft','quickQuality','heldoutQuality','peak'],speed:['hardware','model','runtime','coverage','speed','prompt','ttft','e2e','peak'],quality:['hardware','model','runtime','coverage','quickQuality','quickUseful','heldoutQuality','heldoutUseful','otherQuality','otherUseful'],memory:['hardware','model','runtime','coverage','peak','limit','utilization','headroom']};
function visibleColumns(plan){const preset=byId('columns').value;if(preset==='all')return dateColumnOrder(columns.filter(activeColumn));const keys=new Set(presets[preset]??presets.core);keys.add('releaseDate');keys.add('testDate');keys.add(plan[0].key);if(sortKey!=='auto'&&secondary!=='none')keys.add(secondary);if(byId('domain').value){keys.add('domainQuality');keys.add('domainUseful')}else if(byId('min-quality').value!==''&&byId('quality-filter-scope').value!=='any-measured'){for(const k of ['quickQuality','heldoutQuality','otherQuality'])keys.add(k)}return dateColumnOrder(columns.filter(c=>keys.has(c.key)&&activeColumn(c)));}

function optionList(id,items,labelFn=x=>x){const e=byId(id);e.replaceChildren(new Option('All',''));for(const v of items)e.append(new Option(labelFn(v),v));}
function hardwareText(h){return h.device+' · '+gib(h.deviceMemoryBytes)+(h.kind==='dedicated-gpu'?' VRAM':h.kind==='unified-memory'?' unified':' RAM')}
function protocolText(id){const r=observations.find(x=>x.result.protocolSha256===id);return protocolDesc(r.result)}
function workloadText(key){const group=observations.filter(r=>workloadKey(r)===key),p=group[0].result.protocol,count=new Set(group.map(r=>r.provenance.badgrCommit)).size;return p.suite+' · '+p.samples+' cases · '+p.contextTokens+' ctx · seed '+p.seed+' · cases '+p.caseSetSha256.slice(0,10)+' · '+count+' source version'+(count===1?'':'s')+' (informational)'}
function hardwareCards(){const root=byId('hardware-cards');root.replaceChildren();if(!hardwareRows.length){root.append(el('p','No submitted hardware yet. Contribute a verified run to populate the registry.','empty'));return}for(const {key,h,count} of hardwareRows){const b=el('button','','hardware-tile');b.type='button';b.setAttribute('aria-pressed',String(byId('hardware').value===key));b.append(el('strong',h.device),el('small',gib(h.deviceMemoryBytes)+' '+(h.kind==='dedicated-gpu'?'VRAM':h.kind==='unified-memory'?'unified':'RAM')+' · '+count+' contributions'));b.addEventListener('click',()=>{byId('hardware').value=byId('hardware').value===key?'':key;render()});root.append(b)}}
const numeric=id=>{const v=byId(id).value;return v===''?null:Number(v)};
// Decision rows are a presentation-only join on every public artifact, hardware
// and launch-configuration field. A different quantization, revision, runtime
// version or setting always remains a different row. Observations retain
// original contribution/protocol identity; no metric is averaged or pooled.
const configIdentity=c=>JSON.stringify([c.model,c.hardware,c.runtime].map(o=>Object.entries(o).sort(([a],[b])=>a.localeCompare(b))));
const timeFor=o=>testFor(o,o.result)?.recordedAt??null;
function selectObserved(pool){
 if(pool.length===1)return pool[0];if(!pool.length||pool.some(o=>!timeFor(o)))return null;
 const ordered=[...pool].sort((a,b)=>timeFor(b).localeCompare(timeFor(a))||a.contributionId.localeCompare(b.contributionId)||a.result.protocolSha256.localeCompare(b.result.protocolSha256));
 return timeFor(ordered[0])===timeFor(ordered[1])?null:ordered[0];
}
function decisionRows(filtered){
 const all=new Map(),visible=new Map();
 for(const o of observations){const k=configIdentity(o);if(!all.has(k))all.set(k,[]);all.get(k).push(o)}
 for(const o of filtered){const k=configIdentity(o);if(!visible.has(k))visible.set(k,[]);visible.get(k).push(o)}
 return [...visible].map(([k,pool])=>{
  const members=all.get(k),buckets=Object.fromEntries(Object.keys(bucketNames).map(b=>[b,pool.filter(o=>bucket(o.result)===b)]));
  const picked=Object.fromEntries(Object.entries(buckets).map(([b,v])=>[b,selectObserved(v)]));
  const primary=picked.perf??picked.heldout??picked.quick??picked.other??picked.agentic??selectObserved(pool.filter(o=>resultCard(o.result)))??null;
  const c=primary??pool[0],g={...c,decision:true,configurationKey:k,visibleObservations:pool,allObservations:members,
    observationSources:new Map(members.map(o=>[o.result,o])),results:pool.map(o=>o.result),allResults:members.map(o=>o.result),
    picked,buckets,parts:Object.fromEntries(Object.entries(picked).map(([b,o])=>[b,o?[o.result]:[]])),memory:primary?.memory??null};
  g.coverageOnly=!pool.some(o=>['perf','quick','heldout','other','agentic'].includes(bucket(o.result)));
  return g;
 });
}
const latestCoverage=g=>selectObserved(g.visibleObservations.filter(o=>resultCard(o.result)));
const coverageProgress=o=>{const r=o?.result,c=resultCard(r);return c?{measured:c.rows.reduce((n,d)=>n+d.measured,0),expected:c.rows.reduce((n,d)=>n+d.expected,0),complete:c.protocol==='coverage-resume-v1'?c.cumulativeComplete:c.complete,label:c.protocol==='coverage-resume-v1'?'Cumulative '+c.fixtureProtocol:c.protocol==='professional-work-v1'?'Professional work':c.scope==='legacy-partial'?'Legacy partial':'Domain study'}:null};
function grouped(c,results){const parts=Object.fromEntries(Object.keys(bucketNames).map(k=>[k,[]]));for(const r of results)parts[bucket(r)].push(r);return {...c,parts,results,allResults:c.results};}
function cell(tr,main,detail='',cls=''){const td=el('td');td.append(el('strong',main,cls));if(detail)td.append(el('span',detail,'muted'));tr.append(td);return td}
function missing(g,k){if(g.decision&&g.buckets[k]?.length>1&&!g.picked[k])return 'Multiple observations; latest unverified';return g.parts[k].length>1?'Multiple protocols':g.allResults.some(r=>bucket(r)===k)&&!g.parts[k].length?'Filtered out':'Not measured';}
function selectedSourceDetail(g,scope){if(!g.decision||!scope||!g.picked[scope])return '';const o=g.picked[scope],n=g.buckets[scope].length;return (n>1?'Latest of '+n+' · ':'')+o.result.protocol.suite+' · '+(o.result.comparable?'Exact protocol':'Informational')+(timeFor(o)?' · '+timeFor(o).slice(0,10):' · Time unavailable');}
function metricCell(tr,g,c,formatted,detail,cls){const n=c.value(g);if(n===null||n===undefined||!Number.isFinite(n)){cell(tr,'—',missing(g,c.scope),'missing');return}cell(tr,formatted(n),[detail,selectedSourceDetail(g,c.scope)].filter(Boolean).join(' · '),cls==='quality'&&n===0?'partial-evidence':cls)}
function releaseCell(tr,g){const release=releaseFor(g);if(!release?.releaseDate){cell(tr,'—','Publisher date unavailable','missing');return}const td=cell(tr,release.releaseDate,release.model);const a=el('a','Publisher release');a.href=release.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';td.append(a)}
function testCell(tr,g,r=null){const t=r?{date:testFor(g,r),known:testFor(g,r)?1:0,total:1}:latestTest(g);if(!t.date){cell(tr,'—','Verified test time unavailable','missing');return}const d=t.date;const detail=(t.total>1?'Latest known · '+t.known+'/'+t.total+' observations dated':d.evidence==='guarded-coverage-batch-record-at'?'Latest measured batch':'Recorded after test');const td=cell(tr,utcText(d),detail);const local=el('span',new Date(d.recordedAt).toLocaleString()+' local','muted');local.title=d.recordedAt;td.append(local);}
function shortRuntimeVersion(version){const semantic=/^(\d+\.\d+\.\d+(?:-(?:dev|alpha\d*|beta\d*|rc\d*))?)-b\d+(?:-[a-f0-9]+)?$/.exec(version);if(semantic)return semantic[1];const build=/^b(\d+)(?:-[a-f0-9]+)?$/.exec(version);return build?'build '+build[1]:'Version details';}
function runtimeBuildDetails(td,rt){const details=el('details','','run-details');details.append(el('summary','Build details'),el('span','Exact runtime '+rt.version,'muted'));td.append(details);td.title='Exact runtime '+rt.version;}
function decisionCoverageCell(tr,g){
 const coverage=g.visibleObservations.filter(o=>resultCard(o.result)),chosen=latestCoverage(g),p=coverageProgress(chosen);
 const measured=p?p.measured+'/'+p.expected+' measured':coverage.length?'Multiple coverage reports':'Coverage not measured';
 const td=cell(tr,measured,p?[p.label,p.complete?'Complete':'Partial',coverage.length>1?'Latest of '+coverage.length+' reports':''].filter(Boolean).join(' · '):coverage.length?'Latest not verified · see evidence':g.parts.agentic.length?'Agentic rating in separate evidence panel':'No domain scorecard');
 const d=el('details','','run-details');d.append(el('summary','All '+g.allObservations.length+' exact observations'),el('span','Same public artifact, hardware and launch configuration. Reports are separate; no score pooling.','muted'));
 for(const o of g.allObservations){const r=o.result,m=r.metrics,cp=coverageProgress(o),summary=isAgentic(r)?agenticSummary(r):r.kind==='agent'?m.strictSuccesses+'/'+m.measured+' strict · '+fmt(useful(r))+' correct/min':fmt(m.generationTokensPerSecond)+' gen tok/s · '+fmt(m.promptTokensPerSecond)+' prompt tok/s · '+fmt(m.ttftMs)+' ms TTFT';
  const row=el('div','','run-details');row.append(el('strong',r.protocol.suite+' · '+summary),el('span',(cp?cp.measured+'/'+cp.expected+' measured · '+cp.label+' · ':'')+(timeFor(o)?utcText(testFor(o,r)):'Test time unavailable')+' · '+(g.visibleObservations.includes(o)?'Visible':'Filtered out'),'muted'));
  const proof=el('details','','run-details');proof.append(el('summary','Exact source proof'),el('span','Contribution '+o.contributionId+' · Badgr '+o.provenance.badgrCommit,'muted'),el('span','Protocol '+r.protocolSha256+' · Model revision '+o.model.revision+' · Artifact '+o.model.artifactSha256,'muted'),el('span','Peak '+gib(o.memory.peakBytes)+' · ceiling '+gib(o.memory.ceilingBytes)+' · '+o.memory.scope,'muted'));row.append(proof);d.append(row);
 }td.append(d);
}
function coverageCell(tr,g){if(g.decision){decisionCoverageCell(tr,g);return}const counts=Object.fromEntries(Object.keys(bucketNames).map(k=>[k,g.allResults.filter(r=>bucket(r)===k).length]));const text=Object.entries(counts).filter(([,n])=>n).map(([k,n])=>(k==='heldout'&&!g.allResults.some(r=>r.protocol.suite==='standard-heldout')?'Held-out screening':bucketNames[k])+(n>1?' ×'+n:'')).join(' + ');const td=cell(tr,text||'Not measured',counts.heldout?'':'Held-out not measured');const d=el('details','','run-details'),s=el('summary','Protocols & provenance');d.append(s,el('span','Contribution '+g.contributionId.slice(0,12)+' · Badgr '+g.provenance.badgrCommit,'muted'),el('span','Model revision '+g.model.revision+' · artifact SHA '+g.model.artifactSha256,'muted'),el('span',col('runtime').value(g),'muted'),el('span',g.hardware.kind+' · '+g.hardware.platform+' · '+g.hardware.architecture+' · '+gib(g.hardware.systemMemoryBytes)+' system RAM','muted'),el('span',g.memory.scope+' · '+g.memory.samples+' samples · '+g.memory.samplingIntervalMs+'ms','muted'));for(const r of g.allResults){const m=r.metrics,summary=isAgentic(r)?agenticSummary(r):r.kind==='agent'?m.strictSuccesses+'/'+m.measured+' strict · '+(m.functionalSuccesses===null?'Functional not measured':m.functionalSuccesses+'/'+m.measured+' functional')+' · '+fmt(useful(r))+' correct/min':fmt(m.generationTokensPerSecond)+' gen tok/s · '+fmt(m.promptTokensPerSecond)+' prompt tok/s · '+fmt(m.ttftMs)+' ms TTFT · '+fmt(m.endToEndOutputTokensPerSecond)+' end-to-end tok/s';d.append(el('span',protocolDesc(r)+(g.results.includes(r)?'':' · filtered out')+' · '+summary+' · '+(testFor(g,r)?utcText(testFor(g,r))+' recorded':'Test time unavailable'),'muted'))}td.append(d);const cards=scorecards(g.allResults);if(cards.length){const panel=el('details','','run-details'),summary=el('summary','Domain scorecards ('+cards.length+')');panel.append(summary);for(const card of cards){panel.append(el('strong',card.protocol==='coverage-resume-v1'?'Cumulative '+card.fixtureProtocol+' · '+card.batches+' finalized batches · '+(card.cumulativeComplete?'complete':'partial (unranked)'):card.protocol==='professional-work-v1'?'Dedicated professional work':card.scope==='dedicated'?'Dedicated domain study':'Legacy partial evidence','muted'));if(card.protocol==='professional-work-v1')panel.append(el('span','Not measured: multimodal, native XLSX, long-term memory, live web.','muted'));for(const row of card.rows){const val=row.measured?fmt(100*row.strictSuccessRate)+'% · '+row.strictSuccesses+'/'+row.measured+' strict · '+fmt(row.correctTasksPerMinute)+' correct/min':'Not measured';panel.append(el('span',domains[row.domain]+': '+val+' · '+row.measured+'/'+row.expected+' measured · '+row.status.replace('_',' ')+(row.fingerprint?' · '+row.fingerprint.slice(0,12):''),'muted'))}}td.append(panel)}}
function displayRow(g,shownColumns){const tr=el('tr'),rt=g.runtime;cell(tr,g.hardware.device,gib(g.hardware.deviceMemoryBytes)+(g.hardware.kind==='dedicated-gpu'?' VRAM':g.hardware.kind==='unified-memory'?' unified':' RAM'));const td=cell(tr,g.model.repository,g.model.quantization);modelCardLinks(td,g.model);modelTraits(td,g.model);td.title='Exact model revision '+g.model.revision+' · artifact '+g.model.artifactSha256;
 const runtimeTd=cell(tr,rt.backend.replace('llama.cpp-','').toUpperCase()+' · '+shortRuntimeVersion(rt.version),fmt(rt.contextTokens)+' ctx · '+(rt.cacheTypeK??'default')+'/'+(rt.cacheTypeV??'default')+(rt.optimization==='none'?'':' · '+rt.optimization));runtimeBuildDetails(runtimeTd,rt);runtimeTraits(runtimeTd,rt);coverageCell(tr,g);
 for(const c of columns.slice(4,8)){const r=one(g,'perf'),detail=!g.decision&&r&&c.key==='speed'?(r.comparable?'Exact workload':'Smoke · informational'):'';metricCell(tr,g,c,fmt,detail,c.key==='speed'?'speed':'')}
 for(const k of ['quick','heldout','other']){const r=one(g,k),p=r?.protocol,m=r?.metrics,detail=r?m.strictSuccesses+'/'+m.measured+' strict'+(k==='quick'?' · screening':'')+(k==='heldout'&&p.suite!=='standard-heldout'?' · screening':k==='other'?' · '+p.suite:''):'';metricCell(tr,g,col(k+'Quality'),n=>fmt(n)+'%',detail,'quality');metricCell(tr,g,col(k+'Useful'),fmt,r?fmt(m.elapsedSeconds)+' s · '+p.suite:'','quality')}
 cell(tr,gib(g.memory?.peakBytes),g.decision?(g.memory?'One selected report · '+g.memory.scope:'No unambiguous report'):g.provenance.evidence==='completed-guarded-coverage-cohort'?'Cohort maximum · '+g.memory.scope:g.memory.scope==='cuda-process-vram'?'VRAM':g.memory.scope==='macos-process-physical-footprint'?'Physical footprint':'RSS');cell(tr,gib(g.memory?.ceilingBytes));cell(tr,g.memory?fmt(100*g.memory.peakBytes/g.memory.ceilingBytes)+'%':'—');cell(tr,gib(g.memory?g.memory.ceilingBytes-g.memory.peakBytes:null));const e=domainEvidence(g),r=e.row,detail=r?r.strictSuccesses+'/'+r.measured+' strict · '+r.measured+'/'+r.expected+' measured · '+(e.card.scope==='legacy-partial'?'legacy partial':r.status.replace('_',' ')):e.reason;for(const k of ['domainQuality','domainUseful']){const n=col(k).value(g),partial=r?.measured>0&&!rankableDomain(e.card,r);if(partial){const observed=k==='domainQuality'?r.strictSuccesses+'/'+r.measured+' observed':fmt(r.correctTasksPerMinute)+' observed/min';cell(tr,observed,r.measured+'/'+r.expected+' coverage · incomplete / unranked','partial-evidence');}else cell(tr,n===null?'—':fmt(n)+(k==='domainQuality'?'%':''),n===null?(r?.status==='not_measured'?'Not measured · '+r.requested+'/'+r.expected+' requested':e.reason):detail,n===null?'missing':n===0?'partial-evidence':'quality')}releaseCell(tr,g);testCell(tr,g);const cells=Array.from(tr.children);tr.replaceChildren(...shownColumns.map(c=>cells[columns.indexOf(c)]));return tr}
function compareVal(a,b,d){const absent=x=>x===null||x===undefined||typeof x==='number'&&!Number.isFinite(x);if(absent(a)||absent(b))return absent(a)&&absent(b)?0:absent(a)?1:-1;const n=typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),'en',{numeric:true});return d==='asc'?n:-n}
function tie(a,b){return a.model.repository.localeCompare(b.model.repository)||a.hardware.device.localeCompare(b.hardware.device)||a.contributionId.localeCompare(b.contributionId)||a.results[0].protocolSha256.localeCompare(b.results[0].protocolSha256)}
function selectedProtocol(){const key=byId('protocol').value,scope=key?observations.filter(r=>r.result.protocolSha256===key):[];return scope.length&&scope.every(r=>r.result.comparable)?scope[0].result:null}
function sortPlan(matched){if(sortKey==='auto'&&selectedDomainProtocol())return [{key:'domainQuality',direction:'desc'},{key:'domainUseful',direction:'desc'}];if(sortKey!=='auto')return [{key:sortKey,direction:sortDirection},...(secondary!=='none'&&secondary!==sortKey?[{key:secondary,direction:col(secondary).low||['hardware','model','runtime'].includes(secondary)?'asc':'desc'}]:[])];if(matched&&isAgentic(matched))return [{key:'model',direction:'asc'}];if(matched)return [{key:matched.kind==='performance'?'speed':bucket(matched)+'Quality',direction:'desc'},{key:matched.kind==='performance'?'ttft':bucket(matched)+'Useful',direction:matched.kind==='performance'?'asc':'desc'}];if(byId('view').value==='decision')return [{key:'heldoutQuality',direction:'desc'},{key:'quickQuality',direction:'desc'},{key:'speed',direction:'desc'}];return [...['heldoutQuality','heldoutUseful','quickQuality','quickUseful','otherQuality','otherUseful','speed'].map(key=>({key,direction:'desc'})),{key:'peak',direction:'asc'}]}
function renderHeaders(plan,shownColumns){const row=byId('heads');row.replaceChildren();for(const c of shownColumns){const th=el('th'),label=c.scope==='domain'?domains[byId('domain').value]+' '+(c.key==='domainQuality'?'strict %':'correct/min'):c.label,b=el('button',label,'sort-head');b.type='button';const rank=plan.findIndex(p=>p.key===c.key),direction=rank>=0?plan[rank].direction:null;th.setAttribute('scope','col');th.setAttribute('data-key',c.key);th.setAttribute('aria-sort',rank===0?(direction==='asc'?'ascending':'descending'):'none');if(rank>=0&&rank<2)b.append(el('span',' '+(direction==='asc'?'↑':'↓')+(rank===1?' 2':''),'sort-arrow'));b.setAttribute('aria-label','Sort '+label+(rank===0?', currently '+direction:''));b.addEventListener('click',()=>{if(sortKey===c.key)sortDirection=sortDirection==='asc'?'desc':'asc';else {sortKey=c.key;sortDirection=c.low||['hardware','model','runtime'].includes(c.key)?'asc':'desc'}byId('sort').value=sortKey;byId('direction').value=sortDirection;render()});th.append(b);row.append(th)}}
// A separate evidence view is deliberately per scorecard, not a model-wide
// aggregate. This avoids silently blending different workloads or attestations.
let matrixRows=[],matrixSort='coverage',matrixDirection='desc';
function matrixCoverage(g){
 const cards=g.results.map(r=>({r,card:resultCard(r)})).filter(x=>x.card);
 if(cards.length)return cards.map(({r,card})=>({g,r,card}));
 return [{g,r:null,card:null,filtered:scorecards(g.allResults).length>0}];
}
function matrixTier(x){return !x.card?'missing':x.card.protocol==='coverage-resume-v1'?'coverage-resume-v1':x.card.scope;}
function matrixLabel(x){
 if(!x.card)return x.filtered?'Scorecard filtered out':'No scorecard';
 const c=x.card;return c.protocol==='coverage-resume-v1'?'Cumulative '+c.fixtureProtocol+' · '+c.batches+' batches':c.scope==='legacy-partial'?'Legacy partial':c.protocol==='professional-work-v1'?'Professional work':'Domain study';
}
function matrixMeasured(x){return x.card?.rows?.filter(r=>r.measured>0).length??0;}
function matrixValue(x,key){
 if(key==='coverage')return matrixMeasured(x);
 if(key==='model')return x.g.model.repository;
 if(key==='hardware')return x.g.hardware.device;
 if(key==='protocol')return matrixLabel(x);
 if(key==='releaseDate')return releaseFor(x.g)?.releaseDate??null;
 if(key==='testDate')return x.r?testFor(x.g,x.r)?.recordedAt??null:null;
 const r=domainRow(x.card,key);return rankableDomain(x.card,r)&&r?.measured>0&&Number.isFinite(r.strictSuccessRate)?100*r.strictSuccessRate:null;
}
function renderDomainMatrix(){
 const panel=byId('domain-matrix-panel');if(!panel.open)return;
 const choose=byId('matrix-tier').value;
 const all=matrixRows.flatMap(matrixCoverage),covered=new Set(all.filter(x=>x.card).map(x=>x.g.contributionId));const rows=all.filter(x=>(x.card||!covered.has(x.g.contributionId))&&(choose==='all'||(choose==='measured'&&matrixMeasured(x)>0)||(choose==='dedicated-measured'&&x.card?.scope==='dedicated'&&matrixMeasured(x)>0)||matrixTier(x)===choose));
 // Raw observation mode can omit a scorecard in a runtime-only row; do not
 // duplicate a contribution in this matrix for filtered-out individual observations.
 const unique=new Map();for(const x of rows)unique.set(x.g.contributionId+'|'+(x.r?.protocolSha256??'missing'),x);
 const ordered=[...unique.values()];
 ordered.sort((a,b)=>compareVal(matrixValue(a,matrixSort),matrixValue(b,matrixSort),matrixDirection)||a.g.model.repository.localeCompare(b.g.model.repository)||a.g.contributionId.localeCompare(b.g.contributionId)||String(a.r?.protocolSha256??'').localeCompare(String(b.r?.protocolSha256??'')));
 const headers=byId('matrix-heads');headers.replaceChildren();
 for(const [k,label] of Object.entries({model:'Model / configuration',hardware:'Hardware',protocol:'Evidence protocol',coverage:'Domains measured',releaseDate:'Model release date',testDate:'Test recorded (UTC)',...domains})){
  const h=el('th'),b=el('button',label+(matrixSort===k?(matrixDirection==='asc'?' ↑':' ↓'):''),'sort-head');h.setAttribute('scope','col');h.setAttribute('data-key',k);h.setAttribute('aria-sort',matrixSort===k?(matrixDirection==='asc'?'ascending':'descending'):'none');b.type='button';b.addEventListener('click',()=>{matrixDirection=matrixSort===k?(matrixDirection==='asc'?'desc':'asc'):(k==='coverage'||k==='releaseDate'||k==='testDate'||Object.hasOwn(domains,k))?'desc':'asc';matrixSort=k;renderDomainMatrix()});h.append(b);headers.append(h);
 }
 const body=byId('matrix-results');body.replaceChildren();
 // Cap rendering only, never calculation; disclose omitted count.
 for(const x of ordered.slice(0,250)){
  const tr=el('tr'),g=x.g,c=x.card;const modelTd=cell(tr,g.model.repository,g.model.quantization+' · '+g.runtime.backend.replace('llama.cpp-','').toUpperCase()+' · '+shortRuntimeVersion(g.runtime.version)+' · '+g.runtime.contextTokens+' ctx · '+(g.runtime.cacheTypeK??'default')+'/'+(g.runtime.cacheTypeV??'default')+(g.runtime.optimization==='none'?'':' · '+g.runtime.optimization));modelCardLinks(modelTd,g.model);modelTraits(modelTd,g.model);runtimeBuildDetails(modelTd,g.runtime);runtimeTraits(modelTd,g.runtime);const modelDetails=el('details','','run-details');modelDetails.append(el('summary','Exact artifact & protocol'),el('span','Model revision '+g.model.revision+' · artifact '+g.model.artifactSha256,'muted'),el('span','Contribution '+g.contributionId+' · Badgr '+g.provenance.badgrCommit,'muted'),...(x.r?[el('span','Protocol '+x.r.protocolSha256,'muted')]:[]));modelTd.append(modelDetails);
  cell(tr,g.hardware.device,gib(g.hardware.deviceMemoryBytes));
  cell(tr,matrixLabel(x),c?(c.complete?'Complete':'Partial'):'');
  cell(tr,c?matrixMeasured(x)+' / '+c.rows.length:'—',c?c.rows.reduce((n,r)=>n+r.measured,0)+' tasks measured; '+c.rows.filter(r=>r.status==='complete').length+' complete domains':'No measured domains');
  releaseCell(tr,g);if(x.r)testCell(tr,g,x.r);else cell(tr,'—','No scorecard time','missing');
  for(const key of Object.keys(domains)){const r=domainRow(c,key);
   if(!r){cell(tr,'—',c?'Outside protocol':x.filtered?'Filtered out':'No scorecard','missing');continue}
   if(!r.measured){cell(tr,'—','Not measured · '+r.requested+'/'+r.expected+' requested','missing');continue}
   const state=c.scope==='legacy-partial'?'Legacy partial':c.protocol==='coverage-resume-v1'&&!c.cumulativeComplete?'Partial cohort':r.status==='complete'?'Complete':'Partial';
   if(!rankableDomain(c,r))cell(tr,r.strictSuccesses+'/'+r.measured+' observed',r.measured+'/'+r.expected+' coverage · '+state+' / unranked','partial-evidence');else cell(tr,fmt(100*r.strictSuccessRate)+'%',r.strictSuccesses+'/'+r.measured+' strict · '+r.measured+'/'+r.expected+' measured · '+state,r.strictSuccesses===0?'partial-evidence':'quality');
   if(key==='python_coding'&&pythonAgentCard(c))tr.children[tr.children.length-1].title=pythonTaskNote;
  }body.append(tr);
 }
 const measured=ordered.filter(x=>matrixMeasured(x)>0),dedicated=measured.filter(x=>x.card.scope==='dedicated');
 byId('matrix-count').textContent=ordered.length+' evidence rows · '+measured.length+' measured scorecards ('+dedicated.length+' dedicated/cumulative) · '+ordered.filter(x=>x.card&&!matrixMeasured(x)).length+' empty scorecards · '+ordered.filter(x=>!x.card).length+' configurations without visible scorecards'+(ordered.length>250?' · first 250 displayed, refine filters for more':'')+' · informational ordering only';
}
// Distinct objective ratings. Build-time schema validation is authoritative;
// these display gates additionally reject malformed/partial rows, without
// ever inventing a missing value or falling back to strict-score estimates.
const AGENTIC_FIXTURE='88b770986d7f08ac709fee83b8704be01b66a231312de3a39ee066028127d3cc';
const GENERAL_PROTOCOL_DIGEST='dba288957a14c0d92a1c5eb09a6c67d83ec5338679397a2c82eea8ff5eb72cb1',GENERAL_CONFIG_DIGEST='887c5a0ff41dfdd4993832211dd358c53e1755c39a0e8a2891f1119c371b2a85';
const GENERAL_LAUNCHER='c444e4882c53324fe24f01a579023075b1dd463f12b53728521466bdc732b877',GENERAL_FILTER='343e6df508d2fd1e711a61986f6930315c199d0e05d6085a77c093609b9560e6',GENERAL_EXE='0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',GENERAL_LIB='c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858';
const digestText=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exactUtc=v=>typeof v==='string'&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function validAgenticCard(r){
 const c=r?.agenticScorecard,p=r?.protocol;
 return isAgentic(r)&&r.kind==='agent'&&r.comparable===true&&p.version==='badgr-agent-case-v1'&&p.framework==='reference'&&p.frameworkVersion===null&&p.samples===54&&p.seed===61429&&p.repetitions===1&&p.warmups===0&&c?.protocol==='agentic-rating-v1'&&c.complete===true&&c.expected===54&&c.measured===54&&c.criteriaPossible===216&&c.fixtureSha256===AGENTIC_FIXTURE&&digestText(c.comparisonFingerprint)&&Number.isInteger(c.criteriaEarned)&&c.criteriaEarned>=0&&c.criteriaEarned<=216&&Number.isInteger(c.strictSuccesses)&&c.strictSuccesses>=0&&c.strictSuccesses<=54&&c.criteriaEarned>=4*c.strictSuccesses&&c.rating===100*c.criteriaEarned/216&&r.metrics?.measured===54&&r.metrics.strictSuccesses===c.strictSuccesses&&r.metrics.functionalSuccesses===null?c:null;
}
function agenticSummary(r){const c=validAgenticCard(r);return c?'Agentic objective rating '+fmt(c.rating)+'% · '+c.criteriaEarned+'/216 criteria · '+c.strictSuccesses+'/54 strict':'Agentic rating unmeasured';}
function validGeneralDisplay(o){
 return o?.schema===1&&o.kind==='general-intelligence-observation'&&o.protocol==='badgr.general-intelligence.closed-book.v1'&&o.protocolDigest===GENERAL_PROTOCOL_DIGEST&&o.configDigest===GENERAL_CONFIG_DIGEST&&o.complete===true&&o.runtime?.kind==='llama.cpp-cuda'&&o.runtime.executableSha256===GENERAL_EXE&&o.runtime.librarySha256===GENERAL_LIB&&o.closedBook?.launcherSha256===GENERAL_LAUNCHER&&o.closedBook.filterSha256===GENERAL_FILTER&&o.closedBook.toolsExecuted===0&&o.closedBook.externalRequests===0&&o.strict?.attempted===54&&o.strict.measured===54&&o.strict.total===54&&Number.isInteger(o.strict.correct)&&o.strict.correct>=0&&o.strict.correct<=54&&o.strict.fraction===o.strict.correct/54&&o.criteria?.possible===108&&o.criteria.observedPossible===108&&Number.isInteger(o.criteria.earned)&&o.criteria.earned>=2*o.strict.correct&&o.criteria.earned<=108&&o.criteria.fraction===o.criteria.earned/108&&o.rating?.kind==='semantic-criteria'&&o.rating.fraction===o.criteria.fraction&&Array.isArray(o.cases)&&o.cases.length===54&&o.cases.every(c=>c&&typeof c.caseId==='string'&&c.possible===2&&Number.isInteger(c.earned)&&c.earned>=0&&c.earned<=2&&typeof c.strictSuccess==='boolean'&&(!c.strictSuccess||c.earned===2))&&new Set(o.cases.map(c=>c.caseId)).size===54&&o.cases.reduce((n,c)=>n+c.earned,0)===o.criteria.earned&&o.cases.filter(c=>c.strictSuccess).length===o.strict.correct&&Array.isArray(o.testEvidence)&&o.testEvidence.length>0&&o.testEvidence.every(e=>e&&digestText(e.lifecycleDigest)&&exactUtc(e.testedAt)&&Number.isInteger(e.measuredCases)&&e.measuredCases>0)&&o.testEvidence.reduce((n,e)=>n+e.measuredCases,0)===54&&exactUtc(o.testedAt)&&o.testedAt===[...o.testEvidence].map(e=>e.testedAt).sort().at(-1)&&typeof o.model?.repository==='string'&&typeof o.model?.quantization==='string'&&Array.isArray(o.hardware?.gpus)&&[o.runtime.identityDigest,o.runtime.sourceClosureDigest,o.hardware.identityDigest,o.closedBook.isolationDigest,o.cohortDigest].every(digestText);
}
const sortedFields=o=>Object.entries(o).sort(([a],[b])=>a.localeCompare(b));
function agenticRatingRows(){
 return observations.flatMap(o=>{
  const c=validAgenticCard(o.result);if(!c||o.provenance?.evidence!=='completed-guarded-coverage-cohort'||o.results.length!==1||!digestText(o.result.protocolSha256))return [];
  const profile=JSON.stringify([o.result.protocolSha256,c.comparisonFingerprint,sortedFields(o.hardware),sortedFields(o.runtime)]);
  return [{profile,profileLabel:'Reference harness v1 · '+hardwareText(o.hardware)+' · '+o.hardware.platform+'/'+o.hardware.architecture+' · '+gib(o.hardware.systemMemoryBytes)+' host · '+o.runtime.backend.replace('llama.cpp-','').toUpperCase()+' · '+shortRuntimeVersion(o.runtime.version)+' · '+o.runtime.contextTokens+' ctx · '+(o.runtime.cacheTypeK??'default')+'/'+(o.runtime.cacheTypeV??'default')+' KV · '+(o.runtime.batchSize??'default')+'/'+(o.runtime.microbatchSize??'default')+' batch · '+(o.runtime.threads??'default')+' threads · FA '+(o.runtime.flashAttention??'default')+' · '+o.runtime.optimization,model:o.model.repository,modelIdentity:o.model,quant:o.model.quantization,hardware:hardwareText(o.hardware),rating:c.rating,earned:c.criteriaEarned,possible:216,strict:c.strictSuccesses,date:timeFor(o),key:o.contributionId,details:['Reference harness · '+c.batches+' finalized batches','Protocol '+o.result.protocolSha256,'Comparison '+c.comparisonFingerprint,'Badgr '+o.provenance.badgrCommit,'Runtime '+o.runtime.version+' · '+o.runtime.contextTokens+' ctx','Exact hardware '+JSON.stringify(sortedFields(o.hardware)),'Exact runtime configuration '+JSON.stringify(sortedFields(o.runtime)),'Model revision '+o.model.revision+' · artifact '+o.model.artifactSha256,'Contribution '+o.contributionId]}];
 });
}
function generalRatingRows(observations){
 return observations.filter(validGeneralDisplay).map(o=>{
  const profile=JSON.stringify([o.protocolDigest,o.configDigest,o.runtime.identityDigest,o.runtime.sourceClosureDigest,o.hardware.identityDigest,o.closedBook.isolationDigest]);
  const hardware=o.hardware.gpus.map(g=>g.name+' · '+gib(g.totalBytes)+' VRAM').join(', ');
  return {profile,profileLabel:'Closed-book v1 · '+hardware+' · CUDA · build 13688 · 4096 ctx · 256 output tokens',model:o.model.repository,modelIdentity:o.model,quant:o.model.quantization,hardware,rating:100*o.rating.fraction,earned:o.criteria.earned,possible:108,strict:o.strict.correct,date:o.testedAt,key:o.cohortDigest,details:['Closed-book direct text · '+o.testEvidence.length+' contributing finalized sessions · no tools or external requests','Protocol '+o.protocolDigest,'Configuration '+o.configDigest,'Exact hardware '+o.hardware.identityDigest,'Exact runtime '+o.runtime.identityDigest,'Native executable '+o.runtime.executableSha256,'Native library '+o.runtime.librarySha256,'Source '+o.runtime.sourceClosureDigest,'Isolation '+o.closedBook.isolationDigest,'Model revision '+o.model.revision+' · artifact '+o.model.artifactSha256,'Cohort '+o.cohortDigest,'Contributing lifecycle digest '+o.testEvidenceDigest,...o.testEvidence.map(e=>e.testedAt.replace('T',' ').slice(0,19)+' UTC · '+e.measuredCases+' cases · lifecycle '+e.lifecycleDigest)]};
 });
}
const PYTHON_PROTOCOL_DIGEST='3d983b09171b24e6ee585cbd9ee3509b8e5529fe38313d9f412d7254d826eb74',PYTHON_CONFIG_DIGEST='787162f78e07aa3f16086f5bca28e0789693436ef1901f15e0b592dd3d2f71a8';
const PYTHON_ROSTER=['tally','unique','clip','normalize','windows','csv','balance','ready','shortest','intervals','bugfix-index','aggregate'].map(x=>'badgr.python-coding.closed-book.v1/'+x);
const PYTHON_CASE_HASHES=['3111ae14da2a2cec9b80412f4ad40bcd0df2035af96aff0375d70cc83b4a9eb7','d513118482b1fc14a55a4c00612fbb3eac74cc5ed742ef26c515e8dfbe3a926a','60d8ccf02eea59e89953cef2b1570cddfce0a7e485ca12829e17e0c88ef49b5e','326be9152c63b0d33287d19ca11d1a133584a91b74149b267e8e292018dcffdf','8cc0b9eb60a46012bddd247bd716ab62eccae486465f8ebd01a2ee6565f43b44','33c34d98eee39678d441653859bafb02aa14130a19aca20ec46775c3926d72a7','754bab300476b09798ff275b5df25a354d98dbfffb066fdf310b240b6622dfc0','90bf9517fee045d12298400dec767698128aa98999a55e9ca3f38d2ac4e9c62d','ba5ffb20528f701594d4a0c9e3ea8792d818253e87c63d75b2b2b2c8498ca14d','db47695f0b0a0f999c93748414daca58fa44f1620103e4231d646ee794ac1386','aee203769e1bac9dc2e40ddd8172107a542cca22fdb4aaa2ae8a306d9251c72e','ae527f37a9acab541349a83ef1b158de370ed7d1090556f9f18d869191e47dec'];
function validPythonDisplay(o){
 if(!(o?.schema===1&&o.kind==='python-coding-observation'&&o.protocol==='badgr.python-coding.closed-book.v1'&&o.protocolDigest===PYTHON_PROTOCOL_DIGEST&&o.configDigest===PYTHON_CONFIG_DIGEST&&o.complete===true&&o.runtime?.kind==='llama.cpp-cuda'&&o.runtime.executableSha256===GENERAL_EXE&&o.runtime.librarySha256===GENERAL_LIB&&o.closedBook?.launcherSha256===GENERAL_LAUNCHER&&o.closedBook.filterSha256===GENERAL_FILTER&&o.closedBook.toolsExecuted===0&&o.closedBook.externalRequests===0&&/^sha256:[a-f0-9]{64}$/.test(o.sandbox?.imageId??'')&&o.sandbox.memoryMiB===256&&o.sandbox.cpus===1&&o.sandbox.maxPids===64&&o.strict?.attempted===12&&o.strict.measured===12&&o.strict.total===12&&Number.isInteger(o.strict.correct)&&o.strict.correct>=0&&o.strict.correct<=12&&o.strict.fraction===o.strict.correct/12&&o.groups?.measured===36&&o.groups.total===36&&Number.isInteger(o.groups.passed)&&o.groups.passed>=0&&o.groups.passed<=36&&o.groups.fraction===o.groups.passed/36&&o.format?.total===12&&Number.isInteger(o.format.compliant)&&o.format.compliant>=0&&o.format.compliant<=12&&Array.isArray(o.cases)&&o.cases.length===12&&Array.isArray(o.hardware?.gpus)&&o.hardware.gpus.length===1&&o.hardware.gpus[0]?.vendor==='nvidia'&&typeof o.hardware.gpus[0].name==='string'&&Number.isSafeInteger(o.hardware.gpus[0].totalBytes)&&o.hardware.gpus[0].totalBytes>0&&typeof o.model?.repository==='string'&&typeof o.model.quantization==='string'&&[o.runtime.identityDigest,o.runtime.sourceClosureDigest,o.hardware.identityDigest,o.closedBook.isolationDigest,o.sandbox.identityDigest,o.cohortDigest,o.testEvidenceDigest].every(digestText)))return false;
 const groups=new Set(),native=new Set();let strict=0,passed=0,format=0;
 for(const [i,c] of o.cases.entries()){
  if(!(c&&c.caseId===PYTHON_ROSTER[i]&&c.caseHash===PYTHON_CASE_HASHES[i]&&[c.requestDigest,c.responseDigest,c.nativeReceiptDigest].every(digestText)&&!native.has(c.nativeReceiptDigest)&&typeof c.strictSuccess==='boolean'&&Number.isFinite(c.elapsedMs)&&c.elapsedMs>0&&Array.isArray(c.groups)&&c.groups.length===3))return false;
  native.add(c.nativeReceiptDigest);const source=digestText(c.sourceDigest)&&['raw-python','single-python-fence'].includes(c.format)&&typeof c.formatCompliant==='boolean'&&(c.format!=='raw-python'||c.formatCompliant===true);if(!source&&!(c.sourceDigest===null&&c.format===null&&c.formatCompliant===null))return false;
  for(const [j,g] of c.groups.entries()){if(!(g&&g.index===j&&digestText(g.receiptDigest)&&!groups.has(g.receiptDigest)&&typeof g.passed==='boolean'&&(source?g.disposition==='executed':g.disposition==='invalid-answer'&&!g.passed)))return false;groups.add(g.receiptDigest);passed+=Number(g.passed);}
  if(c.strictSuccess!==c.groups.every(g=>g.passed))return false;strict+=Number(c.strictSuccess);format+=Number(c.formatCompliant===true);
 }
 return strict===o.strict.correct&&passed===o.groups.passed&&format===o.format.compliant&&Array.isArray(o.testEvidence)&&o.testEvidence.length>0&&o.testEvidence.length<=12&&o.testEvidence.every(e=>e&&digestText(e.lifecycleDigest)&&exactUtc(e.testedAt)&&Number.isInteger(e.measuredCases)&&e.measuredCases>0&&e.measuredGroups===e.measuredCases*3)&&new Set(o.testEvidence.map(e=>e.lifecycleDigest)).size===o.testEvidence.length&&o.testEvidence.reduce((n,e)=>n+e.measuredCases,0)===12&&exactUtc(o.testedAt)&&o.testedAt===[...o.testEvidence].map(e=>e.testedAt).sort().at(-1);
}
function pythonRatingRows(observations){
 return observations.filter(validPythonDisplay).map(o=>{
  const profile=JSON.stringify([o.protocolDigest,o.configDigest,o.runtime.identityDigest,o.runtime.sourceClosureDigest,o.hardware.identityDigest,o.closedBook.isolationDigest,o.sandbox.identityDigest]);
  const hardware=o.hardware.gpus.map(g=>g.name+' · '+gib(g.totalBytes)+' VRAM').join(', ');
  return {profile,profileLabel:'Python direct v1 · '+hardware+' · CUDA · build 13688 · 4096 ctx · 768 output tokens · isolated judge',model:o.model.repository,modelIdentity:o.model,quant:o.model.quantization,hardware,rating:100*o.groups.fraction,earned:o.groups.passed,possible:36,strict:o.strict.correct,format:o.format.compliant,date:o.testedAt,key:o.cohortDigest,details:['12 direct code responses · 36 hidden groups · '+o.testEvidence.length+' finalized sessions','No model tools or external requests; judge after response','Protocol '+o.protocolDigest,'Configuration '+o.configDigest,'Exact hardware '+o.hardware.identityDigest,'Exact runtime '+o.runtime.identityDigest,'Native executable '+o.runtime.executableSha256,'Native library '+o.runtime.librarySha256,'Source '+o.runtime.sourceClosureDigest,'Isolation '+o.closedBook.isolationDigest,'Judge image '+o.sandbox.imageId+' · 256 MiB · 1 CPU · 64 PIDs','Model revision '+o.model.revision+' · artifact '+o.model.artifactSha256,'Cohort '+o.cohortDigest,'Contributing lifecycle digest '+o.testEvidenceDigest,...o.testEvidence.map(e=>e.testedAt.replace('T',' ').slice(0,19)+' UTC · '+e.measuredCases+' cases · '+e.measuredGroups+' groups · lifecycle '+e.lifecycleDigest)]};
 });
}
// Display names are deliberately human-readable. Full exact profiles remain the
// dropdown values and are used unchanged for matching. Number identical labels
// by exact-key order, never by arrival order or rating.
function readableProfiles(rows){
 const base=new Map(rows.map(r=>[r.profile,r.profileLabel])),groups=new Map();
 for(const [key,label] of base){if(!groups.has(label))groups.set(label,[]);groups.get(label).push(key);}
 const labels=new Map();
 for(const [label,keys] of [...groups].sort(([a],[b])=>a.localeCompare(b))){keys.sort().forEach((key,index)=>labels.set(key,keys.length>1?label+' · Profile '+(index+1):label));}
 return labels;
}
function setupRatings(general,python){
 for(const [kind,rows] of [['agentic',agenticRatingRows()],['general',generalRatingRows(Array.isArray(general)?general:[])],['python',pythonRatingRows(Array.isArray(python)?python:[])]]){
  const body=byId('rating-'+kind+'-rows'),profile=byId('rating-'+kind+'-profile'),sort=byId('rating-'+kind+'-sort'),direction=byId('rating-'+kind+'-direction'),note=byId('rating-'+kind+'-note');
  if(!body||!profile||!sort||!direction||!note)continue;
  if(kind==='python'){const controls=byId('rating-python-controls'),table=byId('rating-python-table');if(controls)controls.hidden=rows.length===0;if(table)table.hidden=rows.length===0;}
  const profiles=readableProfiles(rows);
  profile.replaceChildren(new Option('All profiles (informational)',''),...[...profiles].map(([key,label])=>new Option(label,key)));
  sort.value='rating';direction.value='desc';
  const draw=()=>{
   const visible=rows.filter(r=>!profile.value||r.profile===profile.value),ordered=[...visible].sort((a,b)=>compareVal(a[sort.value],b[sort.value],direction.value)||a.model.localeCompare(b.model)||a.key.localeCompare(b.key));
   if(kind==='python'){const table=byId('rating-python-table');if(table)table.hidden=visible.length===0;}
   body.replaceChildren();
   for(const r of ordered.slice(0,250)){
    const tr=el('tr');modelTraits(modelCardLinks(cell(tr,r.model,r.quant),r.modelIdentity),r.modelIdentity);cell(tr,r.hardware);cell(tr,fmt(r.rating)+'%',r.earned+'/'+r.possible+(kind==='python'?' hidden groups':' objective criteria'),'quality');if(kind==='python'){cell(tr,fmt(100*r.strict/12)+'%',r.strict+'/12 fully correct');cell(tr,fmt(100*r.format/12)+'%',r.format+'/12 format compliant');cell(tr,'12/12 cases · 36/36 groups','Verified complete');}else{cell(tr,r.strict+'/54','Strict diagnostic');cell(tr,'54/54','Verified complete');}
    cell(tr,r.date?r.date.replace('T',' ').slice(0,19)+' UTC':'—',r.date?'Recorded after measured test':'Verified test time unavailable');
    const td=cell(tr,profiles.get(r.profile));const d=el('details','','run-details');d.append(el('summary','Exact evidence'),...r.details.map(x=>el('span',x,'muted')));td.append(d);body.append(tr);
   }
   note.textContent=!rows.length?(kind==='python'?'Not measured: no verified complete Python code-generation cohort has been published.':'Unmeasured: no verified complete '+(kind==='agentic'?'Agentic':'General')+' cohort has been published.'):!visible.length?'No completed observations for this exact profile.':visible.length+' complete observations · '+(profile.value?'Exact matched profile; objective rating sorted independently.':'Different profiles: informational ordering only, not a matched rank.')+(visible.length>250?' · first 250 displayed; refine the profile':'');
  };
  for(const x of [profile,sort,direction])x.addEventListener('input',draw);
  draw();
 }
}
const engineMetricNames={generationTokensPerSecond:'Generation tok/s',promptTokensPerSecond:'Prompt tok/s',ttftMs:'Exact first token (ms)',firstContentLatencyMs:'First streamed content (ms)',tokenInterarrivalP50Ms:'Token interarrival p50 (ms)',endToEndOutputTokensPerSecond:'End-to-end output tok/s',peakDeviceBytes:'Device process high water',peakHostBytes:'Host process high water',modelAllocatorPeakBytes:'Model allocator peak',energyJoules:'Energy (J)',strictCorrectFraction:'Objective quality'};
const engineMethodLabels={'native-decode-counter-v1':'Native decode counter','wall-clock-output-rate-v1':'Wall-clock output rate','native-prefill-counter-v1':'Native prefill counter','native-first-token-v1':'Exact native first token','stream-first-content-v1':'First streamed content','native-token-event-interarrival-v1':'Native token event interarrival','guarded-device-high-water-v1':'Device process peak','guarded-host-rss-v1':'Host process RSS','guarded-host-physical-footprint-v1':'Host physical footprint','native-model-allocator-peak-v1':'Model allocator peak','measured-device-energy-v1':'Measured device energy','objective-exact-case-v1':'Exact objective cases'};
const engineScopeLabels={controlled:'Controlled','best-achievable':'Best-achievable (informational)',observational:'Observational'};
const engineStateLabels={measured:'Measured',partial:'Partial',failed:'Failed',unsupported:'Unsupported',untested:'Untested'};
function validEngineDisplay(o){
 if(!(o?.kind==='engine-observation-v1'&&o.schemaVersion===1&&digestText(o.observationId)&&exactUtc(o.recordedAt)&&typeof o.engine?.project==='string'&&typeof o.engine.backend==='string'&&typeof o.engine.format==='string'&&typeof o.artifact?.repository==='string'&&typeof o.artifact.quantization==='string'&&Array.isArray(o.hardware?.devices)&&o.hardware.devices.length>0&&o.hardware.devices.every(d=>(typeof d.name==='string'||d.name===null)&&typeof d.kind==='string')&&typeof o.workload?.protocol==='string'&&Number.isInteger(o.workload.contextTokens)&&Object.hasOwn(engineScopeLabels,o.comparison?.scope)&&digestText(o.comparison.fingerprint)&&typeof o.comparison.rankEligible==='boolean'&&Object.hasOwn(engineStateLabels,o.outcome?.state)&&Number.isInteger(o.outcome.requestedCases)&&o.outcome.requestedCases>0&&Number.isInteger(o.outcome.measuredCases)&&o.outcome.measuredCases>=0&&o.outcome.measuredCases<=o.outcome.requestedCases&&o.evidence?.source&&o.metrics))return false;
 const state=o.outcome.state,complete=state==='measured'&&o.outcome.measuredCases===o.outcome.requestedCases;if(state==='measured'&&!complete||state==='partial'&&(o.outcome.measuredCases===0||o.outcome.measuredCases===o.outcome.requestedCases)||!['partial','measured'].includes(state)&&o.outcome.measuredCases!==0)return false;
 if(o.comparison.rankEligible&&!(o.comparison.scope==='controlled'&&complete&&o.evidence.source==='guarded-native-v1'&&o.configuration?.effectiveState==='verified'))return false;
 return Object.keys(engineMetricNames).every(k=>{const m=o.metrics[k];return m&&(m.state==='unavailable'&&m.value===null&&m.samples===0&&m.method===null||m.state==='measured'&&['measured','partial'].includes(state)&&Number.isFinite(m.value)&&m.value>=0&&Number.isInteger(m.samples)&&m.samples>0&&m.samples<=o.outcome.measuredCases&&Object.hasOwn(engineMethodLabels,m.method));});
}
function setupEngineObservations(values){
 const legacy=byId('engine-legacy-note'),note=byId('engine-observation-note'),controls=byId('engine-observation-controls'),table=byId('engine-observation-table'),body=byId('engine-observation-rows'),scope=byId('engine-observation-scope'),profile=byId('engine-observation-profile'),metric=byId('engine-observation-metric'),direction=byId('engine-observation-direction');if(!legacy||!note||!controls||!table||!body||!scope||!profile||!metric||!direction)return;
 const backends=new Map();for(const o of observations){const b=o.runtime?.backend;if(typeof b==='string')backends.set(b,(backends.get(b)??0)+1);}legacy.textContent=backends.size?'Existing archived registry (legacy, not reclassified as cross-engine comparisons): '+[...backends].sort(([a],[b])=>a.localeCompare(b)).map(([k,n])=>k+' · '+n+' observations').join(' · ')+'.':'No legacy engine observations available.';
 const rows=(Array.isArray(values)?values:[]).filter(validEngineDisplay);controls.hidden=rows.length===0;table.hidden=rows.length===0;metric.value='generationTokensPerSecond';direction.value='desc';scope.value='';
 const profiles=readableProfiles(rows.map(o=>({profile:o.comparison.fingerprint,profileLabel:engineScopeLabels[o.comparison.scope]+' · '+o.workload.protocol+' · '+o.artifact.format.toUpperCase()+' '+o.artifact.quantization+' · '+o.hardware.devices.filter(d=>d.kind!=='cpu'||o.engine.backend==='cpu').map(d=>d.name??d.kind.toUpperCase()+' model unavailable').join(', ')+' · '+o.workload.contextTokens+' ctx'})));
 profile.replaceChildren(new Option('All profiles (informational)',''),...[...profiles].map(([key,label])=>new Option(label,key)));
 function draw(){const key=Object.hasOwn(engineMetricNames,metric.value)?metric.value:'generationTokensPerSecond',visible=rows.filter(o=>(!scope.value||o.comparison.scope===scope.value)&&(!profile.value||o.comparison.fingerprint===profile.value)),m=o=>o.metrics[key],read=o=>m(o).state==='measured'?m(o).value:null;table.hidden=visible.length===0;body.replaceChildren();
  const available=visible.filter(o=>read(o)!==null),matched=!!profile.value&&available.length>=2&&new Set(available.map(o=>o.engine.engineId+'@'+o.engine.buildDigest)).size>=2&&available.every(o=>o.comparison.scope==='controlled'&&o.comparison.rankEligible&&m(o).method===m(available[0]).method&&(m(o).samples===o.outcome.requestedCases||['peakDeviceBytes','peakHostBytes','modelAllocatorPeakBytes','energyJoules'].includes(key)&&m(o).samples===1));
  note.textContent=!rows.length?'Not measured: no verified independent engine observations have been published.':!visible.length?'No observations for the selected category/profile.':visible.length+' observations · '+(matched?'Exact controlled comparison, same metric method.':'Informational ordering only; no cross-protocol or best-achievable rank.')+(visible.length>250?' · first 250 displayed; refine the profile':'');
  const ordered=[...visible].sort((a,b)=>compareVal(read(a),read(b),direction.value)||a.artifact.repository.localeCompare(b.artifact.repository)||a.observationId.localeCompare(b.observationId));for(const o of ordered.slice(0,250)){const tr=el('tr'),v=m(o),q=o.metrics.strictCorrectFraction;
   cell(tr,o.engine.project+' · '+o.engine.backend.toUpperCase(),o.engine.version??'Version unavailable');modelCardLinks(cell(tr,o.artifact.repository,o.artifact.format.toUpperCase()+' · '+o.artifact.quantization),o.artifact);cell(tr,o.hardware.devices.map(d=>d.name??d.kind.toUpperCase()+' model unavailable').join(', '),o.hardware.platform+'/'+o.hardware.architecture);cell(tr,o.workload.protocol,profiles.get(o.comparison.fingerprint));cell(tr,engineStateLabels[o.outcome.state],o.outcome.reason??'Verified observation');const value=v.state==='measured'?(key.endsWith('Bytes')?gib(v.value):key==='strictCorrectFraction'?fmt(v.value*100)+'%':fmt(v.value)):'—';cell(tr,value,v.state==='measured'?engineMethodLabels[v.method]+' · '+v.samples+' measured sample'+(v.samples===1?'':'s'):'Unavailable: '+v.reason,v.state==='measured'?'speed':'');cell(tr,q.state==='measured'?fmt(q.value*100)+'%':'—',o.outcome.measuredCases+'/'+o.outcome.requestedCases+' cases · '+(q.state==='measured'?'Objective quality':'Quality unavailable'));cell(tr,o.recordedAt.replace('T',' ').slice(0,19)+' UTC');body.append(tr);}
 }
 for(const e of [scope,profile,metric,direction])e.addEventListener('input',draw);draw();
}
// Compact measured-only matrix. Historical exact observations are displayed
// individually in their original backend/metric scope; no cross-engine rank.
const matrixMetricNames={...engineMetricNames,legacyTtftMs:'Legacy recorded TTFT (ms)',legacyPeakBytes:'Legacy guarded peak (GiB, scope shown)',legacyStrictFraction:'Legacy strict task outcome (%)'};
const matrixArtifactKey=m=>JSON.stringify([m.repository,m.revision,m.artifactSha256,m.quantization]);
function engineMatrixReports(independent){
 const out=[];
 for(const o of observations){const r=o.result;if(!o.model||!o.runtime||!o.hardware||!r)continue;const performance=r.kind==='performance'&&r.metrics?.completed>0,quality=r.kind==='agent'&&Number.isInteger(r.metrics?.measured)&&r.metrics.measured>0&&Number.isInteger(r.metrics.strictSuccesses)&&r.metrics.strictSuccesses>=0&&r.metrics.strictSuccesses<=r.metrics.measured;if(!performance&&!quality)continue;const values={};if(performance)for(const k of ['generationTokensPerSecond','promptTokensPerSecond','endToEndOutputTokensPerSecond'])if(Number.isFinite(r.metrics[k])&&r.metrics[k]>0)values[k]={value:r.metrics[k],method:'Legacy recorded rate; method not matched to new protocol'};if(performance&&Number.isFinite(r.metrics.ttftMs)&&r.metrics.ttftMs>=0)values.legacyTtftMs={value:r.metrics.ttftMs,method:'Legacy recorded TTFT; not independently exact token TTFT'};if(quality)values.legacyStrictFraction={value:r.metrics.strictSuccesses/r.metrics.measured,method:'Legacy strict task outcome '+r.protocol.suite+'; '+r.metrics.strictSuccesses+'/'+r.metrics.measured+' measured, not direct-code or engine quality'};if(!Object.keys(values).length)continue;const backend=o.runtime.backend,key='legacy:'+backend,artifact={...o.model,format:'legacy unspecified'};out.push({artifact,key:matrixArtifactKey(artifact),backend:key,backendLabel:backend.replace('llama.cpp-','llama.cpp · ').replace('cpu','CPU').replace('cuda','CUDA').replace('metal','Metal')+' (legacy)',lineage:'legacy',workload:r.protocol.suite,workloadKey:'legacy:'+r.protocol.suite,date:timeFor(o),configuration:shortRuntimeVersion(o.runtime.version)+' · '+o.runtime.contextTokens+' ctx · '+(o.runtime.cacheTypeK??'default')+'/'+(o.runtime.cacheTypeV??'default')+' KV · FA '+(o.runtime.flashAttention??'default'),hardware:hardwareText(o.hardware),coverage:performance?r.metrics.completed+'/'+r.protocol.samples+' samples':r.metrics.measured+'/'+r.protocol.samples+' measured tasks',values,ref:o.contributionId+'@'+r.protocolSha256});}
 // Guard peak belongs to the contribution/lifecycle, not an arbitrary one of
 // its performance or agent reports. Give it a separate recorded scope.
 for(const o of contributions){if(!o.model||!o.runtime||!o.hardware||!Number.isFinite(o.memory?.peakBytes)||o.memory.peakBytes<=0)continue;const backend=o.runtime.backend,artifact={...o.model,format:'legacy unspecified'};out.push({artifact,key:matrixArtifactKey(artifact),backend:'legacy:'+backend,backendLabel:backend.replace('llama.cpp-','llama.cpp · ').replace('cpu','CPU').replace('cuda','CUDA').replace('metal','Metal')+' (legacy)',lineage:'legacy',workload:'Guarded contribution peak',workloadKey:'legacy:guarded-contribution-peak',date:null,configuration:shortRuntimeVersion(o.runtime.version)+' · '+o.runtime.contextTokens+' ctx · '+(o.runtime.cacheTypeK??'default')+'/'+(o.runtime.cacheTypeV??'default')+' KV · FA '+(o.runtime.flashAttention??'default'),hardware:hardwareText(o.hardware),coverage:'Contribution-level guard · '+o.memory.samples+' samples',values:{legacyPeakBytes:{value:o.memory.peakBytes,method:'Legacy '+o.memory.scope+'; whole contribution, not per-case'}},ref:o.contributionId+'@memory'});}
 for(const o of independent.filter(validEngineDisplay)){if(!['measured','partial'].includes(o.outcome.state))continue;const values={};for(const [k,m] of Object.entries(o.metrics))if(m.state==='measured')values[k]={value:m.value,method:engineMethodLabels[m.method]};if(!Object.keys(values).length)continue;const backend='independent:'+o.engine.engineId+':'+o.engine.backend;out.push({artifact:o.artifact,key:matrixArtifactKey(o.artifact),backend,backendLabel:o.engine.project+' · '+o.engine.backend.toUpperCase()+' (independent)',lineage:'independent',workload:o.workload.protocol,workloadKey:'independent:'+o.workload.protocol,date:o.recordedAt,configuration:(o.engine.version??'Version unavailable')+' · '+o.workload.contextTokens+' ctx · '+engineScopeLabels[o.comparison.scope],hardware:o.hardware.devices.map(d=>d.name??d.kind.toUpperCase()+' model unavailable').join(', '),coverage:o.outcome.measuredCases+'/'+o.outcome.requestedCases+' cases · '+engineStateLabels[o.outcome.state],values,ref:o.observationId});}
 return out;
}
function setupEngineMatrix(independent){
 const box=byId('engine-measured-matrix'),summary=byId('engine-matrix-summary'),metric=byId('engine-matrix-metric'),model=byId('engine-matrix-model'),backend=byId('engine-matrix-backend'),workload=byId('engine-matrix-workload'),lineage=byId('engine-matrix-lineage'),note=byId('engine-matrix-note'),table=byId('engine-matrix-table'),head=byId('engine-matrix-head'),body=byId('engine-matrix-rows');if(!box||!summary||!metric||!model||!backend||!workload||!lineage||!note||!table||!head||!body)return;
 const reports=engineMatrixReports(Array.isArray(independent)?independent:[]);box.hidden=reports.length===0;summary.textContent='Measured engine / model matrix · '+reports.length+' archived reports';metric.value='generationTokensPerSecond';lineage.value='';
 const labels=readableProfiles(reports.map(r=>({profile:r.key,profileLabel:r.artifact.repository+' · '+r.artifact.quantization}))),engines=new Map(reports.map(r=>[r.backend,r.backendLabel])),workloads=new Map(reports.map(r=>[r.workloadKey,r.workload+' ('+r.lineage+')']));
 const options=(select,map,all)=>select.replaceChildren(new Option(all,''),...[...map].sort((a,b)=>a[1].localeCompare(b[1])).map(([k,v])=>new Option(v,k)));options(model,labels,'All measured artifacts');options(backend,engines,'All measured engines');options(workload,workloads,'All measured workloads');
 function draw(){const k=Object.hasOwn(matrixMetricNames,metric.value)?metric.value:'generationTokensPerSecond',selected=reports.filter(r=>r.values[k]&&(!model.value||r.key===model.value)&&(!backend.value||r.backend===backend.value)&&(!workload.value||r.workloadKey===workload.value)&&(!lineage.value||r.lineage===lineage.value));const cols=[...new Set(selected.map(r=>r.backend))].sort((a,b)=>engines.get(a).localeCompare(engines.get(b))),groups=new Map();for(const r of selected){if(!groups.has(r.key))groups.set(r.key,[]);groups.get(r.key).push(r);}table.hidden=selected.length===0;head.replaceChildren();body.replaceChildren();const th=el('th','Model / exact artifact');head.append(th,...cols.map(c=>el('th',engines.get(c))));let omitted=0;
  const value=v=>k.endsWith('Bytes')?gib(v):['strictCorrectFraction','legacyStrictFraction'].includes(k)?fmt(v*100)+'%':fmt(v);for(const [id,r] of [...groups].sort((a,b)=>labels.get(a[0]).localeCompare(labels.get(b[0]))).slice(0,100)){const tr=el('tr');modelCardLinks(cell(tr,labels.get(id),r[0].artifact.format.toUpperCase()),r[0].artifact);for(const c of cols){const matches=r.filter(z=>z.backend===c).sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.ref.localeCompare(b.ref));if(!matches.length){cell(tr,'—','No measured report');continue;}if(matches.length===1){const m=matches[0];cell(tr,value(m.values[k].value),m.workload+' · '+m.configuration+' · '+m.coverage+' · '+m.values[k].method+(m.date?' · '+m.date.slice(0,10):' · date unavailable'));continue;}const td=cell(tr,matches.length+' measured reports','Separate configurations; no aggregate');const detail=el('details','','run-details');detail.append(el('summary','Inspect measured values'),...matches.slice(0,25).map(m=>el('span',value(m.values[k].value)+' · '+m.workload+' · '+m.configuration+' · '+m.hardware+' · '+m.coverage+' · '+m.values[k].method+(m.date?' · '+m.date.slice(0,10):' · date unavailable'),'muted')));if(matches.length>25){omitted+=matches.length-25;detail.append(el('span','First 25 reports; refine filters for more.','muted'));}td.append(detail);}body.append(tr);}
  note.textContent=selected.length?selected.length+' measured metric reports · '+groups.size+' exact artifacts · '+cols.length+' recorded backend groups · informational, no pooled rank.'+(groups.size>100?' First 100 artifacts; refine filters.':'')+(omitted?' '+omitted+' additional reports in capped cells; refine filters.':''):'No measured reports for selected metric and filters. No compatibility or zero-score conclusion.';
 }
 for(const e of [metric,model,backend,workload,lineage])e.addEventListener('input',draw);draw();
}
function observedQuality(r){
 return r.kind==='agent'&&!isAgentic(r)&&r.metrics.measured>0?100*r.metrics.strictSuccesses/r.metrics.measured:null;
}
function thresholdQualityValues(g,historical){
 if(historical)return g.results.map(observedQuality).filter(Number.isFinite);
 // Only the same unambiguous evidence shown by the decision/grouped cells;
 // never substitute an older high report or a partial/mixed domain aggregate.
 if(byId('domain').value){const value=domainValue(g,'strictSuccessRate');return Number.isFinite(value)?[value]:[];}
 return ['quick','heldout','other'].map(k=>one(g,k)).filter(r=>r?.comparable===true&&r.metrics.measured===r.protocol.samples).map(observedQuality).filter(Number.isFinite);
}
function render(){const method=byId('python-domain-note');if(method){method.hidden=byId('domain').value!=='python_coding';method.textContent=pythonTaskNote;}hardwareCards();const decision=byId('view').value==='decision';const matched=selectedProtocol(),plan=sortPlan(matched),primary=col(plan[0].key),sameScope=matched&&primary.scope===bucket(matched);byId('secondary').disabled=sortKey==='auto';const shownColumns=visibleColumns(plan);byId('benchmark-table').className=byId('columns').value==='all'?'all-columns':'compact-columns';renderHeaders(plan,shownColumns);
 byId('match-note').textContent=matched&&isAgentic(matched)?'Agentic objective rating is displayed and sorted independently in the complete-cohort ratings panel. This explorer preserves its original observation, not a generic quality rank.':primary.scope==='domain'?(selectedDomainProtocol()?'Exact matched complete domain protocol selected: '+domains[byId('domain').value]+'. Same row fingerprint and runner commit; partial evidence excluded. This small synthetic screen is not a general proficiency ranking.':'Informative domain ordering: different protocols and partial or legacy evidence are not comparable. Select a complete domain protocol for matched comparison. Design is functional only; web uses offline fixtures.'):sameScope?'Exact matched '+matched.protocol.suite+' selected. '+primary.label+' ordering uses the same recorded workload and runner commit. Other columns are not ranked.':byId('protocol').value?'Selected protocol is informational or the current sort uses another metric. Values are displayed, not a matched ranking.':byId('workload').value?'Similar recorded workload across runner versions: informative sorting only; source revisions are not proven equivalent.':sortKey!=='auto'?'Informative sorting by '+primary.label+'; different workloads, runtime versions and hardware may not be directly comparable. Select an exact protocol for matched comparisons.':decision?'Decision order, not an overall rank: held-out strict score, Quick screening (not general proficiency), then measured speed. Every selected value is one observed report, not pooled across cohorts or protocols; repeated reports with unknown time stay ambiguous.':'Best overall (informative, not a ranking): measured held-out evidence first (then screening, then quick), followed by held-out score and correct/min, quick quality and correct/min, other quality, speed and lower peak. Missing evidence sorts last. Different workloads, runtimes and hardware are not directly comparable. Select an exact protocol for matched comparisons.';
 const maxPeak=numeric('max-peak'),maxLimit=numeric('max-limit'),minSpeed=numeric('min-speed'),minQuality=numeric('min-quality');
 const filtered=observations.filter(r=>(!selectedDomainProtocol()||domainKey(resultCard(r.result),domainRow(resultCard(r.result),byId('domain').value),r.provenance.badgrCommit)===selectedDomainProtocol())&&filterIds.every(id=>!byId(id).value||field[id](r)===byId(id).value)&&(maxPeak===null||r.memory.peakBytes<=maxPeak*GIB)&&(maxLimit===null||r.memory.ceilingBytes<=maxLimit*GIB));
 const groupedMap=new Map();for(const r of filtered){const id=r.contributionId;if(!groupedMap.has(id))groupedMap.set(id,{c:r,results:[]});groupedMap.get(id).results.push(r.result)}
 const originalRows=byId('view').value==='observations'?filtered.map(r=>grouped(r,[r.result])):[...groupedMap.values()].map(({c,results})=>grouped(c,results));
 const rows=decision?decisionRows(filtered):originalRows;
 const historical=byId('quality-filter-scope').value==='any-measured',qualityActive=minQuality!==null,qualityValid=!qualityActive||Number.isFinite(minQuality)&&minQuality>=0&&minQuality<=100;
 const qualityGate=g=>!qualityActive||qualityValid&&thresholdQualityValues(g,historical).some(value=>value>=minQuality);
 const qualityNote=byId('quality-filter-note');qualityNote.hidden=!qualityActive;qualityNote.textContent=!qualityValid?'Use a quality threshold from 0 to 100%.':historical?'Exploratory only: any filtered measured report, including older, incomplete or mixed workloads, may satisfy the threshold even if its score is not selected for display. This is not a rank.':byId('domain').value?'Threshold uses the selected complete domain result only; partial, missing or ambiguous evidence does not qualify. This is not a cross-protocol rank.':'Threshold uses selected complete protocol-comparable Quick, Held-out or Other reports only; older unselected, partial, missing and ambiguous evidence does not qualify. Choose an exact protocol for meaningful comparisons.';
 const passes=g=>(minSpeed===null||metric(g,'perf','generationTokensPerSecond')!==null&&metric(g,'perf','generationTokensPerSecond')>=minSpeed)&&qualityGate(g);
 const eligible=rows.filter(passes),showCoverage=!!byId('show-coverage-only')?.checked||!!byId('domain').value||!!byId('suite').value||!!byId('workload').value||!!byId('protocol').value||!!selectedDomainProtocol();
 const visible=eligible.filter(g=>!decision||showCoverage||!g.coverageOnly),hidden=eligible.length-visible.length;
 if(byId('coverage-hidden'))byId('coverage-hidden').textContent=decision?(hidden?hidden+' coverage-only configurations hidden in decision view; enable the option or open all-domain matrix.':'No coverage-only configurations hidden.'):'All selected evidence visible in this view.';
 visible.sort((a,b)=>{if(!decision&&sortKey==='auto'&&!matched&&!selectedDomainProtocol()){const d=evidenceTier(b)-evidenceTier(a);if(d)return d}for(const p of plan){const d=compareVal(col(p.key).value(a),col(p.key).value(b),p.direction);if(d)return d}return tie(a,b)});
 const eligibleKeys=new Set(eligible.map(g=>g.configurationKey));matrixRows=decision?originalRows.filter(g=>eligibleKeys.has(configIdentity(g))):visible;renderDomainMatrix();byId('shown').textContent=visible.length+' '+(byId('view').value==='observations'?'observations':'configurations')+' · '+filtered.length+' filtered observations · '+shownColumns.length+' columns'+(hidden?' · '+hidden+' coverage-only hidden':'');const body=byId('results');body.replaceChildren();for(const g of visible)body.append(displayRow(g,shownColumns));byId('empty').hidden=visible.length>0;byId('empty').textContent=contributions.length?(hidden?'Only coverage-only configurations match these filters. Enable Show coverage-only configurations or inspect the all-domain matrix.':'No results match these filters.'):'No public benchmark summaries yet. Fictional examples are not published.';
}
const evidenceReasons={
 'protocol-not-marked-comparable':'Protocol not marked comparable',
 'incomplete-coverage':'Incomplete measured coverage',
 'recorded-runtime-settings-incomplete':'Recorded runtime settings incomplete',
 'legacy-aggregate-lacks-full-effective-runtime-and-host-proof':'Legacy summary lacks full effective runtime and host proof',
 'separate-fixed-closed-book-protocol':'Separate fixed closed-book protocol',
 'not-an-independent-physical-attestation':'Not independently replicated',
 'metric-level-comparison-still-required':'Exact metric comparison still required',
 'engine-contract-not-rank-eligible':'Engine contract not rank eligible'
};
function setupPublicEvidence(data,metadata){
 const note=byId('evidence-note');if(!note)return;
 const table=byId('evidence-table'),body=byId('evidence-rows'),source=byId('evidence-source'),coverage=byId('evidence-coverage'),search=byId('evidence-search');
 const labels=new Map();
 const add=(registry,id,model,protocol)=>labels.set(registry+':'+id,{model,protocol});
 for(const c of data.contributions)for(const r of c.results)add('contributions-v1',c.contributionId+'@'+r.protocolSha256,c.model.repository,r.protocol.suite);
 for(const [registry,rows] of [['general-intelligence-v1',data.generalObservations],['python-coding-v1',data.pythonObservations]])for(const o of rows??[])add(registry,o.cohortDigest,o.model.repository,o.protocol);
 for(const o of data.engineObservations??[])add('engine-observation-v1',o.observationId,o.artifact.repository,o.workload.protocol);
 const unavailable=message=>{note.textContent=message;table.hidden=true;body.replaceChildren();source.disabled=true;coverage.disabled=true;search.disabled=true;};
 if(metadata?.schemaVersion!==1||!Array.isArray(metadata.observations)||metadata.observations.length!==labels.size){unavailable('Public evidence metadata unavailable or inconsistent. Existing benchmark results remain separate.');return;}
 const seen=new Set(),rows=[];
 for(const o of metadata.observations){
  const key=o.registry+':'+o.id, label=labels.get(key),c=o.coverage,cmp=o.comparison;
  if(!label||seen.has(key)||!['locally-measured',null].includes(o.sourceCategory)||!c||!Number.isSafeInteger(c.requested)||!Number.isSafeInteger(c.measured)||c.requested<0||c.measured<0||c.measured>c.requested||c.complete!==(c.requested>0&&c.measured===c.requested)||!Array.isArray(o.metricSamples)||!Array.isArray(cmp?.reasons)||!Array.isArray(cmp?.missingRecordedRuntimeFields)||o.independentlyAttested!==false){unavailable('Public evidence metadata inconsistent. Existing benchmark results remain separate.');return;}
  seen.add(key);rows.push({...o,...label});
 }
 function draw(){
  const q=String(search.value??'').trim().toLowerCase();
  const visible=rows.filter(o=>(!source.value||source.value===(o.sourceCategory??'unmeasured'))&&(!coverage.value||coverage.value===(o.coverage.complete?'complete':o.coverage.measured?'partial':'none'))&&(!q||(o.model+' '+o.protocol).toLowerCase().includes(q)));
  const measured=visible.filter(o=>o.sourceCategory==='locally-measured').length, complete=visible.filter(o=>o.coverage.complete).length;
  note.textContent=visible.length+'/'+rows.length+' observations · '+measured+' locally measured · '+complete+' complete coverage · '+visible.filter(o=>!o.recordedAt).length+' dates unavailable';
  body.replaceChildren();table.hidden=!visible.length;
  for(const o of visible){
   const tr=el('tr');cell(tr,o.model,o.protocol);
   const src=cell(tr,o.sourceCategory==='locally-measured'?'Locally measured':'Unmeasured evidence',o.recordedAt?o.recordedAt.replace('T',' ').replace('Z',' UTC'):'Recorded time unavailable');
   src.append(el('span','Schema validated · not independently replicated','badge'),el('span',o.measurementDateEvidence==='observation-recorded-at-not-independent-test-date'?'Observation record time, not independently verified test time':'Archived benchmark date evidence','muted'),el('span','Measurement source URL not recorded','muted'));
   const c=o.coverage,cv=cell(tr,c.measured+'/'+c.requested+' measured',c.complete?'Complete coverage':c.measured?'Partial coverage':'Not measured');
   const d=el('details','','run-details');d.append(el('summary','Metric sample evidence'));
   for(const m of o.metricSamples)d.append(el('span',m.metric+': '+(!m.available?'Not measured':m.samples===null?'Sample count unavailable':m.samples+' samples'),'muted'));
   cv.append(d);
   const co=cell(tr,o.comparison.rankEligible?'Metric-level eligibility only':'Informational evidence');
   for(const reason of o.comparison.reasons)co.append(el('span',evidenceReasons[reason]??'Additional comparison limitation','muted'));
   if(o.comparison.missingRecordedRuntimeFields.length)co.append(el('span','Missing settings: '+o.comparison.missingRecordedRuntimeFields.join(', '),'muted'));
   if(o.comparison.protocolMarkedComparable!==null)co.append(el('span','Original protocol comparable flag: '+(o.comparison.protocolMarkedComparable?'Yes':'No')+' (not full controlled proof)','muted'));
   co.append(el('span','No pooled statistics','muted'));body.append(tr);
  }
 }
 for(const control of [source,coverage,search])control.addEventListener('input',draw);
 draw();
}
function setupTaskEfficiency(data){
 const note=byId('efficiency-note');if(!note)return;
 const workload=byId('efficiency-workload'),coverage=byId('efficiency-coverage'),search=byId('efficiency-search'),body=byId('efficiency-rows'),table=byId('efficiency-table');
 const rows=data.contributions.flatMap(c=>c.results.filter(r=>r.kind==='agent'&&Number.isSafeInteger(r.metrics.measured)&&r.metrics.measured>0&&Number.isSafeInteger(r.metrics.strictSuccesses)&&r.metrics.strictSuccesses>=0&&r.metrics.strictSuccesses<=r.metrics.measured&&Number.isFinite(r.metrics.elapsedSeconds)&&r.metrics.elapsedSeconds>0&&Number.isSafeInteger(r.protocol.samples)&&r.protocol.samples>=r.metrics.measured).map(r=>({c,r})));
 optionList('efficiency-workload',[...new Set(rows.map(({r})=>r.protocol.suite))].sort());
 function draw(){
  const q=String(search.value??'').trim().toLowerCase(),visible=rows.filter(({c,r})=>(!workload.value||r.protocol.suite===workload.value)&&(!coverage.value||coverage.value===(r.metrics.measured===r.protocol.samples?'complete':'partial'))&&(!q||(c.model.repository+' '+c.hardware.device).toLowerCase().includes(q)));
  note.textContent=visible.length+'/'+rows.length+' archived reports with observed task-time ratios · '+visible.filter(({r})=>r.metrics.strictSuccesses===0).length+' measured zero-success reports · no combined ranking';
  table.hidden=!visible.length;body.replaceChildren();
  for(const {c,r} of visible){
   const tr=el('tr'),m=r.metrics;
   cell(tr,c.model.repository,c.model.quantization+' · '+c.hardware.device);
   const work=cell(tr,r.protocol.suite,m.measured+'/'+r.protocol.samples+' measured · '+(m.measured===r.protocol.samples?'Complete':'Partial'));
   work.append(el('span',r.protocol.framework+' · '+r.protocol.contextTokens+' ctx · '+shortRuntimeVersion(c.runtime.version),'muted'));
   cell(tr,m.strictSuccesses+'/'+m.measured+' strict',fmt(m.elapsedSeconds)+' measured seconds');
   cell(tr,fmt(3600*m.strictSuccesses/m.elapsedSeconds),'Strict successes/hour · measured task time only');
   cell(tr,'Not available','Generated/reasoning tokens, full operational cost and energy not recorded');
   body.append(tr);
  }
 }
 for(const control of [workload,coverage,search])control.addEventListener('input',draw);draw();
}
// Compare only exact recorded matching profiles. Null effective settings are
// unknown, not evidence of a controlled comparison. No archive scores change.
function paretoCohorts(data){
 const groups=new Map(),sorted=o=>Object.entries(o).sort(([a],[b])=>a.localeCompare(b));
 for(const c of data.contributions)for(const r of c.results){
  if(r.comparable!==true)continue;
  const m=r.metrics,p=r.protocol,mem=c.memory;let x,y;
  if(r.kind==='performance'&&c.results.length===1&&m.completed===p.samples&&p.samples>0&&Number.isFinite(m.generationTokensPerSecond)&&m.generationTokensPerSecond>0&&Number.isFinite(mem.peakBytes)&&mem.peakBytes>0){x=mem.peakBytes/GIB;y=m.generationTokensPerSecond;}
  else if(r.kind==='agent'&&m.measured===p.samples&&m.measured>0&&Number.isSafeInteger(m.strictSuccesses)&&m.strictSuccesses>=0&&m.strictSuccesses<=m.measured&&Number.isFinite(m.elapsedSeconds)&&m.elapsedSeconds>0){x=m.elapsedSeconds;y=100*m.strictSuccesses/m.measured;}
  else continue;
  const key=JSON.stringify([r.kind,r.protocolSha256,sorted(c.hardware),sorted(c.runtime),[mem.scope,mem.ceilingBytes,mem.hostReserveBytes,mem.gpuReserveBytes,mem.samplingIntervalMs]]);
  const g=groups.get(key)??{kind:r.kind,hardware:c.hardware,runtime:c.runtime,protocol:p,memory:mem,points:[]};
  g.points.push({id:c.contributionId+'@'+r.protocolSha256,c,r,x,y});groups.set(key,g);
 }
 return [...groups.values()].filter(g=>new Set(g.points.map(p=>p.c.model.artifactSha256)).size>=2);
}
function observedFrontier(points){
 return new Set(points.filter(p=>!points.some(q=>q!==p&&q.x<=p.x&&q.y>=p.y&&(q.x<p.x||q.y>p.y))).map(p=>p.id));
}
function setupPareto(data){
 const note=byId('pareto-note');if(!note)return;
 const mode=byId('pareto-mode'),hardware=byId('pareto-hardware'),profile=byId('pareto-profile'),model=byId('pareto-model'),chart=byId('pareto-chart'),list=byId('pareto-list'),detail=byId('pareto-detail');
 const cohorts=paretoCohorts(data);mode.value=mode.value||'performance';
 const svgEl=(tag,attrs={},label='')=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));e.textContent=label;return e;};
 const options=(select,items,preferred='')=>{select.replaceChildren(...items.map(([value,label])=>new Option(label,value)));select.value=items.some(([v])=>v===preferred)?preferred:(items[0]?.[0]??'');};
 let visible=[];
 const label=g=>g.hardware.device+' · '+g.protocol.suite+' · '+shortRuntimeVersion(g.runtime.version)+' · '+g.runtime.contextTokens+' ctx · '+(g.runtime.cacheTypeK??'?')+'/'+(g.runtime.cacheTypeV??'?')+' KV · FA '+(g.runtime.flashAttention??'unknown')+' · batch '+(g.runtime.batchSize??'?')+'/'+(g.runtime.microbatchSize??'?')+' · threads '+(g.runtime.threads??'?')+' · '+g.points.length+' reports';
 function refreshHardware(){const all=new Map(data.contributions.map(c=>[hwKey(c.hardware),c.hardware.device]));options(hardware,[['','All hardware'],...all],hardware.value);refreshProfiles();}
 function refreshProfiles(){
  visible=cohorts.filter(g=>g.kind===mode.value&&(!hardware.value||hwKey(g.hardware)===hardware.value));
  options(profile,visible.map((g,i)=>[String(i),label(g)+' · group '+(i+1)]),profile.value);profile.disabled=!visible.length;refreshModels();
 }
 function refreshModels(){
  const g=visible[Number(profile.value)];
  options(model,[['','All models (no highlight)'],...[...new Set((g?.points??[]).map(p=>p.c.model.repository))].map(x=>[x,x])],model.value);
  model.disabled=!g;draw();
 }
 function draw(){
  const g=visible[Number(profile.value)];chart.replaceChildren();list.replaceChildren();detail.textContent='Select a model or point to inspect its measured values.';
  if(!g){note.textContent='No matching recorded cohort with at least two distinct artifacts is available for this selection.';return;}
  const frontier=observedFrontier(g.points),xmax=Math.max(...g.points.map(p=>p.x))*1.05,ymax=g.kind==='agent'?100:Math.max(...g.points.map(p=>p.y))*1.1;
  const x=v=>66+v/xmax*620,y=v=>305-v/ymax*260,s=svgEl('svg',{viewBox:'0 0 720 360','aria-hidden':'true'});
  for(let i=0;i<=5;i++){
   const a=i/5*xmax,b=i/5*ymax;
   s.append(svgEl('line',{x1:x(a),x2:x(a),y1:45,y2:305,class:'pareto-grid'}),svgEl('line',{x1:66,x2:686,y1:y(b),y2:y(b),class:'pareto-grid'}),svgEl('text',{x:x(a),y:326,'text-anchor':'middle',class:'pareto-axis'},fmt(a)),svgEl('text',{x:58,y:y(b)+4,'text-anchor':'end',class:'pareto-axis'},fmt(b)));
  }
  s.append(svgEl('text',{x:66,y:22,class:'pareto-axis'},g.kind==='agent'?'Strict success (%) ↑':'Generation tok/s ↑'),svgEl('text',{x:376,y:349,'text-anchor':'middle',class:'pareto-axis'},g.kind==='agent'?'Measured task seconds (less is better)':'Guarded process peak GiB (less is better)'));
  const inspect=p=>{detail.textContent=p.c.model.repository+' · '+p.c.model.quantization+' · '+(g.kind==='agent'?p.r.metrics.strictSuccesses+'/'+p.r.metrics.measured+' strict · '+fmt(p.x)+' measured seconds':fmt(p.y)+' generation tok/s · '+fmt(p.x)+' GiB guarded peak')+' · '+(testFor(p.c,p.r)?utcText(testFor(p.c,p.r))+' recorded':'Recorded date unavailable')+' · '+(frontier.has(p.id)?'Observed frontier':'Other measured report');};
  for(const p of g.points){
   const highlighted=model.value===p.c.model.repository,cls='pareto-point'+(frontier.has(p.id)?' frontier':'')+(highlighted?' highlighted':'');
   const circle=svgEl('circle',{cx:x(p.x),cy:y(p.y),r:highlighted?8:5,class:cls});
   circle.append(svgEl('title',{},p.c.model.repository+' · '+p.c.model.quantization+' · '+fmt(p.x)+' / '+fmt(p.y)));circle.addEventListener('click',()=>inspect(p));s.append(circle);
   const button=el('button',p.c.model.repository+' · '+p.c.model.quantization,'pareto-list-point'+(highlighted?' highlighted':''));
   button.type='button';button.setAttribute('aria-label',p.c.model.repository+' '+p.c.model.quantization+' '+fmt(p.x)+' / '+fmt(p.y)+(frontier.has(p.id)?' observed frontier':''));
   button.append(el('small',fmt(p.x)+(g.kind==='agent'?' s · ':' GiB · ')+fmt(p.y)+(g.kind==='agent'?'%':' tok/s')+(frontier.has(p.id)?' · frontier':'')));
   button.addEventListener('click',()=>inspect(p));list.append(button);
  }
  chart.append(s);note.textContent=g.points.length+' measured reports · '+frontier.size+' observed frontier points · '+new Set(g.points.map(p=>p.c.model.artifactSha256)).size+' exact artifacts · '+g.memory.scope+' · recorded configuration only';
  const selected=g.points.find(p=>model.value&&p.c.model.repository===model.value);if(selected)inspect(selected);
 }
 mode.addEventListener('input',()=>{hardware.value='';profile.value='';model.value='';refreshHardware();});
 hardware.addEventListener('input',()=>{profile.value='';model.value='';refreshProfiles();});profile.addEventListener('input',()=>{model.value='';refreshModels();});model.addEventListener('input',draw);refreshHardware();
}
function init(data,artifactMetadata,evidenceMetadata){if(data.schemaVersion!==1||!Array.isArray(data.contributions))throw Error('Invalid registry');contributions=data.contributions;revisionArtifacts=new Map();for(const c of contributions){const k=modelKey(c.model);if(!revisionArtifacts.has(k))revisionArtifacts.set(k,new Set());revisionArtifacts.get(k).add(c.model.artifactSha256);}artifactDates=new Map((artifactMetadata?.artifacts??[]).map(d=>[architectureKey(d),d]));artifactDateRevisions=new Set((artifactMetadata?.artifacts??[]).map(modelKey));architectureEvidence=new Map((data.architecture?.models??[]).map(a=>[architectureKey(a),a]));releaseDates=new Map((data.dates?.releases??[]).map(d=>[modelKey(d),d]));testDates=new Map((data.dates?.tests??[]).map(d=>[d.contributionId+'@'+d.protocolSha256,d]));observations=contributions.flatMap(c=>c.results.map(result=>({...c,result})));setupPublicEvidence(data,evidenceMetadata);setupTaskEfficiency(data);setupPareto(data);setupRatings(data.generalObservations,data.pythonObservations);setupEngineObservations(data.engineObservations);setupEngineMatrix(data.engineObservations);const hMap=new Map();for(const c of contributions){const key=hwKey(c.hardware),prior=hMap.get(key);hMap.set(key,{key,h:c.hardware,count:(prior?.count??0)+1})}hardwareRows=[...hMap.values()].sort((a,b)=>a.h.device.localeCompare(b.h.device));byId('count-hardware').textContent=hardwareRows.length;byId('count-models').textContent=new Set(contributions.map(c=>modelKey(c.model))).size;byId('count-results').textContent=observations.length;byId('count-submissions').textContent=contributions.length;const dateCoverage=byId('date-coverage');if(dateCoverage)dateCoverage.textContent=new Set(contributions.filter(c=>releaseFor(c)?.releaseDate).map(c=>architectureKey(c.model))).size+'/'+new Set(contributions.map(c=>architectureKey(c.model))).size+' exact artifacts have publisher release dates · '+testDates.size+'/'+observations.length+' observations have verified test times.';
 for(const id of filterIds){const opts=[...new Set(observations.map(field[id]))].sort((a,b)=>id==='context'?Number(a)-Number(b):a.localeCompare(b));optionList(id,opts,id==='hardware'?key=>hardwareText(hMap.get(key).h):id==='protocol'?protocolText:id==='workload'?workloadText:id==='architecture'?x=>architectureNames[x]??'Unknown':x=>x)}
 byId('domain').replaceChildren(new Option('No domain columns',''),...Object.entries(domains).map(([k,v])=>new Option(v,k)));byId('domain').value='';byId('quality-filter-scope').value='selected-complete';domainProtocolOptions();byId('view').value='decision';syncSortOptions();byId('sort').value='auto';byId('direction').value='desc';byId('secondary').value='none';byId('view').value='decision';byId('columns').value='core';
 byId('matrix-tier').value='all';byId('domain-matrix-panel').addEventListener('toggle',renderDomainMatrix);byId('matrix-tier').addEventListener('input',renderDomainMatrix);
 for(const id of [...filterIds.filter(x=>!['protocol','workload'].includes(x)),'max-peak','max-limit','min-speed','min-quality','quality-filter-scope','columns'])byId(id).addEventListener('input',render);byId('view').addEventListener('input',()=>{syncSortOptions();render()});byId('show-coverage-only')?.addEventListener('input',render);
 byId('domain').addEventListener('input',()=>{domainProtocolOptions();if(byId('domain').value){sortKey='domainQuality';sortDirection='desc';byId('direction').value='desc'}syncSortOptions();render()});byId('domain-protocol').addEventListener('input',()=>{if(selectedDomainProtocol()){for(const id of ['protocol','workload','suite'])byId(id).value='';sortKey='domainQuality';sortDirection='desc';byId('direction').value='desc';syncSortOptions()}render()});
 byId('sort').addEventListener('input',()=>{sortKey=byId('sort').value;sortDirection=col(sortKey)?.low||['hardware','model','runtime'].includes(sortKey)?'asc':'desc';byId('direction').value=sortDirection;render()});byId('direction').addEventListener('input',()=>{sortDirection=byId('direction').value;if(sortKey==='auto'){sortKey=sortPlan(selectedProtocol())[0].key;byId('sort').value=sortKey}render()});byId('secondary').addEventListener('input',()=>{secondary=byId('secondary').value;render()});
 byId('workload').addEventListener('input',()=>{byId('protocol').value='';render()});byId('protocol').addEventListener('input',()=>{const key=byId('protocol').value;if(key&&byId('workload').value&&!observations.some(r=>r.result.protocolSha256===key&&workloadKey(r)===byId('workload').value))byId('workload').value='';render()});byId('all-hardware').addEventListener('click',()=>{byId('hardware').value='';render()});byId('reset').addEventListener('click',()=>{for(const id of [...filterIds,'max-peak','max-limit','min-speed','min-quality'])byId(id).value='';sortKey='auto';sortDirection='desc';secondary='none';matrixSort='coverage';matrixDirection='desc';byId('matrix-tier').value='all';byId('sort').value=sortKey;byId('direction').value=sortDirection;byId('secondary').value=secondary;byId('view').value='decision';byId('columns').value='core';byId('domain').value='';byId('quality-filter-scope').value='selected-complete';if(byId('show-coverage-only'))byId('show-coverage-only').checked=false;domainProtocolOptions();syncSortOptions();render()});render();}
Promise.all([fetch('./results.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Registry unavailable');return r.json()}),fetch('./artifact-dates.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null),fetch('./provenance-public.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null)]).then(([data,artifactMetadata,evidenceMetadata])=>init(data,artifactMetadata,evidenceMetadata)).catch(()=>{byId('shown').textContent='Results unavailable';byId('empty').hidden=false;byId('empty').textContent='Could not load the public registry. Refresh later.'});
