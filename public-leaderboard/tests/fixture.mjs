// Synthetic data for tests exclusively. No benchmark measurements.
export const GIB=2**30,ARTIFACT='a'.repeat(64),REVISION='b'.repeat(40),COMMIT='c'.repeat(40);
export const args={runId:'guard-plan-private-uuid',modelRepo:'example-org/FICTIONAL-model',revision:REVISION,quantization:'Q4_K_M',badgrCommit:COMMIT};
const hardware={platform:'linux',architecture:'x64',cpu:{model:'Intel(R) Core(TM) i7-3770 CPU @ 3.40GHz'},memory:{totalBytes:8*GIB},gpus:[{vendor:'nvidia',name:'NVIDIA GeForce RTX 2060 SUPER',totalBytes:8*GIB,unified:false}],runtimes:{'llama.cpp-cuda':{version:'1234 (abcdef01234) /home/private/build'}},hostname:'private-host.example.local'};
const profileConfig={runtimeKind:'llama.cpp-cuda',launchConfig:{contextTokens:4096,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16',flashAttention:'off',batchSize:512,microbatchSize:128,threads:4},budget:{context:4096,maxTokens:256,timeoutMs:60000,requestTimeoutMs:30000},seed:42};
const payload={scheduled:true,artifactId:'sha256:'+ARTIFACT,scheduleRunId:'PRIVATE-SCHEDULE-ID',hardware,model:'/Users/PRIVATE/model.gguf',profileConfig};
const wrap=(id,kind,p)=>({schema:1,id,kind,at:'2026-01-01T12:00:00Z',payload:p});
export function fixture(){
 const trials=['case-one','case-two'].map((id,i)=>({id,version:'fiction-v1',seed:i,fixtureHash:'d'.repeat(64),strictSuccess:i===0,functionalSuccess:true,elapsedSeconds:10,status:i===0?'completed':'model_failure',trace:[{private:'/Users/PRIVATE/secret',apiKey:'sk-PRIVATE_SECRET'}],content:'PRIVATE PROMPT'}));
 const perf={...payload,kind:'run',benchmarkVersion:'automation-inference-v1',comparable:true,matchedGenerationLength:128,settings:{temperature:.2,top_p:.95,top_k:20,thinking:false,maxTokens:128,timeoutMs:30000,repetitions:1,warmups:1,seed:42},
 trials:[0,1,2].map((n)=>({caseId:'synthetic-'+n,repetition:0,seed:n,status:'ok',usage:{outputTokens:128}})),
 summary:{trials:3,completed:3,infrastructureFailures:0,generationTokensPerSecond:{median:42},promptTokensPerSecond:{median:400},ttftMs:{median:600},endToEndOutputTokensPerSecond:{median:35}}};
 const agent={...payload,kind:'run',runId:'PRIVATE-AGENT-ID',framework:'reference',frameworkVersion:null,level:'quick',requestedCases:2,completedCases:2,caseIds:trials.map(t=>t.id),summary:{attempted:2,measured:2,infrastructureFailures:0,disabled:0,cancelled:0,strictSuccesses:1,functionalSuccesses:2,elapsedSeconds:20}};
 const safety={kind:'llama.cpp-cuda',breach:null,cleanup:{confirmed:true},killRequested:false,swapoutDelta:0,processSamples:10,residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'},devicePeakBytes:3*GIB,peakGpuProcessBytes:3*GIB,ceilingBytes:8*GIB,hostReserveBytes:GIB,gpuReserveBytes:256*2**20,minHostAvailableBytes:3*GIB,minGpuFreeBytes:4*GIB,sampleIntervalMs:200};
 const guard={...payload,kind:'scheduled-result',completed:true,failure:null,memorySafety:safety,reportIds:['perf-run','agent-run','promotion'],rawLog:'PRIVATE LOG'};
 return [wrap(args.runId,'plan',guard),wrap('perf-run','performance',perf),wrap('agent-run','agent',agent),wrap('promotion','plan',{...payload,kind:'scheduled-promotion'}),...trials.map((trial,i)=>wrap('trial-'+i,'agent',{...payload,kind:'trial',runId:agent.runId,trial}))];
}
