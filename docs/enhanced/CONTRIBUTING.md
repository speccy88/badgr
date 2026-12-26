# Contributing to ModelScout

Keep the upstream feature path working and keep the enhancement opt-in. Use focused changes, small commits, tests and source/license attribution. Do not introduce personal benchmark traces, machine-specific configs, real secrets or proprietary data. All new fixtures must be original synthetic exercises or clearly licensed, sanitized adaptations. Do not claim a runtime is validated solely on the basis of protocol mocks.

`npm ci --ignore-scripts` and `npm run test:enhanced` verify the portable APIs. New unit tests should use a deterministic fake backend; the separate real-machine validation should report exact runtime/build/model revisions and clearly distinguish measured data from simulations. For container tests use explicit rootless isolation, never the host shell. The project is Apache-2.0; upstream notices remain in place.
