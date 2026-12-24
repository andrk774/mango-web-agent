import json,FreeCAD,Part
rows=json.load(open('reports/occt.json'))
for r in rows:
 s=Part.read(r['file']);b=s.optimalBoundingBox(False)
 dims=[b.XLength,b.YLength,b.ZLength]
 diff=[round(a-b,6) for a,b in zip(r['dims'],dims)]
 print(r['file'],len(r['parts']),diff)
 r.update(freecad=dims,mmDifference=diff,freecadVersion=FreeCAD.Version()[:3],units='mm',axes='source XYZ',missingAttributes=['mass','material certainty'],isValid=s.isValid())
json.dump(rows,open('reports/comparison.json','w'),indent=2)
