"""Prepare an exploratory YOLO subset from supplied VOC data without relabeling normal fruit.
Perceptual grouping reduces near-duplicate leakage; missing capture provenance prevents a
claim of independent specimen/sequence splits. Outputs never overwrite existing data.
"""
import argparse, collections, hashlib, json, random, shutil, xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image, ImageOps

CLASSES=['fresh_apple','rotten_apple','fresh_banana','rotten_banana','fresh_orange','rotten_orange']
def dhash(im):
 p=list(ImageOps.grayscale(im).resize((9,8)).getdata())
 return sum((p[y*9+x]>p[y*9+x+1]) << (y*8+x) for y in range(8) for x in range(8))
def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('output',type=Path);p.add_argument('--seed',type=int,default=42);a=p.parse_args()
 if a.output.exists():raise SystemExit('Output already exists; choose another path')
 rows=[];issues=[];excluded=0; classcounts=collections.Counter(); exact={}
 for xml in sorted((a.source/'Annotations').glob('*.xml')):
  try:
   root=ET.parse(xml).getroot(); objects=root.findall('object'); labels=[x.findtext('name') for x in objects]
   if not labels or any(x not in CLASSES for x in labels):excluded+=1;continue
   image=a.source/'JPEGImages'/Path(root.findtext('filename')).name
   with Image.open(image) as im:
    im.load(); width,height=im.size; fingerprint=dhash(im)
   if (int(root.findtext('size/width')),int(root.findtext('size/height')))!=(width,height):raise ValueError('image dimensions differ from XML')
   lines=[]
   for obj,label in zip(objects,labels):
    b=obj.find('bndbox'); x1,y1,x2,y2=(float(b.findtext(v)) for v in ('xmin','ymin','xmax','ymax'))
    if not(0<=x1<x2<=width and 0<=y1<y2<=height):raise ValueError('invalid bounds')
    lines.append(f'{CLASSES.index(label)} {(x1+x2)/(2*width):.8f} {(y1+y2)/(2*height):.8f} {(x2-x1)/width:.8f} {(y2-y1)/height:.8f}');classcounts[label]+=1
   sha=hashlib.sha256(image.read_bytes()).hexdigest();rows.append((image,lines,fingerprint,sha))
  except Exception as e:issues.append(f'{xml.name}: {e}')
 # Connect exact and visually similar hashes. Unknown specimen provenance remains unresolved.
 parent=list(range(len(rows)))
 def find(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 def union(i,j):
  x,y=find(i),find(j)
  if x!=y:parent[x]=y
 for i,(_,_,h,sha) in enumerate(rows):
  if sha in exact:union(i,exact[sha])
  else:exact[sha]=i
  for j in range(i):
   if (h ^ rows[j][2]).bit_count()<=4:union(i,j)
 groups=collections.defaultdict(list)
 for i in range(len(rows)):groups[find(i)].append(i)
 g=list(groups.values());random.Random(a.seed).shuffle(g);targets={'train':.7*len(rows),'val':.2*len(rows),'test':.1*len(rows)};counts=collections.Counter();dist=collections.defaultdict(collections.Counter)
 for group in g:
  split=min(targets,key=lambda x:counts[x]/targets[x]);
  for i in group:
   image,lines,_,_=rows[i];out=a.output/'images'/split/image.name;out.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(image,out)
   label=a.output/'labels'/split/(image.stem+'.txt');label.parent.mkdir(parents=True,exist_ok=True);label.write_text('\n'.join(lines)+'\n');counts[split]+=1
   for line in lines:dist[split][CLASSES[int(line.split()[0])]]+=1
 report={'source':'zijianchen98/Fruit-freshness-detection-dataset','seed':a.seed,'classes':CLASSES,'source_images':len(list((a.source/'JPEGImages').glob('*'))),'excluded_unsupported_or_empty':excluded,'valid_images':len(rows),'invalid':issues,'object_counts':classcounts,'split_images':counts,'split_objects':dist,'perceptual_groups':len(groups),'limitations':'Capture sequence and specimen IDs unavailable; no claim of leakage-free or representative evaluation. Images containing normal labels excluded in full.'}
 (a.output/'stats.json').write_text(json.dumps(report,indent=2));(a.output/'data.yaml').write_text('path: '+str(a.output.resolve())+'\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n'+''.join(f'  {i}: {name}\n' for i,name in enumerate(CLASSES)));print(json.dumps(report,indent=2))
if __name__=='__main__':main()
