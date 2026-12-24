// SPDX-License-Identifier: Apache-2.0
// Metadata only; never infer measured quality from publisher reports.
import {sanitizePublicEvaluations,singlePublicBase} from './public-evaluation.js';
export function nominalQuantizationBits(label){
 const q=String(label??'').toUpperCase();
 return /^(?:TERNARY|TQ1|TQ2)/.test(q)?1.6:q==='F32'||q==='FP32'?32:/^(?:B?F16|FP16)$/.test(q)?16:/^MXFP4/.test(q)?4:Number(/(?:^|[_-])(?:I?Q)([1-8])(?:_|$)/.exec(q)?.[1]??/^Q([1-8])/.exec(q)?.[1])||null;
}
/** Only exact structured metadata breadth, not the unknown-scale values.
 * Repository reports do not establish quantized artifact performance;
 * base model reports are weaker and must match the pinned base config. */
export function publicBenchmarkBreadth(v){
 const baseModel=singlePublicBase(v?.baseModel),rows=sanitizePublicEvaluations(v?.publicEvaluationHints,{repo:v?.repo,revision:v?.revision,baseModel});
 const repo=new Set(),base=new Set(),pin=/^base-model-config@([a-f0-9]{40}|[a-f0-9]{64})$/i.exec(v?.shape?.metadataSource??'')?.[1]?.toLowerCase();
 for(const x of rows){
  if(x.source!=='hf-model-index'||x.metric==='reported-score'||x.metric==='score')continue;
  if(x.subject==='repository')repo.add(x.benchmark);
  else if(pin&&x.subject==='declared-base'&&x.revision===pin)base.add(x.benchmark);
 }
 // Small bounded exploration nudge (<=.04) regardless of the numeric values.
 // No boost from unknown-scale scores, repeated reports, or missing evidence.
 const repositoryBenchmarks=repo.size,baseBenchmarks=base.size;
 return {repositoryBenchmarks,baseBenchmarks,bonus:Math.min(.04,.01*repositoryBenchmarks+.0025*baseBenchmarks),matchedLocal:false,source:'publisher-structured-benchmark-breadth-only'};
}
