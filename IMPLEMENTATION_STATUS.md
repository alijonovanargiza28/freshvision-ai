# Implementation status

Updated 2026-12-04. The local image workflow has been exercised end to end with an **experimental research checkpoint**. The application remains incomplete and is not production ready.

| Area | Status | Evidence and limits |
| --- | --- | --- |
| Install and build | VERIFIED locally | Clean npm installs, backend TypeScript build and frontend Next 16.5.0 production build succeeded; locks are included. AI dependencies installed in project-local Python 3.13 environment. Docker remains untested. |
| Database | VERIFIED locally | Dedicated PostgreSQL 17.12 cluster at `.runtime/pgdata`, loopback port 5433; initial Prisma migration and seed succeeded. Test batches and an experimental inspection persist. No existing database was modified. |
| Authentication and roles | PARTIALLY VERIFIED | Admin login, operator denial of user management, supervisor alert access and user-management denial, token refresh rotation, replay rejection and logout passed against the local database. Not a complete security assessment. Login throttling is process-local; refresh tokens are held in browser memory. |
| Image workflow | VERIFIED for one research sample | A held-out JPEG traversed frontend proxy, backend, trained AI service, PostgreSQL persistence, history retrieval and overview update. This is an API integration test, not a browser interaction test. Image files are not retained. |
| Dataset and detector | EXPERIMENTAL | 3,202 source images audited; 1,982 supported-class images used. YOLO11n trained 10 epochs on Apple GPU. Test precision 0.9734, recall 0.9982, mAP50 0.9941, mAP50–95 0.9747 on 198 images. Capture provenance is missing and leakage cannot be ruled out; results may be optimistic. No damaged, grape, strawberry or peach support. See MODEL_CARD.md. |
| Reports | PARTIALLY VERIFIED | Database-driven CSV, Excel and PDF downloads tested through frontend proxy; Excel content and PDF signature checked. Reports cover latest 10,000 inspections; filtered/specialized reports, charts and visual PDF review are absent. |
| Webcam | PARTIAL | Explicit start, sampling/backpressure, overlay and provisional IoU tracking exist. Simple tracker unit test passes; no physical camera or video stream integration was verified. ID changes may overcount. |
| Video / queue | NOT IMPLEMENTED | No video worker, cancellation, annotated video, or BullMQ integration. Redis is provisioned only. |
| Other features | PARTIAL | Many management actions, review UI, analytics charts, localization, deployment controls, and live alerts remain unfinished. Segmentation is disabled. |
| Security | NOT PRODUCTION READY | Frontend npm audit showed no vulnerabilities before latest changes. Backend audit reported four high findings in Prisma CLI configuration dependencies and two moderate findings via ExcelJS. The production template lacks full security review, TLS and durable session/queue infrastructure. |
| Tests | PARTIAL | Three AI unit tests, one tracker test, auth/role/persistence checks and one real-image integration test passed. No complete browser, hardware, video, Docker or exhaustive integration suite. |

Model predictions are experimental and must not be used as a food-safety or operational decision. Visible quality cannot guarantee internal freshness, microbiological safety, or suitability for consumption.

## Accuracy audit continuation

The current checkpoint is unchanged and backed up locally. New predictions from the unvalidated model are now stored as UNCERTAIN with original label and reason, and a manual-review message is shown. A real-image local integration check verified the database record; seven AI unit tests passed. Existing historical records were not rewritten. The model still has no damaged class. A candidate CC BY 4.0 damaged-fruit dataset was identified, but export was blocked by a Cloudflare challenge and its published split has no test set. No nine-class training, independent test, or model replacement was performed. Details: `docs/MODEL_ACCURACY_AUDIT.md`.

## Image retention and review continuation — 2026-12-04

An additive `reviewedAt` migration was applied to the isolated development database on port 5433. New image inspections retain original files and AI-rendered JPEG annotations in project-local `uploads/inspections` by default. Images use random names, restrictive creation permissions, and authenticated routes; operators are limited to their own inspections. Supervisors can delete image pairs and submit reviewed corrections. Changes preserve original predicted fruit/quality, store correction and reviewer/time separately, and record review actions in the audit log. A supervisor-only CSV exports human corrections, not automatically verified ground truth. A review UI is available from Inspection history. Batch completion now requires reviewed non-uncertain detections for PASS; unreviewed and zero-detection inspections require review.

The updated local stack is separately available at frontend port 3101, backend 4101 and AI 8101; the pre-existing 3100/4100/8100 processes were left intact. A real-image integration test passed through the 3101 proxy, covering inference, persistence, image retrieval, access denial, correction, correction export, conservative batch completion, and image deletion. This did not test browser interactions or physical hardware. Eight AI tests and the tracker test passed; frontend and backend builds passed. Existing images predating retention remain unavailable. Retention is a manual dry-run-first CLI, not a scheduled worker; file/DB cleanup is not an atomic transaction and an I/O failure can leave an orphan requiring administrative cleanup. Docker YAML parsed; Docker execution was not verified.

Nine-class data was not provided and no new model was trained. Existing and backup weights retain SHA-256 e2a5151d0e04098ab3f82a09442c99dd9f7d0a58c58356ec3c5d383e015b0ddc. Remaining requirements include video/worker, persisted live sessions, complete management and review workflows, analytics, localization, independent model validation, and production security/testing. This remains a research preview.
