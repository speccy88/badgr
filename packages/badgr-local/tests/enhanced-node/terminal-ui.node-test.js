import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {TerminalUI,runTerminalUI,terminalText,parsePreference,createAutomationTerminalController} from '../../src/enhanced/terminal-ui.js';
const fixture=()=>{
  const state={preferences:{intervalHours:24,mode:'automatic',retention:'keep-all'},preferenceFields:[{key:'intervalHours',label:'Interval',type:'number',min:.25,max:720},{key:'retention',label:'Retention',type:'enum',choices:['keep-all','delete-after-test','keep-best']}],candidates:[{id:'one',name:'Local model',eligible:true},{id:'two',name:'\x1b[31mAnother\x1b[0m',eligible:true},{id:'three',name:'Blocked',eligible:false}],history:[],selectionMode:'single',selectedIds:[],auto:{enabled:false,due:true}};
  const calls=[];
  const controller={getState:async()=>state,setSelection:ids=>{state.selectedIds=ids;},updatePreference:async(k,v)=>{calls.push(['preference',k,v]);state.preferences[k]=v;},run:async({candidateIds})=>{calls.push(['run',candidateIds]);return {status:'completed'};},discover:async()=>({status:'completed'}),setAutoEnabled:async enabled=>{calls.push(['enabled',enabled]);state.auto.enabled=enabled;},runAutomatic:async({force})=>{calls.push(['automatic',force]);return {status:'completed'};}};
  const output=new PassThrough();output.columns=100;output.rows=24;output.isTTY=true;
  const input=new PassThrough();input.isTTY=true;input.isRaw=false;input.setRawMode=v=>input.isRaw=v;
  return {state,controller,calls,output,input,ui:new TerminalUI({controller,output,input,ansi:false,colorDepth:0})};
};
const key=(ui,name,str=name)=>ui.handleKey(str,{name});
test('TUI sanitizes model-provided escape sequences and validates settings',()=>{
  assert.equal(terminalText('hello\x1b[31mred\x1b[0m\r\n'), 'hellored  ');
  assert.equal(parsePreference({type:'number',min:.25,max:720},'0.25'),.25);
  assert.throws(()=>parsePreference({type:'int',min:1,max:10},'1.5'));
  assert.deepEqual(parsePreference({type:'list'},'/models; /other'),['/models','/other']);
});
test('keyboard navigation selects a single eligible candidate and requires explicit confirmation before run',async()=>{
  const {ui,calls,state}=fixture();await ui.refresh();await key(ui,'2');
  const candidateRows=ui.rows();const i=candidateRows.findIndex(r=>r.candidate?.id==='one');ui.index=i;await key(ui,'return');
  assert.deepEqual([...ui.selected],['one']);
  ui.index=candidateRows.findIndex(r=>r.candidate?.id==='two');await key(ui,'space',' ');
  assert.deepEqual([...ui.selected],['two']);
  ui.index=candidateRows.findIndex(r=>r.candidate?.id==='three');await key(ui,'return');assert.deepEqual([...ui.selected],['two']);
  ui.index=ui.rows().findIndex(r=>r.label.startsWith('Test selected'));await key(ui,'return');assert.equal(ui.modal.kind,'confirm');assert.equal(calls.length,0);
  await key(ui,'n');assert.equal(calls.length,0);
  await key(ui,'return');await key(ui,'y');
  assert.deepEqual(calls,[['run',['two']]]);assert.equal(state.selectedIds[0],'two');
});
test('preference editor accepts numbers and retention requires confirmation',async()=>{
 const {ui,calls}=fixture();await ui.refresh();await key(ui,'3');ui.index=0;await key(ui,'return');
 assert.equal(ui.modal.kind,'input');await ui.handleKey('',{name:'u',ctrl:true});
 for(const c of '2.5')await key(ui,c);await key(ui,'return');
 assert.deepEqual(calls[0],['preference','intervalHours',2.5]);
 ui.index=1;await key(ui,'return');await key(ui,'down');await key(ui,'return');
 assert.equal(ui.modal.kind,'confirm');assert.equal(calls.length,1);
 await key(ui,'y');assert.deepEqual(calls[1],['preference','retention','delete-after-test']);
});
test('session scheduler is explicit, due-only and pauses',async()=>{
 const {ui,calls,state}=fixture();await ui.refresh();await key(ui,'1');
 const enable=ui.rows().findIndex(r=>r.label.startsWith('Enable automatic'));ui.index=enable;await key(ui,'return');assert.equal(calls.length,0);await key(ui,'y');
 assert.equal(state.auto.enabled,true);assert.deepEqual(calls,[['enabled',true]]);
 const start=ui.rows().findIndex(r=>r.label.startsWith('Start session'));ui.index=start;await key(ui,'return');await key(ui,'y');
 assert.equal(ui.sessionAuto,true);ui.running=true;ui.tickAuto();await new Promise(r=>setTimeout(r,20));
 assert.deepEqual(calls.at(-1),['automatic',false]);assert.equal(ui.job,null);
 await ui.toggleSessionAuto();assert.equal(ui.sessionAuto,false);
});
test('active job cancellation waits for cleanup while UI stays navigable',async()=>{
 const {ui}=fixture();await ui.refresh();
 let didAbort=false;
 const job=ui.perform('Test job',({signal})=>new Promise(resolve=>signal.addEventListener('abort',()=>{didAbort=true;resolve({status:'cancelled'});},{once:true})));
 await new Promise(r=>setTimeout(r,5));assert.ok(ui.job);
 await key(ui,'4');assert.equal(ui.screen,3);await key(ui,'c');await job;
 assert.ok(didAbort);assert.equal(ui.job,null);assert.match(ui.notice,/cancelled/);
});
test('real run loop handles terminal keyboard events and restores raw mode on quit',async()=>{
 const {ui,input,output}=fixture();let rendered='';output.on('data',x=>rendered+=x.toString());
 const run=ui.run();await new Promise(r=>setTimeout(r,10));assert.equal(input.isRaw,true);
 input.emit('keypress','q',{name:'q'});assert.equal(await run,0);assert.equal(input.isRaw,false);
 assert.match(rendered,/BADGR BENCHMARK/);assert.match(rendered,/LOCAL LLM SHOWDOWN/);
});
test('no TTY fails without mutating input',async()=>{
 const {controller,input,output}=fixture();input.isTTY=false;
 await assert.rejects(()=>runTerminalUI({controller,input,output}),/Allocate a TTY/);
 assert.equal(input.isRaw,false);
});
test('automation controller delegates manual/automatic execution to shared core, archive/status read-only',async()=>{
 const calls=[];let previewed=false;const settings={enabled:false,mode:'automatic',intervalHours:24};
 const row={id:'model',model:'Model',eligible:true,bytes:1,estimate:{status:'fits'}};
 const deps={
  getAutomationStatus:()=>({settings,due:true,archives:[{id:'archive',at:'2026-01-01',results:[{status:'completed'}]}]}),
  previewAutomation:async opt=>{previewed=opt.refresh;calls.push(['preview',opt.refresh]);return {candidates:[row],hardware:{}};},
  configureAutomation:({updates})=>{Object.assign(settings,updates);calls.push(['configure',updates]);return settings;},
  runAutomation:async opt=>{calls.push(['run',opt.modelId??null,opt.force??false]);return {status:'completed'};}
 };
 const store={list:()=>[]};
 const c=await createAutomationTerminalController({home:'/fixture',store,deps});
 let state=await c.getState();assert.equal(previewed,false);assert.equal(state.candidates[0].selectable,true);assert.equal(state.archives.length,1);
 await c.discover();assert.equal(previewed,true);await c.run({candidateIds:['model']});await assert.rejects(()=>c.run({candidateIds:['model','other']}),/exactly one/);
 await c.setAutoEnabled(true);await c.runAutomatic({force:true});assert.deepEqual(calls.at(-1),['run',null,true]);
 assert.ok(calls.some(c=>c[0]==='run'&&c[1]==='model'));
});
test('comparison groups display shared ranks side by side with paged metrics and full drilldown',async()=>{
 const {ui,state}=fixture();
 state.matrix={groups:[{key:'a',title:'Matched agent cases',rankable:true,columns:[
  {key:'strictRate',label:'Strict %',format:'percent'},{key:'correctTasksPerMinute',label:'Tasks/min'},{key:'c1',label:'Coding'},{key:'c2',label:'Math'},{key:'c3',label:'French'},{key:'c4',label:'Recovery'},{key:'c5',label:'Files'}
 ],rows:[{id:'win',model:'Winner',rank:1,metrics:{strictRate:.9,correctTasksPerMinute:8,c1:5,c2:8}},{id:'runner',model:'Runner',rank:2,metrics:{strictRate:.8,correctTasksPerMinute:10}}]},
 {key:'b',title:'Matched inference',rankable:true,columns:[{key:'generationRate',label:'Tok/s'}],rows:[{id:'speed',model:'Fast',rank:1,metrics:{generationRate:100}}]}]};
 await ui.refresh();await key(ui,'4');
 const frame=ui.frame();assert.match(frame,/Winner/);assert.match(frame,/90%/);assert.match(frame,/Runner/);
 ui.index=ui.rows().findIndex(r=>r.label.startsWith('Next metrics page'));await key(ui,'return');assert.equal(ui.metricPage,1);
 ui.index=ui.rows().findIndex(r=>r.label.includes('Winner'));await key(ui,'return');assert.equal(ui.modal.kind,'detail');assert.ok(ui.modal.lines.some(l=>l==='Strict %: 90%'));await key(ui,'escape');
 ui.index=1;await key(ui,'return');assert.equal(ui.groupIndex,1);assert.match(ui.frame(),/Fast/);
});
