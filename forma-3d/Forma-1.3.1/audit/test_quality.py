import unittest,copy
from quality import status,validate
from pcbcompare import keys,classify
class Tests(unittest.TestCase):
 def test_illegal(self):
  for bad in [dict(qty=n) for n in [True,False,0,-1,1.3,'5']]+[dict(purchase=dict(qty=True))]+[dict(unit_cost_usd=n) for n in [True,float('nan'),float('inf'),-2,10**500]]+[dict(design_ref='cad/X'),dict(suppliers=[dict(name='A'),None])]:
   row=dict(id='2430',qty=1);row.update(bad)
   with self.subTest(bad=bad),self.assertRaisesRegex(ValueError,'row.yaml / 2430 / '+(r'suppliers\[1\]' if 'suppliers' in bad else '')):
    validate(row,'row.yaml',{'cad/x'})
 def test_status(self):
  self.assertEqual([status(r) for r in [{},{'unit_cost_usd':0},{'price_status':'quote'},{'included_in':'A'},{'unit_cost_usd':2}]],['missing','free','quote','included','priced'])
 def test_detect(self):
  a=classify('reports');self.assertEqual(5,len(a['keepout']))
  b=copy.deepcopy(a);b['keepout'].reverse()
  self.assertEqual(keys(a),keys(b))
  for field in ['sheet','rule','severity','pos']:
   b=copy.deepcopy(a);entry=b['keepout'][0]
   if field=='pos':entry['items'][0]['pos']['x']+=0.001
   else:entry[field]+='!'
   self.assertNotEqual(keys(a),keys(b))
if __name__=='__main__':unittest.main()
