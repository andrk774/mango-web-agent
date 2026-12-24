set -eu
export HOME=$PWD/env KICAD9_SYMBOL_DIR=/usr/share/kicad/symbols KICAD9_FOOTPRINT_DIR=/usr/share/kicad/footprints
mkdir -p reports
kicad-cli version --format about > reports/kicad-version.txt
dpkg-query -W kicad kicad-symbols kicad-footprints >> reports/kicad-version.txt
fc-match Karla >> reports/kicad-version.txt
for f in pcb/*/*.kicad_pro; do
 p=${f%.kicad_pro}; n=${p##*/}
 kicad-cli sch erc --format json -o "reports/$n.erc.json" "$p.kicad_sch"
 kicad-cli pcb drc --format json -o "reports/$n.drc.json" "$p.kicad_pcb"
done
kicad-cli sch export netlist --format kicadxml -o reports/before.xml pcb/attach_pcb/QuiverAttachPCB.kicad_sch
