# Archive read amplification and temporary disk use

The local SQLite archive is append-only. The previous mixed-record query
selected the whole JSON payload before sorting by `at DESC,id`. The schema has
an index on `(kind, at DESC)`, not a global order covering all kinds; SQLite
uses a temporary B-tree for the unfiltered order. This can allocate a
payload-sized temporary file even though the operation is **read-only**.

A synthetic Linux/Node 24.24.0 experiment used 128 records with ~1 MiB JSON
payloads in a 134,418,432-byte database. The original unfiltered query with
`LIMIT 10000 OFFSET 0` returned 128 rows containing 134,221,440 payload bytes.
Polling the subprocess's own `/proc/<pid>/fd` and filesystem free bytes showed
an anonymous deleted temporary file reaching 133,079,040 bytes, with
133,103,616 bytes of transient free-space loss; it recovered on close.
The ID-only ordered query followed by exact primary-key lookups returned the
same rows, with no payload-sized temporary file; the observed free-space
delta was 32,768 bytes (SQLite shared-memory sidecar). Direct SQL selection
times were ~911 ms for the old query and ~109 ms for ID-first lookup.
The actual revised Store API, including JSON parsing, read all 128 payloads
in ~800 ms, with the same small observed disk delta. Its narrower domain
history projection returned ~27 KB of categorical JSON rather than 134 MB
of raw payloads, in ~92 ms. These are synthetic measurements, not a proof
that any particular live disk fluctuation was caused by this exact query.

## Reproduction

Use an isolated temporary directory with at least 512 MiB free and Node 24.
Create a database with the same schema and 128 synthetic 1 MiB JSON records,
including mixed kinds and tied timestamps. Close the seed writer (which
checkpoints its WAL), then compare separate child processes running:

```sql
SELECT id,kind,at,schema,payload FROM records
ORDER BY at DESC,id LIMIT 10000 OFFSET 0;
SELECT id FROM records
ORDER BY at DESC,id LIMIT 10000 OFFSET 0;
```

For the second query fetch each selected ID using a prepared
`SELECT id,kind,at,schema,payload FROM records WHERE id=?` statement. Both query
plans may report a temporary B-tree; the difference is the width of sorted
values, not whether the sort exists. On Linux, monitor the child process's
own file-descriptor sizes even if the temporary file has already been unlinked,
and sample the temporary filesystem's available bytes. No trace contents or
user data are needed. The test suite checks ordering/filter/limit equivalence,
exact lifecycle links, and the domain projection's all-record 10,000-row
fail-closed sentinel; it does not enforce a platform-dependent temporary disk
benchmark in CI.

## Scope

No SQLite migration, index construction, vacuum, journal mode change, or
archive rewrite is required. Ordered selects sort IDs and fetch immutable
append-only rows by exact primary key. The dedicated history projection keeps
only fields actually consumed by bounded historical absence/ambiguity proofs
and retains the original all-record cardinality limit. Exact lifecycle and
artifact proof rows are still independently fetched and verified. An absent
or invalid required row fails closed. Historical proof at a launch/action
boundary is still rechecked; the advisory backfill selection uses one bounded
categorical snapshot per phase.

The revised general history list can still allocate memory proportional to
requested output (up to the existing API limit). SQLite WAL and shared-memory
files, state publication, external processes and real benchmark records still
consume disk, so bounded fresh pre-dispatch headroom remains necessary.
