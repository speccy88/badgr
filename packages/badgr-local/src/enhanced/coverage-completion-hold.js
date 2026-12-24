// Single bounded retention-only hold for an independently verified partial
// cohort. Never grants runtime/acquisition authority or changes measured data.
import {stableHash} from './store.js';
const HEX=/^[a-f0-9]{64}$/,MAX_HOLDS=1000;
export const completionEnabled=p=>p.domainStudy===true&&p.domainResume===true&&p.benchmarkMode==='agent'&&p.ssdMode==='off'&&p.retention!=='keep-all';
const keyFor=(sha,scope)=>stableHash({kind:'coverage-completion-hold-v1',sha,scope});
export const completionKeyUnused=(state,sha,scope)=>Object.keys(state.coverageCompletion?.used??{}).length<MAX_HOLDS&&!state.coverageCompletion?.used?.[keyFor(sha,scope)];
export function heldCoverageArtifact(state,sha){
 return state.coverageCompletion?.active?.artifactSha===sha||Object.values(state.coverageReuse??{}).some(r=>r.artifactSha===sha&&(r.pending||r.status==='unknown-cleanup'));
}
export function holdOpenPayload(choice,{scope,sourceDigest,now,studyPolicy}){
 if(!['domain-scorecard-v1','professional-work-v1'].includes(choice?.manifest?.fixtureProtocol)||!['promoted','all-completed'].includes(studyPolicy)||!HEX.test(choice?.artifactSha??'')||!HEX.test(choice?.cohortId??'')||!HEX.test(scope??'')||!HEX.test(sourceDigest??'')||!Number.isFinite(choice.expires)||choice.expires<=now||!Number.isInteger(choice.known)||!Number.isInteger(choice.expected)||choice.known<1||choice.known>=choice.expected)throw Error('Invalid exact coverage completion hold');
 return {kind:'coverage-completion-hold-v1',schema:1,key:keyFor(choice.artifactSha,scope),artifactSha:choice.artifactSha,cohortId:choice.cohortId,baselineKey:choice.baselineKey,fixtureProtocol:choice.manifest.fixtureProtocol,studyPolicy,scope,sourceDigest,expires:choice.expires,openedAt:now,known:choice.known,expected:choice.expected,quality:choice.quality,measured:false,runtimeStarted:false};
}
function validOpen(row){
 const p=row?.payload;return row?.kind==='plan'&&p?.kind==='coverage-completion-hold-v1'&&p.schema===1&&['domain-scorecard-v1','professional-work-v1'].includes(p.fixtureProtocol)&&['promoted','all-completed'].includes(p.studyPolicy)&&HEX.test(p.artifactSha??'')&&HEX.test(p.cohortId??'')&&HEX.test(p.scope??'')&&HEX.test(p.sourceDigest??'')&&HEX.test(p.baselineKey??'')&&p.key===keyFor(p.artifactSha,p.scope)&&Number.isFinite(p.openedAt)&&Number.isFinite(p.expires)&&p.expires>p.openedAt&&[24,27].includes(p.expected)&&Number.isInteger(p.known)&&p.known>0&&p.known<p.expected&&p.measured===false&&p.runtimeStarted===false;
}
export function activateCompletionHold(state,row){
 const p=row?.payload;if(!validOpen(row)||state.coverageCompletion?.active||!completionKeyUnused(state,p.artifactSha,p.scope))throw Error('Completion hold unavailable');
 const q=state.coverageCompletion??={active:null,used:{}};
 q.active={...p,archiveId:row.id,archiveDigest:stableHash(row)};
 q.used[p.key]={artifactSha:p.artifactSha,scope:p.scope,cohortId:p.cohortId,baselineKey:p.baselineKey,status:'active',archiveId:row.id};
 return q.active;
}
export function validatedCompletionHold(state,store){
 const h=state.coverageCompletion?.active;if(!h)return null;
 try{const row=store.get(h.archiveId),{archiveId,archiveDigest,...payload}=h;return validOpen(row)&&stableHash(row)===archiveDigest&&stableHash(row.payload)===stableHash(payload)&&h.key===keyFor(h.artifactSha,h.scope)&&state.coverageCompletion.used?.[h.key]?.archiveId===archiveId?h:null}catch{return null}
}
export function completionReleaseReason(h,state,{enabled,scope,sourceDigest,now,protocol,studyPolicy}){
 if(!h)return null;
 const ledger=state.coverageReuse?.[h.cohortId];
 if(ledger?.pending||ledger?.status==='unknown-cleanup')return null; // protection survives uncertain cleanup
 if(ledger?.terminal)return 'cohort-'+ledger.status;
 if(!enabled)return 'domain-completion-disabled';
 if(scope!==h.scope)return 'execution-scope-changed';
 if(protocol&&protocol!==h.fixtureProtocol||studyPolicy&&studyPolicy!==h.studyPolicy)return 'domain-policy-changed';
 if(sourceDigest&&sourceDigest!==h.sourceDigest)return 'runner-source-changed';
 if(now>=h.expires)return 'completion-expired';
 return null;
}
export function releaseCompletionHold(state,reason,archiveId,now){
 const q=state.coverageCompletion,h=q?.active;if(!h)return;
 q.used[h.key]={...q.used[h.key],status:'released',reason,releaseArchiveId:archiveId,finishedAt:now};q.active=null;
}

/** Archive-first orphan recovery grants protection only. Actual selection
 * still checks the exact current cohort and all ordinary runtime guards. */
export function inspectCompletionOrphan(state,store){
 if(state.coverageCompletion?.active)return {status:'active'};
 try{
  const rows=store.list({kind:'plan',payloadKind:'coverage-completion-hold-v1',limit:MAX_HOLDS+1});
  if(rows.length>MAX_HOLDS||rows.some(r=>!validOpen(r))||new Set(rows.map(r=>r.payload.key)).size!==rows.length)return {status:'ambiguous'};
  const unknown=rows.filter(r=>!state.coverageCompletion?.used?.[r.payload.key]);
  if(!unknown.length)return {status:'none'};
  const releases=store.list({kind:'plan',payloadKind:'coverage-completion-release-v1',limit:MAX_HOLDS+1});
  if(releases.length>MAX_HOLDS)return {status:'ambiguous'};
  const closed=[],open=[];
  for(const row of unknown){
   const matches=releases.filter(r=>r.payload.holdId===row.id);
   if(matches.length>1||matches.length===1&&(matches[0].payload.holdDigest!==stableHash(row)||matches[0].payload.cohortId!==row.payload.cohortId||matches[0].payload.artifactId!=='sha256:'+row.payload.artifactSha||matches[0].payload.measured!==false))return {status:'ambiguous'};
   if(matches.length)closed.push({row,release:matches[0]});else open.push(row);
  }
  if(open.length>1)return {status:'ambiguous'};
  return {status:open.length?'recoverable':'closed',row:open[0]??null,closed};
 }catch{return {status:'ambiguous'}}
}
export function restoreClosedCompletion(state,closed){
 const q=state.coverageCompletion??={active:null,used:{}};
 for(const {row,release} of closed){const p=row.payload;if(!completionKeyUnused(state,p.artifactSha,p.scope))throw Error('Closed completion history unavailable');q.used[p.key]={artifactSha:p.artifactSha,scope:p.scope,cohortId:p.cohortId,baselineKey:p.baselineKey,status:'released',archiveId:row.id,reason:release.payload.reason,releaseArchiveId:release.id,finishedAt:Date.parse(release.at)};}
}
