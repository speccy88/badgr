/** Explicit denominators, null for missing observations; no fabricated metrics. */
export function distribution(values) {
  const xs=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!xs.length) return {n:0,mean:null,median:null,sd:null,p90:null,p95:null};
  const mean=xs.reduce((a,b)=>a+b,0)/xs.length;
  const q=p=>{const x=(xs.length-1)*p,i=Math.floor(x);return xs[i]+(xs[Math.min(i+1,xs.length-1)]-xs[i])*(x-i)};
  return {n:xs.length,mean,median:q(.5),sd:xs.length>1?Math.sqrt(xs.reduce((a,b)=>a+(b-mean)**2,0)/(xs.length-1)):null,p90:q(.9),p95:q(.95)};
}
export function wilson(success,total,z=1.959963984540054){
  if(!Number.isInteger(success)||!Number.isInteger(total)||success<0||success>total||total<1||!Number.isFinite(z)||z<0) return null;
  const p=success/total,den=1+z*z/total,center=(p+z*z/(2*total))/den,r=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/den;
  return [Math.max(0,center-r),Math.min(1,center+r)];
}
export function exactMcNemar(a,b) {
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)throw new Error('Discordances must be nonnegative integers');
  const n=a+b;
  if(n===0)return 1;
  // Log-space binomial recurrence avoids underflow for large counts.
  let term=-n*Math.log(2), max=-Infinity, sum=0;
  for(let k=0;k<=Math.min(a,b);k++){
    if(term>max){sum=sum*Math.exp(max-term)+1;max=term;}else sum+=Math.exp(term-max);
    term+=Math.log(n-k)-Math.log(k+1);
  }
  return Math.min(1,2*Math.exp(max)*sum);
}
export function holm(pValues) {
  const out=Array(pValues.length).fill(null);
  const valid=pValues.map((p,i)=>({p,i})).filter(x=>Number.isFinite(x.p)&&x.p>=0&&x.p<=1).sort((a,b)=>a.p-b.p);
  let prev=0;
  valid.forEach(({p,i},j)=>{prev=Math.max(prev,Math.min(1,p*(valid.length-j)));out[i]=prev;});
  return out;
}
export function missionSummary(rows) {
  // A row needs an explicit outcome. Infrastructure failures are counted separately.
  const infra=rows.filter(r=>['infrastructure_error','infrastructure_failure','unsupported','disabled','cancelled'].includes(r.status));
  const usable=rows.filter(r=>!infra.includes(r)&&typeof r.strictSuccess==='boolean'&&Number.isFinite(r.elapsedSeconds)&&r.elapsedSeconds>=0);
  const successes=usable.filter(r=>r.strictSuccess).length;
  const seconds=usable.reduce((sum,r)=>sum+r.elapsedSeconds,0);
  return {observations:rows.length,infrastructureFailures:infra.length,invalidRecords:rows.length-infra.length-usable.length,
    trials:usable.length,strictSuccesses:successes,strictRate:usable.length?successes/usable.length:null,
    strictWilson95:wilson(successes,usable.length),correctTasksPerMinute:seconds>0?60*successes/seconds:null,
    elapsedSeconds:seconds,latencySeconds:distribution(usable.map(r=>r.elapsedSeconds))};
}
export function pairedComparison(left,right) {
  const key=r=>JSON.stringify([r.caseId??r.id,r.seed,r.repetition??0]);
  const matchable=r=>typeof (r.caseId??r.id)==='string'&&Number.isInteger(r.seed)&&typeof r.strictSuccess==='boolean'&&!['infrastructure_error','infrastructure_failure','unsupported','disabled','cancelled'].includes(r.status);
  const index=rs=>{const m=new Map();for(const r of rs.filter(matchable)){const k=key(r);if(m.has(k))throw new Error('Duplicate paired trial');m.set(k,r.strictSuccess);}return m;};
  const A=index(left),B=index(right);let both=0,neither=0,a=0,b=0,matched=0;
  for(const [k,x] of A){if(!B.has(k))continue;const y=B.get(k);matched++;if(x&&y)both++;else if(x)a++;else if(y)b++;else neither++;}
  return {matched,both,neither,leftOnly:a,rightOnly:b,unmatchedLeft:A.size-matched,unmatchedRight:B.size-matched,pValue:matched?exactMcNemar(a,b):null};
}
export function pareto(rows, objectives) {
  const complete=rows.filter(r=>objectives.every(({field})=>Number.isFinite(r[field])));
  return complete.filter(x=>!complete.some(y=>y!==x&&objectives.every(({field,direction})=>direction==='min'?y[field]<=x[field]:y[field]>=x[field])&&objectives.some(({field,direction})=>direction==='min'?y[field]<x[field]:y[field]>x[field])));
}
