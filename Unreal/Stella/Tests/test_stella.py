import csv, configparser, json, sys, unittest
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Tools'))
import catalogue

class Stella(unittest.TestCase):
    def setUp(self):
        with (root/'Tools/DT_StellaVariants.csv').open(encoding='utf-8') as f:
            self.data=list(csv.DictReader(f))
    def test_catalogue(self):
        self.assertEqual(48,len(self.data))
        self.assertEqual(48,len({r['HeadMesh'] for r in self.data}))
        for i,r in enumerate(self.data,1):
            self.assertEqual(r['Name'],r['VariantID'])
            self.assertEqual(r['VariantID'],f'Stella_{i:02d}')
            mesh=f'SK_Stella_Head_{i:02d}'
            self.assertEqual(r['HeadMesh'],f'/Game/Characters/Stella/Heads/{mesh}.{mesh}')
            self.assertTrue(0<=float(r['MetallicTrimStrength'])<=1)
    def test_presets(self):
        for row,expected in zip(self.data,catalogue.rows(),strict=True):
            self.assertEqual(row['PrimaryRobeColour'],expected['PrimaryRobeColour'])
            self.assertEqual(row['Sign'],expected['Sign'])
        self.assertEqual(12,len({r['PrimaryRobeColour'] for r in self.data}))
        for sign in {r['Sign'] for r in self.data}:
            self.assertEqual({r['UnlockCondition'] for r in self.data if r['Sign']==sign},{'Default','Bazaar','Zodiac','Mars'})
        self.assertEqual({1,2,3,4},{int(r['RequiredMilestones']) for r in self.data if r['UnlockCondition']=='Mars'})
    def test_charm_catalogue(self):
        shared=json.loads((root.parents[1]/'src/room/stellaCatalogue.json').read_text(encoding='utf-8'))
        expected=[r['DisplayName'] for r in shared['charms']]
        with (root/'Tools/DT_StellaCharms.csv').open(encoding='utf-8') as f:
            items=list(csv.DictReader(f))
        self.assertEqual(len(items),36)
        self.assertEqual(len({r['Mesh'] for r in items}),36)
        for i,r in enumerate(items):
            sign,variant=divmod(i,3)
            mesh=f'SM_Stella_Charm_{sign:02d}_{variant}'
            self.assertEqual(r['Name'],f'Charm_{sign:02d}_{variant}')
            self.assertEqual(r['CharmID'],f'{sign}.{variant}')
            self.assertEqual(r['DisplayName'],expected[i])
            self.assertEqual(r['Mesh'],f'/Game/Characters/Stella/Charms/{mesh}.{mesh}')
            self.assertEqual((int(r['Sign']),int(r['Variant'])),(sign,variant))
    def test_robe_catalogue(self):
        shared=json.loads((root.parents[1]/'src/room/stellaCatalogue.json').read_text(encoding='utf-8'))
        with (root/'Tools/DT_StellaRobes.csv').open(encoding='utf-8') as f:
            rows=list(csv.DictReader(f))
        self.assertEqual(len(rows),12)
        for row,robe in zip(rows,shared['robes'],strict=True):
            self.assertEqual(row['RobeID'],robe['sign'])
            self.assertEqual(row['DisplayName'],robe['island'])
            self.assertEqual(row['PrimaryRobeColour'],catalogue.colour(robe['colour']))
            self.assertEqual(row['DefaultSunColour'],catalogue.colour(robe['defaultSunColour']))
    def test_settings(self):
        self.assertEqual(json.loads((root/'Stella.uproject').read_text())['EngineAssociation'],'5.8')
        config=configparser.ConfigParser()
        config.read(root/'Config/DefaultScalability.ini')
        for q in ('0','1','2','3','Cine'):
            section=config['GlobalIlluminationQuality@'+q]
            self.assertEqual(section.getint('r.Lumen.HardwareRayTracing'),int(q not in ('0','1')))
            self.assertEqual(section.getint('r.Lumen.DiffuseIndirect.Allow'),1)
    def test_tools_parse(self):
        for tool in (root/'Tools').glob('*.py'):
            compile(tool.read_text(encoding='utf-8'),str(tool),'exec')
if __name__=='__main__': unittest.main()
