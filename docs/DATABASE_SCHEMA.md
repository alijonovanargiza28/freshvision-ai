# Database schema

The canonical schema is `backend/prisma/schema.prisma`, and the initial SQL migration was generated from it. It has been validated by Prisma but has not been applied to a PostgreSQL server.

```mermaid
erDiagram
 USER ||--o{ REFRESH_TOKEN : has
 USER ||--o{ INSPECTION : performs
 USER ||--o{ INSPECTION_BATCH : owns
 USER ||--o{ AUDIT_LOG : creates
 INSPECTION_BATCH ||--o{ INSPECTION : groups
 FRUIT_TYPE ||--o{ INSPECTION_BATCH : categorizes
 INSPECTION ||--o{ DETECTION : contains
 FRUIT_TYPE ||--o{ DETECTION : identifies
 INSPECTION ||--o{ ALERT : triggers
 CAMERA ||--o{ INSPECTION : captures
```

Original AI labels are stored separately from review corrections. Refresh tokens are stored as SHA-256 hashes and rotated. Camera connection credentials are not stored or supported.
