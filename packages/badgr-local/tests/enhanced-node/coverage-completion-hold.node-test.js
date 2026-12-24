import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stableHash} from '../../src/enhanced/store.js';
import {completionEnabled,completionKeyUnused,heldCoverageArtifact,holdOpenPayload,activateCompletionHold,validatedCompletionHold,validatedReleasedCompletion,completionReleaseReason,releaseCompletionHold,inspectCompletionOrphan,restoreClosedCompletion} from '../../src/enhanced/coverage-completion-hold.js';

const sha='a'.repeat(64),cohortId='b'.repeat(64),scope='c'.repeat(64),sourceDigest='d'.repeat(64),baselineKey='e'.repeat(64),now=1000;
const choice={artifactSha:sha,cohortId,baselineKey,manifest:{fixtureProtocol:'domain-scorecard-v1'},expires:now+100000,known:9,expected:27,quality:{quickStrict:0,quickCorrectPerMinute:0,domainObservedSuccesses:0,domainObserved:9}};
const row={id:'hold-1',kind:'plan',at:'2026-12-24T00:00:00Z',schema:1,payload:holdOpenPayload(choice,{scope,sourceDigest,now,studyPolicy:'all-completed'})};
const state=()=>({coverageReuse:{},owned:{[sha]:{}}});
const releaseFor=(reason='cohort-unmatched')=>({id:'release-1',kind:'plan',at:row.at,schema:1,payload:{kind:'coverage-completion-release-v1',schema:1,holdId:row.id,holdDigest:stableHash(row),cohortId,artifactId:'sha256:'+sha,reason,releasedAt:now,measured:false,runtimeStarted:false}});
const fake=(rows=[row])=>({get:id=>rows.find(r=>r.id===id),list:({payloadKind})=>rows.filter(r=>r.payload.kind===payloadKind)});
test('one bounded exact hold is retention protection only; zero-quality allowed once',()=>{
 const s=state(),store=fake(),args={enabled:true,scope,sourceDigest,now};
 assert(completionEnabled({domainStudy:true,domainResume:true,benchmarkMode:'agent',ssdMode:'off',retention:'delete-after-test'}));assert(!completionEnabled({domainStudy:true,domainResume:false,benchmarkMode:'agent',ssdMode:'off',retention:'delete-after-test'}));
 assert(completionKeyUnused(s,sha,scope));const h=activateCompletionHold(s,row);
 assert(heldCoverageArtifact(s,sha));assert.equal(validatedCompletionHold(s,store),h);assert(!completionKeyUnused(s,sha,scope));assert.throws(()=>activateCompletionHold(s,row));
 assert.equal(completionReleaseReason(h,s,args),null);assert.equal(completionReleaseReason(h,s,{...args,now:h.expires}),'completion-expired');
 assert.equal(completionReleaseReason(h,s,{...args,sourceDigest:'f'.repeat(64)}),'runner-source-changed');
 assert.equal(completionReleaseReason(h,s,{...args,enabled:false}),'domain-completion-disabled');
 assert.equal(completionReleaseReason(h,s,{...args,protocol:'professional-work-v1'}),'domain-policy-changed');
 s.coverageReuse[cohortId]={artifactSha:sha,pending:'job'};assert.equal(completionReleaseReason(h,s,{...args,now:h.expires+1}),null);
 s.coverageReuse[cohortId]={artifactSha:sha,status:'unknown-cleanup',terminal:true};assert.equal(completionReleaseReason(h,s,{...args,now:h.expires+1}),null);
 s.coverageReuse[cohortId]={artifactSha:sha,status:'unknown-terminal',terminal:true};assert.equal(completionReleaseReason(h,s,args),null);
 s.coverageReuse[cohortId]={artifactSha:sha,status:'unmatched',terminal:true};assert.equal(completionReleaseReason(h,s,args),'cohort-unmatched');
 const release=releaseFor();releaseCompletionHold(s,row,release);assert(validatedReleasedCompletion(s,fake([row,release]),row.payload.key));assert(!heldCoverageArtifact(s,sha));assert(!completionKeyUnused(s,sha,scope));
});
test('archive-first orphan recovered only once; invalid, duplicate or ambiguous evidence fails closed',()=>{
 const s=state();assert.equal(inspectCompletionOrphan(s,fake()).status,'recoverable');
 activateCompletionHold(s,inspectCompletionOrphan(s,fake()).row);
 assert.equal(validatedCompletionHold(s,fake()).archiveDigest,stableHash(row));
 s.coverageCompletion.active.cohortId='f'.repeat(64);assert.equal(validatedCompletionHold(s,fake()),null);assert(heldCoverageArtifact(s,sha));
 assert.equal(inspectCompletionOrphan(state(),fake([row,{...row,id:'duplicated'}])).status,'ambiguous');
 const release=releaseFor('cohort-completed');
 const clean=state(),history=inspectCompletionOrphan(clean,fake([row,release]));assert.equal(history.status,'recoverable');restoreClosedCompletion(clean,history.closed);assert(!completionKeyUnused(clean,sha,scope));assert.equal(clean.coverageCompletion.active,null);
 assert.equal(inspectCompletionOrphan(state(),fake([row,{...release,payload:{...release.payload,holdDigest:'bad'}}])).status,'ambiguous');
 assert.equal(inspectCompletionOrphan(state(),fake([row,{...release,payload:{...release.payload,reason:'invented-release'}}])).status,'ambiguous');
});

test('forged used entry cannot hide open hold or authorize released cleanup; exact release orphan recovery',()=>{
 const s=state(),store=fake();activateCompletionHold(s,row);const key=row.payload.key;
 const forged={...s.coverageCompletion.used[key],status:'released',releaseArchiveId:'fake',releaseArchiveDigest:'f'.repeat(64),reason:'cohort-completed',finishedAt:now};s.coverageCompletion={active:null,used:{[key]:forged}};
 assert.equal(inspectCompletionOrphan(s,store).status,'ambiguous');assert.equal(validatedReleasedCompletion(s,store,key),null);
 const actual=state();activateCompletionHold(actual,row);const release=releaseFor();
 const pending=inspectCompletionOrphan(actual,fake([row,release]));assert.equal(pending.status,'recoverable');assert(pending.releasePending);
 releaseCompletionHold(actual,pending.releasePending.open,pending.releasePending.release);assert(validatedReleasedCompletion(actual,fake([row,release]),key));
 actual.coverageCompletion.used[key].baselineKey='f'.repeat(64);assert.equal(validatedReleasedCompletion(actual,fake([row,release]),key),null);assert.equal(inspectCompletionOrphan(actual,fake([row,release])).status,'ambiguous');
});
