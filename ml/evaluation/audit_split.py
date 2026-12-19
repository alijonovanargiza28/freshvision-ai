"""Audit split hashes and conversions; perceptual matches are candidates, not proof."""
import collections, hashlib, json, xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image, ImageOps
root=Path('ml/datasets/exploratory-yolo');source=Path('ml/datasets/Fruit-freshness-detection-dataset-main'); rows=[];errors=[];counts=collections.Counter();dims=collections.Counter(); truncated=0; difficult=0
names=['fresh_apple','rotten_apple','fresh_banana','rotten_banana','fresh_orange','rotten_orange']
for split in ('train','val','test'):
 for image in sorted((root/'images'/split).glob('*')):
  if not image.is_file():continue
  label=root/'labels'/split/(image.stem+'.txt');xml=source/'Annotations'/(image.stem+'.xml')
  try:
   with Image.open(image) as im:
    im.load(); w,h=im.size; dims[(w,h)]+=1; im=ImageOps.grayscale(ImageOps.exif_transpose(im)).resize((9,8));p=list(im.getdata());dh=sum((p[y*9+x]>p[y*9+x+1])<<(y*8+x) for y in range(8) for x in range(8))
   gt=ET.parse(xml).getroot(); objs=gt.findall('object'); actual=[line.split() for line in label.read_text().splitlines() if line.strip()]
   if len(objs)!=len(actual): raise ValueError('object count mismatch')
   for o,a in zip(objs,actual):
    name=o.findtext('name');ci=int(a[0]);v=list(map(float,a[1:]));counts[(split,name)]+=1
    if ci>=len(names) or names[ci]!=name: raise ValueError('class mismatch')
    b=o.find('bndbox');x1,y1,x2,y2=(float(b.findtext(k)) for k in ('xmin','ymin','xmax','ymax')); exp=[(x1+x2)/(2*w),(y1+y2)/(2*h),(x2-x1)/w,(y2-y1)/h]
    if len(v)!=4 or any(abs(a-b)>1e-7 for a,b in zip(v,exp)):raise ValueError('box conversion mismatch')
    truncated+=o.findtext('truncated')=='1';difficult+=o.findtext('difficult')=='1'
   digest=hashlib.sha256(image.read_bytes()).hexdigest();rows.append({'path':str(image),'split':split,'sha':digest,'dh':dh,'label':label.read_text()})
  except Exception as e:errors.append(f'{image}: {e}')
exact=collections.defaultdict(list)
for r in rows:exact[r['sha']].append(r)
cross_exact=[g for g in exact.values() if len({r['split'] for r in g})>1]
conflicts=[g for g in exact.values() if len({r['label'] for r in g})>1]
near=collections.Counter();samples=[]
for i,r in enumerate(rows):
 for s in rows[:i]:
  if r['split']==s['split']:continue
  distance=(r['dh']^s['dh']).bit_count()
  if distance<=8:
   near[str(distance)]+=1
   if len(samples)<30:samples.append({'distance':distance,'a':r['path'],'b':s['path']})
report={'images':len(rows),'images_by_split':dict(collections.Counter(r['split'] for r in rows)),'object_counts_by_split':{f'{s}:{n}':v for (s,n),v in counts.items()},'conversion_errors':errors,'exact_duplicate_groups_within_subset':sum(len(g)>1 for g in exact.values()),'exact_duplicate_groups_cross_split':len(cross_exact),'duplicate_hash_groups_with_different_label_text':len(conflicts),'cross_split_dhash_pairs_by_distance_0_to_8':dict(sorted(near.items(),key=lambda x:int(x[0]))),'near_duplicate_candidate_examples':samples,'truncated_objects':truncated,'difficult_objects':difficult,'unique_dimensions':len(dims),'limitations':'dHash collisions and near matches are only candidates; no specimen or sequence metadata is available.'}
Path('docs/model-audit/split-audit.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ('near_duplicate_candidate_examples','conversion_errors')},indent=2));print('conversion errors',len(errors))
