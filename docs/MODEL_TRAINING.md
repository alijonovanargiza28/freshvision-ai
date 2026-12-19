# Training

An experimental 10-epoch YOLO11n run was completed on 2026-12-04; consult MODEL_CARD.md for the actual dataset, results and major limitations. The following commands support additional training. Acquire appropriately licensed, independently verified data and split by capture group before use. Do not create masks or boxes from classification labels. Install PyTorch, torchvision, Ultralytics and related dependencies in an isolated Python 3.11/3.12 environment.

Detection: `python ml/training/train_yolo.py --data path/to/data.yaml --task detect`. Segmentation: use `--task segment` only with real polygon or mask annotations. Classification: `python ml/training/train_classifier.py --data path/to/imagefolder`. The classifier expects separate `train` and `val` ImageFolder trees with identical classes.

Evaluate a trained detector with `python ml/evaluation/evaluate_yolo.py --weights path/to/best.pt --data path/to/data.yaml --output path/to/metrics.json`. The YOLO detection script was executed on the exploratory dataset; classifier and segmentation scripts remain unverified. They do not yet implement the complete requested metrics, notebooks, or deployment workflow.
