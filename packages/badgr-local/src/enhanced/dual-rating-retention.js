import fs from 'node:fs';
import path from 'node:path';
import {acquireLock} from './store.js';
// SPDX-License-Identifier: Apache-2.0
// Fresh read-only retention veto. Never grants mutation/unlink authority.
import {stableHash} from './store.js';
import {inspectDualObligations} from './dual-rating-obligation.js';
import {DUAL_RESERVATION,dualArchiveEvidenceVerifiers} from './dual-rating-evidence.js';
import {DUAL_FAILURE,DUAL_EMPTY_CUTOFF} from './dual-rating-failure.js';
import {inspectCompletionOrphan,heldCoverageArtifact} from './coverage-completion-hold.js';
import {domainReacquisitionBlocks} from './domain-reacquisition.js';
import {quarantineIdleState} from './domain-quarantine-evidence.js';
import {pythonCrossWorkStatus} from './python-session-safety.js';
import {naturalPythonRetentionVeto} from './natural-python-opportunity.js';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const operations=new Set(['ordinary-retention','terminal-research-retention','cache-eviction','historical-reacquisition-transfer','historical-reacquisition-retention','owner-weight-release','failed-cohort-retirement','domain-quarantine-retirement','ordinary-acquisition']);
const deny=reason=>({veto:true,reason,mutationAuthorized:false}),clear=()=>({veto:false,reason:'no-additional-hold-veto',mutationAuthorized:false});
function bounded(store,kind){const a=store.list({kind:'plan',payloadKind:kind,limit:1001});if(!Array.isArray(a)||a.length>1000||new Set(a.map(x=>x.id)).size!==a.length)throw Error('Bounded receipt index unavailable');return a;}
/** A fresh veto at EVERY ownership mutation/transfer boundary, including
 * after the operation's own intent was written. Caller supplies the actual
 * freshly read durable state under both locks, not a cached snapshot. The
 * operation's independent existing authorization/cleanup/checksum proof
 * remains mandatory even if this returns no additional veto. */
export function freshDualMutationVeto({store,state,artifactSha,operation}={}){
 try{
  if(!obj(state)||state.schema!==1||!hex(artifactSha)||!operations.has(operation))return deny('invalid-current-state-or-operation');
  const heads=Object.hasOwn(state,'dualRatingHeads')?state.dualRatingHeads:{};const snap=inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers});if(snap.unknown)return deny('ambiguous-dual-journal');
  const starts=new Map();for(const [obligation,g] of snap.groups)for(const [lane,l] of Object.entries(g.lanes))for(const start of l.starts){if(starts.has(start.dispatchId))return deny('ambiguous-dual-dispatch');starts.set(start.dispatchId,{obligation,lane,planDigest:start.planDigest,settlement:l.settled.find(x=>x.dispatchId===start.dispatchId)??null});}
  const receipts=bounded(store,DUAL_RESERVATION),seen=new Set();
  for(const r of receipts){const p=r.payload,s=starts.get(p?.dispatchId);if(!s||seen.has(p.dispatchId)||s.planDigest!==stableHash(p.plan)||s.lane!==p.plan?.lane)return deny('orphan-or-changed-dual-reservation');seen.add(p.dispatchId);}
  if(seen.size!==starts.size)return deny('missing-dual-reservation');
  const failureSeen=new Set();for(const r of bounded(store,DUAL_FAILURE)){const id=r.payload?.dispatchId;const s=starts.get(id);if(!s||failureSeen.has(id)||s.settlement&&s.settlement.proof.id!==r.id)return deny('orphan-or-duplicate-dual-failure');if(!s.settlement)return deny('pending-dual-failure-receipt');failureSeen.add(id);}
  const cutoffSeen=new Set();for(const r of bounded(store,DUAL_EMPTY_CUTOFF)){const p=r.payload,g=snap.groups.get(p?.obligation),key=String(p?.obligation)+':'+String(p?.lane);if(!g||!g.lanes[p.lane]||cutoffSeen.has(key)||g.lanes[p.lane].closed&&g.lanes[p.lane].closed.proof.id!==r.id)return deny('orphan-or-duplicate-dual-cutoff');if(!g.lanes[p.lane].closed)return deny('pending-dual-cutoff-receipt');cutoffSeen.add(key);}
  if(snap.protectedShas.has(artifactSha))return deny('exact-active-dual-obligation');
  return clear();
 }catch{return deny('unverified-dual-retention-evidence');}
}
/** Additional exact Python replay at actual managed mutation boundaries.
 * Do not use this heavyweight fresh proof for bulk catalog filtering. The
 * ordinary automation lock checks Python before work and replays again at
 * its actual transfers/unlinks; direct operator paths use this same wrapper.
 * A clear replay is never deletion or acquisition authorization. */
export function freshManagedMutationVeto(args={}){
 const d=freshDualMutationVeto(args);if(d.veto)return d;
 const python=pythonCrossWorkStatus(args.store);
 if(python.blocked)return deny(python.reason);
 const natural=naturalPythonRetentionVeto(args);return natural?deny(natural):clear();
}
export function assertManagedMutationSafe(args={}){
 const v=freshManagedMutationVeto(args);
 if(v.veto)throw Error((v.reason.startsWith('python-session-')?'Python session cleanup veto: ':v.reason.startsWith('natural-python-')?'Natural Python opportunity retention veto: ':'Dual rating retention veto: ')+v.reason);
 return v;
}
/** Union pre-intent gate only. It deliberately does not try to exempt the
 * operation's own newly-written retirement intent from existing journal
 * safeguards. At actual unlink use freshDualMutationVeto AND the existing
 * operation-specific fresh replay, which knows its exact own intent.
 * No caller-declared existingProtected/terminalProof flags. */
export function freshUnionRetentionVeto(args={}){
 const d=freshManagedMutationVeto(args);if(d.veto)return d;
 const {store,state,artifactSha,operation}=args;
 try{
  if(!obj(state.attempts)||!obj(state.owned))return deny('invalid-existing-ownership-ledger');
  const old=inspectCompletionOrphan(state,store);
  if(!['none','active'].includes(old.status))return deny('ambiguous-existing-coverage-journal');
  if(heldCoverageArtifact(state,artifactSha))return deny('existing-exact-coverage-hold');
  if(!quarantineIdleState(state))return deny('existing-active-or-uncertain-work');
  if(state.stagedStudy&&(!obj(state.stagedStudy)||state.stagedStudy.schema!==1||!Array.isArray(state.stagedStudy.history)))return deny('ambiguous-existing-staged-state');
  if(state.stagedStudy?.active?.sha256===artifactSha)return deny('existing-staged-artifact-hold');
  const owned=state.owned[artifactSha];
  if(owned&&['intent','uncertain'].includes(owned.cacheEviction?.phase))return deny('existing-unresolved-cache-intent');
  const b=domainReacquisitionBlocks(state,store);if(b.unknown||b.retirementUnsettled||b.globalUnsettled)return deny('existing-domain-or-retirement-ambiguity');
  // Target-specific known retained quarantine is the exact purpose of the
  // current explicit domain-quarantine-retirement operation; the existing
  // operator proof must authorize it. Other mutation paths cannot bypass it.
  if(b.blocked.has(artifactSha)&&operation!=='domain-quarantine-retirement')return deny('existing-retired-or-quarantined-artifact');
  return clear();
 }catch{return deny('unverified-existing-retention-evidence');}
}

/** Explicit CLI download into this private home's canonical managed directory
 * must not bypass the automatic acquisition gate. Nonmanaged root and dry
 * preview retain existing behavior; no arbitrary user directory is locked. */
export async function withManagedDownloadVeto({home,store,destinationRoot,artifactSha,dryRun=false,run}={}){
 if(dryRun||typeof destinationRoot!=='string'||!path.isAbsolute(destinationRoot))return run(undefined);
 const root=fs.realpathSync(destinationRoot),managedPath=path.join(home,'managed-models');let managed;
 try{managed=fs.realpathSync(managedPath);}catch(e){if(e.code==='ENOENT')return run(undefined);throw e;}
 const rel=path.relative(managed,root);if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))return run(undefined);
 if(!hex(artifactSha))throw Error('Managed acquisition requires exact publisher SHA-256');
 const release=acquireLock(home);let releaseSchedule;
 try{
  releaseSchedule=acquireLock(path.join(home,'schedule'));
  const gate=()=>{
   // State may legitimately not exist before the first automation cycle;
   // orphan dual archive evidence still blocks a first managed acquisition.
   let state;const file=path.join(home,'automation-state.json');
   try{const st=fs.lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.size>64*2**20)throw Error('Invalid private automation state');state=JSON.parse(fs.readFileSync(file,'utf8'));}
   catch(e){if(e.code!=='ENOENT')throw e;state={schema:1};}
   try{assertManagedMutationSafe({store,state,artifactSha,operation:'ordinary-acquisition'});}catch(e){throw Object.assign(e,{retryable:true});}
  };
  gate();return await run(gate);
 }finally{releaseSchedule?.();release();}
}
