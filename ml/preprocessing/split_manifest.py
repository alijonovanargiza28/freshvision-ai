"""Split CSV(path,label,group) by specimen/sequence. Reject duplicate leakage."""
import argparse, csv, hashlib, json, random, shutil
from collections import defaultdict, Counter
from pathlib import Path
from PIL import Image, ImageOps

def dhash(path):
    with Image.open(path) as img:
        image = ImageOps.grayscale(ImageOps.exif_transpose(img)).resize((9, 8))
        pixels = list(image.getdata())
        return sum((pixels[y*9+x] > pixels[y*9+x+1]) << (y*8+x) for y in range(8) for x in range(8))

def main():
    p=argparse.ArgumentParser(); p.add_argument('manifest',type=Path); p.add_argument('--output',type=Path,required=True); p.add_argument('--seed',type=int,default=42); p.add_argument('--near-distance',type=int,default=4); a=p.parse_args()
    if a.output.exists() and any(a.output.iterdir()): raise SystemExit('Output must be empty')
    with a.manifest.open(newline='',encoding='utf-8') as f: rows=list(csv.DictReader(f))
    if not rows or not {'path','label','group'} <= rows[0].keys(): raise SystemExit('Manifest must contain path,label,group')
    groups=defaultdict(list); hashes={}; fingerprints=[]
    for row in rows:
        path=(a.manifest.parent/row['path']).resolve(); label=row['label'].strip(); group=row['group'].strip()
        if not group or not label or not label.replace('_','').isalnum(): raise SystemExit('Invalid label or empty group')
        try:
            with Image.open(path) as img: img.verify()
            digest=hashlib.sha256(path.read_bytes()).hexdigest(); phash=dhash(path)
        except (OSError,ValueError) as e: raise SystemExit(f'Invalid image {path}: {e}')
        if digest in hashes: raise SystemExit(f'Duplicate images: {path}, {hashes[digest]}')
        hashes[digest]=path
        for other_hash,other_group,other_path in fingerprints:
            if group!=other_group and (phash ^ other_hash).bit_count() <= a.near_distance:
                raise SystemExit(f'Potential near duplicate in different groups: {path}, {other_path}; resolve grouping before split')
        fingerprints.append((phash,group,path)); groups[group].append((path,label))
    keys=list(groups); random.Random(a.seed).shuffle(keys)
    if len(keys)<3: raise SystemExit('At least three independent groups required')
    targets={'train':len(rows)*.7,'val':len(rows)*.2,'test':len(rows)*.1}; counts=Counter(); distribution=defaultdict(Counter)
    # Assign whole groups to the split furthest below its target; deterministic with the seed.
    for group in keys:
        split=min(targets,key=lambda s:counts[s]/targets[s]);
        for path,label in groups[group]:
            dest=a.output/split/label/(hashlib.sha256(str(path).encode()).hexdigest()[:12]+path.suffix.lower());dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,dest);counts[split]+=1;distribution[split][label]+=1
    if any(not counts[s] for s in targets): raise SystemExit('Insufficient group distribution; adjust groups and repeat')
    (a.output/'split-stats.json').write_text(json.dumps({'seed':a.seed,'counts':counts,'classes':distribution,'groups':len(groups),'note':'Group split, not class-stratified; review class balance.'},indent=2))
    print(json.dumps({'counts':counts,'groups':len(groups)},indent=2))
if __name__=='__main__': main()
