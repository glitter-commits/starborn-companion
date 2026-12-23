"""Generate the initial catalogue. Preserve artist edits by writing to a new path."""
import csv, json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CATALOGUE=ROOT.parents[1]/"src/room/stellaCatalogue.json"
def colour(hexcode):
    def linear(v):
        s=v/255
        return s/12.92 if s<=0.04045 else ((s+.055)/1.055)**2.4
    rgb=[linear(v) for v in bytes.fromhex(hexcode.lstrip('#'))]
    return '(R=%.8f,G=%.8f,B=%.8f,A=1.0)'%tuple(rgb)
def rows():
    yield from json.loads(CATALOGUE.read_text(encoding="utf-8"))["heads"]
if __name__=='__main__':
    with Path(sys.argv[1]).open('x',encoding='utf-8',newline='') as f:
        items=list(rows())
        w=csv.DictWriter(f,fieldnames=list(items[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(items)
