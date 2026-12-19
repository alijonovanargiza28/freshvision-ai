# Completion checklist — 2026-12-04

- [x] Audit existing status, model, dataset directory, migration, tests, and isolated service ports.
- [x] Preserve six-class checkpoint and backup; both SHA-256 hashes remain e2a5151d0e04098ab3f82a09442c99dd9f7d0a58c58356ec3c5d383e015b0ddc.
- [ ] Acquire and audit suitable nine-class detection data and independent test images; Roboflow export requires legitimate manual download.
- [x] Implement and API-test new original/annotated image retention, owner access controls, reviewer corrections, correction export, conservative batch decisions and image deletion. UI/browser review remains unverified.
- [x] Apply additive review timestamp migration; test against isolated PostgreSQL and real inference through frontend proxy.
- [ ] Complete and verify live session persistence, video, queue, management, analytics, and localization.
- [x] Run backend/frontend builds, eight AI tests, tracker unit test, real-image integration and retention dry run.
- [ ] Complete comprehensive browser/security tests and Docker execution; Docker unavailable.
- [ ] Independently evaluate candidate model; no suitable candidate dataset or new weights available.

See IMPLEMENTATION_STATUS.md and TEST_REPORT.md. Software, deployment, operational and model validation readiness remain incomplete.
