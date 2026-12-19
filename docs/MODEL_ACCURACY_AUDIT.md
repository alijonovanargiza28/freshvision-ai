# FreshVision model accuracy audit — 2026-12-04

## Conclusion

The current checkpoint is experimental and cannot identify damaged fruit. Three recent database records (IDs `dfe060df-42cb-416d-9ce2-815e00249d2c`, `fc08fa59-02dc-41fe-92a1-7e98c6d53c5e`, and `98b460fb-3112-4b52-b868-73bf30ce5073`) each contain a fresh-apple detection at 0.538536 confidence with identical normalized boxes. They were recorded at approximately 06:16 Korea time. The image was not retained (`originalImagePath` is null), so the actual pixels, damage severity, and whether these were the same upload cannot be independently verified. These historical predictions remain unchanged.

The old service accepted quality labels at 0.50; it had no damaged labels, so a damaged example could only be assigned one of the known fresh/rotten labels or not detected. A 0.5385 fresh prediction therefore passed. Model confidence is not calibrated and is not a probability that an item is safe or undamaged.

The local service now defaults to an 0.80 triage threshold. More conservatively, `QUALITY_MODEL_VALIDATED=false` causes **all** detections from the current unvalidated model to be marked UNCERTAIN and pending manual review, even above the threshold. For a subsequently validated model, a fresh verdict is also blocked when its fruit category lacks a damage class. The raw model quality is separately retained in `Detection.originalQuality`, with an uncertainty reason. Previous records are not silently rewritten. A real test image passed through the UI proxy, model, backend and database with `UNCERTAIN`, original `ROTTEN`, and `PENDING` review; no actual browser interaction was tested. Seven AI tests pass, including a mocked 54% fresh prediction, high-confidence unvalidated prediction, and missing-damage-class case. Manual review is requested in the image UI; a complete supervisor review UI is not implemented.

## Model and preprocessing

The six label IDs in the checkpoint exactly match the dataset YAML: 0 fresh_apple, 1 rotten_apple, 2 fresh_banana, 3 rotten_banana, 4 fresh_orange, 5 rotten_orange. There is no damaged class. The YOLO11n checkpoint was trained for 10 epochs at 416 pixels, batch 8, with training seed 42. Its SHA-256 is `e2a5151d0e04098ab3f82a09442c99dd9f7d0a58c58356ec3c5d383e015b0ddc`; the original is unchanged and an identical local backup exists at `ml/models/audit-baseline-e2a5151d.pt`.

JPEG/PNG contents are decoded and EXIF-transposed before inference. NMS uses an IoU threshold of 0.7; the detector receives boxes with confidence at least 0.05. Boxes below 0.05 do not appear as uncertain: the object may simply be missed. Previously inference used Ultralytics' implicit image size (640), while training and test used 416. Inference now explicitly uses 416. Result coordinates are clamped to [0,1], and mocked API tests verify normalized boxes and 0.54 confidence handling. The React overlay scales normalized coordinates with the displayed image, but actual browser resizing and the missing reported image were not visually re-tested.

## Evaluation on the existing test split

This is a repeat evaluation of 198 previously held-out images / 362 labeled objects. The test was used before this audit, and specimen/capture provenance is missing; it is **not an independent new dataset**. Apparent metrics may be inflated by related images and homogeneous acquisition, and there are no damaged-fruit examples. At Ultralytics' shared best mean-F1 operating point, macro precision 0.9734, macro recall 0.9982, F1 calculated from those macro values 0.9856, mAP50 0.9941 and mAP50–95 0.9747. AP used a 0.001 prediction floor, NMS IoU 0.7, and 416-pixel images. These are not the deployed 0.80 decision threshold.

| Class | Precision | Recall | F1 | AP50–95 | Test objects |
| --- | ---: | ---: | ---: | ---: | ---: |
| fresh apple | 0.9666 | 1.0000 | 0.9830 | 0.9890 | 46 |
| rotten apple | 0.9969 | 1.0000 | 0.9984 | 0.9950 | 23 |
| fresh banana | 0.9910 | 1.0000 | 0.9955 | 0.9661 | 87 |
| rotten banana | 0.9904 | 1.0000 | 0.9952 | 0.9333 | 88 |
| fresh orange | 0.9556 | 0.9891 | 0.9721 | 0.9697 | 92 |
| rotten orange | 0.9401 | 1.0000 | 0.9691 | 0.9950 | 26 |

The fixed-confidence 0.25 confusion matrix (matching IoU 0.45; rows predicted, columns ground truth) includes one rotten apple predicted as rotten orange, one missed fresh orange, and seven background false positives, four of them fresh orange. The lowest AP50–95 was rotten banana, while the lowest precision was rotten orange. At 0.80, the fixed-threshold matrix produced 358 true positives, 3 false positives, 4 false negatives, precision 0.9917, recall 0.9890 and F1 0.9903; low-score detections are counted as false negatives here but can still appear as UNCERTAIN in the application. The current application intentionally marks *all* outputs uncertain, so these are diagnostic classifier scores, not measured automatic-decision performance. Neither evaluation can measure damaged-as-fresh errors.

## Dataset and annotations

The split has 1,387 / 397 / 198 train/validation/test images. All 1,982 included files and 3,527 box conversions were checked; source label IDs and normalized box geometry matched their VOC annotations. This validates conversion, not whether a human-labeled object or box is correct. The underlying source has 3,202 images, 109 exact duplicate occurrences and no corrupt images in the previous audit. Within the selected subset, 105 exact-duplicate groups have nonidentical annotation sets; one contains the **same image** as both fresh apple (`773.jpg`) and rotten apple (`628.jpg`) in the training split. Review all conflicts rather than arbitrarily selecting one.

No exact SHA-256 duplicates and no cross-split dHash pairs at distance <=4 were found, consistent with the splitting algorithm. At distances 5–8 there are 2,095 cross-split candidate pairs (142, 404, 597, 952 respectively); dHash similarities are not proof of duplication and require visual review. No specimen/sequence metadata exists, so leakage by the same fruit or session cannot be excluded. Counts are imbalanced: 122 training rotten-apple boxes versus 551 fresh-banana boxes; the test split contains only 23 rotten-apple and 26 rotten-orange objects. 949 of 3,527 annotations are flagged truncated. No independent annotation review or negative/unrecognized fruit test set was available.

## Nine-class candidate and next steps

[TechTitanInnovations Fruit Detection v16](https://universe.roboflow.com/techtitaninnovations/fruit-detection-fwit9/dataset/16) lists CC BY 4.0 and object-detection labels for apple-defect, banana-defect and orange-defect, alongside ripe, rotten and unripe classes. Its page lists 5,163 images, 4,394 train, 769 validation and **no test set**. The meaning and counts of the defect labels, image provenance and suitability of mapping ripe to fresh require manual review; unripe must not automatically become fresh or damaged. The official download request encountered a Cloudflare challenge, so no dataset was acquired and no nine-class training was run. Do not infer defects from `normal` or invent bounding boxes.

After a legitimate export is available: audit its license, per-class coverage, boxes, class definitions, duplicates and overlap with existing data; establish capture/specimen-grouped splits and an independently collected labeled test set including subtle bruises, scratches, lighting changes, occlusion and unsupported fruit. Review the 105 duplicate conflicts. Only then prepare a nine-class candidate and evaluate false-fresh rates on damaged examples, class confusion, calibration, unsupported inputs, and threshold/review workload. A reasonable starting experiment is YOLO11n transfer learning at 640 pixels, 30–50 epochs, batch adjusted to hardware, patience 10, seeded group split and training-only realistic augmentation. Tune on validation only. Do not activate candidate weights without independent test results and review. No retraining was performed during this audit.

## Artifacts

- `docs/model-audit/evaluation.json`: aggregate and per-class metrics, exact confusion matrix.
- `docs/model-audit/evaluation/confusion_matrix.png`: plotted matrix.
- `docs/model-audit/threshold-080.json`: fixed-threshold counts.
- `docs/model-audit/split-audit.json`: split, label and near-duplicate audit.
- `docs/model-audit/duplicate-annotation-conflicts.json`: records to review.
