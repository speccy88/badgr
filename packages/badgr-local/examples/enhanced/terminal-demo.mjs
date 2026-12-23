// Fictional TUI demonstration. No model loading, private records or file writes.
import {runTerminalUI,automationPreferenceFields} from '../../src/enhanced/terminal-ui.js';
import {buildBenchmarkMatrix} from '../../src/enhanced/matrix.js';
const G=2**30;
const preferences={mode:'automatic',fitPolicy:'safe-fit',minModelGiB:0,enabled:false,intervalHours:24,retention:'keep-best',runtime:'auto',maxModelGiB:8,maxCandidates:3,query:'',localOnly:false,allowDownloads:false,binary:'llama-server',modelRoots:[],sandboxImage:'auto',maxDownloadGiB:8,maxRunMinutes:60,contextTokens:4096,allowMissingTemperature:false,benchmarkMode:'agent',discoveryRepos:12,discoveryPages:1};
const candidates=[
 {id:'demo-1',label:'Demo Qwen-shaped 4B · Q4_K_M',installed:true,eligible:true,bytes:2.7*G,fit:{status:'fully-gpu-resident'}},
 {id:'demo-2',label:'Demo compact 3B · Q4_K_M',installed:true,eligible:true,bytes:2.1*G,fit:{status:'fully-gpu-resident'}},
 {id:'demo-3',label:'Demo coding 7B · Q5_K_M',installed:false,eligible:false,bytes:5.2*G,fit:{status:'memory-constrained'},reason:'Unverified memory estimate'},
 {id:'demo-4',label:'Demo large 14B · Q4_K_M',installed:false,eligible:false,bytes:8.6*G,fit:{status:'insufficient-memory'},reason:'Outside model size budget'}
];
const history=[
 {id:'demo-result-1',kind:'agent',at:'2026-01-01T10:00:00Z',payload:{model:'Demo compact 3B',kind:'run',summary:{strictCorrect:25,trials:27,strictSuccessRate:25/27,correctTasksPerMinute:6.4,infrastructureFailures:0}}},
 {id:'demo-result-2',kind:'performance',at:'2026-01-01T09:30:00Z',payload:{model:'Demo Qwen-shaped 4B',kind:'run',summary:{generationTokensPerSecond:{median:62.4},ttftMs:{median:82.0}}}},
 {id:'demo-result-3',kind:'agent',at:'2026-01-01T09:00:00Z',payload:{model:'Demo Qwen-shaped 4B',kind:'run',summary:{strictCorrect:23,trials:27,strictSuccessRate:23/27,correctTasksPerMinute:5.1}}}
];
// The real matrix receives deterministic fictional evidence solely in the demo process.
const fakeHardware={platform:'linux',architecture:'x64',cpu:{model:'Demo CPU / 8 cores',logicalCores:8},memory:{totalBytes:32*G,unified:false},gpus:[{name:'Demo GPU',vendor:'nvidia',totalBytes:16*G}],runtimes:{'llama.cpp-cuda':{version:'fictional-demo'}}};
const demoAgent=(id,model,strict,tasksPerMinute)=>{
  const cats=['coding','math','french','tool-calling','file-repair','error-recovery'];
  const results=Array.from({length:27},(_,i)=>({id:'demo-case-'+i,version:'demo-fixture-v1',seed:100+i,fixtureHash:'synthetic-demo-'+i,budget:{context:4096},mode:'demo',category:cats[i%cats.length],framework:'reference',frameworkVersion:'demo',status:'completed',strictSuccess:i<strict,elapsedSeconds:60*strict/(tasksPerMinute*27)}));
  return {id,kind:'agent',at:'2026-01-01T10:00:00Z',payload:{source:'synthetic-demo',kind:'run',model,runId:id,level:'demo',framework:'reference',hardware:fakeHardware,runtimeKind:'llama.cpp-cuda',runtimeVersion:'fictional-demo',summary:{attempted:27,measured:27},results}};
};
const matrix=buildBenchmarkMatrix([
 demoAgent('demo-agent-1','Demo compact 3B',25,6.4),
 demoAgent('demo-agent-2','Demo Qwen-shaped 4B',23,5.1),
 {id:'demo-native-1',kind:'performance',at:'2026-01-01T09:00:00Z',payload:{source:'synthetic-demo',kind:'native-bench',runtimeKind:'llama-bench',runtimeVersion:'fictional-demo',model:'Demo Qwen-shaped 4B',hardware:fakeHardware,settings:{promptTokens:512,generationTokens:128,repetitions:3},tests:[{test:'pp512',rateTokensPerSecond:1300,buildCommit:'fictional-demo'},{test:'tg128',rateTokensPerSecond:62.4,buildCommit:'fictional-demo'}]}}
],{allowDemo:true});
const state={demo:true,matrix,hardware:{cpu:{model:'Demo CPU / 8 cores'},memory:{availableBytes:21.4*G,totalBytes:32*G},gpus:[{name:'Demo GPU',freeBytes:13.8*G,totalBytes:16*G}]},candidates,selectionMode:'single',selectedIds:['demo-2'],preferences,preferenceFields:automationPreferenceFields,history,
 auto:{enabled:false,due:false,nextRunAt:'not scheduled',best:{model:'Demo compact 3B',strictSuccessRate:25/27,correctTasksPerMinute:6.4}},archives:[{id:'demo-cycle-1',at:'2026-01-01T10:00:00Z',name:'Demo cycle (fictional)',recordCount:3,status:'completed'}],
 systemMessage:'Illustrative values only; no real benchmark or model downloads.'};
const controller={getState:async()=>state,setSelection(ids){state.selectedIds=ids;},discover:async()=>({status:'disabled',reason:'Fictional demo; real discovery disabled.'}),run:async()=>({status:'disabled',reason:'Fictional demo; inference disabled.'}),runAutomatic:async()=>({status:'disabled',reason:'Fictional demo; inference disabled.'}),setAutoEnabled:async()=>{throw Error('Automation disabled in fictional demo.');},updatePreference:async()=>{throw Error('Demo does not save preferences.');}};
process.exitCode=await runTerminalUI({controller,colorDepth:24});
