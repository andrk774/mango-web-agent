"""Offline tests for document staging, without Android permissions or document providers."""
from pathlib import Path
import subprocess
import tempfile
import unittest

SOURCE = Path(__file__).resolve().parents[1] / "Source/mango-mail"

HARNESS = r'''
package app.mango.bridge;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;

final class Export381 {
    static final int MiB=1024*1024;
    static File directory;
    static void export(String name,String mime,byte[] input,boolean valid)throws Exception{
        try(GuardPayload stage=new GuardPayload()){
            assert stage.begin(directory,name,input.length);
            assert name.equals(stage.name)&&mime.equals(stage.mime);
            for(int at=0;at<input.length;at+=96*1024){
                byte[] chunk=Arrays.copyOfRange(input,at,Math.min(input.length,at+96*1024));
                assert stage.append(Base64.getEncoder().encodeToString(chunk));
            }
            assert stage.seal()==valid;
            if(valid){
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                stage.writeTo(out);
                assert Arrays.equals(out.toByteArray(),input);
            }
        }
        assert directory.list().length==0;
    }
    public static void main(String[] args)throws Exception{
        directory=new File(args[0],"staging");
        assert directory.mkdir();
        String docx="Mango-Document.docx";
        String word="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        String text="Тестовая запись\n";
        for(String name:List.of("Mango-Document.txt","Mango-Document-Report.txt")){
            export(name,"text/plain",text.getBytes(StandardCharsets.UTF_8),true);
            export(name,"text/plain","Я".repeat(MiB/2).getBytes(StandardCharsets.UTF_8),true);
            export(name,"text/plain",new byte[]{(byte)0xc2,0x20},false);
            try(GuardPayload p=new GuardPayload()){assert !p.begin(directory,name,MiB+1);}
        }
        ByteArrayOutputStream stream=new ByteArrayOutputStream();
        try(ZipOutputStream out=new ZipOutputStream(stream)){
            out.putNextEntry(new ZipEntry("word/document.xml"));
            out.write("<document/>".getBytes(StandardCharsets.UTF_8));
        }
        export(docx,word,stream.toByteArray(),true);
        export(docx,word,"short".getBytes(StandardCharsets.UTF_8),false);
        try(GuardPayload p=new GuardPayload()){
            assert !p.begin(directory,docx,4*MiB+1);
            assert !p.begin(directory,"other.docx",16);
            assert p.begin(directory,docx,4*MiB);
            assert !p.seal();
        }
        assert directory.list().length==0;
    }
}
'''


class Android381(unittest.TestCase):
    def test_load_order(self):
        html = (SOURCE / "assets/index.html").read_text()
        modules = ["guard-core376.js", "documents381.js", "guard-zip376.js", "guard376.js"]
        self.assertEqual(sorted(modules, key=html.index), modules)
        for path in ["assets/index.html", "Post.java", "build.sh"]:
            self.assertEqual((SOURCE / path).read_text().count("documents381.js"), 1)

    def test_native_transfer(self):
        with tempfile.TemporaryDirectory() as tmp:
            harness = Path(tmp) / "Export381.java"
            harness.write_text(HARNESS, encoding="utf-8")
            subprocess.run(["javac", "-proc:none", "--release", "17", "-encoding", "UTF-8",
                            "-d", tmp, SOURCE/"GuardPayload.java", harness], check=True)
            subprocess.run(["java", "-ea", "-cp", tmp, "app.mango.bridge.Export381", tmp], check=True)


if __name__ == "__main__":
    unittest.main()
