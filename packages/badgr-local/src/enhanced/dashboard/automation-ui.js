// Local, same-origin automation controls. All preferences are persisted by the runner.
import {appendModelCardLinks,catalogModelIdentity} from './model-card.js';
const byId=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const humanDate=value=>value&&Number.isFinite(new Date(value).getTime())?new Date(value).toLocaleString():'Not scheduled';
const display=value=>value===undefined||value===null||value===''?'—':String(value);
const bool=value=>String(value===true);
const fields={
 mode:'auto-mode',intervalHours:'auto-interval',retention:'auto-retention',ownedCachePolicy:'auto-owned-cache-policy',runtime:'auto-runtime',
 benchmarkMode:'auto-benchmark-mode',fitPolicy:'auto-fit-policy',discoveryRepos:'auto-discovery-repos',discoveryPages:'auto-discovery-pages',minModelGiB:'auto-min-size',maxModelGiB:'auto-max-size',maxMemoryGiB:'auto-memory-limit',cudaLoadMarginMiB:'auto-cuda-load-margin',ssdMode:'auto-ssd-mode',maxSsdGiB:'auto-ssd-limit',ssdCachePath:'auto-ssd-path',maxCandidates:'auto-max-candidates',query:'auto-query',enabled:'auto-enabled',
 binary:'auto-binary',modelRoots:'auto-root',sandboxImage:'auto-sandbox',localOnly:'auto-local-only',
 aiResearch:'auto-ai-research',aiModel:'auto-ai-model',aiDailyCallLimit:'auto-ai-daily-limit',aiJudge:'auto-ai-judge',aiJudgeModel:'auto-ai-judge-model',aiJudgeCases:'auto-ai-judge-cases',policyMode:'auto-policy-mode',policyModel:'auto-policy-model',policyDailyCallLimit:'auto-policy-daily-limit',maxPendingDownloads:'auto-max-pending-downloads',stabilizationSeconds:'auto-stabilization-window',stabilizationWaitSeconds:'auto-stabilization-wait',deleteTerminalFailures:'auto-delete-terminal-failures',stagedStudy:'auto-staged-study',stagedStudyHours:'auto-staged-study-hours',stagedStudyMinutes:'auto-staged-study-minutes',domainStudy:'auto-domain-study',domainStudyPolicy:'auto-domain-study-policy',domainCases:'auto-domain-cases',domainMinutes:'auto-domain-minutes',domainTier:'auto-domain-tier',domainResume:'auto-domain-resume',domainBackfill:'auto-domain-backfill',domainBackfillReacquire:'auto-domain-backfill-reacquire',professionalCases:'auto-professional-cases',researchMode:'auto-research-mode',researchKnobs:'auto-research-knobs',maxResearchConfigs:'auto-max-research-configs',promotionMode:'auto-promotion-mode',promotionProtocol:'auto-promotion-protocol',practicalFollowup:'auto-practical-followup',practicalFollowupCases:'auto-practical-followup-cases',promotionCases:'auto-promotion-cases',promotionMinStrict:'auto-promotion-strict',promotionMinCorrectPerMinute:'auto-promotion-throughput',maxJobMinutes:'auto-max-job-minutes',maxDownloadGiB:'auto-download-limit',maxRunMinutes:'auto-duration',contextTokens:'auto-context',maxContextTokens:'auto-max-context',allowDownloads:'auto-downloads',allowMissingTemperature:'auto-temperature'
};
const numberKeys=new Set(['intervalHours','minModelGiB','maxModelGiB','maxMemoryGiB','cudaLoadMarginMiB','maxSsdGiB','maxCandidates','maxDownloadGiB','maxRunMinutes','contextTokens','maxContextTokens','discoveryRepos','discoveryPages','maxResearchConfigs','promotionCases','promotionMinStrict','promotionMinCorrectPerMinute','maxJobMinutes','aiDailyCallLimit','aiJudgeCases','policyDailyCallLimit','maxPendingDownloads','stabilizationSeconds','stabilizationWaitSeconds','stagedStudyHours','stagedStudyMinutes','domainCases','domainMinutes','professionalCases','practicalFollowupCases']);
const boolKeys=new Set(['enabled','localOnly','allowDownloads','allowMissingTemperature','aiResearch','aiJudge','deleteTerminalFailures','stagedStudy','domainStudy','domainResume','domainBackfill','domainBackfillReacquire','practicalFollowup']);
export function initAutomation({demo=false,onRefresh=()=>{}}={}){
 if(demo){byId('auto-disabled-demo').hidden=false;for(const element of byId('auto-controls').querySelectorAll('input,select,textarea,button'))element.disabled=true;}
 let token=null,active=false,ownedActive=false,selected=null,initialized=false,poll=null,preview=null,busyRequest=false,savedCachePolicy='retain';
 const status=byId('auto-status');
 const error=e=>{status.replaceChildren(node('p',e.message,'notice'));};
 async function api(path,body){
   const res=await fetch('/api/automation/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Badgr-Token':token??''},body:JSON.stringify(body)});
   const data=await res.json();if(!res.ok)throw Error(data.error??res.statusText);return data;
 }
 function renderSettings(s){
   savedCachePolicy=s?.ownedCachePolicy??'retain';
   for(const [key,id] of Object.entries(fields)){
     const input=byId(id);const value=s?.[key];
     if(value!==undefined&&value!==null)input.value=key==='modelRoots'?value.join('\n'):boolKeys.has(key)?bool(value):String(value);
   }
 }
 function readSettings(){
   const v={};for(const [key,id] of Object.entries(fields)){
      const raw=byId(id).value;
      if(numberKeys.has(key))v[key]=Number(raw);
      else if(key==='modelRoots')v[key]=raw.split('\n').map(s=>s.trim()).filter(Boolean);
      else if(boolKeys.has(key))v[key]=raw==='true';
      else if(key==='binary')v[key]=raw||'llama-server';
      else if(key==='sandboxImage')v[key]=raw||'auto';
      else if(raw!==''||['query','ssdCachePath'].includes(key))v[key]=raw;
   }return v;
 }
 function toggle(){
    byId('auto-stop').disabled=demo||!ownedActive;
    byId('auto-run').disabled=demo||active||busyRequest;
    byId('auto-watch').disabled=demo||active||busyRequest;
    byId('auto-scan').disabled=demo||active||busyRequest;
    byId('auto-selected').disabled=demo||active||busyRequest||!selected;
    for(const b of byId('auto-settings').querySelectorAll('button'))b.disabled=demo||active||busyRequest;
 }
 function renderCandidates(data){
   preview=data;const target=byId('auto-candidates');
   const candidates=data?.candidates??[];
   const list=node('div',undefined,'auto-candidate-list');let has=false;
   for(const c of candidates){
     const label=node('label',undefined,'auto-candidate'),radio=node('input');
     radio.type='radio';radio.name='candidate';radio.value=c.id;radio.disabled=demo||!c.eligible;
     if(c.eligible&&selected===c.id){radio.checked=true;has=true;}
     radio.addEventListener('change',()=>{selected=c.id;toggle();});
     const details=node('span'); details.append(node('strong',c.model??c.id),node('small',[c.quantization,c.bytes?((c.bytes/2**30).toFixed(2)+' GiB'):null,c.installed?'Installed':c.source,c.eligible?'Eligible':c.reason??'Not eligible',c.selection?.estimatedParameters?((c.selection.estimatedParameters/1e9).toFixed(2)+'B parameters ('+c.selection.parameterSource+')'):null].filter(Boolean).join(' · ')));
     label.append(radio,details);const identity=catalogModelIdentity(c.variant);if(identity){const item=node('div');item.append(label);appendModelCardLinks(item,identity);list.append(item)}else list.append(label);
   }
   if(!has)selected=null;
   target.replaceChildren(node('p',candidates.length+' candidate(s) · '+candidates.filter(c=>c.eligible).length+' available for a new test.'),list);
   if(!candidates.length)target.append(node('p','No saved candidates. Select Discover compatible models.'));
   for(const e of data?.errors??[])target.append(node('p',typeof e==='string'?e:(e.message??e.reason??'Discovery warning'),'notice'));
   toggle();
 }
 function renderSummary(report){
   const target=byId('auto-summary');if(!report)return;
   const list=node('ul');
   for(const r of report.results??[]){
     const memory=r.memorySafety,peak=memory?.devicePeakBytes,diag=memory?.telemetryDiagnostics?.lastFailedSample;
     const guard=memory?' · watchdog: '+(memory.breach?'stopped ('+memory.breach.reason+')':memory.cleanup?.confirmed?'clean exit':'no confirmed clean exit')+(Number.isFinite(peak)?' · peak '+(peak/2**30).toFixed(2)+'/'+(memory.ceilingBytes/2**30).toFixed(2)+' GiB':''):'';
     list.append(node('li',display(r.model??r.id)+(r.configuration?.label?' · '+r.configuration.label:'')+': '+display(r.status)+(r.reason?' · '+r.reason:'')+(Number.isFinite(r.correctTasksPerMinute)?' · '+r.correctTasksPerMinute.toFixed(2)+' correct tasks/min':Number.isFinite(r.generationTokensPerSecond)?' · '+r.generationTokensPerSecond.toFixed(2)+' tokens/s':'')+guard+(diag?' · telemetry '+display(diag.category)+' · '+display(diag.sampleElapsedMs)+'/'+display(diag.sampleDeadlineMs)+' ms'+((diag.pendingSources??[]).length?' · pending '+diag.pendingSources.join(', '):'')+((diag.failedSources??[]).length?' · failed '+diag.failedSources.join(', '):''):'')+(r.stabilization?' · stabilization: '+display(r.stabilization.status):'')+(r.heldout?.comparable?' · separate held-out '+(100*r.heldout.strictSuccessRate).toFixed(1)+'% of '+r.heldout.measured+' cases':'')));
   }
   const winner=report.best;
   target.replaceChildren(node('p',display(report.status)+' · '+humanDate(report.finishedAt??report.startedAt)));
   const ai=report.aiDecision;if(ai)target.append(node('p','Adviser: '+display(ai.source)+' · '+display(ai.model)+' · '+display(ai.reason)+(Number.isFinite(ai.usage?.totalTokens)?' · '+ai.usage.totalTokens+' API tokens':'')));
   const acq=report.acquisition;if(acq)target.append(node('p','Disk planning: '+acq.pendingCount+' incomplete · '+(acq.pendingRemainingBytes/2**30).toFixed(2)+' GiB remaining · '+(Number.isFinite(acq.freeBytes)?(acq.freeBytes/2**30).toFixed(2)+' GiB free':'free space unavailable')));
   const policy=report.policyDecision;if(policy)target.append(node('p','Adaptive policy: '+display(policy.source)+' · '+display(policy.reason)+' · '+display(policy.observations)+' matched observations · '+(policy.actions??[]).map(x=>x.laneId).join(', ')));
   if(winner)target.append(node('h3','Best measured candidate'),node('p',display(winner.model??winner.id??winner)+(winner.configuration?.label?' · '+winner.configuration.label:'')));
   if(list.childElementCount)target.append(list);
 }
 async function load({settings=false}={}){
   const data=await api('status');token=data.token??token;ownedActive=data.active===true||data.job?.active===true;
   const state=data.automation??data;active=ownedActive||state.running===true||state.lock?.locked===true;
   const s=state.settings??{};
   const tiles=node('div',undefined,'auto-state');
   const entries=[['Execution',active?(data.job?.watching?'Watching schedule':ownedActive?'Running':'External runner active'):(s.enabled?'Enabled':'Manual / disabled')],['Selection',s.mode==='manual'?'Manual':'Automatic'],['Next discovery',humanDate(state.nextDueAt)],['Archive',display(state.completed===undefined?undefined:state.completed+' completed')],['Retention',display(s.retention)],['Runtime',display(state.runtime??s.runtime)],['Fit strategy',s.fitPolicy==='maximum-capacity'?'Maximum capacity':'Safe fit'],['Memory ceiling',display(s.maxMemoryGiB)+' GiB'],['SSD cache',s.ssdMode==='ngram-cache'?'Static cache (opt-in)':s.ssdMode==='ngram-dynamic'?'Dynamic cache (opt-in)':'Off'],['Workload',s.benchmarkMode==='inference'?'Inference speed only':'Agent quality and inference'],['Research',s.researchMode==='balanced'?(s.researchKnobs==='taguchi'?'Taguchi sampling L9':s.researchKnobs==='context'?'Measured context capacity':'Bounded native configurations'):'Baseline only'],['Adaptive policy',s.policyMode==='openai'?'OpenAI: '+s.policyModel:s.policyMode==='feedback'?'Local feedback':'Off'],['Supplementary judge',s.aiJudge?'Enabled: '+s.aiJudgeModel:'Off'],['Hosted adviser',s.aiResearch?'Enabled: '+s.aiModel:'Off'],['Coverage resume',s.domainResume?'Exact cohort only':'Off'],['Domain scorecard',s.domainStudy?(s.domainTier==='professional'?'Professional · '+s.professionalCases:'Screen · '+s.domainCases)+' cases / '+s.domainMinutes+' min cap':'Off'],['Promotion',s.promotionMode==='heldout'?(s.promotionProtocol==='practical-heldout-v2'?'Practical holdout v2':'Separate held-out suite'):'Quick only']];
   for(const [k,v] of entries){const tile=node('div',undefined,'hw-tile');tile.append(node('span',k),node('strong',v));tiles.append(tile);}
   status.replaceChildren(tiles);
   if(state.stagedStudy?.active){const q=state.stagedStudy.active;status.append(node('p','Staged research: '+q.sha256.slice(0,12)+' · '+q.stage+' · '+q.jobs+'/'+q.maxJobs+' jobs · '+(q.reason??'ordinary discovery first'),'notice'));}
   else if(state.stagedStudy?.history?.length){const q=state.stagedStudy.history.at(-1);status.append(node('p','Last staged research: '+q.reason+' · '+q.jobs+' jobs'));}

   if(state.studies?.length){const studies=node('div',undefined,'auto-candidate-list');studies.append(node('h3','Independent context / sampling experiments'));
     for(const r of state.studies.slice(-12)){
       const prefix=(r.artifact??'').slice(0,12);
       const detail=r.kind==='context'?(r.maximumReliableContext?('Verified prompt threshold: '+r.maximumReliableContext+' tokens'):'Reliable prompt threshold not yet verified'):(r.cells+' / 9 matched L9 cells · '+(r.complete?'main effects available':'incomplete array')+' · '+(r.confirmation?.length?'independent confirmation recorded':'confirmation pending'));
       studies.append(node('p',prefix+' · '+detail+' · '+r.failed+' failed'));
     }status.append(studies);}

   if(data.job?.error)status.append(node('p',data.job.error,'notice'));
   if(settings||!initialized){renderSettings(s);initialized=true;}
   renderSummary(data.job?.result??state.lastRun??state.latestRun??state.archives?.[0]);
   toggle();
   if(active&&!poll)poll=setInterval(()=>load().catch(error),2500);
   else if(!active&&poll){clearInterval(poll);poll=null;onRefresh();api('preview').then(renderCandidates).catch(()=>{});}
 }
 async function action(path,body){
   busyRequest=true;if(path==='discover'){ownedActive=true;active=true;status.replaceChildren(node('p','Discovering compatible models…'));}toggle();try{
     const data=await api(path,body);
     if(path==='settings'){initialized=false;await load({settings:true});await api('preview').then(renderCandidates);}
     else if(path==='discover'){renderCandidates(data);await load();}
     else{await load();}
   }catch(e){try{await load();}catch{}error(e);}finally{busyRequest=false;toggle();}
 }
 byId('auto-research-knobs').addEventListener('change',()=>{if(byId('auto-research-knobs').value==='taguchi'&&Number(byId('auto-max-research-configs').value)<11)byId('auto-max-research-configs').value='11';});
 byId('auto-settings').addEventListener('submit',e=>{e.preventDefault();const settings=readSettings();if(settings.ownedCachePolicy==='evict-reacquirable'&&savedCachePolicy!=='evict-reacquirable'&&!window.confirm('Allow pressure-only eviction of future verified Badgr-owned downloads? Best models, imported files and benchmark archives remain protected. Existing files are not authorized by this setting.'))return;void action('settings',settings);});
 byId('auto-scan').addEventListener('click',()=>void action('discover',{}));
 byId('auto-run').addEventListener('click',()=>void action('run',{force:true}));
 byId('auto-watch').addEventListener('click',()=>void action('watch',{}));
 byId('auto-selected').addEventListener('click',()=>{if(selected)void action('run',{force:true,modelId:selected});});
 byId('auto-stop').addEventListener('click',()=>void action('cancel',{}));
 document.querySelector('[data-tab=automation]').addEventListener('click',()=>{if(!active)load().catch(error);});
 if(!demo)setInterval(()=>{if(!byId('automation').hidden&&!active&&!busyRequest)load().catch(error);},10000);
 load({settings:true}).then(()=>api('preview')).then(renderCandidates).catch(error);
}
