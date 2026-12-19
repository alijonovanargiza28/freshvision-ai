"""FreshVision inference API. A missing or incompatible model always fails closed."""
import asyncio
import base64
import io
import json
import os
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError

FRUITS = {"apple", "banana", "orange", "strawberry", "grape", "peach"}
QUALITIES = {"fresh", "damaged", "rotten"}
MAX_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", "10485760"))
# Provisional triage threshold, not a calibrated probability of freshness.
DEFAULT_QUALITY_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.80"))
if not 0.05 <= DEFAULT_QUALITY_THRESHOLD <= 1:
    raise ValueError("CONFIDENCE_THRESHOLD must be between 0.05 and 1")
INFERENCE_IMAGE_SIZE = int(os.getenv("INFERENCE_IMAGE_SIZE", "416"))
# Enable only after independent model validation and threshold calibration.
QUALITY_MODEL_VALIDATED = os.getenv("QUALITY_MODEL_VALIDATED", "false").lower() == "true"
MAX_PIXELS = 25_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
model = None
model_error = "No trained detector configured"
model_classes = []
lock = asyncio.Semaphore(int(os.getenv("MAX_CONCURRENT_INFERENCE", "1")))

def parse_label(name):
    parts = str(name).lower().split("_", 1)
    if len(parts) != 2 or parts[0] not in QUALITIES or parts[1] not in FRUITS:
        return None
    return parts[0], parts[1]

@asynccontextmanager
async def lifespan(app):
    global model, model_error, model_classes
    path = os.getenv("MODEL_WEIGHTS", "")
    if path:
        try:
            from ultralytics import YOLO
            if not Path(path).is_file():
                raise ValueError("Configured model file does not exist")
            candidate = YOLO(path)
            if candidate.task != "detect":
                raise ValueError("Configured model must be a detection model")
            names = candidate.names
            labels = list(names.values()) if isinstance(names, dict) else list(names)
            if not labels or any(parse_label(label) is None for label in labels):
                raise ValueError("All model labels must use supported quality_fruit names")
            model, model_classes, model_error = candidate, labels, None
        except Exception as exc:
            model_error = f"Model unavailable: {type(exc).__name__}"
    yield

app = FastAPI(title="FreshVision AI inference", version="0.1.0", lifespan=lifespan)

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/ready")
def ready():
    if model is None:
        raise HTTPException(503, detail=model_error)
    return {"status": "ready"}

@app.get("/model/info")
def info():
    return {"available": model is not None, "version": os.getenv("MODEL_VERSION", "unconfigured"), "supportedClasses": model_classes, "segmentationAvailable": False, "limitation": "Visible appearance does not establish internal freshness, microbiological safety, or suitability for consumption."}

@app.get("/model/metrics")
def metrics():
    path = os.getenv("MODEL_METRICS_PATH", "")
    if not path:
        return {"available": False, "reason": "No evaluation artifact configured"}
    try:
        artifact = json.loads(Path(path).read_text())
        if not isinstance(artifact, dict) or not isinstance(artifact.get("metrics"), dict):
            raise ValueError("Invalid evaluation artifact")
        return {"available": True, "artifact": artifact}
    except (OSError, ValueError, json.JSONDecodeError):
        return {"available": False, "reason": "Evaluation artifact unavailable or invalid"}

async def read_image(file):
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(415, "Only JPEG, PNG and WebP are supported")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image exceeds upload limit")
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.format != {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[file.content_type] or im.width * im.height > MAX_PIXELS:
                raise ValueError("Invalid image format or dimensions")
            im.load()
            return ImageOps.exif_transpose(im).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Invalid or corrupted image")

def run_detection(image, threshold):
    started = time.perf_counter()
    # Retain low-confidence boxes for review; do not silently count them as fresh.
    results = model.predict(image, conf=0.05, iou=0.7, imgsz=INFERENCE_IMAGE_SIZE, verbose=False)[0]
    width, height = image.size
    detections = []
    summary = dict.fromkeys(("fresh", "damaged", "rotten", "uncertain"), 0)
    for box in results.boxes:
        score = float(box.conf[0])
        label = model.names[int(box.cls[0])]
        quality, fruit = parse_label(label)
        reason = None
        if score < threshold:
            reason = "low_confidence"
        elif not QUALITY_MODEL_VALIDATED:
            reason = "model_not_independently_validated"
        elif quality == "fresh" and f"damaged_{fruit}" not in {str(n).lower() for n in (model.names.values() if isinstance(model.names, dict) else model.names)}:
            reason = "damage_class_not_supported"
        status = "uncertain" if reason else quality
        x1, y1, x2, y2 = (float(v) for v in box.xyxy[0])
        bbox = [max(0., min(1., x1 / width)), max(0., min(1., y1 / height)), max(0., min(1., x2 / width)), max(0., min(1., y2 / height))]
        summary[status] += 1
        detections.append({"fruitType": fruit, "quality": status, "rawQuality": quality, "uncertaintyReason": reason, "confidence": score, "boundingBox": bbox})
    return {"inspectionId": str(uuid.uuid4()), "modelVersion": os.getenv("MODEL_VERSION", "unconfigured"), "inferenceTimeMs": round((time.perf_counter()-started)*1000, 2), "totalFruits": len(detections), "summary": summary, "detections": detections}

def annotate_image(image, detections):
    annotated = image.copy()
    draw = ImageDraw.Draw(annotated)
    width, height = image.size
    for detection in detections:
        x1, y1, x2, y2 = detection["boundingBox"]
        box = (int(x1 * width), int(y1 * height), int(x2 * width), int(y2 * height))
        draw.rectangle(box, outline="orange", width=max(2, min(width, height) // 250))
        label = f'{detection["fruitType"]} {detection["quality"]} {detection["confidence"]:.0%}'
        draw.text((box[0], max(0, box[1] - 14)), label, fill="orange", stroke_width=1, stroke_fill="black")
    output = io.BytesIO()
    annotated.save(output, format="JPEG", quality=88)
    return base64.b64encode(output.getvalue()).decode("ascii")

@app.post("/predict/image")
async def predict_image(file: Annotated[UploadFile, File()], threshold: float = Query(DEFAULT_QUALITY_THRESHOLD, ge=0.05, le=1), annotated: bool = False):
    image = await read_image(file)
    if model is None:
        raise HTTPException(503, detail=model_error)
    async with lock:
        result = await asyncio.to_thread(run_detection, image, threshold)
        if annotated:
            result["annotatedImageBase64"] = await asyncio.to_thread(annotate_image, image, result["detections"])
        return result

@app.post("/predict/frame")
async def predict_frame(file: Annotated[UploadFile, File()], threshold: float = Query(DEFAULT_QUALITY_THRESHOLD, ge=0.05, le=1)):
    return await predict_image(file, threshold)

@app.post("/predict/segment")
async def segment():
    raise HTTPException(503, "No verified segmentation model is configured")
