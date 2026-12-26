// Fictional, deterministic demonstration only. No actual hardware or model measurements.
// This script never uses the default result store; it owns a fresh disposable directory.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {missionSummary} from '../../src/enhanced/statistics.js';
import {createDashboard} from '../../src/enhanced/dashboard.js';

const gib=2**30;
export function demoRecords(){
 const hardware={source:'synthetic-demo',label:'Fictional workstation',platform:'linux',architecture:'x64',cpu:{model:'Example 12-core CPU'},memory:{totalBytes:32*gib,availableBytes:26*gib,unified:false},gpus:[{name:'Example 16 GiB GPU',vendor:'nvidia',totalBytes:16*gib,freeBytes:14*gib}],runtimes:{'llama.cpp-cuda':{available:true},'llama.cpp-cpu':{available:true}}};
 const rows=[];const add=(kind,payload)=>rows.push(envelope(kind,{...payload,source:'synthetic-demo'},{id:'demo-'+(rows.length+1),at:new Date(Date.UTC(2026,0,1,12,rows.length)).toISOString()}));
 add('hardware',hardware);
 const models=[['Example Small 3B',3.0,24,2048,8],['Example Balanced 8B',8.0,32,4096,8],['Example Large 14B',14.0,40,5120,8]];
 const variants=models.flatMap(([name,size,layers,hiddenSize,kvHeads])=>['Q4_K_M','Q8_0'].map((quantization,i)=>({id:name+' / '+quantization,repo:'fictional/'+name.replaceAll(' ','-'),format:'gguf',complete:true,quantization,weightBytes:Math.round(size*(i?1.05:0.62)*gib),shape:{architecture:'llama',layers,hiddenSize,attentionHeads:hiddenSize/128,kvHeads,keyHeadDim:128,valueHeadDim:128,contextLength:32768},source:'synthetic-demo'})));
 add('catalog',{variants});
 for(const [i,[model]] of models.entries()){
  const trials=Array.from({length:8},(_,j)=>({id:'demo-case-'+j,version:'demo-v1',seed:0,fixtureHash:'fictional-fixture-'+j,budget:{context:4096},mode:'agent',category:'python_programming',framework:'reference',status:'completed',strictSuccess:j<[5,7,8][i],elapsedSeconds:[6,10,18][i]+j/4}));
  const ss=missionSummary(trials),runId='fictional-run-'+i;
  add('agent',{kind:'run',runId,model,hardware,framework:'reference',level:'Synthetic demo · 8 examples',summary:{...ss,measured:ss.trials,attempted:trials.length}});
  for(const trial of trials)add('agent',{kind:'trial',runId,model,hardware,trial});
  add('performance',{kind:'native-bench',model,hardware,settings:{backend:'cuda',promptTokens:512,generationTokens:128,gpuLayers:99},tests:[{test:'pp512',rateTokensPerSecond:[850,540,290][i]},{test:'tg128',rateTokensPerSecond:[92,52,25][i]}]});
 }
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=mkdtempSync(join(tmpdir(),'badgr-fictional-demo-'));
 let dashboard;
 try{
  const store=await openStore(dir);
  try{store.ingest(demoRecords());}finally{store.close();}
  dashboard=await createDashboard({dir,port:Number(process.argv[2]??8766),demo:true});
  console.log('SYNTHETIC DEMONSTRATION ONLY: '+dashboard.url);
  await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});
 }finally{await dashboard?.close();rmSync(dir,{recursive:true,force:true});}
}
