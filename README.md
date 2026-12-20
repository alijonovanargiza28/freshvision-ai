# FreshVision AI

An experimental computer vision prototype for inspecting visible fruit appearance. It combines image inference with an inspection history and manual review. It is not a food-safety assessment tool.

## Problem and features

The prototype explores assisted visual quality inspection of fresh and rotten apples, bananas and oranges. Implemented workflows include image upload, detection results, authenticated inspection records, review, dashboard analytics and report export. Webcam tracking is provisional; video processing and production readiness are not established. Predictions require human review.

## Architecture and stack

Next.js/React/TypeScript frontend → NestJS API → FastAPI/Python inference service with Ultralytics YOLO, PyTorch and OpenCV. PostgreSQL and Prisma store configured application data. Local development defaults are frontend 3100, backend 4100 and AI service 8100; verify configuration before running.

## Installation and configuration

Requires Node.js, Python, PostgreSQL and an authorized compatible model checkpoint. No weights, datasets, uploaded images or credentials are distributed here. Copy `.env.example` to `.env`, generate a unique password and signing secret, and configure each service for localhost. Install frontend and backend dependencies with `npm ci` in each directory and Python dependencies from `ai-service/requirements.txt` in an isolated environment. Configure a separate PostgreSQL database and review `backend/prisma/migrations` before applying migrations. Start the Python service with `uvicorn app.main:app --host 127.0.0.1 --port 8100`, then start the backend and frontend with their `dev` scripts. Configure model path and administrator credentials locally; never commit them.

Docker Compose files are development/deployment templates and have not been verified as production-ready. Review security, ports and secrets before use. Consult `MODEL_CARD.md` and `IMPLEMENTATION_STATUS.md` for model and implementation limitations.

## API examples

Backend routes include `POST /auth/login`, `GET /health`, `POST /inspections/image`, `POST /inspections/frame`, `GET /inspections`, `PATCH /inspections/detections/:id/review`, `GET /analytics/dashboard` and `/reports/*`. The AI service exposes `/health`, `/ready`, `/model/info`, and `/predict/image`; see its OpenAPI documentation for request formats.

## Model, data and evaluation

The locally trained YOLO11n checkpoint is excluded. The model card documents six fresh/rotten apple, banana and orange classes. Its documented exploratory test set contained 198 images, with precision 0.9734, recall 0.9982, mAP50 0.9941 and mAP50–95 0.9747. These are exploratory results, not independent field validation; incomplete specimen and capture provenance may inflate performance. Predictions are uncalibrated and manual review is required. Visible appearance cannot determine internal freshness, microbial safety or suitability for consumption.

The model card identifies the training data source as the Apache-2.0 Fruit-freshness-detection-dataset, but does not establish rights to redistribute all derivative weights or individual images. Dataset and model artifacts are intentionally excluded. Ultralytics and other dependencies have their own license terms that must be reviewed for the intended use.

## Screenshots

Screenshots are not included pending privacy and image-rights review.

## Project structure

`frontend/` interface; `backend/` API and Prisma data model; `ai-service/` inference API and tests; `ml/` preparation and evaluation code; `docs/` research notes. Dataset, runtime outputs, checkpoints and private uploads are excluded.

## Verification (20 December 2026)

The prepared backend checkout passed two analytics unit tests. These tests do not validate the excluded model, live inference, or production readiness. The locked backend dependencies have outstanding high-severity npm advisories; review and remediate them before deployment.

## License

The project is licensed under [AGPL-3.0](LICENSE). Third-party libraries, models and datasets have their own terms. No model weights or datasets are included.

## Limitations

This is a research prototype, not a production deployment or validated quality-control system. Damaged classes, additional fruit types, unseen environments and out-of-distribution inputs are unsupported or unvalidated. See `MODEL_CARD.md` for a detailed explanation.

**Author:** Nargiza Alijonova · [GitHub](https://github.com/alijonovanargiza28)
