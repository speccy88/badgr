// Test-only synthetic archive rows generated from the exact bundled evaluator.
import {createHash} from 'node:crypto';
import {selectDomainCases,summarizeDomainScorecard,DOMAIN_SEED} from '../../packages/badgr-local/src/enhanced/domain-scorecard.js';
import {selectProfessionalCases,summarizeProfessionalScorecard,PROFESSIONAL_SEED} from '../../packages/badgr-local/src/enhanced/professional-work.js';
import {buildCases,DEFAULT_BUDGET} from '../../packages/badgr-local/src/enhanced/fixtures/suites.js';
import {fixture} from './fixture.mjs';
const hashFixture=x=>createHash('sha256').update(JSON.stringify(x??{})).digest('hex');
const trial=(c,b,i)=>({id:c.id,version:c.version,seed:c.seed,category:c.category,mode:c.mode,fixtureHash:hashFixture(c.fixture),...(c.priorMessages?{priorMessagesHash:hashFixture(c.priorMessages)}:{}),budget:{...DEFAULT_BUDGET,...c.budget,...b},framework:'reference',frameworkVersion:null,adapter:'fictional',...(c.mode==='agent'?{isolation:{verified:true}}:{}),status:i%2?'model_failure':'completed',strictSuccess:i%2===0,functionalSuccess:true,elapsedSeconds:10,trace:[{secret:'PRIVATE TRACE /home/private'}]});
export function domainFixture({cap=27,completed=cap,legacy=false}={}){
 const rows=fixture(),base=rows[2].payload,guard=rows[0].payload,budget={...base.profileConfig.budget,maxTokens:768};
 const cases=legacy?buildCases('quick',base.profileConfig.seed):selectDomainCases(cap),actual=legacy?cases.length:completed;
 const results=cases.slice(0,actual).map((c,i)=>trial(c,budget,i));
 const card=summarizeDomainScorecard({cases,results,budget,scope:legacy?'legacy-partial':'dedicated',...(legacy?{}:{maxCases:cap})});
 const summary={attempted:results.length,measured:results.length,infrastructureFailures:0,cancelled:0,disabled:0,strictSuccesses:results.filter(r=>r.strictSuccess).length,functionalSuccesses:results.length,elapsedSeconds:results.length*10};
 const payload={...base,level:legacy?'quick':'domain-scorecard-v1',runId:legacy?'LEGACY-AGENT':'DOMAIN-AGENT',profileConfig:{...structuredClone(base.profileConfig),budget,seed:legacy?base.profileConfig.seed:DOMAIN_SEED},requestedCases:cases.length,completedCases:results.length,caseIds:cases.map(c=>c.id),summary,domainScorecard:card};
 const wrap=(id,kind,payload)=>({schema:1,id,kind,payload});
 if(legacy){rows[2].payload=payload;rows[1].payload.profileConfig=payload.profileConfig;rows.splice(4,rows.length-4);for(const [i,t] of results.entries())rows.push(wrap('legacy-'+i,'agent',{...payload,kind:'trial',trial:t}));}
 else {guard.reportIds.push('domain-run','domain-promotion');rows.push(wrap('domain-run','agent',payload),wrap('domain-promotion','plan',{...guard,kind:'scheduled-domain-promotion',protocol:'domain-scorecard-v1',requestedCases:cap,domainPromotion:card.complete?'completed':card.rows.some(r=>r.measured>0)?'partial':'not-measured'}));for(const [i,t] of results.entries())rows.push(wrap('domain-trial-'+i,'agent',{...payload,kind:'trial',trial:t}));}
 return rows;
}

export function professionalFixture({cap=24,completed=cap}={}){
 const rows=fixture(),base=rows[2].payload,guard=rows[0].payload,budget={...base.profileConfig.budget,maxTokens:768};
 const cases=selectProfessionalCases(cap),results=cases.slice(0,completed).map((c,i)=>trial(c,budget,i)),card=summarizeProfessionalScorecard({results,budget,cap});
 const summary={attempted:results.length,measured:results.length,infrastructureFailures:0,cancelled:0,disabled:0,strictSuccesses:results.filter(r=>r.strictSuccess).length,functionalSuccesses:results.length,elapsedSeconds:results.length*10};
 const payload={...base,level:'professional-work-v1',runId:'PROFESSIONAL-AGENT',profileConfig:{...structuredClone(base.profileConfig),budget,seed:PROFESSIONAL_SEED},requestedCases:cap,completedCases:results.length,caseIds:cases.map(c=>c.id),summary,professionalScorecard:card};
 const wrap=(id,kind,payload)=>({schema:1,id,kind,payload});
 guard.reportIds.push('professional-run','professional-promotion');rows.push(wrap('professional-run','agent',payload),wrap('professional-promotion','plan',{...guard,kind:'scheduled-professional-promotion',protocol:'professional-work-v1',requestedCases:cap,domainPromotion:card.complete?'completed':card.rows.some(r=>r.measured>0)?'partial':'not-measured'}));
 for(const [i,t] of results.entries())rows.push(wrap('professional-trial-'+i,'agent',{...payload,kind:'trial',trial:t}));return rows;
}
