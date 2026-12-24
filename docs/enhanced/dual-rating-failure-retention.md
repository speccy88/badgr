# Dual rating failure closure and fresh retention veto (source-only)

This adds independent proof adapters, not an execution or deletion path. The
existing archive and ordinary retention rules remain untouched. All examples
in the tests are synthetic scheduler receipts/archived case evidence, not
hardware observations or scores.

## Exact failure settlement

Future scheduler-owned code must create one `createDualFailureWitness` for the
exact immutable reservation, current source proof, detected hardware row and
actual normalized schedule profile (id `dual-${dispatchId}`)
while the appropriate locks are held. Call its methods **only at the actual
control-flow boundaries**, never from a CLI, model, arbitrary config, or
caller-declared flag. There are three supported paths:

* Guard entered and categorically refused before executor, or actual aborted
  signal before executor; actual exclusive scheduler return has zero executed
  jobs, zero result rows and no linked lifecycle/measurement. Absence of a
  lifecycle is necessary but not sufficient: the explicit witness path and
  actual scheduler return must agree. The sole decision must match the exact
  catalog variant and key derived from the captured full scheduler profile;
  any executed result must also match its id, key and profile id.
* Executor entered, known typed artifact/post-checksum/stabilization/prelaunch
  refusal before any native launch. Actual exclusive terminal scheduled-result
  has the exact automation identity, artifact, hardware, allowed stage, zero
  reports, no engine/child sample or cleanup attempt, and the scheduler result
  links exactly to that lifecycle.
* Owned backend launch, actual child spawn captured from the owned backend
  object, typed native memory/residency/resource/telemetry guard breach and
  actual child exit (exit code or signal) with the owned backend cleared.
  Existing native lifecycle cleanup attempted and confirmed, exact cap <=8GiB,
  actual scheduler failure and **no raw observation** required. No generic
  failure string, inferred absence or timeout alone can settle. The actual
  future hook must record guard codes from the existing code branch and
  actual child object/cleanup, not parse prose.

`finish({schedulerResult,lifecycle})` returns the private categorical failure
receipt. Append once; the journal settle references this row (not an invented
native finalized cohort or absent lifecycle). The independent
`resolveDualFailureCleanup` revalidates the exact reservation, source, runtime
hardware, unique lifecycle, scheduler return, and bounded raw report index.
Any duplicate/change/missing cleanup or raw observation makes it fail closed.
An unfinalized actual General answer, Agentic raw trial or report is never
re-executed or counted as a zero-measurement failure. A future *separate* recovery
operation must validate and finalize only the exact already archived attempts
with independently confirmed cleanup, protocol and source; never regenerate a
response, erase a trial, guess a rating, or weaken source/guard verification.
Guard failures after raw observations stay held pending that independent
reconciliation. This is deliberate, not an automatic failure retirement rule.

A settled scoreless failure may be a cutoff-incomplete proof only after the
journal's exact authorized expiry and no pending child. Immediate quarantine
requires a typed actual guard-failed, confirmed-cleaned child in the settled
lane, not just an ordinary no-child denial. Prior successful lifecycles still
have their own validated cohort and exact case universe; independent full
closure remains possible after a separately settled scoreless failure (the
failure contributes no accepted cases, never a rating). If no accepted batch
exists, measuredCases is 0 and cohortId null, not a zero score. No cross-lane
pooling. A first no-child premeasurement failure may be retried **once**
with ordinal 2 and no native cohort, only using
`retryContext:{heads,obligation,now}` against the fresh exact journal. Its
immutable plan records the opening, settlement, prior head, failure proof
and actual pre-cutoff time; post-load independently revalidates the archive
and exact same unmeasured roster. No retry after a spawned child or third
null-cohort dispatch; normal measured-cohort resume remains unchanged.

An entirely untouched lane at actual cutoff has a separate code-owned
`createDualEmptyCutoffPayload` from fresh actual journal heads (no verifier
override), exact opening and prior head, no pending child, and no lane
reservation. The close event and source selection are independently replayed;
a stale/duplicate receipt, missing archive/head, or orphan reservation blocks.
This is a cutoff-incomplete disposition with zero accepted cases and no cohort,
not a measured zero rating or an unsupported-model claim. Unsupported platform
or specialist role should not open the dual obligation at all.

## Fresh mutation veto inventory

Use `freshUnionRetentionVeto({store,state,artifactSha,operation})` **before** any
new intent/transfer/retention decision, with current persisted state and archive
under both existing automation + schedule locks. It independently checks dual
journal heads (`state.dualRatingHeads`), all reservation/failure/cutoff records
and orphan/duplicate evidence (any pending failure or cutoff receipt vetoes
all mutations until correctly journaled), exact held artifact, current legacy coverage
journal/hold, pending/unknown runtime work, staged hold, cache intent and
domain/failed-cohort/owner-release retirement evidence. It never grants mutation
authority: `mutationAuthorized:false` even when there is no extra veto. Existing
terminal/ownership/checkout/identity proof remains independently mandatory.

Call `freshDualMutationVeto` at the **actual mutation boundary** again, under the
same locks, alongside each operation's own existing fresh proof. Do not carry
a preflight snapshot across an await. The own operation's newly recorded
retirement intent is not generically exempted from existing rules; its existing
operation-specific exact intent replay remains authoritative. The pre-intent
union is deliberately not called after its own intent write (would conflate
that expected intent with an unresolved unrelated one). For explicit domain
quarantine retirement the existing exact target-specific quarantine proof is
still required; a clearing dual veto is not permission to unlink.

Managed mutation integration audit (source-only; existing legacy proofs
remain independently required):

* `automation.js`: ordinary delete-after-test/keep-best immediate loop
  (~1173) and terminal-research retention (~779–785), before decision/intent
  and again immediately inside the actual `deleteOwned` final path (~436–445).
  The immediate ordinary loop now acquires the schedule lock under the existing
  automation lock; a busy scheduler retains the owned artifact.
* `automation.js`: cache pressure victim selection is informational; actual
  cache eviction intent + final strict unlink (~929–936) requires fresh union
  before intent and fresh dual veto plus existing proof after it. A protected
  acquisition target cannot justify evicting unrelated cache victims.
* `automation.js`: historical domain reacquisition before actual transfer
  (~700–715) and historical domain-only retention intent/strict unlink
  (~1227–1230), preserve current transfer/space/identity/ownership proofs.
  Ordinary acquisition takes both locks and checks the exact target before
  intent, before transfer, inside the downloader before network and final
  immutable publication, and before ownership commit. Direct `download-model`
  into the canonical managed root or a child uses the same fresh gate and
  both locks (including absent legacy state, with orphan archive denial);
  outside roots and dry previews are unchanged. The exact obligated runtime
  may reuse only its existing verified local bytes, never download.
* `owner-weight-release.js` (~70–90): pre-intent and immediately before anchored
  native unlink; preserve original explicit digest authorization, source,
  inode/fuser, actual disk recovery proof and both locks.
* `failed-cohort-retirement.js` (~90–107): pre-intent and final exact unlink,
  preserve prior failure/scope/cleanup/metadata/native settings proof.
* `domain-retire-quarantine.js` (~217–242): pre-intent and final unlink,
  preserve authorized target-specific quarantine/retirement proof.
* `hf-download.js` unlinks *its own temporary staging/prefix/lock files* on
  transfer cleanup; not published complete owned model deletion. Do not prevent
  cleanup of independently abandoned private temp files; enforce the actual
  acquisition gate before starting transfer instead.
* Standalone scheduled/CLI/automation entry points must not bypass an active
  dual obligation or existing schedule lock. Reserve archive and head under
  both locks, release only schedule lock as needed for `runScheduled` to
  reacquire, retain automation lock and revalidate exact reservation/eligibility
  inside acquired schedule lock before any child. Reacquire both for settlement
  and terminal closure. Never mutate the current live journal from these
  source-only helpers.

The reviewed planner can settle exact failure receipts without executing a
model; this integration only adds retention/acquisition vetoes. Existing
operation-specific legacy proof is the required union with fresh dual veto
(before intent, and at final boundary after the operation’s own intent).
Neither generic pre-intent guard nor new feature setting is a bypass. Existing
state preserves unknown fields including dual heads; missing heads are legacy
empty only when there is no orphan evidence, explicit malformed heads deny.
No new opening, scheduling, model runtime, or automatic settlement is wired.
The remaining dispatch and lifecycle hooks require separate reviewed work.
