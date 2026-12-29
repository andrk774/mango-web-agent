package app.mango.bridge;

import java.io.*;
import java.util.Arrays;
import java.util.Base64;

public final class GuardPayloadTest {
    private static void assertTrue(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    public static void main(String[] args) throws Exception {
        File dir=java.nio.file.Files.createTempDirectory("guard-test").toFile();
        try {
            GuardPayload p=new GuardPayload();
            for (String bad : new String[]{null,"",".json",".hidden.bin","../escape.bin","file.apk","bad.cmd","empty.","noext"})
                assertTrue(!p.begin(dir,bad,1));
            assertTrue(!p.begin(dir,"huge.bin",32*1024*1024+1));
            assertTrue(!p.begin(dir,"negative.bin",-1));
            assertTrue(p.begin(dir,"empty.bin",0));
            assertTrue(p.seal() && !p.append(""));
            p.close();
            byte[] part=new byte[96*1024];
            Arrays.fill(part,(byte)97);
            String encoded=Base64.getEncoder().encodeToString(part);
            assertTrue(p.begin(dir,"Резервная копия.json",part.length+1));
            assertTrue(dir.list().length==0);
            assertTrue(!p.begin(dir,"second.json",5));
            assertTrue(!p.append("@!#") && !p.append(encoded+"AAAA"));
            assertTrue(!p.append("YQ=="));
            assertTrue(p.append(encoded) && !p.seal());
            assertTrue(!p.append(encoded) && p.append("YQ=="));
            assertTrue(!p.append("YQ==") && p.seal() && !p.seal());
            ByteArrayOutputStream copy=new ByteArrayOutputStream();
            p.writeTo(copy);
            byte[] all=copy.toByteArray();
            assertTrue(all.length==part.length+1);
            for(byte b:all)assertTrue(b==97);
            p.close();
            assertTrue(p.begin(dir,"large.bin",32*1024*1024));
            p.close();
            assertTrue(dir.list().length==0);
            System.out.println("PASS native guard staging, limits, truncation, invalid names, byte equality, cleanup");
        } finally {
            dir.delete();
        }
    }
}
