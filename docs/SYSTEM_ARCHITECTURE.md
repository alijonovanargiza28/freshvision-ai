# System architecture (implemented source)

```mermaid
flowchart LR
  Browser --> Next[Next.js UI and backend proxy]
  Next --> Nest[NestJS API]
  Nest --> DB[(PostgreSQL / Prisma)]
  Nest --> AI[FastAPI inference]
  AI --> Weights[Optional verified local YOLO weights]
```

The image endpoint forwards the upload to the AI service, validates its response, and saves counts and detections transactionally. Its source exists but the full path has not been tested against a running database or trained model. Images themselves are not retained. Web camera frames use a separate authenticated, non-persisting endpoint. Redis is defined in Compose but no queue worker is implemented. The production Compose file is a deployment template, not a validated production release.

```mermaid
flowchart LR
 I[Image] --> V[Format and size validation] --> D[Detection] --> C[Confidence check] --> P[Persist inspection and detections]
 C -->|below threshold| U[Uncertain]
```

There is a provisional browser-side IoU tracker, but no verified tracker deployment, video worker, segmentation inference or real-time socket service. See IMPLEMENTATION_STATUS.md.
