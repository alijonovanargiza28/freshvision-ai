# Experimental FreshVision YOLO11n model card

**Research preview only. Not validated for operational use or food safety.** Visible appearance cannot establish internal freshness, microbiological safety, or suitability for consumption.

- Training date: 2026-12-04; Ultralytics YOLO11n transfer learning, 10 epochs, 416 pixels, batch size 8, Apple M2 Pro GPU. Checkpoint: `ml/models/experimental-yolo11n.pt` (local, intentionally ignored by Git); SHA-256 `e2a5151d0e04098ab3f82a09442c99dd9f7d0a58c58356ec3c5d383e015b0ddc`.
- Data: Apache-2.0 [Fruit-freshness-detection-dataset](https://github.com/zijianchen98/Fruit-freshness-detection-dataset); six fresh/rotten apple, banana and orange classes. Images containing `normal` labels were excluded, not mapped to damaged. Training/validation/test: 1,387 / 397 / 198 images. Exact and perceptual grouping was used, but specimen and capture-sequence provenance is unavailable.
- Exploratory test results on 198 images / 362 objects: precision 0.9734, recall 0.9982, mAP50 0.9941, mAP50–95 0.9747. These are computed results, not independent field performance; unobserved duplicates or common capture conditions may inflate them. See ignored local `ml/experiments/test-metrics.json` for per-class values.
- Unsupported: damaged fruit, strawberry, grape and peach; segmentation; unseen varieties and production settings. The detector cannot reliably identify all out-of-distribution inputs and may assign a supported label to unsupported fruit or damage. Confidence is uncalibrated.
- Perceptual grouping does not establish independent specimens. Obtain independently collected, representative and labeled test data, calibrate thresholds, and review failure cases before any operational use.

## Accuracy audit, 2026-12-04

Three historical fresh-apple predictions at 0.5385 confidence were identified, but their source image was not retained. The checkpoint contains no damaged classes, and source auditing identified the same image with conflicting fresh/rotten labels. Local inference now defaults to UNCERTAIN for all predictions from this unvalidated model and requests manual review. The 0.80 score threshold is provisional and uncalibrated. See [model accuracy audit](docs/MODEL_ACCURACY_AUDIT.md) for the repeat evaluation, dataset quality findings, and nine-class data requirements.
