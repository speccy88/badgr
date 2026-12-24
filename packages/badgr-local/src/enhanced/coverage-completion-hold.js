// Single bounded retention-only hold for an independently verified partial
// cohort. Never grants runtime/acquisition authority or changes measured data.
import {stableHash} from './store.js';
const HEX=/^[a-f0-9]{64}$/,MAX_HOLDS=1000;
const RELEASE_REASONS=new Set(['cohort-completed','cohort-unmatched','cohort-unfinalized','cohort-expired-or-capped','domain-completion-disabled','execution-scope-changed','domain-policy-changed','runner-source-changed','completion-expired']);
export const completionEnabled=p=>p.domainStudy===true&&p.domainResume===true&&p.benchmarkMode==='agent'&&p.ssdMode==='off'&&p.retention!=='keep-all';
const keyFor=(sha,scope)=>stableHash({kind:'coverage-completion-hold-v1',sha,scope});
export const completionKeyUnused=(state,sha,scope)=>Object.keys(state.coverageCompletion?.used??{}).length<MAX_HOLDS&&!state.coverageCompletion?.used?.[keyFor(sha,scope)];
export function heldCoverageArtifact(state,sha){
 return state.coverageCompletion?.active?.artifactSha===sha||Object.values(state.coverageReuse??{}).some(r=>r.artifactSha===sha&&(r.pending||r.status==='unknown-cleanup'));
}
export function holdOpenPayload(choice,{scope,sourceDigest,now,studyPolicy}){
 if(!['domain-scorecard-v1','professional-work-v1','agentic-rating-v1'].includes(choice?.manifest?.fixtureProtocol)||!['promoted','all-completed'].includes(studyPolicy)||!HEX.test(choice?.artifactSha??'')||!HEX.test(choice?.cohortId??'')||!HEX.test(scope??'')||!HEX.test(sourceDigest??'')||!Number.isFinite(choice.expires)||choice.expires<=now||!Number.isInteger(choice.known)||!Number.isInteger(choice.expected)||choice.known<1||choice.known>=choice.expected||(choice.manifest.fixtureProtocol==='agentic-rating-v1'&&choice.expected!==54))throw Error('Invalid exact coverage completion hold');
 return {kind:'coverage-completion-hold-v1',schema:1,key:keyFor(choice.artifactSha,scope),artifactSha:choice.artifactSha,cohortId:choice.cohortId,baselineKey:choice.baselineKey,fixtureProtocol:choice.manifest.fixtureProtocol,studyPolicy,scope,sourceDigest,expires:choice.expires,openedAt:now,known:choice.known,expected:choice.expected,quality:choice.quality,measured:false,runtimeStarted:false};
}
function validOpen(row){
 const p=row?.payload;return row?.kind==='plan'&&p?.kind==='coverage-completion-hold-v1'&&p.schema===1&&['domain-scorecard-v1','professional-work-v1','agentic-rating-v1'].includes(p.fixtureProtocol)&&['promoted','all-completed'].includes(p.studyPolicy)&&HEX.test(p.artifactSha??'')&&HEX.test(p.cohortId??'')&&HEX.test(p.scope??'')&&HEX.test(p.sourceDigest??'')&&HEX.test(p.baselineKey??'')&&p.key===keyFor(p.artifactSha,p.scope)&&Number.isFinite(p.openedAt)&&Number.isFinite(p.expires)&&p.expires>p.openedAt&&(p.fixtureProtocol==='agentic-rating-v1'?p.expected===54:[24,27].includes(p.expected))&&Number.isInteger(p.known)&&p.known>0&&p.known<p.expected&&p.measured===false&&p.runtimeStarted===false;
}
function usedMatches(entry,row){
 const p=row?.payload;return validOpen(row)&&entry?.archiveId===row.id&&entry.archiveDigest===stableHash(row)&&entry.artifactSha===p.artifactSha&&entry.scope===p.scope&&entry.cohortId===p.cohortId&&entry.baselineKey===p.baselineKey;
}
function validRelease(release,open){
 const r=release?.payload,p=open?.payload;
 return validOpen(open)&&release?.kind==='plan'&&r?.kind==='coverage-completion-release-v1'&&r.schema===1&&r.holdId===open.id&&r.holdDigest===stableHash(open)&&r.cohortId===p.cohortId&&r.artifactId==='sha256:'+p.artifactSha&&RELEASE_REASONS.has(r.reason)&&Number.isFinite(r.releasedAt)&&r.releasedAt>=p.openedAt&&r.measured===false&&r.runtimeStarted===false;
}
export const coverageCompletionCleanupRisk=(state,h)=>Object.values(state.coverageReuse??{}).some(r=>(r.artifactSha===h.artifactSha||r===state.coverageReuse?.[h.cohortId])&&(r.pending||r.status==='unknown-cleanup'));
function usedOpen(row){
 const p=row.payload;return {artifactSha:p.artifactSha,scope:p.scope,cohortId:p.cohortId,baselineKey:p.baselineKey,status:'active',archiveId:row.id,archiveDigest:stableHash(row)};
}
function usedClosed(open,release){
 if(!validRelease(release,open))throw Error('Exact completion release unavailable');
 return {...usedOpen(open),status:'released',reason:release.payload.reason,releaseArchiveId:release.id,releaseArchiveDigest:stableHash(release),finishedAt:release.payload.releasedAt};
}
export function activateCompletionHold(state,row){
 const p=row?.payload;if(!validOpen(row)||state.coverageCompletion?.active||!completionKeyUnused(state,p.artifactSha,p.scope))throw Error('Completion hold unavailable');
 const q=state.coverageCompletion??={active:null,used:{}};
 q.active={...p,archiveId:row.id,archiveDigest:stableHash(row)};
 q.used[p.key]=usedOpen(row);
 return q.active;
}
export function validatedCompletionHold(state,store){
 const h=state.coverageCompletion?.active;if(!h)return null;
 try{const row=store.get(h.archiveId),{archiveId,archiveDigest,...payload}=h,used=state.coverageCompletion.used?.[h.key];
  return validOpen(row)&&stableHash(row)===archiveDigest&&stableHash(row.payload)===stableHash(payload)&&h.key===keyFor(h.artifactSha,h.scope)&&used?.status==='active'&&usedMatches(used,row)&&stableHash(used)===stableHash(usedOpen(row))?h:null;
 }catch{return null}
}
export function validatedReleasedCompletion(state,store,key){
 try{const entry=state.coverageCompletion?.used?.[key];if(entry?.status!=='released')return null;
  const open=store.get(entry.archiveId),release=store.get(entry.releaseArchiveId);
  return validOpen(open)&&open.payload.key===key&&usedMatches(entry,open)&&validRelease(release,open)&&entry.releaseArchiveDigest===stableHash(release)&&stableHash(entry)===stableHash(usedClosed(open,release))?entry:null;
 }catch{return null}
}
export function completionReleaseReason(h,state,{enabled,scope,sourceDigest,now,protocol,studyPolicy}){
 if(!h||coverageCompletionCleanupRisk(state,h))return null;
 const ledger=state.coverageReuse?.[h.cohortId];
 if(ledger?.terminal)return RELEASE_REASONS.has('cohort-'+ledger.status)?'cohort-'+ledger.status:null;
 if(!enabled)return 'domain-completion-disabled';
 if(scope!==h.scope)return 'execution-scope-changed';
 if(protocol&&protocol!==h.fixtureProtocol||studyPolicy&&studyPolicy!==h.studyPolicy)return 'domain-policy-changed';
 if(sourceDigest&&sourceDigest!==h.sourceDigest)return 'runner-source-changed';
 if(now>=h.expires)return 'completion-expired';
 return null;
}
export function releaseCompletionHold(state,open,release){
 const q=state.coverageCompletion,h=q?.active;if(!h||coverageCompletionCleanupRisk(state,h)||!validOpen(open)||h.archiveId!==open.id||h.archiveDigest!==stableHash(open)||h.key!==open.payload.key||!usedMatches(q.used[h.key],open)||stableHash(q.used[h.key])!==stableHash(usedOpen(open))||!validRelease(release,open))throw Error('Exact completion release unavailable');
 const {archiveId,archiveDigest,...payload}=h;if(stableHash(payload)!==stableHash(open.payload))throw Error('Exact completion release unavailable');
 q.used[h.key]=usedClosed(open,release);q.active=null;
}

/** Inspect archive-first receipts regardless of current opt-in. A forged used
 * pointer cannot hide an open receipt or manufacture cleanup authority.
 * Any ambiguity blocks retention only, never admits a runtime. */
export function inspectCompletionOrphan(state,store){
 try{
  const rows=store.list({kind:'plan',payloadKind:'coverage-completion-hold-v1',limit:MAX_HOLDS+1}),releases=store.list({kind:'plan',payloadKind:'coverage-completion-release-v1',limit:MAX_HOLDS+1});
  const used=state.coverageCompletion?.used??{},active=state.coverageCompletion?.active;
  if(rows.length>MAX_HOLDS||releases.length>MAX_HOLDS||Object.keys(used).length>MAX_HOLDS||rows.some(r=>!validOpen(r))||new Set(rows.map(r=>r.payload.key)).size!==rows.length)return {status:'ambiguous'};
  const byKey=new Map(rows.map(r=>[r.payload.key,r])),byId=new Map(rows.map(r=>[r.id,r])),releaseById=new Map();
  for(const release of releases){const open=byId.get(release.payload?.holdId);if(!validRelease(release,open)||releaseById.has(open.id))return {status:'ambiguous'};releaseById.set(open.id,release);}
  if(active&&!validatedCompletionHold(state,store))return {status:'ambiguous'};
  let releasePending=null;
  for(const [key,entry] of Object.entries(used)){
   const open=byKey.get(key);if(!usedMatches(entry,open))return {status:'ambiguous'};
   if(entry.status==='released'){
    if(!validatedReleasedCompletion(state,store,key)||active?.key===key)return {status:'ambiguous'};
   }else if(entry.status==='active'){
    if(active?.key!==key)return {status:'ambiguous'};
    const release=releaseById.get(open.id);
    if(release){if(coverageCompletionCleanupRisk(state,active))return {status:'ambiguous'};releasePending={open,release};}
   }else return {status:'ambiguous'};
  }
  const closed=[],open=[];
  for(const row of rows){if(used[row.payload.key])continue;const release=releaseById.get(row.id);if(release)closed.push({row,release});else open.push(row);}
  if(open.length>1||open.length&&active)return {status:'ambiguous'};
  if(releasePending||closed.length||open.length)return {status:'recoverable',row:open[0]??null,closed,releasePending};
  return {status:active?'active':'none'};
 }catch{return {status:'ambiguous'}}
}
export function restoreClosedCompletion(state,closed){
 const q=state.coverageCompletion??={active:null,used:{}};
 for(const {row,release} of closed){const p=row.payload;if(!completionKeyUnused(state,p.artifactSha,p.scope))throw Error('Closed completion history unavailable');q.used[p.key]=usedClosed(row,release);}
}
