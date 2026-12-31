"""Local checks for the 2.0 Android app, using a temporary 1.9-format mailbox."""
from pathlib import Path
import os
import re
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET

SOURCE = Path(__file__).resolve().parents[1] / "Source/mango-mail"
JSON_JAR = os.environ.get("ANDROID_JSON_JAR")

HARNESS = r'''
package app.mango.bridge;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

class Android380 {
    public static void main(String[] args) throws Exception {
        Path dir=Path.of(args[0]),path=dir.resolve("mail.json");
        String first="a".repeat(32), second="b".repeat(32);
        JSONObject old=new JSONObject()
            .put("last",first)
            .put("nodes",new JSONArray().put(new JSONObject().put("id",first).put("label","Тест")))
            .put("rows",new JSONArray().put(new JSONObject().put("kind","draft").put("body","Сохранить")))
            .put("acks",new JSONArray())
            .put("business373",new JSONObject().put(first,new JSONObject().put("cards",new JSONArray())));
        String bytes=new JSONObject().put("version",8).put("data",old).toString();
        Files.writeString(path,bytes);
        MailCore core=new MailCore(path.toFile(),"0".repeat(64));
        JSONObject state=core.perform(new JSONObject().put("op","load"));
        assert state.getInt("version")==8;
        assert Files.readString(path).equals(bytes);
        assert core.active("local") && !core.active(first);
        long epoch=core.profileEpoch();
        assert core.select("local") && core.profileEpoch()==epoch;
        assert core.select(first) && core.select("local") && core.profileEpoch()!=epoch;
        assert core.select(first) && core.active(first) && !core.active("local");
        assert !core.select(second) && !core.active(first) && !core.active(second);
        assert core.select("local") && !core.select("LOCAL");
        JSONObject save=new JSONObject().put("op","save").put("version",8).put("data",old);
        JSONObject incomplete=new JSONObject(old.toString()).put("nodes",new JSONArray());
        assert core.perform(save.put("data",incomplete)).has("error");
        assert Files.readString(path).equals(bytes);
        old.getJSONArray("nodes").put(new JSONObject().put("id",second).put("label","Офис"));
        assert core.perform(save.put("data",old)).getInt("version")==9;
        assert core.select(second) && core.active(second);
        assert core.perform(save).has("error"); // old version cannot overwrite the new one
        MailCore restart=new MailCore(path.toFile(),"0".repeat(64));
        assert restart.perform(new JSONObject().put("op","load")).getJSONObject("data").toString().equals(old.toString());
        assert restart.select(first) && restart.select(second);
        assert !Files.exists(dir.resolve("mail.json.pending"));

        String qr="mangobridge://hub/192.168.4.9/4980/"+"0".repeat(64)+"/"+"B".repeat(43);
        assert MailCore.validPair(qr);
        assert MailCore.validPair(qr.replace("192.168.4.9","172.31.0.2"));
        assert MailCore.validPair(qr.replace("192.168.4.9","10.50.2.15"));
        assert !MailCore.validPair(qr.replace("192.168.4.9","203.0.113.20"));
        assert !MailCore.validPair(qr.replace("4980","65536"));
        assert !MailCore.validPair(qr+" ") && !MailCore.validPair(null);

        try(GuardPayload p=new GuardPayload()){
            String name="Mango-Security.json";
            int max=4*1024*1024;
            assert !p.begin(dir.toFile(),name,max+1);
            assert p.begin(dir.toFile(),name,max) && p.mime.equals("application/json");
            byte[] content=new byte[max];Arrays.fill(content,(byte)32);
            content[0]='{';content[1]='}';
            for(int i=0;i<max;i+=96*1024){
                byte[] chunk=Arrays.copyOfRange(content,i,Math.min(i+96*1024,max));
                assert p.append(Base64.getEncoder().encodeToString(chunk));
            }
            assert p.seal();
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            p.writeTo(out);
            assert Arrays.equals(content,out.toByteArray());
        }
        System.out.println("PASS 1.9 mailbox, profile binding, interrupted saves, local QR, 4 MiB rule export");
    }
}
'''


class Android380(unittest.TestCase):
    def test_permissions_and_bundle(self):
        manifest = ET.parse(SOURCE / "AndroidManifest.xml")
        attr = "{http://schemas.android.com/apk/res/android}"
        self.assertEqual({s.get(attr+"name") for s in manifest.findall("uses-permission")},
                         {"android.permission.INTERNET", "android.permission.CAMERA"})
        for key in ("usesCleartextTraffic", "allowBackup"):
            self.assertEqual(manifest.find("application").get(attr+key), "false")
        html = (SOURCE / "assets/index.html").read_text()
        post = (SOURCE / "Post.java").read_text()
        assets = post.split("String[] ASSETS={")[1].split("};")[0]
        self.assertEqual(set(re.findall(r'(?:href|src)="([^"]+)"', html)) | {"index.html"},
                         set(re.findall(r'"([^"]+)"', assets)))
        for name in ("security380.js", "security380.css"):
            self.assertLess(html.index(name), html.index("guard376.js"))

    @unittest.skipUnless(JSON_JAR, "Set ANDROID_JSON_JAR to run the JVM checks")
    def test_native(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "Android380.java"
            src.write_text(HARNESS, encoding="utf-8")
            subprocess.run(["javac", "-proc:none", "--release", "17", "-encoding", "UTF-8", "-cp", JSON_JAR,
                            "-d", tmp, SOURCE/"MailCore.java", SOURCE/"GuardPayload.java",
                            SOURCE/"WorkshopWire.java", src], check=True)
            subprocess.run(["java", "-ea", "-cp", os.pathsep.join([tmp, JSON_JAR]),
                            "app.mango.bridge.Android380", tmp], check=True)


if __name__ == "__main__":
    unittest.main()
