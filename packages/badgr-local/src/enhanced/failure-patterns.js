/** Bounded descriptive failure diagnostics. Neither a cause attribution nor a
 * replacement for deterministic quality scoring, admission or runtime guards. */
import {isDeepStrictEqual} from 'node:util';
const FINISH=['stop','length','tool_calls','content_filter','function_call','eos','cancelled'];
const count=(x)=>Number.isSafeInteger(x)&&x>=0?x:0;
function repeatedOutput(content){
 const text=String(content??'').slice(0,16384).trim();
 const chars=Array.from(text),n=chars.length;
 if(n<32)return null;
 // Exact contiguous periodic runs, including non-Latin Unicode. No language
 // assumption; common normal text cannot pass the ≥75% repeated span criterion.
 let best=0,period=0;
 for(let p=1;p<=16&&p*8<=n;p++){
  let streak=0;
  for(let i=p;i<n;i++){
   streak=chars[i]===chars[i-p]?streak+1:0;
   if(streak+p>best&&streak>=p*7){best=streak+p;period=p;}
  }
 }
 return best>=32&&best/n>=.75?{periodCodePoints:period,spanCodePoints:best,sampledCodePoints:n,fraction:Math.round(best/n*1000)/1000}:null;
}
function formatOnly(content,expected){
 if(typeof content!=='string'||content.length>16384||!expected)return null;
 const input=content.trim();
 if(expected.kind==='json'){
  const fenced=/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i.exec(input);
  if(fenced)try{if(isDeepStrictEqual(JSON.parse(fenced[1]),expected.value))return 'json-markdown-wrapper';}catch{}
 }
 if(expected.kind==='exact'&&typeof expected.value==='string'){
  const target=expected.value.trim();
  // Only an unambiguous delimiter omission: exact ordered non-empty token
  // identity, no changed case, arithmetic, content or arbitrary punctuation.
  for(const separator of ['|',',',';'])if(target.includes(separator)&&!input.includes(separator)){
   const wanted=target.split(separator).map(s=>s.trim());
   if(wanted.length>=2&&wanted.every(s=>/^\S+$/.test(s))&&wanted.join(' ')===input.split(/\s+/).join(' '))return 'missing-exact-delimiter';
  }
 }
 return null;
}
export function diagnoseFailure({mission,result}={}){
 const r=result??{},finish=FINISH.includes(r.finishReason)?r.finishReason:'unknown';
 const tags=[],observed={finishReason:finish,toolCalls:count(r.stats?.toolCalls),successfulToolCalls:count(r.stats?.successfulCalls),invalidToolArguments:count(r.stats?.invalidArguments)};
 if(r.strictSuccess===true)return {schema:1,tags,observed};
 if(['cancelled','infrastructure_failure','disabled'].includes(r.status))return {schema:1,tags:['not-scored'],observed};
 if(r.status==='model_protocol_failure')tags.push('model-protocol-failure');
 if(r.status==='timeout')tags.push('timeout');
 if(r.status==='budget_exceeded')tags.push('budget-exhausted');
 if(finish==='length')tags.push('length-finish');
 const segments=[r.content,...(Array.isArray(r.trace)?r.trace.filter(x=>x.type==='model').slice(-16).map(x=>x.content):[])];
 const repeated=segments.map(repeatedOutput).filter(Boolean).sort((a,b)=>b.fraction-a.fraction||b.spanCodePoints-a.spanCodePoints)[0];
 if(repeated){tags.push('repetitive-output');observed.repetition=repeated;}
 if(r.checks?.requiredTools===false||r.checks?.requiredAttemptTools===false){
   tags.push(observed.toolCalls===0?'required-tool-not-invoked':'required-tool-not-successful');
 }
 if(observed.invalidToolArguments>0)tags.push('invalid-tool-arguments');
 if(r.checks?.final===false&&!repeated){
   const formatting=formatOnly(r.content,mission?.expected?.final);
   tags.push(formatting?'format-only-evidence':'incorrect-final-output');
   if(formatting)observed.formatting=formatting;
 }
 if(!tags.length)tags.push('other-scored-failure');
 return {schema:1,tags:[...new Set(tags)],observed};
}
export function summarizeFailurePatterns(results){
 const counts={},finishReasons={};let diagnosed=0;
 for(const r of results??[]){
  const d=r?.failureDiagnostic;if(d?.schema!==1)continue;diagnosed++;
  for(const tag of d.tags??[])counts[tag]=(counts[tag]??0)+1;
  const f=FINISH.includes(d.observed?.finishReason)?d.observed.finishReason:'unknown';finishReasons[f]=(finishReasons[f]??0)+1;
 }
 return {schema:1,diagnosed,counts,finishReasons,limitations:'Observed patterns only; no causal attribution or adjusted benchmark scores.'};
}
/** Advice only, never new configuration admission. Caller must supply an
 * already supported/guard-admitted exact alternative and still run fresh
 * matched quality trials; no retries, installation or quality credit. */
export function diagnosticExplorationHint(summary,{admittedAlternative=false}={}){
 if(!admittedAlternative)return null;
 if((summary?.counts?.['repetitive-output']??0)>=2)return {kind:'consider-alternate-admitted-profile',reason:'repetition-observed-in-multiple-cases',cause:'unverified'};
 return null;
}
