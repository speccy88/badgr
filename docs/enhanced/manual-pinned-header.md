# Selecting a particular immutable GGUF

General Hub discovery rotates a small number of bounded header probes near the configured memory/size ceiling. Small or unusual quantizations may have only model-card/config metadata in the catalog. A manual exact selection does not need to change the configured size ceiling to obtain metadata.

1. Refresh the normal catalog using `enhance automation-discover`.
2. Review the exact catalog ID (repository, immutable revision and filename).
3. Run `enhance automation-run --model EXACT_ID --dry-run` to inspect the selected candidate. If the selected public, immutable single-file GGUF has incomplete catalog metadata, Badgr verifies the exact revision's public publisher listing (including LFS SHA-256 and size), then makes one bounded 8 MiB Range probe over HTTPS. The server must return the requested prefix with HTTP 206 and the exact expected total size. Redirects are restricted to trusted Hub hosts. The whole operation shares a 20-second deadline and caller cancellation.
4. A complete authoritative header must agree with the catalog's known shape. A conflict, partial response, ambiguous identity, unexpected publisher metadata or unavailable probe does not make the artifact eligible. Existing complete, owned and resumable header evidence is preserved. Automated discovery cadence and header rotation remain unchanged.
5. Review `selectedHeader`, `fit`, `eligible` and `reason`. The selected header is metadata only, and `publisherArtifactVerified:false` explicitly means no full artifact checksum has been performed. The dry-run does not download or start a model. A non-dry run still requires all normal fit, transfer, host/GPU residency, memory watchdog, disk reserve, archive and ownership gates. The actual complete downloaded file must be independently SHA-verified before launch. No score derives from a header probe.

Repeated previews inside the same manual run reuse at most one exact selected metadata observation, scoped to the immutable descriptor and prior shape. A new run re-verifies the publisher. No global cache, persisted source override or automatic probe lane is introduced.
