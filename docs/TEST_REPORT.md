# Test report

2026-12-04:

- AI service: `pytest -q` **3 passed**, one dependency deprecation warning. Executed using a pre-existing read-only Python environment from another project. One test uses a mocked detector; no real model inference was tested.
- Frontend: `node --test frontend/tests/tracking.test.mjs` **1 passed**. The test checks simple IoU matching and separate IDs; it does not prove reliable tracking under occlusion or on a webcam.
- Prisma: `prisma validate` **passed**. Migration SQL was generated from the schema but not applied.
- Python: compilation passed; six notebook files parse as JSON. Notebook execution and dataset preparation on real data remain unverified.
- Frontend production build passed using copied local Next 16.4.3 / React 19.3.1 dependencies, not the Next 14.2.0 / React 18.2.0 declared in the manifest. A clean dependency install and declared-version build remain unverified.
- Backend TypeScript build **failed** because several required packages and type definitions were unavailable locally; offline npm install failed. No claim is made that the backend compiles once dependencies are present.
- PostgreSQL migration, backend integration, authentication flows, webcam, full workflow, Docker builds, and CI have not been run.

## Continuation, 2026-12-04

- Clean npm installs and TypeScript/production builds succeeded for the backend and frontend. The frontend was upgraded to Next 16.5.0 and React 19.2.8; frontend production `npm audit` reported zero vulnerabilities at the time of checking.
- An isolated PostgreSQL 17.12 instance on loopback port 5433 accepted the initial Prisma migration. Seeded authentication, operator/admin permission denial, supervisor alert access and user-management denial, refresh rotation and replay rejection, logout, and persisted batch creation/read passed HTTP integration checks. Tests created records explicitly labeled as integration tests.
- Login and database-backed overview also passed through the frontend proxy. Uploading a real JPEG while no model is configured correctly returned HTTP 503.
- The backend dependency audit still reports four high-severity findings in the Prisma CLI configuration dependency chain. The Prisma 7 upgrade proposed by npm is breaking and has not been applied; the application is not production-ready.
- A clean project-local Python environment passed all three AI tests; the tracker unit test passed. Actual camera hardware, video processing and full security testing remain unverified.

## Trained model and real inspection

An actual 10-epoch YOLO11n training run completed on the Apple M2 Pro. On the 198-image exploratory held-out test split, precision was 0.9734, recall 0.9982, mAP50 0.9941, and mAP50–95 0.9747. The dataset lacks specimen and capture-sequence provenance, so split independence and field generalization cannot be established. Do not interpret these scores as production performance.

`backend/test/image-e2e.mjs` sent test image `1020.jpg` through the frontend proxy and backend to real trained model inference; the returned inspection contained one detection, was retrieved from PostgreSQL, and incremented overview inspection count. The observed first-request inference was 750.78 ms and is not a benchmark. CSV and Excel reports subsequently included the experimental model version; the generated PDF had a valid PDF signature. PDF layout was not visually inspected.

## Accuracy audit, 2026-12-04

Seven AI-service tests passed, including mocked 54% confidence, unvalidated high-confidence and absent-damaged-class handling. The frontend and backend production builds succeeded. The isolated PostgreSQL migration `20261204000100_prediction_provenance` applied successfully. A real held-out image produced an UNCERTAIN, PENDING detection with its raw ROTTEN label saved and retrievable from the database. These checks do not prove calibration, accurate damage detection, browser overlay alignment or operational safety. Model evaluation and full test conditions are recorded in `docs/MODEL_ACCURACY_AUDIT.md`.

## Image retention and review continuation, 2026-12-04

- `python -m pytest -q`: **8 passed** (one third-party deprecation warning); the additional test uses a mocked detector for WebP, annotation encoding, and MIME/format mismatch.
- `node --test tests/tracking.test.mjs`: **1 passed**; no physical webcam test.
- Backend TypeScript build and frontend Next production build: **passed**.
- Additive Prisma migration `20261204000200_review_timestamp`: **applied** on isolated local PostgreSQL.
- `backend/test/review-e2e.mjs` against frontend port 3101: **passed** with the real experimental detector. Original bytes and annotated JPEG were retrieved; unauthenticated and other-operator access were denied; operator review was denied; admin correction, reviewed-correction CSV, required batch review, and image deletion passed. The test creates clearly labeled test users, batch and inspection records; test image files are removed at the end.
- Retention command dry run: passed, zero eligible images. Actual age-based deletion was not run.
- Browser opened the 3101 login page; logged-in browser interaction and visual overlay alignment were not tested. PDF/Excel, auth rotation, and original image inference checks were verified during the earlier continuation, not rerun here. No Docker execution or independent model evaluation occurred.
