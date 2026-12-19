"""Train only on a manually annotated YOLO dataset; never invent annotations."""
import argparse
from ultralytics import YOLO

p = argparse.ArgumentParser()
p.add_argument("--data", required=True, help="YOLO dataset YAML")
p.add_argument("--task", choices=["detect", "segment"], default="detect")
p.add_argument("--epochs", type=int, default=40)
p.add_argument("--batch", type=int, default=-1)
p.add_argument("--imgsz", type=int, default=640)
p.add_argument("--device", default=None)
p.add_argument("--resume", default=None, help="Path to a previous last.pt")
a = p.parse_args()
model = YOLO(a.resume or ("yolo11n-seg.pt" if a.task == "segment" else "yolo11n.pt"))
model.train(data=a.data, epochs=a.epochs, batch=a.batch, imgsz=a.imgsz, device=a.device, patience=10, seed=42, deterministic=True, resume=bool(a.resume), project="ml/experiments", name=a.task)
