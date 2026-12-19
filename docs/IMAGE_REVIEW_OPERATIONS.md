# Image retention and review

New image inspections save private original and annotated files under `uploads/inspections` by default. Set `INSPECTION_STORAGE_DIR` for an isolated persistent volume. Existing inspections may have no retained files. Store backups with database backups and protect both; original files can include camera metadata. Retained files are not automatically encrypted. The backend serves images only to an authenticated owner or supervisor/admin; access and image deletion are authorized independently of frontend navigation.

Supervisors and administrators can open Inspection history, select View details, and confirm, reject, or correct detections. Corrections require a fruit, quality and explanatory note; original AI labels remain unchanged. `GET /api/inspections/reviews/corrections.csv` exports reviewer corrections; they require independent verification before any training use. A confirmation of an UNCERTAIN prediction does not make it fresh. A zero-detection image has no detection-level review workflow yet.

Retention is opt-in and must be scheduled externally. From the backend directory, with the isolated `DATABASE_URL` and optional `INSPECTION_STORAGE_DIR` configured, run `IMAGE_RETENTION_DAYS=90 node scripts/image-retention.js` for a dry run; append `--apply` only after verifying the cutoff and backups. Deletion removes image files, not inspection records. The database update and file deletion are not atomic; storage errors may leave orphaned files for administrative reconciliation. Audit records identify retention deletion. Container retention scheduling and recovery tooling are not implemented.

The experimental model produces UNCERTAIN verdicts until independent validation. Appearance does not establish internal quality or food safety.
