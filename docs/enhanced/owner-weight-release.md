# Explicit owner-approved release of an old managed weight copy

This is an operator-only Linux disposition of one exact old Badgr-acquired GGUF, not an automated cache eviction, not a model benchmark, and not a release of any personal/imported model. It is intended for a separately authorized owner decision to free disk after successful, failed, or safely deferred tests, even when the archived best model's weight copy is no longer wanted. A best score is not a reason to change or delete the underlying benchmark history.

Stop the relevant automation at genuine idle. Preserve its state, archives, and settings. All runtime and acquisition locks, pending transfers, coverage/staged/practical holds, and unresolved retirements must be absent before review. Use an exact immutable manifest with the approved repository, revision, filename, full publisher SHA-256, and bytes; the authorization receipt is a separate SHA-256 receipt for the owner decision. No wildcard or path argument is accepted.

```
badgr enhance owner-weight-release --home PRIVATE_HOME --config EXACT_JSON --dry-run
```

The configuration contains `sha`, `expected:{repo,revision,filename,sha256,sizeBytes}`, `authorizationReceipt`. Review the returned exact confirmation digest and evidence. Only if the owner authorized this exact copy and the reviewed digest is unchanged, use the same config with `confirmDigest` added, without `--dry-run`. Each copy requires its own review/confirmation. An absent authorization or confirmation cannot apply a release.

Review and apply verify the original Badgr transfer/catalog and linked archive records, exact publisher metadata and full file checksum, private canonical single-link file and parent identity, sole file/no transfer siblings, both locks, targeted inode-only `/usr/bin/fuser -I` no-use result, and existing 2 GiB disk reserve. Unknown or contradictory evidence rejects. A separate append-only intent precedes the anchored Linux directory-descriptor unlink. Completion requires actual path absence and observed free-space recovery. Best pointer, existing attempts, and all archive/benchmark rows remain unchanged; only the owned copy receives a deletion tombstone and two new disposition records are appended. Any unresolved intent blocks further work rather than pretending deletion succeeded.

The retired artifact is blocked from old automatic retry/reacquisition. This does not label an unmeasured workload as tested, relabel a failure, or erase a successful score. Future distinct protocol/runtime research or a new explicit owner request would require a separate reviewed reacquisition workflow; this command supplies no bypass or retry option. Set future retention using the existing `automation-config --retention delete-after-test` policy, which preserves guarded completion/coverage requirements while avoiding retention of old weights.
