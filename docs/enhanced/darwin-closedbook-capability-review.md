# Darwin direct closed-book model isolation: native capability review

This is an experimental **hosted-only benign fixture**, not an engine
adapter or native quality admission. It does not run a model or model
generated code, access a user Mac, change a local firewall, use root,
or make an external network connection. Existing Metal HTTP server,
Linux reference protocols, scheduler and public observations are unchanged.

## Supported mechanism to investigate

Apple documents the macOS App Sandbox and separate outgoing/incoming
network entitlements. Outgoing TCP initiation is restricted for both
remote and same-machine servers when the client entitlement is absent;
UDP initiation/data also has entitlement restrictions. This is more
appropriate to investigate than an undocumented/deprecated
`sandbox-exec` profile, global OS firewall mutation, or assuming that
a process with no configured tools has no network capability. Apple
also documents ad hoc signing of native code. A direct standalone
command-line executable's actual enforcement must still be tested.
A code-signature plist by itself is not a running kernel capability
observation.

A direct pipe-based model worker would need no TCP listener and no
network client. It should preserve the user's external model-storage
policy. The currently observed native llama.cpp build 8680 source
commit `15f786e6581598638840276948a7e6183fc96a83` exposes
`llama_model_load_from_file_ptr(FILE *, llama_model_params)`. Its model
loader has a file-pointer branch rather than requiring a pathname.
Its exact mmap source keeps the FILE pointer non-owning, seeks using
stdio and maps the underlying descriptor with MAP_SHARED. The worker
must keep the descriptor valid for the complete model lifetime.
This provides a plausible path to opening an exact immutable ordinary
single-file GGUF in the trusted parent, handing the worker only the
read-only file descriptor, and avoiding model duplication or broad
filesystem access. Actual inherited-FD access and mmap must be
demonstrated before implementing a model loader. Multi-file models,
dynamic downloads/plugins and arbitrary paths are out of scope.

## Exact hosted fixture

The native test is gated to GitHub-hosted Darwin arm64 CI; local runs
are skipped. It builds only the repository's small benign C fixture
with the installed SDK, copies that exact binary and signs the copy
ad hoc with precisely the App Sandbox entitlement (no inheritance,
network or file access exceptions). It verifies the resulting code
signature and reads back the actual sole entitlement with codesign
and plutil. The control binary is not granted this entitlement. Both running
children query their actual task using Apple's public Security
SecTask APIs: the control has absent app-sandbox, the signed child
has true app-sandbox, and both have absent client/server network
entitlements. Any retrieval error or unknown value refuses. This
complements, but does not replace, the actual behavioral test.

The parent owns four localhost-only listeners (IPv4/IPv6 TCP and UDP)
and one synthetic regular private file. Both the control and signed
children receive the same pre-opened read-only synthetic descriptor.
The positive control must actually connect/send to all four local
listeners, bind/listen on both local TCP families, and read the
synthetic path and descriptor. The signed child must receive
kernel permission-denied outcomes (not timeout, connection refused,
DNS failure or guessed result) for all the same network operations
and synthetic pathname read, with no observed traffic to the
parent's listeners. Both children must verify the original exact
device/inode/size, read-only descriptor, successful pread, fdopen/fseek/fread and both
read-only MAP_SHARED and MAP_PRIVATE mmap. Each owned child has a bounded timeout. The fixture
closes its own listeners/descriptor and removes only its own
synthetic test directory. No real model or user path is passed.

The review keeps a categorical diagnostic (no ports, raw output,
paths, PID or inode record) even if a requirement is not observed.
Unknown or incomplete proof means failure/unavailable, not a
permission-denial assertion or successful closed-book run. A
positive fixture would demonstrate **only** these controlled local
network operations and this specific pathname/descriptor at this
tested OS/build. It does not prove all external networking,
indirect XPC services, full filesystem isolation, complete process
mapping, or an actual model-side sandbox. Both
`approvedNative` and `modelSideIsolationVerified` remain false.

## Required future actual model-worker proof

A later separately reviewed worker must use the exact reviewed,
source-pinned native runtime and all required mapped executable/
library identities (including gaps not covered by the current
libproc fixture), only a verified external owned artifact descriptor
with no extra inherited descriptor or broad sandbox access,
no outgoing or server entitlements, and direct fixed protocol pipes.
The actual worker must prove the same denied socket operations
before and after inference under the independent native memory
watchdog, full expected Metal placement and real exact artifact
lifetime check, with bounded owned process cleanup. It must not
load or execute model-provided code, remote custom code, arbitrary
tools, or a mutable external framework. The real model must be
measured against the exact separately versioned workload. A judge
sandbox for Agentic/Python is independently required. The existing
Linux seccomp/CUDA reference protocol and scores are not silently
reused or treated as comparable. No model readiness, performance,
quality, or published score exists from this fixture.

Primary sources:
- https://developer.apple.com/documentation/BundleResources/Entitlements/com.apple.security.network.client
- https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.network.server
- https://developer.apple.com/documentation/security/protecting-user-data-with-app-sandbox
- https://developer.apple.com/documentation/xcode/embedding-a-helper-tool-in-a-sandboxed-app
- https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac/
- https://developer.apple.com/documentation/security/sectaskcreatefromself(_:)
- https://developer.apple.com/documentation/security/sectaskcopyvalueforentitlement(_:_:_:)
- https://github.com/ggml-org/llama.cpp/blob/15f786e6581598638840276948a7e6183fc96a83/include/llama.h
- https://github.com/ggml-org/llama.cpp/blob/15f786e6581598638840276948a7e6183fc96a83/src/llama-model-loader.cpp
- https://github.com/ggml-org/llama.cpp/blob/15f786e6581598638840276948a7e6183fc96a83/src/llama-mmap.cpp

Hosted macOS evidence note: the first run failed before its synthetic child executed because the default `codesign --display --entitlements -` is a human-readable DER entitlement dump, not a plist. Apple [TN3125](https://developer.apple.com/documentation/technotes/tn3125-inside-code-signing-provisioning-profiles) explicitly documents `--xml` for raw XML extraction. The fixture now requests this exact option, rejects malformed or non-XML output, parses the XML with the system `plutil`, and still requires the exact sole App Sandbox entitlement. No signature, task entitlement, socket, filesystem, native launch, or comparison gate is relaxed. A real hosted fixture must still run before any native capability can be reported.

The XML-corrected hosted run passed code-signing and property-list verification, but one native child then failed before a complete capability receipt. No native isolation result is claimed; the old generic failure did not identify the positive-control or sandboxed phase. Future diagnostics report only phase, finite exit/signal, timeout/output-cap/parse/stderr category and bounded byte counts. Raw child output, paths, arguments and IDs remain excluded, and any child failure still rejects the fixture rather than reporting partial success.
