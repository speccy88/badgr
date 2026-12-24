/** Pure reporting projections, shared with the server-side test suite.
 * Preserve native measurement scope; missing or unmatched values remain null.
 */
const numeric=x=>Number.isFinite(x)?x:null;
export const isRun=r=>['performance','agent','tuning'].includes(r.kind)&&r.payload?.kind!=='trial';
export function hardwareLabel(hardware){
 if(!hardware)return 'Unrecorded hardware';
 const label=hardware.label??hardware.name;
 const gpu=(hardware.gpus??[]).map(g=>g?.name).filter(Boolean).join(' + ');
 const cpu=typeof hardware.cpu==='string'?hardware.cpu:hardware.cpu?.model;
 const platform=[hardware.platform,hardware.architecture].filter(Boolean).join(' ');
 const ram=Number.isFinite(hardware.memoryBytes)?hardware.memoryBytes:hardware.memory?.totalBytes;
 const capacity=Number.isFinite(ram)?(Math.round(ram/2**30*10)/10)+' GiB RAM':null;
 return [label,gpu||cpu,capacity,platform].filter(Boolean).join(' · ')||'Unrecorded hardware';
}
const metric=(summary,field)=>numeric(summary?.[field]?.median);
const measuredRate=(rows,prefix)=>rows.find(t=>typeof t.test==='string'&&t.test.startsWith(prefix));
const dims=p=>p?.promptTokens==null||p?.generationTokens==null?'':p.promptTokens+' prompt / '+p.generationTokens+' generated';
const formatConfig=p=>{
 const o=p??{},pairs=[['context',o.contextTokens],['GPU layers',o.gpuLayers],['threads',o.threads],['batch',o.batchSize],['microbatch',o.microbatchSize],['KV K',o.cacheTypeK],['KV V',o.cacheTypeV],['flash attention',o.flashAttention],['KV bits',o.kv_bits??o.kvBits],['max KV',o.max_kv_size??o.maxKvSize],['prefill',o.prefill_step_size??o.prefillStepSize]];
 return pairs.filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>k+' '+v).join(' · ');
};
export function inferenceView(record){
 if(record.kind!=='performance'||!isRun(record))return null;
 const p=record.payload,s=p.summary,settings=p.settings??{};
 const rows=Array.isArray(p.tests)?p.tests:[];
 const nativeLlama=p.kind==='native-bench'||p.kind==='llama-bench'||p.runtimeKind==='llama-bench'||rows.length>0;
 const nativeMlx=p.kind==='native-mlx'||p.kind==='mlx-native'||p.runtimeKind==='mlx-native'||typeof p.mlxLmVersion==='string';
 let runtime,protocol,promptRate,generationRate,ttft,config,detail;
 if(nativeLlama){
   const pp=measuredRate(rows,'pp'),tg=measuredRate(rows,'tg');
   runtime='llama.cpp · '+(settings.backend??tg?.backend??pp?.backend??'native');
   protocol='llama-bench mean · '+([pp?.test,tg?.test].filter(Boolean).join('/')||dims(settings)||'native settings unknown');
   promptRate=numeric(pp?.rateTokensPerSecond);generationRate=numeric(tg?.rateTokensPerSecond);ttft=null;config=formatConfig(settings);
   detail=[tg?.reportedGpu||pp?.reportedGpu,settings.cpuOffloadsDisabled===true?'strict CPU flags':''].filter(Boolean).join(' · ');
 }else if(nativeMlx){
   runtime='MLX-LM'+(p.mlxLmVersion?' '+p.mlxLmVersion:'');
   protocol='Native median · '+(dims(settings)||'token lengths unknown');
   const matched=s?.matchedTokenLengths;
   const valid=Number.isFinite(matched)&&matched>0;
   promptRate=valid?metric(s,'promptTokensPerSecond'):null;generationRate=valid?metric(s,'generationTokensPerSecond'):null;
   ttft=metric(s,'ttftMs');config=formatConfig(settings);
   detail=Number.isFinite(matched)?matched+'/'+(s.completed??'?')+' matched-length trials; TTFT all measured trials':'Matched-length count unknown';
 }else{
   if(!s)return null;
   runtime=p.runtimeKind??p.backendKind??p.probe?.kind??p.backend??(p.kind==='run'?'Local endpoint (runtime unrecorded)':p.kind??'Local endpoint');
   protocol=(p.benchmarkVersion??'Endpoint smoke')+' · median';
   promptRate=metric(s,'promptTokensPerSecond');generationRate=metric(s,'generationTokensPerSecond');ttft=metric(s,'ttftMs');
   config=formatConfig({...p.loadInfo?.config,...p.config,...p.settings});
   detail=[Number.isFinite(s.completed)?s.completed+' completed':null,Number.isFinite(s.infrastructureFailures)&&s.infrastructureFailures>0?s.infrastructureFailures+' infrastructure failures':null,p.loadFailure?'Load failed':null,p.cleanupFailure?'Cleanup failed':null].filter(Boolean).join(' · ');
 }
 return {artifactId:p.artifactId??null,model:p.model??'Local artifact',runtime,hardware:hardwareLabel(p.hardware),protocol,config,detail,promptRate,generationRate,ttft};
}
/** Records arrive newest-first. Prefer observed generation throughput, not
 * a newer endpoint response which measured only time to first token. */
export function latestMeasuredInference(records){
 const views=records.map(inferenceView).filter(Boolean);
 return views.find(v=>Number.isFinite(v.generationRate))??views.find(v=>Number.isFinite(v.ttft))??null;
}
export function agentView(record){
 if(record.kind!=='agent'||!isRun(record))return null;
 const p=record.payload,s=p.summary;
 if(!s||!Number.isFinite(s.correctTasksPerMinute))return null;
 return {artifactId:p.artifactId??null,model:p.model??'Local model',framework:p.framework??'Reference',suite:p.level??'Unknown suite',hardware:hardwareLabel(p.hardware),
   strictSuccesses:numeric(s.strictSuccesses),measured:numeric(s.measured),attempted:numeric(s.attempted),throughput:s.correctTasksPerMinute};
}
export function tuningView(record){
 if(record.kind!=='tuning'||!isRun(record))return null;
 const p=record.payload,r=p.recommendation;
 if(!r)return null;
 return {artifactId:p.artifactId??null,model:p.model??p.requestedModel??'Unrecorded model',runtime:p.runtimeKind??'Unrecorded runtime',hardware:hardwareLabel(p.hardware),objective:p.objective??'Unknown',config:formatConfig(r.config),score:numeric(r.score),baseline:numeric(r.baselineObjectiveScore),heldOut:numeric(r.heldOutObjectiveScore),validated:r.heldOutValidated===true,improved:r.heldOutImproved===true};
}
