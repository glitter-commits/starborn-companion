"""Generate the initial catalogue. Preserve artist edits by writing to a new path."""
import csv, re, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PRESETS=ROOT.parents[1]/"src/islands/robes.ts"
def colour(hexcode):
    def linear(v):
        s=v/255
        return s/12.92 if s<=0.04045 else ((s+.055)/1.055)**2.4
    rgb=[linear(v) for v in bytes.fromhex(hexcode.lstrip('#'))]
    return '(R=%.8f,G=%.8f,B=%.8f,A=1.0)'%tuple(rgb)
def rows():
    signs=re.findall(r'sign: "([a-z]+)", island: "[^"]+", colour: "(#[0-9a-f]{6})"',PRESETS.read_text(encoding='utf-8'))
    assert len(signs)==12
    for i,(sign,base) in enumerate(signs):
        for j,(label,rule,trim,glow,metal) in enumerate([
            ('Daybreak','Default','F1D3A2','FFF0D0',.35),
            ('Market silk','Bazaar','D8AA52','FFD68F',.82),
            ('Moon veil','Zodiac','C1C4EE','E2EEFF',.54),
            ('Emberlight','Mars','D58473','FFAD79',.69)]):
            n=f'{4*i+j+1:02d}'
            name='Stella_'+n
            mesh='SK_Stella_Head_'+n
            yield dict(Name=name,VariantID=name,DisplayName=f'{sign.title()} · {label}',
                HeadMesh=f'/Game/Characters/Stella/Heads/{mesh}.{mesh}',
                PrimaryRobeColour=colour(base),SecondaryTrimColour=colour(trim),AccentGlowColour=colour(glow),
                PatternTexture='None',MetallicTrimStrength=metal,HairTint=colour('FFFFFF'),EyeTint=colour('FFFFFF'),
                UnlockCondition=rule,Sign=sign,RequiredMilestones=i//3+1 if rule=='Mars' else 0)
if __name__=='__main__':
    with Path(sys.argv[1]).open('x',encoding='utf-8',newline='') as f:
        items=list(rows())
        w=csv.DictWriter(f,fieldnames=list(items[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(items)
