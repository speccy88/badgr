# Agent benchmark infrastructure disposition

A model's wrong answer, rejected arguments, failed inner Python/shell
command, or actual model request deadline remains a measured failure of
the existing synthetic workload. A benchmark infrastructure failure is
not a model quality score. This correction does not reinterpret or
rewrite any historical observation.

The trusted sandbox handler normally returns a closed JSON envelope with
the tool response and copied workspace state. Ordinary model command
failure is represented inside that envelope, including a nonzero inner
exit code. A nonzero or signalled **outer** Podman process, malformed
transport envelope, uncommittable host workspace state, or unconfirmed
owned tool-container removal/absence now raises a categorical
infrastructure failure instead of returning a model tool error. Each
cleanup addresses only the randomly named owned container. The existing
network, image, memory, PID, CPU, workspace and execution bounds are
unchanged; no host execution fallback is introduced.

Mission classification distinguishes a deadline actually observed during
the model request from a sandbox/transport/judge failure whose error text
merely mentions timeout. A setup deadline reached before any actual model
request is infrastructure; an adapter that returns after the observed
request deadline cannot earn success. A measured mission requires an
actual model request attempt. A hidden judge operation that throws is
unmeasured in every protocol, even after the model has completed its
answer. Missing required model output within the trusted workspace is
still a normal model failure, as is an unsafe/mismatched expected output
shape; an unavailable trusted workspace or unexpected host read error
is infrastructure. A false/missing isolation verification never starts
an agent case. Unknown framework terminal dispositions and statuses are
not included in measured summaries. Existing completed and explicit
model failure/protocol/timeout/budget statuses retain their meanings.

Deterministic regression fixtures exercise the actual mission runner and
summary, plus the actual Podman command wrapper with a harmless local
executable that only simulates its fixed command protocol. It never
starts a real container, executes model code or claims isolation. Tests
cover ordinary inner command errors, outer crash/malformed response,
state and cleanup failure, hidden judge timeout, true model deadline,
missing versus unavailable workspace, and unknown framework/isolation
states. Existing independent native/quality publication validators remain
unchanged; native or physical quality is not inferred from these
fixtures. Framework-specific native worker lifecycle disposition and
full tool-side isolation proofs remain separate requirements.
