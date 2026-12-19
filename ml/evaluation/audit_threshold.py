"""Evaluate accepted predictions at the provisional decision threshold."""
import json
from pathlib import Path
from ultralytics import YOLO
model=YOLO('ml/models/experimental-yolo11n.pt')
r=model.val(data=str(Path('ml/datasets/exploratory-yolo/data.yaml').resolve()),split='test',imgsz=416,device='mps',conf=0.8,iou=0.7,plots=True,project=str(Path('docs/model-audit').resolve()),name='threshold-080',exist_ok=True,verbose=False)
m=r.confusion_matrix.matrix.astype(int);n=len(model.names);tp=int(sum(m[i,i] for i in range(n)));fp=int(m[:n,:].sum()-tp);fn=int(m[:,:n].sum()-tp)
p=tp/(tp+fp) if tp+fp else 0;rec=tp/(tp+fn) if tp+fn else 0
out={'threshold':0.8,'match_iou':0.45,'tp':tp,'fp':fp,'fn':fn,'precision':p,'recall':rec,'f1':2*p*rec/(p+rec) if p+rec else 0,'matrix':m.tolist(),'labels':[*model.names.values(),'background'],'note':'Counts at 0.8: nonaccepted low-confidence detections count as false negatives; they may still be presented as uncertain by the application. This held-out split is not independent external validation. Do not use the truncated-confidence run to calculate mAP.'}
Path('docs/model-audit/threshold-080.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
