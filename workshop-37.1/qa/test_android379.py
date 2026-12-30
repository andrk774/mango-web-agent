"""Run the native monitor and scratch classes on a JVM with android-json and OS doubles.

Requires JDK 17+ and ANDROID_JSON_JAR. No emulator or device APIs are invoked.
"""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SRC = Path(__file__).resolve().parents[1] / 'Source/mango-mail'
JSON_JAR = os.environ.get('ANDROID_JSON_JAR')

STUBS = {
    'Process': '''package android.os;
public class Process {
    public static long cpu=1500;
    public static long getElapsedCpuTime(){return cpu;}
    public static int myPid(){return 17;}
    public static int myUid(){return 10001;}
}''',
    'Debug': '''package android.os;
public class Debug {
    public static long getPss(){return 100;}
}''',
    'SystemClock': '''package android.os;
public class SystemClock {
    public static long time=250000;
    public static long elapsedRealtime(){return time;}
}''',
    'StatFs': '''package android.os;
public class StatFs {
    public StatFs(String path){}
    public long getTotalBytes(){return 9000000000L;}
    public long getAvailableBytes(){return 1000000000L;}
}''',
    'TrafficStats': '''package android.net;
public class TrafficStats {
    public static long rx=100,tx=250;
    public static long getUidRxBytes(int id){if(id!=10001)throw new AssertionError();return rx;}
    public static long getUidTxBytes(int id){if(id!=10001)throw new AssertionError();return tx;}
}''',
    'Context': '''package android.content;
public class Context {
    public android.app.ActivityManager manager = new android.app.ActivityManager();
    public <T> T getSystemService(Class<T> type){return type.cast(manager);}
    public java.io.File getFilesDir(){return new java.io.File(".");}
}''',
    'Application': '''package android.app;
public class Application {
    public static String getProcessName(){return "app.mango.post";}
}''',
    'ActivityManager': '''package android.app;
public class ActivityManager {
    public static class MemoryInfo {
        public long totalMem,availMem;
        public boolean lowMemory;
    }
    public void getMemoryInfo(MemoryInfo r){r.totalMem=16000000000L;r.availMem=5000000000L;}
    public static class RunningAppProcessInfo {
        public int pid,uid;
        public String processName;
        public RunningAppProcessInfo(int pid,int uid,String name){
            this.pid=pid;this.uid=uid;this.processName=name;
        }
    }
    public java.util.List<RunningAppProcessInfo> getRunningAppProcesses(){
        return java.util.List.of(new RunningAppProcessInfo(17,10001,"app.mango.post"),
            new RunningAppProcessInfo(18,10001,"app.mango.post:worker"),
            new RunningAppProcessInfo(19,10002,"unrelated"));
    }
}''',
    'OsConstants': '''package android.system;
public class OsConstants {
    public static boolean S_ISREG(int mode){return mode==1;}
}''',
    'StructStat': '''package android.system;
public class StructStat {
    public int st_mode;
    public long st_size,st_nlink,st_ino,st_dev,st_mtime,st_ctime;
}''',
    'Os': '''package android.system;
import java.nio.file.*;
import java.nio.file.attribute.*;
public class Os {
    public static StructStat lstat(String path)throws Exception {
        Path name=Path.of(path);
        BasicFileAttributes a=Files.readAttributes(name,BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS);
        StructStat s=new StructStat();
        s.st_mode=a.isRegularFile()?1:0;
        s.st_nlink=(int)Files.getAttribute(name,"unix:nlink",LinkOption.NOFOLLOW_LINKS);
        s.st_dev=1;
        s.st_ino=(long)Files.getAttribute(name,"unix:ino",LinkOption.NOFOLLOW_LINKS);
        s.st_size=a.size();
        s.st_ctime=10;
        s.st_mtime=a.lastModifiedTime().toMillis()/1000;
        return s;
    }
}''',
}

HARNESS = '''package app.mango.bridge;
import android.content.Context;
import android.net.TrafficStats;
import android.os.SystemClock;
import org.json.*;
import java.nio.file.*;
import java.nio.file.attribute.FileTime;

public class Native379 {
    static final String A="local", B="a".repeat(32);
    static final FileTime old=FileTime.fromMillis(System.currentTimeMillis()-2*86400000L);
    static Path stale(Path dir,String name)throws Exception {
        return Files.setLastModifiedTime(Files.writeString(dir.resolve(name),"content"),old);
    }
    static JSONObject preview(Scratch379 s)throws Exception {
        JSONObject r=s.command(A,new JSONObject().put("action","cachePreview"));
        assert r.getBoolean("supported");
        assert r.getJSONArray("items").length()==1 : r;
        return r.getJSONArray("items").getJSONObject(0);
    }
    static JSONObject clean(Scratch379 s,String who,String... keys)throws Exception {
        return s.command(who,new JSONObject().put("action","cacheClean").put("ids",new JSONArray(keys)));
    }
    static void cleanTest(Path dir)throws Exception {
        Path outside=stale(dir,"mail.json");
        Path escaped=Files.createSymbolicLink(dir.resolve("motion-voice-1234.wav"),outside);
        Files.createDirectory(dir.resolve("mango-scan-1.part"));
        Path linked=stale(dir,"mango-scan-2.part");
        Files.createLink(dir.resolve("linked"),linked);
        Path recent=Files.writeString(dir.resolve("motion-render-12.part"),"active");
        Path target=stale(dir,"mango-scan-55.part");
        Path untouched=stale(dir,"mango-scan-fake.part");
        Scratch379 s=new Scratch379(dir.toFile());
        assert clean(s,A,"../mail.json").has("error");
        String k=preview(s).getString("id");
        assert clean(s,B,k).has("error");
        assert clean(s,A,k).has("error");
        k=preview(s).getString("id");
        assert clean(s,A,k,k).has("error");
        k=preview(s).getString("id");
        assert clean(s,A,k,"../mail.json").has("error");
        k=preview(s).getString("id");
        SystemClock.time+=300000;
        assert clean(s,A,k).has("error");
        k=preview(s).getString("id");
        Files.setLastModifiedTime(Files.writeString(target,"changed"),old);
        assert clean(s,A,k).getInt("count")==0;
        assert Files.readString(target).equals("changed");
        JSONObject item=preview(s);
        assert item.getString("name").equals("mango-scan-55.part");
        assert item.getLong("size")==7;
        k=item.getString("id");
        JSONObject ok=clean(s,A,k);
        assert ok.getInt("count")==1 && ok.getLong("bytes")==7;
        assert clean(s,A,k).has("error");
        assert !Files.exists(target) && Files.exists(recent) && Files.exists(untouched);
        assert Files.isSymbolicLink(escaped) && Files.exists(linked) && Files.exists(outside);
        System.out.println("PASS cache age, links, tokens, expiry, profile, changed contents, no recursion");
    }
    static void monitorTest()throws Exception {
        Monitor379 m=new Monitor379();
        Context c=new Context();
        JSONObject first=m.snapshot(c,A);
        assert first.getInt("processCount")==2 && !first.toString().contains("unrelated");
        assert first.getJSONArray("processes").getJSONObject(0).getLong("ram")==102400;
        assert first.getLong("ramUsed")==11000000000L && first.getLong("diskUsed")==8000000000L;
        assert first.isNull("cpu") && first.isNull("rxBps") && first.isNull("gpu");
        SystemClock.time+=2000;
        android.os.Process.cpu+=1000*Runtime.getRuntime().availableProcessors();
        TrafficStats.rx+=100;
        TrafficStats.tx+=50;
        JSONObject next=m.snapshot(c,A);
        assert next.getDouble("cpu")==50.0 && next.getLong("rxBps")==50 && next.getLong("txBps")==25;
        SystemClock.time+=1000;
        TrafficStats.rx=-1;
        assert m.snapshot(c,A).isNull("rxBps");
        SystemClock.time+=1000;
        assert m.snapshot(c,B).isNull("cpu");
        c.manager=null;
        SystemClock.time+=50000;
        JSONObject paused=m.snapshot(c,B);
        assert paused.isNull("cpu") && paused.isNull("ramUsed") && paused.getInt("processCount")==1;
        System.out.println("PASS process UID isolation, counters, unknown readings, large volumes, profile and pause");
    }
    public static void main(String[] args)throws Exception {
        monitorTest();
        cleanTest(Path.of(args[0]));
    }
}
'''


@unittest.skipUnless(JSON_JAR and shutil.which('javac') and shutil.which('java') and os.name == 'posix',
                     'Requires a POSIX host, JDK 17+ and ANDROID_JSON_JAR')
class Android379(unittest.TestCase):
    def test_native(self):
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td)
            inputs = [SRC / 'Monitor379.java', SRC / 'Scratch379.java']
            for name, code in {**STUBS, 'Native379': HARNESS}.items():
                item = tmp / (name + '.java')
                item.write_text(code, encoding='utf-8')
                inputs.append(item)
            cp = os.pathsep.join((td, str(Path(JSON_JAR).resolve())))
            subprocess.run(['javac', '--release', '17', '-encoding', 'UTF-8', '-cp', cp,
                            '-d', td, *inputs], check=True)
            cache = tmp / 'cache'
            cache.mkdir()
            subprocess.run(['java', '-ea', '-cp', cp, 'app.mango.bridge.Native379', cache], check=True)


if __name__ == '__main__':
    unittest.main()
