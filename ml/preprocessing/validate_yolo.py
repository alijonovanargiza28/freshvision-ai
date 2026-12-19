"""Validate existing YOLO bounding boxes or polygons; never create annotations."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('labels',type=Path);p.add_argument('--classes',type=int,required=True);p.add_argument('--segment',action='store_true');a=p.parse_args(); errors=[]; count=0
for file in a.labels.rglob('*.txt'):
 for line_no,line in enumerate(file.read_text().splitlines(),1):
  try:
   parts=line.split(); cls=int(parts[0]); coords=[float(x) for x in parts[1:]]
   if cls<0 or cls>=a.classes or any(not 0<=x<=1 for x in coords): raise ValueError('class or coordinate out of range')
   if a.segment:
    if len(coords)<6 or len(coords)%2: raise ValueError('polygon requires at least three points')
   elif len(coords)!=4 or coords[2]<=0 or coords[3]<=0 or coords[0]-coords[2]/2 < -1e-7 or coords[0]+coords[2]/2 > 1+1e-7 or coords[1]-coords[3]/2 < -1e-7 or coords[1]+coords[3]/2 > 1+1e-7: raise ValueError('invalid bounding box')
   count+=1
  except (ValueError,IndexError) as e: errors.append(f'{file}:{line_no}: {e}')
print('\n'.join(errors) if errors else f'Validated {count} annotations');raise SystemExit(bool(errors))
