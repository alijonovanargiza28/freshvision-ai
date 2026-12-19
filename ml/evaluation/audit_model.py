"""Evaluate existing weights; never trains or modifies the checkpoint."""
import hashlib,json
from pathlib import Path
import numpy as np
from ultralytics import YOLO
weights=Path('ml/models/experimental-yolo11n.pt');out=Path('docs/model-audit');out.mkdir(parents=True,exist_ok=True)
model=YOLO(str(weights));print('Checkpoint labels:',model.names)
result=model.val(data=str(Path('ml/datasets/exploratory-yolo/data.yaml').resolve()),split='test',imgsz=416,device='mps',conf=0.001,iou=0.7,plots=True,project=str(out.resolve()),name='evaluation',exist_ok=True,verbose=False)
rows=[]
for index in range(len(result.box.ap_class_index)):
 p,r,ap50,ap=result.box.class_result(index); cls=int(result.box.ap_class_index[index]); rows.append({'class':model.names[cls], 'precision':float(p),'recall':float(r),'f1':float(2*p*r/(p+r)) if p+r else 0.0,'ap50':float(ap50),'ap50_95':float(ap)})
p,r=float(result.box.mp),float(result.box.mr)
matrix=result.confusion_matrix.matrix.astype(int)
report={'checkpoint_sha256':hashlib.sha256(weights.read_bytes()).hexdigest(),'classes':model.names,'split':'previously held-out test, used in earlier testing; capture provenance unknown','image_size':416,'nms_iou':0.7,'ap_confidence_floor':0.001,'precision_recall_note':'Ultralytics selects a shared best mean F1 operating point; these are not the 0.8 application threshold.', 'confusion_matrix_note':'Rows are predictions, columns are ground truth; background is last. Ultralytics confusion threshold 0.25 and IoU match 0.45.', 'metrics':{'precision':p,'recall':r,'f1_from_mean_precision_recall':2*p*r/(p+r) if p+r else 0.0,'mAP50':float(result.box.map50),'mAP50_95':float(result.box.map)},'per_class':rows,'confusion_matrix':matrix.tolist(),'confusion_labels':[*model.names.values(),'background'],'limitations':'No specimen/capture-sequence metadata, no damaged labels, and test set was previously used; no independent external validation.'}
(out/'evaluation.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
