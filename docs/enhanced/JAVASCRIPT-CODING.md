# ModelScout independent JavaScript coding v1

Original direct code-generation/debugging protocol: 12 tasks, 6 generation
and 6 repair, 36 hidden groups. Covers engineering-style aggregation, units
and time formatting, pagination, virtual string paths, nested records,
event-state reduction, Boolean parsing, numeric sorting, Unicode code points,
deterministic async completion, decimal cents, and joins. It is distinct from
the existing Python direct coding, General, Agentic and Code Auditor scores.
No user files, real targets, generated exploit, package installation, model
tools, or network access by the generated program.

## Explicit manual entry point

Provide an already running local OpenAI-compatible endpoint and a **trusted,
preexisting local image**, pinned by immutable Podman image ID, containing
Python and a root-owned regular Node 22/24 LTS executable. Supply its exact
SHA-256, version and canonical executable path inside the image. No image
or dependencies are pulled, downloaded or installed by this command. Example
shape (placeholder values are intentionally invalid until replaced):

```json
{
  "model":"your-loaded-model",
  "baseUrl":"http://127.0.0.1:8080/v1",
  "sandboxImageId":"sha256:<exact-local-image-hash>",
  "nodePath":"/usr/local/bin/node",
  "nodeSha256":"<exact-node-executable-hash>",
  "nodeVersion":"v24.x.y"
}
```

```sh
badgr enhance javascript-coding --config js-coding.json --dry-run
badgr enhance javascript-coding --config js-coding.json --execute
```

The historical CLI alias remains `badgr` for existing installations. Dry-run
does not start a container or model, create results, or assert admission.
Execute first acquires the private archive lock, verifies the strict existing
Linux x64 rootless system Podman contract and exact image, then verifies the
pinned Node binary inside a fresh container with an inert known probe. If
unavailable, CLI returns an explicit unmeasured result **without sending any
model request**. The local inference transport permits canonical loopback /v1
only, exact fixture requests, no redirects, no tools, 1 MiB decoded response
bound and exact returned model alias/terminal evidence. This is attached
endpoint evidence only, not independently attested model weights, runtime
settings or GPU guard. No automatic scheduler, managed engine launch, or
public leaderboard admission is provided.

## Isolation and scoring

The existing strict `PodmanSandbox.verifyPythonCoding` and
`executePythonCodingGroup` contracts are reused as an inert transport, not
as a host interpreter fallback. A returned candidate module is UTF-8 data
in the existing temporary `candidate.py` slot; Python **never imports or
executes it**. The fixed trusted Python wrapper reads the inert data,
copies it to `/work/candidate.cjs` inside the isolated container, and invokes
only the exact pinned Node executable with a fixed trusted driver (no
dynamic shell or model-provided command). Each group independently verifies
the executable's root ownership, immutable path, SHA and version. Only the
individual hidden group's input enters the container; expected output stays
in the host scorer. Node receives a fixed minimal environment, no inherited
secrets, no host mounts, no network, dropped capabilities, read-only rootfs,
bounded tmpfs/memory/PIDs/CPU and strict positive container/workspace absence
proof. Child timeout is 6 s, group deadline 12 s, case deadline 45 s; file
output is bounded by container limits and a 30,000-byte descriptor read cap.
Fresh groups have unique identities; unresolved cleanup or unmeasured judge
outcome stops further work. Node driver checks actual returned JSON value,
preservation of input, and a per-run output marker rather than exit 0 alone.
Expected output is compared with the existing exact bounded JSON semantics
(strict types, duplicate-key refusal, no approximate coercion). The marker
helps catch accidental output/protocol failures; it is not a security
boundary or adversarial tamper-proof grading guarantee for arbitrary code.
The security boundary is the reviewed rootless container contract and trusted
image; no generated source is executed on the host or by Python.

The model returns one whole standalone CommonJS module exporting `solve`;
a single unambiguous JS fence also accepted, format compliance reported
separately. Exact source bytes are hashed, never repaired or stitched.
Syntax/ordinary candidate failure and wrong functional output are measured
failures only when the isolated judge returns typed terminal evidence.
Ambiguous transport failures, timeout, signal, unknown exit, output/storage
or cleanup refusal and absent interpreter/isolation are unmeasured;
never turned into model zeroes. A malformed actual assistant answer or
unexecuted tool request is an observed noncompliant answer and fails the
case without executing anything. Only all 3 groups passed counts an exact
strict success. Full 0–100 strict rating requires all 12 measured under the
same code-owned sandbox session and exact alias response receipts; partial
results have no full rating. Each trial stores only hashes, typed verdict,
group cleanup evidence and observed inference elapsed/usage; no raw model
response or private files. Aggregate latency/tokens are observed only, with
coverage and missing counters null. Results are private distinct plan
records and always `comparisonEligible:false`, `publicationEligible:false`.
No fake real-model output from tests (all use a scripted loopback and
synthetic isolation receipts).

## Upstream context and licensing

This slice uses **original** ModelScout fixtures, not copied questions or
official scores from HumanEval, MBPP or SWE-bench. Primary upstream evidence
reviewed: [OpenAI HumanEval license](https://github.com/openai/human-eval/blob/master/LICENSE)
(MIT; [upstream harness README](https://github.com/openai/human-eval/blob/master/README.md)
warns about executing untrusted generated code and is deprecated);
[Google Research README](https://github.com/google-research/google-research/blob/master/README.md)
states dataset CC BY 4.0 and source Apache 2.0 licensing, including the
repository's MBPP material, subject to artifact-specific review;
[SWE-bench official repository](https://github.com/SWE-bench/SWE-bench)
labels its harness MIT, but real upstream issue/repository artifacts require
their own provenance/license verification. The custom slice avoids those
data/license and contamination issues; no score is labeled official
HumanEval, MBPP or SWE-bench.
