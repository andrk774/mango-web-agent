set -eu
export HOME=$PWD/env KICAD9_SYMBOL_DIR=/usr/share/kicad/symbols KICAD9_FOOTPRINT_DIR=/usr/share/kicad/footprints
mkdir -p "$1"/can
cp -rL pcb/attach_pcb/. "$1"/can/
cd "$1"/can
python - <<'END'
import re,pathlib
p=pathlib.Path('QuiverAttachPCB.kicad_sch')
s=p.read_text()
for a,b in [('H','P'),('L','N')]:
 old='(label "CAN1_'+a+'"'
 assert s.count(old)==1
 s=s.replace(old,'(global_label "CAN1_'+b+'" (shape input)')
p.write_text(s)
END
kicad-cli sch export netlist --format kicadxml -o "$2/reports/after.xml" QuiverAttachPCB.kicad_sch
kicad-cli sch erc --format json -o "$2/reports/can-test.json" QuiverAttachPCB.kicad_sch
cd "$2"
python -c 'from pcbcompare import *;compare("reports/before.xml","reports/after.xml");print("netlist identical");print(Counter(i["type"] for s in json.load(open("reports/can-test.json"))["sheets"] for i in s["violations"]))'
