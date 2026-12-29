package app.mango.bridge;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/** Only ACTION_OPEN_DOCUMENT_TREE results can grant a folder. Never accept a URI from JS. */
final class DeskFiles378 implements Closeable {
    private final ContentResolver resolver;
    private final SharedPreferences prefs;
    private final HashMap<String,Uri> files = new HashMap<>();
    private String indexedFor,readerKey;
    private InputStream input;
    private int count;
    private static final int GRANT=Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static final int MAX=32*1024*1024;
    DeskFiles378(Context c) {
        resolver=c.getContentResolver();
        prefs=c.getSharedPreferences("desk378-trees",Context.MODE_PRIVATE);
    }
    private static String token(String s) throws Exception {
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder out=new StringBuilder();
        for(int i=0;i<16;i++)out.append(String.format(Locale.ROOT,"%02x",hash[i]&255));
        return out.toString();
    }
    private JSONObject grants(String profile) throws Exception {
        if (!profile.matches("local|[a-f0-9]{32}"))throw new IOException();
        return new JSONObject(prefs.getString(profile,"{}"));
    }
    private void store(String profile,JSONObject grants) throws Exception {
        if(!prefs.edit().putString(profile,grants.toString()).commit())throw new IOException();
    }
    private void dropUnused(Uri tree) throws Exception {
        for(String p:prefs.getAll().keySet()) {
            JSONObject list=grants(p);
            for(Iterator<String> keys=list.keys();keys.hasNext();)
                if(tree.toString().equals(list.getString(keys.next())))return;
        }
        try{resolver.releasePersistableUriPermission(tree,GRANT);}catch(SecurityException ignored){}
    }
    synchronized JSONObject attach(String profile, Uri tree) throws Exception {
        if(!"content".equals(tree.getScheme())||!DocumentsContract.isTreeUri(tree))throw new IOException();
        JSONObject list=grants(profile);
        String id=token(profile+"/"+tree);
        if(list.length()>=8&&!list.has(id))return new JSONObject().put("error","Подключено восемь папок. Сначала отключите одну.");
        resolver.takePersistableUriPermission(tree,GRANT);
        try {store(profile,list.put(id,tree.toString()));}
        catch(Exception err){dropUnused(tree);throw err;}
        return new JSONObject().put("ok",true);
    }
    private JSONObject index(String profile,JSONObject list) throws Exception {
        close();
        indexedFor=profile;
        JSONArray roots=new JSONArray(),items=new JSONArray();
        for(Iterator<String> it=list.keys();it.hasNext();) {
            String fid=it.next();
            Uri tree=Uri.parse(list.getString(fid));
            String root=DocumentsContract.getTreeDocumentId(tree);
            String label=root.substring(Math.max(root.lastIndexOf('/'),root.lastIndexOf(':'))+1);
            JSONObject record=new JSONObject().put("id",fid).put("name",label.isEmpty()?"Папка":label)
                .put("available",false).put("limited",false);
            roots.put(record);
            Queue<String[]> pending=new ArrayDeque<>();
            pending.add(new String[]{root,"","0"});
            HashSet<String> visited=new HashSet<>();
            int seen=0;
            while(!pending.isEmpty() && seen<1500 && items.length()<500) {
                String[] job=pending.remove();
                if(!visited.add(job[0]))continue;
                int depth=Integer.parseInt(job[2]);
                Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,job[0]);
                try (Cursor c=resolver.query(children,new String[]{Document.COLUMN_DOCUMENT_ID,
                        Document.COLUMN_DISPLAY_NAME,Document.COLUMN_MIME_TYPE,Document.COLUMN_SIZE},null,null,null)) {
                    if(c==null)throw new IOException();
                    record.put("available",true);
                    while(c.moveToNext()) {
                        if(++seen>1500||items.length()>=500){record.put("limited",true);break;}
                        String doc=c.getString(0),name=c.getString(1);
                        if(doc==null||name==null||name.startsWith(".")||name.length()>255)continue;
                        name=name.replace('/','_');
                        String path=job[1]+name;
                        if(Document.MIME_TYPE_DIR.equals(c.getString(2))) {
                            if(depth<8)pending.add(new String[]{doc,path+"/",String.valueOf(depth+1)});
                            else record.put("limited",true);
                        } else {
                            String id=token(fid+"/"+doc);
                            if(files.containsKey(id))continue;
                            files.put(id,DocumentsContract.buildDocumentUriUsingTree(tree,doc));
                            items.put(new JSONObject().put("name",name).put("id",id).put("path",path)
                                .put("folder",fid).put("size",c.isNull(3)?-1:c.getLong(3)));
                        }
                    }
                }catch(RuntimeException | IOException e){record.put("limited",true);}
            }
            if(!pending.isEmpty())record.put("limited",true);
        }
        return new JSONObject().put("folders",roots).put("files",items);
    }
    private void end() {
        if(input!=null)try{input.close();}catch(IOException ignored){}
        input=null;readerKey=null;count=0;
    }
    @Override public synchronized void close(){end();files.clear();indexedFor=null;}
    synchronized JSONObject command(String profile,JSONObject req) throws Exception {
        JSONObject list=grants(profile);
        String op=req.getString("action"),id=req.optString("id");
        if("detach".equals(op)) {
            Uri tree=Uri.parse(list.getString(id));
            list.remove(id);
            store(profile,list);close();dropUnused(tree);
            return index(profile,list);
        }
        if("list".equals(op))return index(profile,list);
        if(!profile.equals(indexedFor)||!files.containsKey(id))throw new IOException();
        try {
            if("end".equals(op)){end();return new JSONObject();}
            if("read".equals(op)){
                end();
                input=resolver.openInputStream(files.get(id));
                readerKey=id;
            } else if(!"more".equals(op))throw new IOException();
            if(input==null||!id.equals(readerKey))throw new IOException();
            byte[] block=new byte[192*1024];
            int n=0;
            while(n<block.length) {
                int got=input.read(block,n,block.length-n);
                if(got<0)break;
                if(got==0||count+got>MAX)throw new IOException();
                n+=got;count+=got;
            }
            boolean done=n<block.length;
            if(done)end();
            return new JSONObject().put("done",done).put("data",android.util.Base64.encodeToString(block,0,n,android.util.Base64.NO_WRAP));
        } catch(Exception err){end();throw err;}
    }
}
