# Architecture

The existing upstream gateway, model setup, skills and `benchmark` remain intact. The `enhance` subcommand loads an independent ESM application inside badgr-local. It intentionally avoids the upstream hosted fallback. All new functionality is local and opt-in.

```
CLI (enhance)  ──> hardware / catalog / compatibility (estimates)
      │                 │
      ├──────────> runtime adapters ──> bounded local runtime
      │                 ├─> perf counters / tuner / native pp-tg
      │                 └─> isolated reference agent / synthetic fixtures
      │
      └──────────> local SQLite records (raw trials + summaries)
                              ├─> read-only loopback dashboard
                              └─> explicit JSON / CSV / Markdown / HTML / SVG export
```

Hardware records include the source of each detected field and missing measurement list. Compatibility estimates use immutable catalog revisions where available and return an explicit runtime status separately from placement. They never enter the measured performance stream. Local runtime adapters use APIs directly, bound requests and verify model IDs. An owned runtime child process differs from a borrowed endpoint; only owned processes can automatically stop. JSON configuration enables repeatable settings; credentials are removed from persisted data.

SQLite record envelopes contain a schema number, ID, kind, timestamp, payload and a SHA-256 digest for collision detection. Schema migration is transactional. Import rejects schema mismatch and conflicting IDs, and is all-or-nothing. The CLI acquires a local exclusive benchmark lock for active work, and imports/exports exchange result records without giving another computer access to a terminal. Create a separate home per worker if it is safe to do so; one physical GPU should still run only one managed inference job. The authenticated result-only coordinator can accept HMAC-authenticated summary records from configured private workers (optional private TLS binding), with idempotent import. It intentionally cannot dispatch jobs or grant remote shell access. See WORKERS-SCHEDULER.md.

## Extension boundaries

- Provider: pass a trusted local JavaScript callback in `discoverModels({providers:{name:fn}})`; emit variant metadata with source, shape and completeness fields. CLI JSON cannot load arbitrary plugin code.
- Inference runtime: implement create/probe/load/generate/stats/unload contract in runtime.js. Refuse unsupported flags. Report source of phase timing and ownership. Add a standalone protocol and lifecycle fixture test.
- Hardware: implement a detected profile with bytes, explicit units and source fields; unknown means null, not zero.
- Cases: use versioned synthetic descriptors in fixtures, independent result validation, safe paths, resource budget and repeatable seed; add tests.
- Reports: consume immutable record envelopes; never convert a failed/disabled test into a success.

Use `npm run test:enhanced` and preserve the unmodified legacy command's tests when extending code.
