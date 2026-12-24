"""Build an installable VSIX without marketplace publishing or a Node toolchain."""

from pathlib import Path
import json
import zipfile
import xml.etree.ElementTree as ET

here = Path(__file__).resolve().parent
package = json.loads((here / "package.json").read_text())
target = here.parent / "work" / ("Mango-Code-" + package["version"] + ".vsix")
target.parent.mkdir(exist_ok=True)
manifest = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
<Metadata>
<Identity Language="en-US" Id="{package["name"]}" Version="{package["version"]}" Publisher="{package["publisher"]}" />
<DisplayName>{package["displayName"]}</DisplayName>
<Description xml:space="preserve">{package["description"]}</Description>
<Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="{package["engines"]["vscode"]}" /></Properties>
<Categories>Programming Languages</Categories>
</Metadata>
<Installation><InstallationTarget Id="Microsoft.VisualStudio.Code" /></Installation>
<Dependencies/>
<Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/></Assets>
</PackageManifest>"""
content = """<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="json" ContentType="application/json"/>
<Default Extension="vsixmanifest" ContentType="text/xml"/>
<Default Extension="cjs" ContentType="application/javascript"/>
<Default Extension="md" ContentType="text/markdown"/>
<Default Extension="txt" ContentType="text/plain"/>
</Types>"""
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("extension.vsixmanifest", manifest)
    z.writestr("[Content_Types].xml", content)
    for name in ["package.json", "extension.cjs", "client.cjs", "README.md"]:
        z.write(here / name, "extension/" + name)
    z.write(here.parent / "LICENSE", "extension/LICENSE.txt")
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
    ET.fromstring(z.read("extension.vsixmanifest"))
    ET.fromstring(z.read("[Content_Types].xml"))
    assert json.loads(z.read("extension/package.json")) == package
    assert z.read("extension/extension.cjs") == (here / "extension.cjs").read_bytes()
print(target)
