"""Host tests of the unmodified Android folder reader with in-memory SAF doubles.

Set ANDROID_JSON_JAR to an Android org.json jar and put JDK 17+ on PATH.
The picker UI and Android permission service are outside this host test.
"""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'Source/mango-mail/DeskFiles378.java'
JSON_JAR = os.environ.get('ANDROID_JSON_JAR')
DOUBLES = {
    'Uri': '''package android.net;
public class Uri {
    public final String raw;
    public String doc;
    private Uri(String s) {raw=s;}
    public static Uri parse(String s){return new Uri(s);}
    public String getScheme(){return raw.substring(0,raw.indexOf(':'));}
    public String toString(){return raw;}
}''',
    'DocumentsContract': '''package android.provider;
import android.net.Uri;
public class DocumentsContract {
    public static class Document {
        public static final String COLUMN_DOCUMENT_ID="id",COLUMN_DISPLAY_NAME="name",
            COLUMN_MIME_TYPE="mime",COLUMN_SIZE="size",MIME_TYPE_DIR="dir";
    }
    public static boolean isTreeUri(Uri u){return u.raw.contains("/tree/");}
    public static String getTreeDocumentId(Uri u){return u.raw.substring(u.raw.lastIndexOf('/')+1);}
    public static Uri buildChildDocumentsUriUsingTree(Uri u,String doc){
        Uri result=Uri.parse(u.raw);result.doc=doc;return result;
    }
    public static Uri buildDocumentUriUsingTree(Uri u,String doc){
        return buildChildDocumentsUriUsingTree(u,doc);
    }
}''',
    'Intent': '''package android.content;
public class Intent {public static final int FLAG_GRANT_READ_URI_PERMISSION=1;}''',
    'Context': '''package android.content;
public class Context {
    public final ContentResolver resolver=new ContentResolver();
    public final SharedPreferences prefs=new SharedPreferences();
    public static final int MODE_PRIVATE=0;
    public ContentResolver getContentResolver(){return resolver;}
    public SharedPreferences getSharedPreferences(String name,int mode){
        if(!name.equals("desk378-trees")||mode!=MODE_PRIVATE)throw new AssertionError();
        return prefs;
    }
}''',
    'SharedPreferences': '''package android.content;
import java.util.*;
public class SharedPreferences {
    private final Map<String,String> values=new HashMap<>();
    public boolean fail;
    public String getString(String k,String d){return values.getOrDefault(k,d);}
    public Map<String,String> getAll(){return new HashMap<>(values);}
    public Editor edit(){return new Editor();}
    public class Editor {
        String key,value;
        public Editor putString(String k,String v){key=k;value=v;return this;}
        public boolean commit(){if(fail)return false;values.put(key,value);return true;}
    }
}''',
    'Cursor': '''package android.database;
import java.util.*;
public class Cursor implements AutoCloseable {
    public static int active;
    private int i=-1;
    private final List<String[]> rows;
    public Cursor(List<String[]> rows){this.rows=rows;active++;}
    public boolean moveToNext(){return ++i<rows.size();}
    public String getString(int col){return rows.get(i)[col];}
    public long getLong(int col){return Long.parseLong(getString(col));}
    public boolean isNull(int col){return getString(col)==null;}
    public void close(){active--;}
}''',
    'Base64': '''package android.util;
public class Base64 {
    public static final int NO_WRAP=2;
    public static String encodeToString(byte[] src,int start,int len,int flags){
        if(flags!=NO_WRAP)throw new AssertionError();
        return java.util.Base64.getEncoder().encodeToString(java.util.Arrays.copyOfRange(src,start,start+len));
    }
}''',
    'ContentResolver': '''package android.content;
import android.database.Cursor;
import android.net.Uri;
import java.util.*;
import java.io.*;
public class ContentResolver {
    public final Set<String> granted=new HashSet<>();
    public final Map<String,List<String[]>> rows=new HashMap<>();
    public final Map<String,Integer> sizes=new HashMap<>();
    public int active;
    public void add(String parent,String id,String name,String mime,String size){
        rows.computeIfAbsent(parent,k->new ArrayList<>()).add(new String[]{id,name,mime,size});
    }
    public void takePersistableUriPermission(Uri tree,int mode){
        if(mode!=1)throw new AssertionError();
        granted.add(tree.raw);
    }
    public void releasePersistableUriPermission(Uri tree,int mode){
        if(mode!=1)throw new AssertionError();
        if(!granted.remove(tree.raw))throw new SecurityException();
    }
    private void check(Uri u){if(!granted.contains(u.raw))throw new SecurityException();}
    public Cursor query(Uri u,String[] cols,String a,String[] b,String c){
        check(u);
        if(!String.join(",",cols).equals("id,name,mime,size"))throw new AssertionError();
        if(u.doc.equals("missing"))return null;
        return new Cursor(rows.getOrDefault(u.doc,List.of()));
    }
    public InputStream openInputStream(Uri u){
        check(u);
        Integer size=sizes.get(u.doc);
        if(size==null)return null;
        active++;
        return new InputStream(){
            int n;
            public int read(){throw new AssertionError();}
            public int read(byte[] b,int pos,int max){
                if(size<0)return 0;
                if(n==size)return -1;
                int count=Math.min(997,Math.min(max,size-n));
                for(int i=0;i<count;i++)b[pos+i]=(byte)(n++ % 251);
                return count;
            }
            public void close(){active--;}
        };
    }
}''',
}
HARNESS = '''package app.mango.bridge;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import java.io.*;
import java.util.*;
import org.json.*;

public class CheckDesk {
    static final String A="local",B="b".repeat(32);
    static final int BLOCK=192*1024,MAX=32*1024*1024;
    static final Uri TREE=uri("primary:Работа");
    static Context ctx=new Context();
    static ContentResolver r=ctx.resolver;
    static DeskFiles378 desk=new DeskFiles378(ctx);
    static Uri uri(String id){return Uri.parse("content://provider/tree/"+id);}
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    interface Attempt {void run() throws Exception;}
    static void fails(Attempt a)throws Exception {
        try{a.run();throw new AssertionError("operation should fail");}
        catch(IOException|SecurityException|JSONException expected){}
    }
    static JSONObject call(String profile,String action,String id)throws Exception {
        return desk.command(profile,new JSONObject().put("action",action).put("id",id));
    }
    static JSONArray files(JSONObject j)throws Exception{return j.getJSONArray("files");}
    static JSONArray roots(JSONObject j)throws Exception{return j.getJSONArray("folders");}
    static JSONObject index(String profile)throws Exception{return call(profile,"list","");}
    static String key(JSONObject j)throws Exception{return j.getString("id");}
    static JSONObject first(JSONArray a)throws Exception{return a.getJSONObject(0);}

    static void selection()throws Exception {
        fails(()->desk.attach(A,Uri.parse("file:///tree/root")));
        fails(()->desk.attach(A,Uri.parse("content://provider/doc/root")));
        fails(()->desk.attach("not-a-profile",TREE));
        ctx.prefs.fail=true;
        fails(()->desk.attach(A,TREE));
        check(r.granted.isEmpty());
        ctx.prefs.fail=false;
        desk.attach(A,TREE);desk.attach(A,TREE);
        r.add("primary:Работа","sub","Отчёты","dir",null);
        r.add("primary:Работа","hidden",".temp","file","5");
        r.add("primary:Работа","long","x".repeat(256),"file","1");
        r.add("sub","data","акт/1.txt","text",null);
        r.add("sub","data","дубликат.txt","text","102");
        r.add("sub","primary:Работа","back","dir",null);
        JSONObject result=index(A);
        JSONObject root=first(roots(result)), record=first(files(result));
        check(roots(result).length()==1&&files(result).length()==1);
        check(root.getBoolean("available")&&!root.getBoolean("limited"));
        check(root.getString("name").equals("Работа"));
        check(record.getString("path").equals("Отчёты/акт_1.txt")&&record.getInt("size")==-1);
        check(key(root).equals(record.getString("folder")));
        check(!result.toString().contains("provider"));
        desk.close();desk=new DeskFiles378(ctx);
        fails(()->call(A,"read",key(record)));
        check(key(first(files(index(A)))).equals(key(record)));
        fails(()->call(A,"read",TREE.raw));
        fails(()->call(A,"write",key(record)));
    }
    static void profiles()throws Exception {
        desk.attach(A,TREE);
        r.add("primary:Работа","data","report.pdf","pdf","500000");
        r.sizes.put("data",500000);
        JSONObject indexA=index(A);
        String id=key(first(files(indexA))),folder=key(first(roots(indexA)));
        fails(()->call(B,"read",id));
        fails(()->call(B,"detach",folder));
        check(files(index(B)).length()==0);
        desk.attach(B,TREE);
        JSONObject indexB=index(B);
        String other=key(first(files(indexB))),second=key(first(roots(indexB)));
        check(!id.equals(other)&&!folder.equals(second));
        fails(()->call(B,"read",id));
        fails(()->call(A,"read",id));
        call(B,"read",other);check(r.active==1);
        fails(()->call(A,"more",other));
        index(A);check(r.active==0);
        call(A,"read",id);check(r.active==1);
        check(roots(call(A,"detach",folder)).length()==0);
        check(r.active==0&&r.granted.contains(TREE.raw));
        fails(()->call(A,"more",id));
        index(B);call(B,"read",other);call(B,"end",other);
        check(r.active==0);
        r.granted.clear(); // revoked through system settings
        fails(()->call(B,"read",other));
        JSONObject revoked=index(B);
        check(!first(roots(revoked)).getBoolean("available")&&files(revoked).length()==0);
        fails(()->call(B,"read",other));
        call(B,"detach",second);
        desk.attach(B,TREE);
        call(B,"detach",second);
        check(r.granted.isEmpty());
    }
    static void read(int size,String id)throws Exception {
        r.sizes.put("data",size);
        String action="read";
        int total=0;
        while(true){
            JSONObject part=call(A,action,id);
            byte[] bytes=Base64.getDecoder().decode(part.getString("data"));
            check(bytes.length<=BLOCK);
            for(byte b:bytes)check(b==(byte)(total++ % 251));
            if(part.getBoolean("done"))break;
            check(bytes.length==BLOCK);action="more";
        }
        check(total==size&&r.active==0);
        fails(()->call(A,"more",id));
    }
    static void chunks()throws Exception {
        desk.attach(A,TREE);
        r.add("primary:Работа","data","file.bin","text",null);
        String id=key(first(files(index(A))));
        fails(()->call(A,"read",id)); // provider returned null
        read(0,id);read(BLOCK,id);read(BLOCK*2+1,id);read(MAX,id);
        fails(()->read(MAX+1,id));
        fails(()->read(-1,id)); // zero progress
        check(r.active==0);
        read(3,id);
        r.sizes.put("data",BLOCK+1);
        call(A,"read",id);call(A,"read",id);
        check(r.active==1);desk.close();
        check(r.active==0);
    }
    static boolean limited(JSONObject data)throws Exception {
        JSONArray list=roots(data);
        for(int i=0;i<list.length();i++){
            JSONObject row=list.getJSONObject(i);
            if(row.getString("name").equals("Работа"))return row.getBoolean("limited");
        }
        throw new AssertionError();
    }
    static void limits()throws Exception {
        desk.attach(A,TREE);
        for(int i=0;i<7;i++)desk.attach(A,uri("extra"+i));
        check(desk.attach(A,TREE).getBoolean("ok"));
        check(desk.attach(A,uri("excess")).has("error")&&r.granted.size()==8);
        String home="primary:Работа";
        for(int i=0;i<501;i++)r.add(home,"data"+i,"file"+i,"text","2");
        JSONObject result=index(A);
        check(files(result).length()==500&&limited(result));
        r.rows.clear();
        for(int i=0;i<1501;i++)r.add(home,"hidden"+i,".tmp","text","0");
        check(limited(index(A)));
        r.rows.clear();
        for(int i=0;i<10;i++){
            r.add(home,"child"+i,"sub","dir",null);home="child"+i;
        }
        r.add(home,"deep","deep.txt","text","1");
        JSONObject deep=index(A);
        check(files(deep).length()==0&&limited(deep));
    }
    public static void main(String[] args)throws Exception{
        switch(args[0]){
        case "selection":selection();break;
        case "profiles":profiles();break;
        case "chunks":chunks();break;
        case "limits":limits();break;
        default:throw new IllegalArgumentException();
        }
        desk.close();
        check(r.active==0&&Cursor.active==0);
    }
}
'''

@unittest.skipUnless(JSON_JAR and shutil.which('javac') and shutil.which('java'),
                     'Requires JDK 17+ and ANDROID_JSON_JAR')
class AndroidDesk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.work = Path(tmp.name)
        cls.path = os.pathsep.join((str(cls.work),str(Path(JSON_JAR).resolve())))
        sources = []
        for name,code in {**DOUBLES,'CheckDesk':HARNESS}.items():
            path = cls.work/(name+'.java')
            path.write_text(code,encoding='utf-8')
            sources.append(str(path))
        subprocess.run(['javac','--release','17','-proc:none','-encoding','UTF-8','-classpath',cls.path,
                        '-d',str(cls.work),str(SOURCE),*sources],cwd=cls.work,check=True,timeout=45)

    def exercise(self, scenario):
        subprocess.run(['java','-Xmx96m','-classpath',self.path,'app.mango.bridge.CheckDesk',scenario],
                       cwd=self.work,check=True,timeout=30)

    def test_selection(self):self.exercise('selection')
    def test_profiles(self):self.exercise('profiles')
    def test_chunks(self):self.exercise('chunks')
    def test_limits(self):self.exercise('limits')


if __name__=='__main__':
    unittest.main()
