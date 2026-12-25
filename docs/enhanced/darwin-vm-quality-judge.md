# Apple Silicon quality: isolated judge review prototype

Badgr's existing comparable General, Agentic and independent Python coding
ratings are not yet a native Darwin protocol. A measured Mac speed run is
not a quality measurement. Missing infrastructure means unavailable, not
zero.

The existing Linux reference model-side closed-book isolation requires
unprivileged Linux x86-64, the exact native launcher and verified seccomp,
`/proc` process/listener evidence, CUDA residency, pinned engine and source.
The Python coding judge also explicitly requires verified rootless system
Podman on Linux x86-64. These are independent problems. This branch adds
only a separate Darwin judge prototype; it does not adapt the model-side
reference isolation, dispatch any model, rewrite legacy evidence, or export
any quality result.

## Deliberately narrow existing-VM requirement

The dormant `DarwinVmJudge` library takes a manually authorized exact
canonical Podman executable and SHA-256, explicit existing machine name,
owner-only local Unix socket pin, local image ID and separately reviewed immutable
official `docker.io/library/python@sha256:<manifest>` digest. The local
image inspection must bind both IDs and the native Linux arm64 platform;
this does not itself independently authenticate publisher provenance.
It accepts only actual unprivileged Darwin arm64. It cannot select a
default machine, create/start a machine, install packages, pull an image,
open a public port, use a remote host/SSH target, or expose host mounts.
The named VM must already be running rootless, native arm64, no Rosetta,
no USB passthrough, with 1–2 CPUs and 512–2048 MiB configured memory.
A private socket, original identity and current machine/boot/image
evidence are checked at operation boundaries. No cloud resource or
third-party service is contacted.

Podman machines normally may have a host share (including the default
macOS `/Users` mount). Such a machine is ineligible. The broker reads the
selected existing guest's mount roster using only a fixed read-only
`podman machine ssh <machine> /usr/bin/cat` command (mountinfo and boot ID).
It refuses any unknown, automount, host-sharing or network filesystem and known
personal mountpoint, foreign block devices or unfamiliar pseudo-mount
sources. Only the same root device/source and same-disk guest system
boot partitions are allowed. It never exposes the mount roster, machine private
paths, key material, or raw native output in a public result. The
observation is not a cryptographic hypervisor attestation.

Each fixed repository Python program uses a fresh exact image container:
no registry pull, no network, no privileged/capability additions, no
binds, devices, ports, inherited HTTP proxy, host environment, image
volumes, persistent logs, or restart policy. The disposable container
has a read-only root, explicit bounded /tmp and /work tmpfs, 256 MiB
memory/zero additional swap, 1 CPU, 64 PIDs and ulimits. The broker
creates but does not start until positive exact container inspection.
The Python precheck in that same container verifies actual cgroups,
nonroot UID, no capabilities, no-new-privileges, seccomp, network
interfaces, socket isolation and bounded mount roster before reading
any synthetic candidate input. Any unknown or changed setting fails
closed. The exact owned container ID and random ownership label are
checked before removal; observed absence is required, even on failure.
Every operation has a fixed 120-second total deadline (separate bounded
25-second owned cleanup after cancellation). Unresolved cleanup disables the broker. No unrelated container is
removed. The VM itself is never stopped or deleted.

The broker reuses the existing fixed Agentic workspace tool handler
and exact existing Python coding hidden group harness, with bounded
JSON stdin/stdout. A Python group match is only a private candidate
judge observation, not an independently verified model score. The
original Linux suite digest and public benchmark data remain unchanged.
No shell or interpreter executes model-generated code on the Mac.
The code may execute only inside the positively verified disposable
VM container under a future explicit operator authorization.

## Still blocked

This source is not wired to the scheduler or CLI. It has not been run
on a native VM; native Podman inspect/guest schemas may differ from
the conservative accepted shape, so an unsupported or unknown field
means refusal, not an inferred pass. Actual proof of the same policy
with injected-network/host-share/resource/timeout/cleanup negatives
is required on an isolated approved VM before this path is enabled.
No Docker Desktop default, arbitrary SSH host or sandbox endpoint
is accepted. A remote judge would need its own exact identity,
authorization, data minimization and independently verified isolation
contract.

A future Darwin quality protocol still needs guarded owned native
model provenance (artifact, engine and current mapped closure),
model-side closed-book isolation, fixed workload and source, host
memory/pressure checks covering the already-running VM and model,
precise lifecycle and cleanup proof, and separate archive/schema
review. It must preserve the user's external model storage policy,
never install or launch an unrelated VM, and never silently merge
Linux and Darwin sandbox/protocol cohorts. Until then it remains
unavailable/unmeasured, not a zero or a public comparable rating.

Primary API references:
- https://docs.podman.io/en/latest/markdown/podman-machine-inspect.1.html
- https://docs.podman.io/en/latest/markdown/podman-machine-init.1.html
- https://docs.podman.io/en/latest/markdown/podman-machine-ssh.1.html
- https://docs.podman.io/en/latest/markdown/podman.1.html
- https://docs.podman.io/en/latest/markdown/podman-container-inspect.1.html
- https://docs.podman.io/en/latest/markdown/podman-run.1.html
