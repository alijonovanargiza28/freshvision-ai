"""Evaluate actual detector weights on the configured held-out test split."""
import argparse
import json
from pathlib import Path
from ultralytics import YOLO
p=argparse.ArgumentParser()
p.add_argument('--weights',required=True);p.add_argument('--data',required=True);p.add_argument('--output',required=True);p.add_argument('--device',default=None);p.add_argument('--imgsz',type=int,default=640)
a=p.parse_args();model=YOLO(a.weights);result=model.val(data=a.data,split='test',device=a.device,imgsz=a.imgsz,plots=True)
output={'weights':Path(a.weights).name,'task':model.task,'split':'test','metrics':{str(k):float(v) for k,v in result.results_dict.items()},'classes':{str(k):v for k,v in model.names.items()},'limitations':'Dataset lacks specimen/capture-sequence provenance; reported test metrics may be optimistic.'}
if hasattr(result,'box'):
 output['perClassAP50to95']={model.names[int(index)]:float(ap) for index,ap in zip(result.box.ap_class_index,result.box.ap)}
Path(a.output).parent.mkdir(parents=True,exist_ok=True);Path(a.output).write_text(json.dumps(output,indent=2))
