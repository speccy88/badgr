// SPDX-License-Identifier: Apache-2.0
import {buildCases,DEFAULT_BUDGET} from './fixtures/suites.js';
import {PRACTICAL_PROTOCOL,PRACTICAL_DOMAINS,practicalCaseHash} from './fixtures/practical-holdout.js';
const measured=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
export function practicalPlan(cap=12){
 if(![6,12].includes(cap))throw Error('Practical holdout cap must be 6 or 12');
 return buildCases(PRACTICAL_PROTOCOL).slice(0,cap);
}
export function summarizePractical({results=[],cap=12,budget={}}={}){
 const cases=practicalPlan(cap);
 const rows=cases.map(c=>{
   const all=results.filter(r=>r.id===c.id),r=all[0];
   const ok=all.length===1&&r.caseHash===practicalCaseHash(c)&&r.version===c.version&&r.category===c.category&&r.seed===c.seed&&r.mode===c.mode&&practicalCaseHash(sorted(r.budget))===practicalCaseHash(sorted({...DEFAULT_BUDGET,...c.budget,...budget}))&&measured.has(r.status)&&typeof r.strictSuccess==='boolean'&&(r.status==='completed')===r.strictSuccess&&Number.isFinite(r.elapsedSeconds)&&r.elapsedSeconds>0&&(c.mode!=='agent'||r.isolation?.verified===true);
   return {caseId:c.id,domain:c.category,attempted:all.length>0,measured:ok,strictSuccess:ok?r.strictSuccess:null,elapsedSeconds:ok?r.elapsedSeconds:null,environment:ok?{adapter:r.adapter??null,framework:r.framework??null,frameworkVersion:r.frameworkVersion??null,isolation:r.isolation??null}:null};
 });
 const observed=rows.filter(r=>r.measured),success=observed.filter(r=>r.strictSuccess).length,complete=observed.length===cases.length&&results.length===cases.length;
 const summary=rows=>{const n=rows.filter(r=>r.measured).length,s=rows.filter(r=>r.strictSuccess===true).length,t=rows.reduce((sum,r)=>sum+(r.elapsedSeconds??0),0);return{requested:rows.length,measured:n,strictSuccesses:n?s:null,strictSuccessRate:n?s/n:null,elapsedSeconds:n?t:null,correctTasksPerMinute:t?60*s/t:null}};
 return {protocol:PRACTICAL_PROTOCOL,expected:12,...summary(rows),attempted:rows.filter(r=>r.attempted).length,complete,scope:cap===6?'screen':'full',qualityEvidence:complete&&success===observed.length?'all-requested-tasks-passed':complete?'measured-with-failures':'incomplete',fingerprint:complete?practicalCaseHash(sorted({protocol:PRACTICAL_PROTOCOL,cases,budget,environment:rows.map(r=>r.environment)})):null,domains:PRACTICAL_DOMAINS.map(domain=>({domain,expected:2,...summary(rows.filter(r=>r.domain===domain))})),cases:rows.map(({environment,...r})=>r)};
}
