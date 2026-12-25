// SPDX-License-Identifier: Apache-2.0
// Bounded, non-dispatching orchestration of an already code-owned writer.
// Budgets conservatively reserve request, sandbox verification/execution,
// positive removal/absence checks, final source/native proof and shutdown.
export const PYTHON_CASE_BUDGET_MS=180000,PYTHON_SEAL_RESERVE_MS=180000,PYTHON_LOAD_COLLECT_RESERVE_MS=240000;
export async function runBoundedPythonWriter({writer,remainingMs,signal,checkpoint}={}){
 if(!writer||typeof writer.runNext!=='function'||typeof writer.sealBatch!=='function'||typeof writer.remaining!=='function'||typeof remainingMs!=='function'||typeof checkpoint!=='function')throw Error('Exact bounded Python writer required');
 const left=()=>{const v=remainingMs();if(!Number.isFinite(v))throw Error('Invalid Python remaining budget');return v;};let measured=0;const initial=writer.remaining();if(!Number.isInteger(initial)||initial!==12)throw Error('Existing Python cohort history cannot silently resume in one-session workflow');
 while(measured<12&&writer.remaining()>0){signal?.throwIfAborted();if(left()<PYTHON_CASE_BUDGET_MS+PYTHON_SEAL_RESERVE_MS)break;await checkpoint();signal?.throwIfAborted();if(left()<PYTHON_CASE_BUDGET_MS+PYTHON_SEAL_RESERVE_MS)break;const attempt=await writer.runNext();if(!attempt||writer.remaining()!==initial-measured-1)throw Error('Python exact case progress unavailable');measured++;}
 if(!measured)return {sealed:null,measured:0,complete:false};signal?.throwIfAborted();if(left()<PYTHON_SEAL_RESERVE_MS)throw Error('Insufficient remaining guard budget to seal Python evidence');await checkpoint();signal?.throwIfAborted();if(left()<PYTHON_SEAL_RESERVE_MS)throw Error('Insufficient remaining guard budget to seal Python evidence');const sealed=await writer.sealBatch();signal?.throwIfAborted();return {sealed,measured,complete:measured===12};
}
