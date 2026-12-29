package app.mango.bridge;

import java.io.*;
import java.nio.file.*;
import java.util.*;

public class AvInput377Test {
    private static void check(boolean result){if (!result) throw new AssertionError();}
    public static void main(String[] args) throws Exception {
        File dir=Files.createTempDirectory("guard-input").toFile();
        AvInput377 in=new AvInput377();
        check(!in.begin(dir,1,32*1024*1024+1));
        check(!in.begin(dir,1,-1));
        check(in.begin(dir,1,6));
        check(!in.begin(dir,2,7));
        check(in.chunk(1,"YWJj"));
        check(!in.chunk(2,"ZA=="));
        check(in.take(2)==null);
        check(in.take(1)==null && dir.list().length==0);
        check(in.begin(dir,2,1) && !in.chunk(2,"YWJj"));
        check(in.begin(dir,3,64) && !in.chunk(3,"?"));
        check(in.begin(dir,4,64));
        in.abort(4);
        check(dir.list().length==0);
        byte[] data=new byte[1024*1024+1];
        new Random(4).nextBytes(data);
        check(in.begin(dir,5,data.length));
        for(int i=0;i<data.length;i+=49152) {
            byte[] part=Arrays.copyOfRange(data,i,Math.min(i+49152,data.length));
            check(in.chunk(5,Base64.getEncoder().encodeToString(part)));
        }
        File target=in.take(5);
        check(Arrays.equals(data,Files.readAllBytes(target.toPath())));
        check(target.delete());
        in.close();
        check(dir.delete());
        System.out.println("PASS 377 WebView chunk bounds, session, cancellation, binary roundtrip and cleanup");
    }
}
