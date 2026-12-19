# Dataset research and requirements

No dataset has been downloaded or validated; all counts below are source-reported, not local statistics. Check current license and attribution before acquisition and use. Never derive detection boxes or defect masks from image-level labels.

| Source | Source-reported content | Annotation | License / limitations |
| --- | --- | --- | --- |
| [Fresh and Rotten Fruits](https://data.mendeley.com/datasets/bdd69gyhv8/1) | 3,200 images, fresh and rotten | Classification | Verify dataset license on source; damaged labels and detection boxes not established. |
| [Fruit freshness detection dataset](https://github.com/zijianchen98/Fruit-freshness-detection-dataset) | Apple, banana, orange; fresh, normal, rotten | Manual object annotations | Check repository license and count before use. Normal must not automatically be mapped to damaged. |
| [FruitSeg30](https://data.mendeley.com/datasets/vkht8pfsp3/1) | Fruit segmentation | Masks | Verify license and whether masks annotate defects rather than fruit outlines before use. |

Split by capture sequence or physical specimen before augmentation. Group near duplicates together across splits. Exact duplicate auditing is available in `ml/preprocessing/audit_images.py`. `split_manifest.py` splits whole capture groups and flags potential near duplicates; it is not class-stratified and has not been tested on a real dataset. `validate_yolo.py` checks existing YOLO boxes or polygons. Automated acquisition and full dataset validation remain unimplemented. Report class counts after acquisition; do not equate these sources with full 18-class coverage.

## Local audit, 2026-12-04

The Apache-2.0 [Fruit-freshness-detection-dataset](https://github.com/zijianchen98/Fruit-freshness-detection-dataset) was downloaded to the ignored `ml/datasets` directory. Archive SHA-256: `d60d311dfebba3a674469ca7bc8ff11af03c809cd0ae004c0b2cb16642de24b9`. The source contains 3,202 images and 3,202 parseable VOC XML annotations; all paired images were found. Image audit reported 3,093 unique readable files, 109 exact duplicate occurrences, and no corrupt files. The source has fresh, normal and rotten apple, banana and orange classes.

The exploratory converter excludes every image containing an unsupported or empty label, rather than treating `normal` as damaged or silently leaving unannotated objects. Its six supported classes contain 1,982 images and 3,527 bounding boxes: train 1,387, validation 397, test 198 images. It groups exact and similar perceptual hashes before splitting, and converted boxes passed the local validator. The source does not provide specimen or capture-sequence identifiers: group independence and representative deployment conditions cannot be verified, so reported test scores are exploratory and may be optimistic. No damaged, grape, strawberry, or peach detector was trained.

Mendeley's [Fresh and Rotten Fruits dataset](https://data.mendeley.com/datasets/bdd69gyhv8/1) and [FruitSeg30](https://data.mendeley.com/datasets/vkht8pfsp3/1) list CC BY 4.0; they have not been downloaded or audited in this run. FruitSeg30's descriptions establish fruit masks, not defect-region masks, so it must not be used as proof of damage segmentation.

## Nine-class damage candidate

[TechTitanInnovations Fruit Detection v16](https://universe.roboflow.com/techtitaninnovations/fruit-detection-fwit9/dataset/16) is listed as CC BY 4.0 and includes apple-defect, banana-defect and orange-defect detection classes. Its page describes 5,163 images and 85%/15% training/validation with no test images; it does not define defect severity or establish specimen/session provenance. Actual source annotations and label counts have not been downloaded or checked. The official export request returned a Cloudflare challenge in this environment. After legitimate access is provided, verify attribution, box quality, damaged-class definitions and overlap before preparing data; do not equate ripe with fresh or unripe with damaged without review. An independent labeled test set is still needed.

## Acquisition check, 2026-12-04

No newly supplied YOLOv11 archive was found in `ml/datasets/`. The previously identified Roboflow v16 export still needs a legitimate manual download. In a browser, open the [dataset version](https://universe.roboflow.com/techtitaninnovations/fruit-detection-fwit9/dataset/16), use its Download Dataset control, select a YOLOv11 export, accept any applicable license/account terms, and save the ZIP in `FreshVision-AI/ml/datasets/`. Do not share account credentials. Access and actual archive license/class semantics must be verified once provided. Separately collect independently captured, manually labeled images from different specimens and sessions for a locked test set.

Alternative [Mendeley dataset](https://data.mendeley.com/datasets/xkbjx8959c/1) describes classification images, not the required nine damage-detection classes, and lists CC BY-NC-ND 4.0; its augmented images do not establish independent specimens. [Zenodo fruit quality dataset](https://zenodo.org/records/17609211) describes quality classification rather than a verified nine-class bounding-box dataset. Neither has been acquired or audited and neither establishes suitability for detector training.
