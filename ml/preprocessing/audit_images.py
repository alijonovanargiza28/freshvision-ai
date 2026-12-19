"""Audit images without deleting originals or creating labels."""
import argparse, hashlib, json
from pathlib import Path
from PIL import Image
p = argparse.ArgumentParser()
p.add_argument("directory", type=Path)
a = p.parse_args()
seen, duplicates, corrupt, valid = {}, [], [], 0
for path in sorted(a.directory.rglob("*")):
    if path.suffix.lower() not in {".jpg", ".jpeg", ".png"}: continue
    try:
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        with Image.open(path) as im: im.verify()
        if digest in seen: duplicates.append([str(seen[digest]), str(path)])
        else: seen[digest] = path; valid += 1
    except (OSError, ValueError): corrupt.append(str(path))
print(json.dumps({"uniqueValid": valid, "exactDuplicates": duplicates, "corrupt": corrupt}, indent=2))
