// Interactive ModelScout terminal client; no shell commands or JSON editing. SPDX-License-Identifier: Apache-2.0
import {emitKeypressEvents} from 'node:readline';
const TABS=['Overview','Compatibility ladder','Automation','Comparisons','Run history','Reports'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const GIB=2**30;
export function terminalText(v){
  // Remove ANSI/OSC/control characters, including bidi formatting. Never let a model name,
  // provider response or imported benchmark record write terminal control sequences.
  return String(v??'').replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g,'')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ');
}
function clip(s,width){s=terminalText(s);const chars=[...s];return chars.length<=width?s:chars.slice(0,Math.max(0,width-1)).join('')+'…';}
function gib(v){return Number.isFinite(v)?(v/GIB).toFixed(1)+' GiB':'unknown';}
function pct(v){return Number.isFinite(v)?Math.round(v*100)+'%':'unknown';}
function scalar(v){if(Array.isArray(v))return v.join('; ');if(typeof v==='boolean')return v?'Yes':'No';return v??'not set';}
function fit(row){return row.fit?.status??row.estimate?.placement??row.estimate?.status??row.compatibility?.status??row.status??'unverified';}
function title(row){return row.label??row.name??row.model??row.modelName??row.repo??row.id??'unnamed';}
function candidateId(row){return String(row.id??'');}
function statusLine(s){const a=s.auto??{};return 'Auto: '+(a.enabled?'enabled':'paused')+(a.running?' · running':'')+(a.nextRunAt?' · next '+a.nextRunAt:'');}
const defaultFields=[
  {key:'modelRoots',label:'Approved model directories',type:'list',help:'Absolute paths separated by semicolons; only these locations may be scanned.'},
  {key:'backendKind',label:'Preferred local runtime',type:'enum',choices:['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','mlx','ollama']},
  {key:'runtimeBinary',label:'Runtime binary path/name',type:'string'},
  {key:'sandboxImage',label:'Trusted local sandbox image',type:'string'},
  {key:'discoverIntervalMinutes',label:'Discovery interval (minutes)',type:'int',min:5,max:10080},
  {key:'maxCandidates',label:'Candidates per benchmark',type:'int',min:1,max:100},
  {key:'maxModelGiB',label:'Maximum model size (GiB)',type:'number',min:.25,max:512},
  {key:'maxDownloadGiB',label:'Download budget (GiB)',type:'number',min:0,max:512},
  {key:'maxRuntimeMinutes',label:'Maximum run duration (minutes)',type:'int',min:1,max:1440},
  {key:'contextTokens',label:'Context size (tokens)',type:'int',min:512,max:131072},
  {key:'allowBattery',label:'Allow on battery',type:'bool'},
  {key:'allowMissingTemperature',label:'Permit unavailable temperature sensor',type:'bool',confirm:true},
  {key:'discoverOnline',label:'Discover Hugging Face releases',type:'bool',confirm:true},
  {key:'allowDownloads',label:'Download models automatically',type:'bool',confirm:true},
  {key:'retentionDays',label:'Retain detailed records (days)',type:'int',min:1,max:3650},
  {key:'retentionMaxRuns',label:'Keep latest detailed runs',type:'int',min:1,max:10000}
];
export function parsePreference(field,text){
  const raw=String(text??'').trim();
  if(raw.length>4096)throw Error('Value too long');
  if(field.type==='int'||field.type==='number'){
    if(!raw||(!/^[+]?\d+(?:\.\d+)?$/.test(raw)))throw Error('Enter a valid number.');
    const n=Number(raw);
    if(!Number.isFinite(n)||(field.type==='int'&&!Number.isInteger(n))||n<(field.min??-Infinity)||n>(field.max??Infinity))throw Error('Enter a value from '+field.min+' to '+field.max+'.');
    return n;
  }
  if(field.type==='bool'){if(!['true','false','yes','no'].includes(raw.toLowerCase()))throw Error('Enter yes or no.');return ['true','yes'].includes(raw.toLowerCase());}
  if(field.type==='enum'){if(!field.choices?.includes(raw))throw Error('Select a listed value.');return raw;}
  if(field.type==='list')return raw?raw.split(';').map(s=>s.trim()).filter(Boolean):[];
  return raw;
}
function has(controller,name){return typeof controller[name]==='function';}
function summaryRow(r){
 const p=r.payload??r.summary??r;
 const a=p.summary??p;
 const n=a.strictCorrect??a.strictSuccesses??a.correct??null;
 const total=a.requestedCases??a.total??a.trials??null;
 const score=Number.isFinite(a.correctTasksPerMinute)?' · '+a.correctTasksPerMinute.toFixed(2)+' correct/min':(a.generationTokensPerSecond?.median!==undefined&&Number.isFinite(a.generationTokensPerSecond.median)?' · '+a.generationTokensPerSecond.median.toFixed(1)+' tok/s':'');
 return [r.at?.slice?.(0,19)??p.at??'',p.model??p.modelName??p.kind??r.kind??'record',total!==null&&n!==null?n+'/'+total:'',score].filter(Boolean).join(' ');
}
/**
 * Controller contract:
 * getState() -> {hardware, candidates, preferences, preferenceFields?, history, archives, auto, systemMessage?}
 * discover({signal}), run({candidateIds,signal,onProgress}), updatePreference(key,value,{signal}),
 * setSelection(ids), setAutoEnabled(enabled,{candidateIds,signal}), archive({signal}), retentionPreview({signal}),
 * applyRetention({signal}), optionally cancelExternal(), restoreArchive(id,{signal})
 * Only implemented methods appear as actionable controls. UI never invokes raw commands/JSON.
 */
export class TerminalUI {
 constructor({controller,input=process.stdin,output=process.stdout,signal,refreshMs=3000,ansi=output.isTTY!==false,colorDepth}={}){
  if(!controller||!has(controller,'getState'))throw Error('Terminal UI requires a controller.');
  this.controller=controller;this.input=input;this.output=output;this.externalSignal=signal;this.refreshMs=refreshMs;this.ansi=ansi;
  this.screen=0;this.index=0;this.offset=0;this.snapshot={};this.selected=new Set();this.selectionInitialized=false;
  this.filter='';this.groupIndex=0;this.metricPage=0;this.notice='Starting…';this.job=null;this.modal=null;this.running=false;this.closed=false;this.exitCode=0;
  this.colorDepth=colorDepth??(ansi&&!process.env.NO_COLOR&&process.env.TERM!=='dumb'?(output.getColorDepth?.()??4):0);this.sessionAuto=false;this.lastAutoAttempt=0;
  this.refreshing=null;this.pendingExit=false;this.stopPromise=null;
 }
 async refresh(){
  if(this.refreshing)return this.refreshing;
  this.refreshing=Promise.resolve().then(()=>this.controller.getState()).then(s=>{
    this.snapshot=s??{};if(this.notice==='Starting…')this.notice='Ready.';if(!s?.auto?.enabled)this.sessionAuto=false;
    if(!this.selectionInitialized){this.selected=new Set((s?.selectedIds??s?.preferences?.selectedIds??[]).map(String));this.selectionInitialized=true;}
    const current=new Set((s?.candidates??[]).filter(r=>(r.selectable??r.eligible??true)!==false).map(candidateId));if(Array.isArray(s?.candidates))this.selected=new Set([...this.selected].filter(x=>current.has(x)));
    this.index=clamp(this.index,0,Math.max(0,this.rows().length-1));
  }).catch(e=>{this.notice='Status unavailable: '+terminalText(e.message);}).finally(()=>{this.refreshing=null;this.draw();});
  return this.refreshing;
 }
 tab(i){this.screen=(i+TABS.length)%TABS.length;this.index=0;this.offset=0;this.draw();}
 row(label,action,options={}){return {label,action,...options};}
 rows(){
  const s=this.snapshot,c=this.controller,prefs=s.preferences??{},blocked=!!this.job||s.auto?.locked===true;
  const action=(name,label,callback,options={})=>has(c,name)?this.row(label,callback,{disabled:blocked,...options}):null;
  const compact=rows=>rows.filter(Boolean);
  switch(this.screen){
  case 0:{
    const rows=compact([
      action('discover','Discover candidates now',()=>this.discover()),
      action('run','Test selected candidate ('+this.selected.size+')',()=>this.runSelected(),{disabled:blocked||this.selected.size===0}),
      action('runAutomatic','Run automatic selection now',()=>this.runAutomatic(),{disabled:blocked||!s.auto?.enabled||prefs.mode!=='automatic'}),
      action('runAutomatic',this.sessionAuto?'Stop session scheduling':'Start session scheduling',()=>this.toggleSessionAuto(),{disabled:!this.sessionAuto&&(!s.auto?.enabled||prefs.mode!=='automatic')}),
      action('setAutoEnabled',s.auto?.enabled?'Pause automatic benchmarking':'Enable automatic benchmarking',()=>this.toggleAuto(),{disabled:blocked}),
      this.row('Review model candidates',()=>this.tab(1)),
      this.row('Edit preferences',()=>this.tab(2)),
      this.row('Compare measured benchmark results',()=>this.tab(3)),
      this.row('Review private benchmark history',()=>this.tab(4)),
      this.row('Review retention and archives',()=>this.tab(5)),
      action('cancelExternal','Request cancellation of external workflow',()=>this.confirm('Cancel the active scheduled workflow?',()=>this.perform('Cancelling external workflow',()=>c.cancelExternal())),{disabled:!s.auto?.running}),
      this.row('Quit',()=>this.requestExit())
    ]);return rows;
  }
  case 1:{
    const query=this.filter.toLocaleLowerCase();
    const visible=(s.candidates??[]).filter(r=>(title(r)+' '+candidateId(r)+' '+fit(r)).toLocaleLowerCase().includes(query));
    return compact([
      action('discover','Refresh discovery',()=>this.discover()),
      this.row('Filter: '+(this.filter||'all candidates'),()=>this.openInput('Filter candidates',this.filter,v=>{this.filter=v;this.index=0;this.offset=0;},'Filter by name, ID or compatibility status.')),
      this.row('Clear selection ('+this.selected.size+')',()=>this.replaceSelection([]),{disabled:blocked||this.selected.size===0}),
      action('run','Test selected ('+this.selected.size+')',()=>this.runSelected(),{disabled:blocked||this.selected.size===0}),
      ...visible.slice(0,10000).map(r=>{
        const id=candidateId(r),selected=this.selected.has(id),eligible=(r.selectable??r.eligible??r.decision!=='skip')!==false&&id.length>0;
        const label=(selected?'[x] ':'[ ] ')+title(r)+' · '+fit(r)+' · '+gib(r.weightBytes??r.estimatedBytes??r.bytes)+(r.installed?' · local':'');
        return this.row(label,()=>this.toggleCandidate(id),{disabled:blocked||!eligible,candidate:r,detail:r.reason??r.decision??''});
      }),
      ...(visible.length===0?[this.row('No matching candidates. Run discovery.',null,{disabled:true})]:[])
    ]);
  }
  case 2:{
    const fields=s.preferenceFields??defaultFields;
    return fields.filter(f=>f&&f.key&&f.label&&(Object.hasOwn(prefs,f.key)||s.preferenceFields)).map(f=>this.row(f.label+': '+scalar(prefs[f.key]),()=>this.editPreference(f,prefs[f.key]),{disabled:blocked||!has(c,'updatePreference'),detail:f.help??''}));
  }
  case 3:
    return this.matrixRows();
  case 4:
    return [...(s.history??[]).slice(0,10000).map(r=>this.row(summaryRow(r),()=>this.historyDetail(r))),...(!(s.history??[]).length?[this.row('No measured results yet.',null,{disabled:true})]:[])];
  case 5:
    return compact([
      ...(s.preferenceFields??[]).filter(f=>['retention','ownedCachePolicy'].includes(f.key)).map(f=>this.row(f.label+': '+scalar(prefs[f.key]),()=>this.editPreference(f,prefs[f.key]),{disabled:blocked||!has(c,'updatePreference'),detail:f.help??''})),
      action('retentionPreview','Preview retention plan (read-only)',()=>this.perform('Previewing retention',({signal})=>c.retentionPreview({signal}),{detail:true})),
      action('archive','Write a private archive',()=>this.confirm('Create a private archive of eligible detailed records?',()=>this.perform('Archiving records',({signal})=>c.archive({signal}),{detail:true}))),
      action('applyRetention','Apply configured retention policy',()=>this.confirm('Apply retention policy? Only records archived and verified by the core may be pruned.',()=>this.perform('Applying retention',({signal})=>c.applyRetention({signal}),{detail:true}))),
      this.row('Edit all automation preferences',()=>this.tab(2)),
      ...(s.archives??[]).slice(0,1000).map(r=>this.row((r.name??r.id??'archive')+' · '+(r.records??r.recordCount??'?')+' records',has(c,'restoreArchive')?()=>this.confirm('Restore this archive into the private result store?',()=>this.perform('Restoring archive',({signal})=>c.restoreArchive(r.id,{signal}),{detail:true})):()=>this.historyDetail(r)))
    ]);
  default:return [];
  }
 }
 matrixGroup(){
   const groups=this.snapshot.matrix?.groups??[];
   this.groupIndex=clamp(this.groupIndex,0,Math.max(0,groups.length-1));
   return {group:groups[this.groupIndex],groups};
 }
 matrixLayout(group){
   const defaults=[{key:'strictRate',label:'Strict %',format:'percent'},{key:'correctTasksPerMinute',label:'Tasks/min'},{key:'generationRate',label:'Tok/s'},{key:'ttftMs',label:'TTFT ms'}];
   const cols=(group?.columns??defaults).filter(c=>c?.key&&!['rank','model','hardware','runtime'].includes(c.key));
   const width=clamp(Number(this.output.columns)||100,48,160);
   const modelWidth=clamp(Math.floor(width*.30),14,32);
   const perPage=clamp(Math.floor((width-modelWidth-10)/12),1,9);
   const pages=Math.max(1,Math.ceil(cols.length/perPage));
   this.metricPage=clamp(this.metricPage,0,pages-1);
   return {cols:cols.slice(this.metricPage*perPage,(this.metricPage+1)*perPage),pages,modelWidth};
 }
 metricValue(col,value){
   if(value===null||value===undefined)return '—';
   if(typeof value==='number'&&Number.isFinite(value)){
     if(col.format==='percent'||col.key==='strictRate')return pct(value);
     if(col.format==='gib'||/bytes/i.test(col.key))return gib(value);
     return value.toFixed(Number.isInteger(value)?0:1);
   }
   if(typeof value==='object'&&Number.isFinite(value.correct)&&Number.isFinite(value.total))return value.correct+'/'+value.total;
   return typeof value==='string'?value:'detail';
 }
 matrixRows(){
   const {group,groups}=this.matrixGroup();
   if(!group)return [this.row(this.snapshot.matrixError??'No measured comparison rows yet.',null,{disabled:true})];
   const layout=this.matrixLayout(group);
   const move=d=>{this.groupIndex=(this.groupIndex+d+groups.length)%groups.length;this.metricPage=0;this.index=0;this.offset=0;this.draw();};
   const metrics=d=>{this.metricPage=(this.metricPage+d+layout.pages)%layout.pages;this.draw();};
   return [
     this.row('Previous matched group',()=>move(-1),{disabled:groups.length<2}),
     this.row('Next matched group',()=>move(1),{disabled:groups.length<2}),
     this.row('Previous metrics page',()=>metrics(-1),{disabled:layout.pages<2}),
     this.row('Next metrics page ('+(this.metricPage+1)+'/'+layout.pages+')',()=>metrics(1),{disabled:layout.pages<2}),
     ...(group.rows??[]).map(r=>{
       const m=r.metrics??{};
       const rank=r.rank??'—';
       const cells=[String(rank).padStart(3),clip(r.model??r.id??'unknown',layout.modelWidth).padEnd(layout.modelWidth),...layout.cols.map(col=>clip(this.metricValue(col,m[col.key]),9).padStart(9))];
       return this.row(cells.join(' │ '),()=>this.matrixDetail(group,r),{detail:r.status??group.reason??''});
     })
   ];
 }
 matrixDetail(group,row){
   const lines=['Group: '+(group.title??group.kind??'matched observations'),'Model: '+(row.model??row.id),'Rank: '+(row.rank??'not ranked'),'Status: '+(row.status??'reported')];
   const metrics=row.metrics??{};
   for(const col of group.columns??[]){
     const v=metrics[col.key];
     let val;
     if(v===null||v===undefined)val='not measured';
     else if(typeof v==='number')val=col.format==='percent'||col.key==='strictRate'?pct(v):col.format==='gib'||/bytes/i.test(col.key)?gib(v):v.toFixed(Number.isInteger(v)?0:2);
     else if(typeof v==='object')val=Number.isFinite(v.correct)&&Number.isFinite(v.total)?v.correct+'/'+v.total:'reported detail';
     else val=String(v);
     lines.push((col.label??col.key)+': '+val);
   }
   if(row.config)lines.push('Configuration: '+row.config);
   if(row.hardware)lines.push('Hardware: '+row.hardware);
   if(row.runtime)lines.push('Runtime: '+row.runtime);
   for(const [category,v] of Object.entries(row.categories??{}))lines.push(category+': '+v.strict+'/'+v.measured+' strict ('+v.attempted+' attempted)');
   if(row.details?.length)lines.push('--- Individual benchmark observations ---');
   for(const d of row.details??[]){
     const cells=[d.caseId??d.category??d.stage??d.recordId??'observation',d.status??'',typeof d.strictSuccess==='boolean'?(d.strictSuccess?'pass':'fail'):'',Number.isFinite(d.elapsedSeconds)?d.elapsedSeconds.toFixed(2)+'s':'',Number.isFinite(d.generationRate)?d.generationRate.toFixed(1)+' tok/s':'',d.detail??d.reason??''].filter(Boolean);
     lines.push(cells.join(' · '));
   }
   if(row.detailsOmitted)lines.push(row.detailsOmitted+' additional detail rows remain in the private store.');
   this.modal={kind:'detail',title:'Comparison · measured metrics',lines,offset:0};this.draw();
 }
 historyDetail(r){
  const p=r.payload??r;
  const s=p.summary??p;
  const out=[
    r.kind?'Kind: '+r.kind:null,
    r.at?'Recorded: '+r.at:null,
    p.model?'Model: '+p.model:null,
    p.runtimeKind||p.backend?'Runtime: '+scalar(p.runtimeKind??p.backend):null,
    Number.isFinite(s.strictCorrect)?'Strict successes: '+s.strictCorrect:null,
    Number.isFinite(s.strictSuccessRate)?'Strict success: '+pct(s.strictSuccessRate):null,
    Number.isFinite(s.correctTasksPerMinute)?'Correct tasks/min: '+s.correctTasksPerMinute.toFixed(2):null,
    Number.isFinite(s.generationTokensPerSecond?.median)?'Median native decode: '+s.generationTokensPerSecond.median.toFixed(1)+' tok/s':null,
    Number.isFinite(s.ttftMs?.median)?'Median first response: '+s.ttftMs.median.toFixed(1)+' ms':null,
    Number.isFinite(s.infrastructureFailures)?'Infrastructure failures: '+s.infrastructureFailures:null,
    p.memorySafety?.telemetryDiagnostics?.lastFailedSample?'Telemetry diagnostic: '+p.memorySafety.telemetryDiagnostics.lastFailedSample.category+' · '+p.memorySafety.telemetryDiagnostics.lastFailedSample.sampleElapsedMs+'/'+p.memorySafety.telemetryDiagnostics.lastFailedSample.sampleDeadlineMs+' ms · '+[...(p.memorySafety.telemetryDiagnostics.lastFailedSample.pendingSources??[]),...(p.memorySafety.telemetryDiagnostics.lastFailedSample.failedSources??[])].join(', '):null,
    p.memorySafety?'Memory watchdog: '+(p.memorySafety.breach?.reason??'no observed breach')+' · peak '+gib(p.memorySafety.devicePeakBytes)+' / ceiling '+gib(p.memorySafety.ceilingBytes):null,
    r.recordCount!==undefined?'Records: '+r.recordCount:null,
    r.sha256?'Archive checksum: '+r.sha256:null,
    r.status?'Cycle status: '+r.status:null,
    r.downloadedBytes!==undefined?'Downloaded: '+gib(r.downloadedBytes):null,
    r.best?'Cycle winner: '+(r.best.model??r.best.id):null,
    ...(Array.isArray(r.results)?r.results.slice(0,10).map(x=>(x.model??x.id??'model')+': '+(x.status??'recorded')+(x.memorySafety?' · watchdog '+(x.memorySafety.breach?'stopped':'no observed breach')+' · '+gib(x.memorySafety.devicePeakBytes)+' / '+gib(x.memorySafety.ceilingBytes):'')):[])
  ].filter(Boolean);
  this.modal={kind:'detail',title:'Private summary',lines:out.length?out:['No summary fields were reported.']};this.draw();
 }
 openInput(title,value,save,help){
  this.modal={kind:'input',title,value:String(value??''),save,help:help??'',error:'',cursor:String(value??'').length};this.draw();
 }
 confirm(question,callback){this.modal={kind:'confirm',title:question,yes:callback};this.draw();}
 async editPreference(f,v){
  if(!has(this.controller,'updatePreference'))return;
  const save=n=>{
    const apply=()=>this.perform('Saving '+f.label,({signal})=>this.controller.updatePreference(f.key,n,{signal}));
    if((f.confirm&&n===true&&v!==true)||(f.key==='ssdMode'&&n!==v&&n!=='off')||(f.key==='retention'&&n!==v&&n!=='keep-all')||(f.key==='ownedCachePolicy'&&n!==v&&n==='evict-reacquirable')){this.confirm(f.key==='retention'?'Change model weight retention? Only successfully tested and verified ModelScout-owned downloads may be deleted; all benchmark records remain.':f.key==='ownedCachePolicy'?'Allow pressure-only eviction of future verified ModelScout-owned downloads? Existing files, best models, and benchmark archives stay protected.':'Enable '+f.label+'?',apply);return;}
    return apply();
  };
  if(f.type==='bool')return save(!v);
  if(f.type==='enum'){
    this.modal={kind:'choose',title:f.label,choices:f.choices??[],index:Math.max(0,f.choices?.indexOf(v)??0),save,help:f.help??''};this.draw();return;
  }
  this.openInput(f.label,Array.isArray(v)?v.join('; '):v??'',raw=>save(parsePreference(f,raw)),f.help??'');
 }
 async replaceSelection(ids){
  const prev=this.selected;this.selected=new Set(ids);
  try{if(has(this.controller,'setSelection'))await this.controller.setSelection([...this.selected]);this.notice=this.selected.size+' selected';}
  catch(e){this.selected=prev;this.notice='Could not save selection: '+e.message;}
  this.draw();
 }
 async toggleCandidate(id){const next=new Set(this.selected);if(next.has(id))next.delete(id);else{if(this.snapshot.selectionMode==='single')next.clear();next.add(id);}return this.replaceSelection(next);}
 discover(){return this.perform('Discovering models',({signal,onProgress})=>this.controller.discover({signal,onProgress}),{detail:false});}
 runSelected(){
  const ids=[...this.selected];if(!ids.length){this.notice='Select at least one candidate.';this.draw();return;}
  this.confirm('Run '+ids.length+' selected candidate(s) subject to configured resource and safety limits?',()=>this.perform('Benchmarking selected candidates',({signal,onProgress})=>this.controller.run({candidateIds:ids,signal,onProgress}),{detail:true}));
 }
 toggleAuto(){
  const enabled=!this.snapshot.auto?.enabled,ids=[...this.selected];
  if(!enabled)this.sessionAuto=false;
  this.confirm(enabled?'Enable guarded automatic runs under these preferences? No system schedule will be installed.':'Pause future automatic benchmarks?',()=>this.perform(enabled?'Enabling automatic benchmarking':'Pausing automatic benchmarking',({signal,onProgress})=>this.controller.setAutoEnabled(enabled,{candidateIds:ids,signal,onProgress})));
 }
 runAutomatic(){
  if(!this.snapshot.auto?.enabled||this.snapshot.preferences?.mode!=='automatic'){this.notice='Enable automatic selection in preferences first.';this.draw();return;}
  this.confirm('Run automatic candidate selection now, within configured resource limits?',()=>this.perform('Automatic benchmark run',({signal,onProgress})=>this.controller.runAutomatic({force:true,signal,onProgress}),{detail:true}));
 }
 toggleSessionAuto(){
   if(this.sessionAuto){this.sessionAuto=false;this.notice='Session scheduler stopped.';this.draw();return;}
   if(!this.snapshot.auto?.enabled||this.snapshot.preferences?.mode!=='automatic'){this.notice='Enable automatic mode first.';this.draw();return;}
   this.confirm('Schedule due runs while this terminal remains open? No permanent service or system task will be installed.',()=>{
     this.sessionAuto=true;this.notice='Session scheduler running; q stops it.';this.draw();
   });
 }
 tickAuto(){
   if(!this.running||this.closed||this.pendingExit||this.modal||this.job||!this.sessionAuto||!this.snapshot.auto?.enabled||this.snapshot.auto?.locked||this.snapshot.preferences?.mode!=='automatic'||!this.snapshot.auto?.due)return;
   if(Date.now()-this.lastAutoAttempt<60000)return;
   this.lastAutoAttempt=Date.now();
   void this.perform('Scheduled automatic benchmark',({signal,onProgress})=>this.controller.runAutomatic({force:false,signal,onProgress}));
 }
 async perform(label,fn,{detail=false}={}){
  if(this.job){this.notice='A job is active. Press c to cancel before starting another.';this.draw();return;}
  const abort=new AbortController(),signal=this.externalSignal?AbortSignal.any([abort.signal,this.externalSignal]):abort.signal;
  const job={label,abort,signal,startedAt:Date.now(),progress:'',promise:null};this.job=job;this.notice=label;this.draw();
  const onProgress=v=>{job.progress=typeof v==='string'?v:v?.message??v?.stage??'';this.draw();};
  job.promise=Promise.resolve().then(()=>fn({signal,onProgress})).then(result=>{
    if(signal.aborted){this.notice=label+' cancelled.';return;}
    if(result?.ok===false||result?.stopped||result?.guardStops?.length||['partial-or-blocked','failed','disabled'].includes(result?.status)){
      this.notice=label+' stopped: '+(result.reason??result.stopped??result.guardStops?.[0]?.reason??'safety guard or error');
    }else this.notice=label+' completed.';
    if(detail&&result&&typeof result==='object'){
      const lines=[];
      const pairs=[['Executed',result.executed],['Archive',result.archiveId],['Downloaded bytes',result.downloadedBytes],['Records',result.archived??result.recordsArchived],['Pruned',result.pruned??result.recordsPruned],['Kept',result.kept??result.recordsKept],['Matched',result.matched],['Status',result.status],['Message',result.message],['Reason',result.reason??result.stopped],['AI adviser',result.aiDecision?.source],['Adviser model',result.aiDecision?.model],['Adviser reason',result.aiDecision?.reason],['Adviser API tokens',result.aiDecision?.usage?.totalTokens],['Adaptive policy',result.policyDecision?.source],['Policy reason',result.policyDecision?.reason],['Policy observations',result.policyDecision?.observations],['Policy API tokens',result.policyDecision?.usage?.totalTokens]];
      for(const [k,v] of pairs)if(v!==undefined&&['string','number','boolean'].includes(typeof v))lines.push(k+': '+v);
      if(Array.isArray(result.guardStops))for(const g of result.guardStops.slice(0,8))lines.push('Guard: '+(g.reason??'denied'));
      if(Array.isArray(result.results))for(const r of result.results.slice(0,8))lines.push((r.id??r.model??'candidate')+': '+(r.status??'reported'));
      if(lines.length)this.modal={kind:'detail',title:label,lines};
    }
  }).catch(e=>{this.notice=signal.aborted?label+' cancelled.':label+' failed: '+terminalText(e.message);})
    .finally(async()=>{if(this.job===job)this.job=null;await this.refresh();if(this.pendingExit)this.finish();else this.draw();});
  return job.promise;
 }
 cancel(){if(this.job){this.job.abort.abort();this.notice='Cancellation requested; waiting for safe cleanup.';this.draw();}else{this.notice='No active local job.';this.draw();}}
 requestExit(){
  if(this.job){this.confirm('Cancel active job and quit after cleanup?',()=>{this.pendingExit=true;this.exitCode=130;this.cancel();});return;}
  this.finish();
 }
 finish(){
  if(this.closed)return;
  this.closed=true;
  this.stopResolve?.(this.exitCode);
 }
 header(){
  const s=this.snapshot,h=s.hardware??{},m=h.memory??{},g=h.gpus??[];
  const latest=(s.history??[]).map(r=>r.payload??r).find(p=>Number.isFinite(p.summary?.generationTokensPerSecond?.median));
  if(this.screen===0)return [
    'LOCAL LLM SHOWDOWN  ·  PRIVATE / LOCAL',

    h.cpu?.model||h.cpu?.name||h.platform?'Hardware: '+(h.cpu?.model??h.cpu?.name??h.platform)+' · RAM '+gib(m.availableBytes)+' / '+gib(m.totalBytes):'Hardware: not yet detected',
    ...g.slice(0,3).map(x=>'GPU: '+(x.name??x.model??x.vendor??'unknown')+' · '+gib(x.freeBytes)+' / '+gib(x.totalBytes)),
    (s.candidates??[]).length+' candidates · '+this.selected.size+' selected · '+(s.history??[]).length+' recent records',
    statusLine(s)+(this.sessionAuto?' · session schedule ON':'')+(s.preferences?.intervalHours?' · '+s.preferences.intervalHours+'h interval':''),
    latest?'Latest native decode: '+latest.summary.generationTokensPerSecond.median.toFixed(1)+' tok/s'+(Number.isFinite(latest.summary.ttftMs?.median)?' · first response '+latest.summary.ttftMs.median.toFixed(0)+' ms':''):'Native throughput: no observation yet',
    s.auto?.best?'WINNER: '+(s.auto.best.model??s.auto.best.id)+(Number.isFinite(s.auto.best.strictSuccessRate)?' · '+pct(s.auto.best.strictSuccessRate):'')+(Number.isFinite(s.auto.best.correctTasksPerMinute)?' · '+s.auto.best.correctTasksPerMinute.toFixed(2)+' correct/min':'' )+(Number.isFinite(s.auto.best.generationTokensPerSecond)?' · '+s.auto.best.generationTokensPerSecond.toFixed(1)+' tok/s':''):'WINNER: no complete matched measurement yet',s.systemMessage??''
  ].filter(Boolean);
  if(this.screen===1)return ['Select/deselect candidate rows with Enter or Space. '+this.selected.size+' selected.'];
  if(this.screen===2)return ['LOCAL BENCHMARK AUTOMATION · Edit preferences without JSON.'];
  if(this.screen===3){
    const {group,groups}=this.matrixGroup();
    if(!group)return ['MEASURED OBSERVATIONS · No matched comparison groups yet.'];
    return ['MEASURED OBSERVATIONS · Group '+(this.groupIndex+1)+' / '+groups.length+' · '+(group.title??group.kind),
      group.rankable?'Best overall: strict quality, then useful throughput; inference groups ranked separately.':('Not rankable: '+(group.reason??'incompatible observation settings')),
      ...(this.snapshot.matrix?.summary?.omittedRows?[this.snapshot.matrix.summary.omittedRows+' rows omitted by display bound; full private records retained.']:[]),
      'Rank│ '+('Model').padEnd(this.matrixLayout(group).modelWidth)+' │ '+this.matrixLayout(group).cols.map(c=>clip(c.label??c.key,9).padStart(9)).join(' │ ')];
  }
  if(this.screen===4)return ['Measured results from the private store. Enter opens a summary.'];
  return ['PORTABLE RESULTS · Retention applies only to verified ModelScout-owned model downloads. Archived results remain.'];
 }
 frame(){
  const width=clamp(Number(this.output.columns)||100,48,160),height=clamp(Number(this.output.rows)||28,12,60);
  const line=s=>clip(s,width-1);
  const top=[line('◇  ModelScout  /  LOCAL INFERENCE WORKBENCH'),line(TABS.map((v,i)=>i===this.screen?'['+(i+1)+' '+v+']':(i+1)+' '+v).join('   ')),line('─'.repeat(width-1)),...(this.snapshot.demo?[line('DEMONSTRATION ONLY · Fictional hardware and performance data')]:[])];
  const header=this.header().slice(0,Math.max(1,height-9)).map(line);
  const rows=this.rows();
  const slots=Math.max(2,height-top.length-header.length-4);
  this.index=clamp(this.index,0,Math.max(0,rows.length-1));
  if(this.index<this.offset)this.offset=this.index;
  if(this.index>=this.offset+slots)this.offset=this.index-slots+1;
  this.offset=clamp(this.offset,0,Math.max(0,rows.length-slots));
  const body=rows.slice(this.offset,this.offset+slots).map((r,i)=>{
    const active=this.offset+i===this.index;
    return line((active?'> ':'  ')+(r.disabled?'(unavailable) ':'')+r.label);
  });
  if(!body.length)body.push('  No available actions.');
  const selectedRow=rows[this.index];
  const info=this.job?this.job.label+(this.job.progress?' · '+this.job.progress:'')+' · c cancels':selectedRow?.detail??'';
  const bottom=[line(info||' '),line('Status: '+this.notice),line('↑/↓ navigate · Tab/1–6 sections · Enter/Space select · r refresh · c cancel · q quit')];
  if(this.job&&this.pendingExit)bottom[1]=line('Status: waiting for safe cancellation and cleanup.');
  const m=this.modal;
  if(m){
    const modal=[line('ModelScout  /  '+(m.kind==='confirm'?'CONFIRM':m.kind==='detail'?'DETAILS':'EDIT')),line('-'.repeat(width)),line(m.title),''];
    if(m.kind==='confirm')modal.push('Press Y to confirm, N or Esc to cancel. Default: cancel.');
    if(m.kind==='input'){
      modal.push(line(m.help),line('> '+m.value.slice(0,m.cursor)+'|'+m.value.slice(m.cursor)),line(m.error??''),'Enter saves · Esc cancels · Backspace edits');
    }
    if(m.kind==='choose')modal.push(line(m.help),...m.choices.slice(0,Math.max(1,height-7)).map((x,i)=>line((i===m.index?'> ':'  ')+x)),'↑/↓ choose · Enter saves · Esc cancels');
    if(m.kind==='detail'){const cap=Math.max(1,height-6);m.offset=clamp(m.offset??0,0,Math.max(0,m.lines.length-cap));modal.push(...m.lines.slice(m.offset,m.offset+cap).map(line),'↑/↓ scroll · Esc/Enter returns');}
    return this.paint(modal,width,height,true);
  }
  const fill=Array(Math.max(0,height-top.length-header.length-body.length-bottom.length)).fill('');
  return this.paint([...top,...header,...body,...fill,...bottom].slice(0,height),width,height,false);
 }
 paint(lines,width,height,modal){
   if(this.colorDepth<4)return lines.join('\n');
   const rgb={bg:'11;16;26',accent:'125;211;252',text:'248;250;252',sub:'148;163;184',green:'52;211;153',winner:'251;191;36',active:'23;38;60'};
   const fallback={bg:40,accent:96,text:97,sub:90,green:92,winner:93,active:44};
   const fg=k=>this.colorDepth>=24?'38;2;'+rgb[k]:String(fallback[k]);
   const bg=k=>this.colorDepth>=24?'48;2;'+rgb[k]:String(fallback[k]);
   return [...lines,...Array(Math.max(0,height-lines.length)).fill('')].map((l,i)=>{
     const active=l.startsWith('> '),winner=/WINNER|Status:|Confirm|Press Y|DEMONSTRATION ONLY/i.test(l),green=/correct\/min|tok\/s|strict success|\[x\]/i.test(l),muted=l.startsWith('─')||l.startsWith('↑')||l.includes('(unavailable)');
     const role=i<2||l.includes('LOCAL LLM SHOWDOWN')?'accent':winner?'winner':green?'green':muted?'sub':'text';
     const bold=i===0||active||winner||l.includes('LOCAL LLM SHOWDOWN');
     const pad=' '.repeat(Math.max(0,width-1-[...l].length));
     return '\x1b['+(bold?'1;':'')+fg(role)+';'+bg(active?'active':'bg')+'m'+l+pad+'\x1b[0m';
   }).join('\n');
 }
 draw(){
   if(this.closed||!this.running)return;
   const f=this.frame();
   if(f===this.lastFrame)return;this.lastFrame=f;
   this.output.write((this.ansi?'\x1b[H\x1b[2J':'')+f+(this.ansi?'':'\n'));
 }
 async handleKey(str,key={}){
  const name=key.name??str??'';
  const m=this.modal;
  if(key.ctrl&&name==='c'){if(this.job)this.cancel();else this.requestExit();return;}
  if(m){
    if(name==='escape'||(m.kind==='confirm'&&(name==='n'||str==='n'))){this.modal=null;this.draw();return;}
    if(m.kind==='confirm'){
      if(name==='y'||str==='Y'||str==='y'){this.modal=null;this.draw();await m.yes();}
      return;
    }
    if(m.kind==='detail'){if(['return','enter','escape','q'].includes(name)){this.modal=null;this.draw();return;} if(name==='up'||name==='pageup')m.offset=Math.max(0,(m.offset??0)-(name==='up'?1:10));if(name==='down'||name==='pagedown')m.offset=Math.min(m.lines.length-1,(m.offset??0)+(name==='down'?1:10));this.draw();return;}
    if(m.kind==='choose'){
      if(name==='up')m.index=clamp(m.index-1,0,m.choices.length-1);
      if(name==='down')m.index=clamp(m.index+1,0,m.choices.length-1);
      if(['return','enter'].includes(name)&&m.choices.length){this.modal=null;try{await m.save(m.choices[m.index]);}catch(e){this.notice=e.message;}}
      this.draw();return;
    }
    if(m.kind==='input'){
      if(['return','enter'].includes(name)){
        try{const v=m.value;this.modal=null;await m.save(v);}
        catch(e){this.modal=m;m.error=e.message;}
        this.draw();return;
      }
      if(name==='left')m.cursor=Math.max(0,m.cursor-1);
      else if(name==='right')m.cursor=Math.min(m.value.length,m.cursor+1);
      else if(name==='home')m.cursor=0;
      else if(name==='end')m.cursor=m.value.length;
      else if(name==='backspace'&&m.cursor>0){m.value=m.value.slice(0,m.cursor-1)+m.value.slice(m.cursor);m.cursor--;}
      else if(name==='delete'&&m.cursor<m.value.length)m.value=m.value.slice(0,m.cursor)+m.value.slice(m.cursor+1);
      else if(key.ctrl&&name==='u'){m.value='';m.cursor=0;}
      else if(typeof str==='string'&&!key.ctrl&&!key.meta&&!/[\x00-\x1f\x7f]/.test(str)&&m.value.length+str.length<=4096){m.value=m.value.slice(0,m.cursor)+str+m.value.slice(m.cursor);m.cursor+=str.length;}
      m.error='';this.draw();return;
    }
  }
  if(name==='tab'){this.tab(this.screen+(key.shift?-1:1));return;}
  if(['1','2','3','4','5','6'].includes(name)){this.tab(Number(name)-1);return;}
  if(name==='left'){this.tab(this.screen-1);return;}if(name==='right'){this.tab(this.screen+1);return;}
  if(name==='up'){this.index=Math.max(0,this.index-1);}
  else if(name==='down'){this.index=Math.min(Math.max(0,this.rows().length-1),this.index+1);}
  else if(name==='pageup'){this.index=Math.max(0,this.index-10);}
  else if(name==='pagedown'){this.index=Math.min(Math.max(0,this.rows().length-1),this.index+10);}
  else if(name==='home'){this.index=0;}
  else if(name==='end'){this.index=Math.max(0,this.rows().length-1);}
  else if(name==='r'){await this.refresh();return;}
  else if(name==='c'){this.cancel();return;}
  else if(name==='q'){this.requestExit();return;}
  else if(name==='?'||str==='?'){this.modal={kind:'detail',title:'Keyboard help',lines:['Arrow keys move selection; Page Up/Down scroll.', 'Tab or 1–6 changes section.', 'Enter/Space activates the selected row.', 'c requests cancellation, q quits, r refreshes.', 'Press Esc to leave dialogs; Y explicitly confirms guarded actions.']};}
  else if(['return','enter','space'].includes(name)||str===' '){const row=this.rows()[this.index];if(row?.action&&!row.disabled)await row.action();}
  this.draw();
 }
 async run(){
  if(this.running)throw Error('Terminal UI already running.');
  if(!this.input.isTTY||!this.output.isTTY)throw Error('Interactive terminal required. Allocate a TTY (for SSH: ssh -t).');
  this.running=true;
  const oldRaw=Boolean(this.input.isRaw);
  const resized=()=>{this.lastFrame=null;this.draw();};
  const keypress=(str,key)=>{void this.handleKey(str,key).catch(e=>{this.notice='Action failed: '+terminalText(e.message);this.draw();});};
  const stop=()=>{this.pendingExit=true;this.exitCode=130;if(this.job)this.cancel();else this.finish();};
  const done=new Promise(resolve=>{this.stopResolve=resolve;});
  let timer;
  try{
    emitKeypressEvents(this.input);this.input.setRawMode(true);this.input.resume();
    this.input.on('keypress',keypress);this.output.on?.('resize',resized);
    this.externalSignal?.addEventListener('abort',stop,{once:true});
    if(this.ansi)this.output.write('\x1b[?1049h\x1b[?25l');
    await this.refresh();this.draw();
    timer=setInterval(()=>{void this.refresh().then(()=>this.tickAuto());},this.refreshMs);timer.unref?.();
    if(this.externalSignal?.aborted)stop();
    return await done;
  }finally{
    clearInterval(timer);
    this.input.off('keypress',keypress);this.output.off?.('resize',resized);this.externalSignal?.removeEventListener('abort',stop);
    try{this.input.setRawMode(oldRaw);}catch{}
    this.input.pause();
    if(this.ansi)this.output.write('\x1b[?25h\x1b[?1049l');
    this.running=false;this.closed=true;
    await this.controller.close?.();
  }
 }
}
export async function runTerminalUI(options){return new TerminalUI(options).run();}

export const automationPreferenceFields=Object.freeze([
 {key:'mode',label:'Selection mode',type:'enum',choices:['automatic','manual'],help:'Automatic ranks untested eligible variants; manual lets you select one.'},
 {key:'enabled',label:'Enable unattended execution',type:'bool',confirm:true,help:'Explicit opt-in. No permanent system schedule is installed by this app.'},
 {key:'intervalHours',label:'Discovery interval (hours)',type:'number',min:.01,max:720},
 {key:'benchmarkMode',label:'Benchmark workload',type:'enum',choices:['agent','inference'],help:'Agent quality and inference, or inference speed only.'},
 {key:'aiResearch',label:'Optional hosted AI adviser',type:'bool',confirm:true,help:'Opt in to sending bounded public model metadata to OpenAI; selected local benchmark safety gates remain unchanged.'},
 {key:'aiModel',label:'OpenAI adviser model',type:'string'},
 {key:'aiDailyCallLimit',label:'Daily adviser call cap (0 = unlimited)',type:'int',min:0,max:10000},
 {key:'aiJudge',label:'Supplementary hosted judge (synthetic upload)',type:'bool',confirm:true},
 {key:'aiJudgeModel',label:'OpenAI judge model',type:'string'},
 {key:'aiJudgeCases',label:'Supplementary judge cases',type:'int',min:1,max:2},
 {key:'policyMode',label:'Adaptive research policy',type:'enum',choices:['off','feedback','openai'],confirm:true,help:'Local feedback or explicit hosted advice using only bounded matching synthetic metrics; no changes to admission.'},
 {key:'policyModel',label:'OpenAI policy model',type:'string'},
 {key:'policyDailyCallLimit',label:'Daily policy API call cap (0 = unlimited)',type:'int',min:0,max:10000},
 {key:'maxPendingDownloads',label:'Maximum incomplete downloads',type:'int',min:1,max:8,help:'Reserve remaining bytes of exact partials before starting new downloads.'},
 {key:'stabilizationSeconds',label:'Stable resource window before launch (seconds)',type:'int',min:1,max:30},
 {key:'stabilizationWaitSeconds',label:'Maximum passive resource wait (seconds)',type:'int',min:2,max:180},
 {key:'deleteTerminalFailures',label:'Delete all-failed terminal owned models',type:'bool',confirm:true,help:'Only with delete-after-test in balanced research; exact ownership, cleanup and archived failure proof required.'},
 {key:'researchMode',label:'Native configuration research',type:'enum',choices:['off','balanced'],help:'Explore bounded advertised native cache/flash/batch settings. SSD must be off.'},
 {key:'researchKnobs',label:'Research strategy',type:'enum',choices:['all','cache','flash','batch']},
 {key:'maxResearchConfigs',label:'Configurations per artifact',type:'int',min:1,max:6},
 {key:'domainStudy',label:'Dedicated domain scorecard',type:'bool'},
 {key:'domainStudyPolicy',label:'Domain measurement policy',type:'enum',choices:['promoted','all-completed'],help:'All-completed measures weak but fully observed safe quick runs before optional heldout.'},
 {key:'domainCases',label:'Domain case cap (9/18/27)',type:'int',min:9,max:27},
 {key:'domainMinutes',label:'Domain stage max minutes',type:'int',min:1,max:60},
 {key:'domainResume',label:'Exact domain coverage resume',type:'bool'},
 {key:'domainBackfill',label:'Missing historical domains (retained)',type:'bool'},
 {key:'domainBackfillReacquire',label:'Missing historical domains (reacquire, Linux)',type:'bool',help:'Default off. Requires domain backfill and public downloads, preserves current capacity/cache/retention guards.'},
 {key:'promotionMode',label:'Held-out promotion',type:'enum',choices:['off','heldout'],help:'Strong quick agent results may run distinct held-out cases; never mix workloads.'},
 {key:'promotionProtocol',label:'Held-out benchmark protocol',type:'enum',choices:['badgr.synthetic.v1','practical-heldout-v2'],help:'Practical v2 requires 6 or 12 cases; set case cap first. Separate workload identity.'},
 {key:'practicalFollowup',label:'Retained-only practical follow-up',type:'bool',help:'Future exactly proven retained v1 baselines only; no redownload or historical retest.'},
 {key:'practicalFollowupCases',label:'Practical follow-up cap (6/12)',type:'int',min:6,max:12},
 {key:'promotionCases',label:'Maximum held-out cases',type:'int',min:1,max:48},
 {key:'promotionMinStrict',label:'Promotion minimum strict fraction',type:'number',min:0,max:1},
 {key:'promotionMinCorrectPerMinute',label:'Promotion minimum correct/min',type:'number',min:0,max:10000},
 {key:'maxJobMinutes',label:'Maximum trial job minutes (0 = cycle)',type:'int',min:0,max:120},
 {key:'ownedCachePolicy',label:'Owned cache pressure policy',type:'enum',choices:['retain','evict-reacquirable'],help:'Default retain. Opt-in allows pressure-only eviction of eligible future solely-owned downloads; best, imported files and archives are protected.'},
 {key:'retention',label:'Keep downloaded model weights',type:'enum',choices:['keep-all','delete-after-test','keep-best'],help:'Only verified downloads owned by ModelScout can be removed. Original models and results remain.'},
 {key:'fitPolicy',label:'Hardware fit strategy',type:'enum',choices:['safe-fit','maximum-capacity'],help:'safe-fit = conservative; maximum-capacity = absolute best capacity within physical guards and explicit size limits.'},
 {key:'runtime',label:'Inference runtime',type:'enum',choices:['auto','llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal']},
 {key:'minModelGiB',label:'Minimum model size (GiB)',type:'number',min:0,max:128},
 {key:'maxModelGiB',label:'Max model size (GiB)',type:'number',min:.125,max:128},
 {key:'cudaLoadMarginMiB',label:'Near-host-sized CUDA loading margin (MiB)',type:'int',min:512,max:4096,help:'Extra conservative staging margin for Linux low-RAM discrete CUDA hosts. Does not replace watchdog ceiling.'},
 {key:'maxMemoryGiB',label:'Memory watchdog ceiling (GiB)',type:'number',min:.25,max:1024},
 {key:'ssdCachePath',label:'Existing static n-gram cache absolute path',type:'string'},
 {key:'maxSsdGiB',label:'Maximum SSD cache (GiB)',type:'number',min:.001,max:128},
 {key:'ssdMode',label:'SSD optimization',type:'enum',choices:['off','ngram-cache','ngram-dynamic'],help:'Static: set cache path first. Dynamic: cold cache with owned capped disk file. Both require opt-in; no GPU spill.'},
 {key:'maxCandidates',label:'Max models per run',type:'int',min:1,max:10},
 {key:'query',label:'Optional model search',type:'string'},
 {key:'discoveryRepos',label:'Max catalog repositories per discovery',type:'int',min:1,max:100},
 {key:'discoveryPages',label:'Max catalog pages per discovery',type:'int',min:1,max:10},
 {key:'localOnly',label:'Discover local models only',type:'bool'},
 {key:'allowDownloads',label:'Allow bounded model downloads',type:'bool',confirm:true,help:'Requires public immutable revision and publisher SHA; no private model downloads.'},
 {key:'binary',label:'llama-server executable',type:'string'},
 {key:'modelRoots',label:'Additional local model folders',type:'list',help:'Enter absolute paths separated by semicolons. Common local locations are detected.'},
 {key:'sandboxImage',label:'Trusted local sandbox image',type:'string',help:'auto uses a prepared local Python image; no image is pulled.'},
 {key:'maxDownloadGiB',label:'Maximum download per cycle (GiB)',type:'number',min:0,max:128},
 {key:'maxRunMinutes',label:'Maximum run length (minutes)',type:'int',min:1,max:720},
 {key:'contextTokens',label:'Context length (tokens)',type:'int',min:512,max:32768},
 {key:'allowMissingTemperature',label:'Allow missing thermal telemetry',type:'bool',confirm:true,help:'Default pauses safely if temperature cannot be verified.'}
]);

/** Shared automation controller: exactly the same settings, cached discovery and guarded
 * execution used by the web dashboard and CLI. No independently implemented download,
 * deletion, shell execution, benchmark or scheduler service logic.
 */
export async function createAutomationTerminalController({home,store,deps}={}){
 if(!home||!store)throw Error('Terminal requires private home and result store.');
 const api=deps??await import('./automation.js');
 const {getAutomationStatus,previewAutomation,configureAutomation,runAutomation}=api;
 let preview=null,previewAt=0,busy=false,selectedIds=[],matrixBuilder=null,lastRecordId=undefined,cachedHistory=[],cachedMatrix=null,cachedMatrixError=null;
 const loadPreview=async(refresh,signal)=>{
   preview=await previewAutomation({home,store,refresh,signal});
   previewAt=Date.now();return preview;
 };
 const exclusive=async work=>{if(busy)throw Error('Another terminal operation is running.');busy=true;try{return await work();}finally{busy=false;}};
 return {
   async getState(){
     const status=getAutomationStatus({home,store});
     let note='';
     if(!busy&&!status.lock?.locked&&(!preview||Date.now()-previewAt>=30000)){
       try{await loadPreview(false);}catch(e){note='Hardware/discovery status unavailable: '+e.message;}
     }
     const rows=(preview?.candidates??[]).map(r=>({...r,label:r.model+' '+(r.quantization??''),weightBytes:r.bytes,fit:r.estimate,selectable:r.eligible===true}));
     const newest=store.list({limit:1})[0]?.id??null;
     if(newest!==lastRecordId||!matrixBuilder){
       const rawRecords=store.list({limit:10000});
       cachedHistory=rawRecords.filter(r=>['performance','agent','tuning','plan'].includes(r.kind)&&r.payload?.kind!=='trial');
       try{matrixBuilder??=(await import('./matrix.js')).buildBenchmarkMatrix;cachedMatrix=matrixBuilder(rawRecords,{displayLimit:10000,inputLimit:10000});cachedMatrixError=null;}catch{cachedMatrixError='Benchmark matrix not available for these records.';}
       lastRecordId=newest;
     }
     return {
       matrix:cachedMatrix,matrixError:cachedMatrixError,hardware:preview?.hardware??null,candidates:rows,selectedIds,selectionMode:'single',preferences:status.settings,
       preferenceFields:automationPreferenceFields,history:cachedHistory,archives:(status.archives??[]).map(r=>({...r,name:'Benchmark cycle '+(r.at?.slice(0,19)??r.id),recordCount:r.results?.length??0})),
       auto:{enabled:status.settings.enabled,running:busy||status.running,locked:status.lock?.locked===true,due:status.due,nextRunAt:status.nextDueAt,best:status.best,completed:status.completed,failures:status.failures},
       systemMessage:note||(status.lock?.locked&&!busy?'Another process owns the benchmark lock; no concurrent execution. '+(status.lock.owner==='stale-local'?'Use recover-lock only after verification.':''):'')||((preview?.errors??[]).length?'Discovery returned '+preview.errors.length+' error(s); catalog may be incomplete.':'')
     };
   },
   setSelection(ids){if(!Array.isArray(ids)||ids.length>1)throw Error('Select one model at a time for manual benchmarking.');selectedIds=ids;},
   async discover({signal,onProgress}={}){
     return exclusive(async()=>{onProgress?.('Refreshing compatible model catalog');const p=await loadPreview(true,signal);return {status:'completed',message:p.candidates.length+' candidates discovered'};});
   },
   async updatePreference(key,value){
     if(!automationPreferenceFields.some(f=>f.key===key))throw Error('Unknown automation preference.');
     return exclusive(async()=>{const p=configureAutomation({home,updates:{[key]:value}});previewAt=0;return p;});
   },
   async run({candidateIds,signal,onProgress}={}){
     if(!Array.isArray(candidateIds)||candidateIds.length!==1)throw Error('Select exactly one candidate for a manual run.');
     const modelId=candidateIds[0];
     const row=preview?.candidates?.find(r=>r.id===modelId);
     if(!row?.eligible)throw Error(row?.reason??'Refresh discovery and select an eligible candidate.');
     return exclusive(async()=>{onProgress?.('Running selected model with core resource guards');const result=await runAutomation({home,store,modelId,signal});previewAt=0;return result;});
   },
   async runAutomatic({force=false,signal,onProgress}={}){
     return exclusive(async()=>{onProgress?.('Running automatic discovery and guarded benchmarks');const result=await runAutomation({home,store,force,signal});previewAt=0;return result;});
   },
   async setAutoEnabled(enabled){
     if(typeof enabled!=='boolean')throw Error('Invalid automation setting.');
     return exclusive(async()=>configureAutomation({home,updates:enabled?{enabled:true,mode:'automatic'}:{enabled:false}}));
   }
 };
}
export async function runAutomationTerminalUI({home,store,signal,...uiOptions}={}){
 const controller=await createAutomationTerminalController({home,store});
 return runTerminalUI({controller,signal,...uiOptions});
}
