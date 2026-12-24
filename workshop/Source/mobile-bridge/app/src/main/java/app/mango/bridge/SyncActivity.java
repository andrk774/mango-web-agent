package app.mango.bridge;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Only these three embedded resources are exposed to the isolated WebView. */
public final class SyncActivity extends Activity {
    static final String PAGE="https://workshop.mango.invalid/";
    static final int LIMIT=13*1024*1024;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private AtomicFile identity,replica;
    private byte[] export;
    private volatile HttpsURLConnection current;
    private volatile boolean closed,foreground;
    private static String utf(byte[] b){return new String(b,StandardCharsets.UTF_8);}
    private static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    private void js(String s){
        runOnUiThread(()->{if(!closed&&web!=null&&web.getUrl()!=null&&(web.getUrl().equals(PAGE+"peer.html")||web.getUrl().equals(PAGE+"academy365.html")))web.evaluateJavascript(s,null);});
    }
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);
        identity=new AtomicFile(new File(getNoBackupFilesDir(),"mango36-binding.json"));
        replica=new AtomicFile(new File(getNoBackupFilesDir(),"mango36-project.json"));
        web=new WebView(this);WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String target=r.getUrl().toString();
                for(String f:new String[]{"peer.html","peer.js","peer.css","academy365.html","academy365.css","cards-core.js","academy365.js","ocr365/eng.traineddata.gz","ocr365/rus.traineddata.gz","ocr365/tesseract-core-lstm.wasm.js","ocr365/tesseract.min.js","ocr365/worker.min.js"}){
                    if((PAGE+f).equals(target)&&r.isForMainFrame()==f.endsWith(".html")){
                        try{return new WebResourceResponse(f.endsWith(".html")?"text/html":f.endsWith(".css")?"text/css":f.endsWith(".gz")?"application/gzip":"text/javascript",f.endsWith(".gz")?null:"UTF-8",getAssets().open("workshop/"+f));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Offline",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),2);}
                catch(Exception e){chooser=null;cb.onReceiveValue(null);}return true;
            }
        });
        web.addJavascriptInterface(new Native(),"MangoNative");
        if(android.os.Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
            v.setPadding(i.left,i.top,i.right,i.bottom);return android.view.WindowInsets.CONSUMED;
        });
        setContentView(web);web.loadUrl(PAGE+"peer.html");
    }
    @Override protected void onResume(){super.onResume();foreground=true;if(web!=null)web.onResume();}
    @Override protected void onPause(){foreground=false;if(web!=null)web.onPause();super.onPause();}
    @Override protected void onDestroy(){
        closed=true;HttpsURLConnection c=current;if(c!=null)c.disconnect();
        io.shutdown();if(chooser!=null)chooser.onReceiveValue(null);
        if(web!=null){web.removeJavascriptInterface("MangoNative");web.destroy();web=null;}
        super.onDestroy();
    }
    @Override protected void onActivityResult(int req,int res,Intent data){
        super.onActivityResult(req,res,data);
        Uri uri=res==RESULT_OK&&data!=null?data.getData():null;
        boolean picked=uri!=null&&"content".equals(uri.getScheme());
        if(req==1&&res==RESULT_OK&&data!=null){
            String raw=data.getStringExtra("pair");
            if(LocalLink.hub(raw))js("window.onScan("+JSONObject.quote(raw)+")");
        }else if(req==2&&chooser!=null){
            chooser.onReceiveValue(picked?new Uri[]{uri}:null);chooser=null;
        }else if(req==3){
            byte[] copy=export;export=null;
            if(picked&&copy!=null)io.execute(()->{
                try(OutputStream o=getContentResolver().openOutputStream(uri,"wt")){o.write(copy);}
                catch(Exception e){runOnUiThread(()->Toast.makeText(this,"Не удалось сохранить файл",Toast.LENGTH_LONG).show());}
            });
        }
    }
    static void put(AtomicFile file,JSONObject data)throws Exception{
        byte[] b=bytes(data.toString());if(b.length>120*1024*1024)throw new IOException();
        FileOutputStream s=file.startWrite();
        try{s.write(b);file.finishWrite(s);}catch(Exception e){file.failWrite(s);throw e;}
    }
    JSONObject post(JSONObject binding,JSONObject payload)throws Exception{
        if(!foreground||closed)throw new IOException();
        String raw=binding.getString("peer");
        LocalLink link=new LocalLink(null,raw);
        HttpsURLConnection con=current=link.workshop();
        try{
            byte[] bytesToSend=bytes(payload.toString().replace("\\/","/"));
            return new JSONObject(utf(WorkshopWire.post(con,binding.getString("token"),bytesToSend)));
        }finally{con.disconnect();current=null;}
    }
    private AtomicFile academyFile(String id)throws IOException{
        if(!id.matches("guest|[0-9a-f]{32}"))throw new IOException();
        return new AtomicFile(new File(getNoBackupFilesDir(),"academy365-"+id+".json"));
    }
    private String bindingId()throws Exception{
        return identity.getBaseFile().exists()?new JSONObject(utf(identity.readFully())).getString("device"):"guest";
    }
    JSONObject dispatch(JSONObject request)throws Exception{
        String action=request.getString("action");
        if(action.equals("forget")){
            String id=bindingId();
            if(!id.equals("guest"))academyFile(id).delete();
            replica.delete();identity.delete();return new JSONObject();
        }
        if(action.equals("academyRead")||action.equals("academySave")){
            synchronized(SyncActivity.class){
                String id=bindingId();
                AtomicFile file=academyFile(id);
                JSONObject local=file.getBaseFile().exists()?new JSONObject(utf(file.readFully())):
                    new JSONObject("{\"version\":0,\"data\":{\"decks\":[],\"tries\":[]}}");
                if(action.equals("academyRead")){
                    String root=id.equals("guest")?"":new JSONObject(utf(identity.readFully())).optString("academy","");
                    return local.put("profile",id).put("root",root);
                }
                int version=local.getInt("version");
                if(!id.equals(request.getString("profile"))||version!=request.getInt("version"))
                    return new JSONObject().put("error","Копия изменилась. Откройте Академию заново.");
                JSONObject data=request.getJSONObject("data");
                if(bytes(data.toString().replace("\\/","/")).length>6*1024*1024)throw new IOException();
                put(file,new JSONObject().put("data",data).put("days",request.getJSONArray("days")).put("version",version+1));
                return new JSONObject().put("version",version+1);
            }
        }
        if(action.equals("read")&&!identity.getBaseFile().exists())return new JSONObject();
        if(action.equals("join")){
            if(identity.getBaseFile().exists())throw new IOException();
            String qr=request.getString("code");
            if(!LocalLink.hub(qr))throw new IOException();
            String raw=qr.replace("://hub/","://lan/");
            JSONObject binding=new JSONObject().put("peer",raw).put("token",raw.substring(raw.lastIndexOf('/')+1));
            JSONObject v=post(binding,new JSONObject().put("op","join"));
            if(v.has("error"))return v;
            String path=raw.substring(0,raw.lastIndexOf('/')+1);
            v.put("peer",path+v.getString("token"));put(identity,v);v.remove("peer");v.remove("token");return v;
        }
        if(action.equals("export")){
            byte[] data=Base64.decode(request.getString("body"),Base64.DEFAULT);
            String name=request.getString("name").replaceAll("[^\\p{L}\\p{N}._() -]","_");
            runOnUiThread(()->{export=data;startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,name),3);});
            return new JSONObject();
        }
        JSONObject link=new JSONObject(utf(identity.readFully()));
        if(action.equals("read")){
            link.remove("peer");link.remove("token");
            if(replica.getBaseFile().exists()){
                JSONObject data=new JSONObject(utf(replica.readFully()));
                if(link.getString("device").equals(data.getString("device")))link.put("data",data);
            }
            return link;
        }
        if(action.equals("store")){
            JSONObject data=request.getJSONObject("data");
            if(!link.getString("device").equals(data.getString("device")))throw new IOException();
            synchronized(SyncActivity.class){
                long rev=replica.getBaseFile().exists()?new JSONObject(utf(replica.readFully())).optLong("generation"):0;
                if(data.optLong("generation")!=rev)return new JSONObject().put("error","Копия изменилась. Скопируйте текст и откройте её заново.");
                put(replica,data.put("generation",rev+1));return new JSONObject().put("generation",rev+1);
            }
        }
        if(!action.equals("send"))throw new IOException();
        JSONObject payload=request.getJSONObject("request");
        if(!payload.getString("op").matches("sync|get|approval|answer|gpu|dbput|dbdelta|catalog|fetch|publish|archive|academy"))throw new IOException();
        if(payload.getString("op").equals("academy")&&!link.getString("device").equals(request.optString("profile")))throw new IOException();
        return post(link,payload.put("device",link.getString("device")).put("project",link.getString("project")));
    }
    public final class Native {
        @JavascriptInterface public void academy(){runOnUiThread(()->{if(!closed)web.loadUrl(PAGE+"academy365.html");});}
        @JavascriptInterface public void projects(){runOnUiThread(()->{if(!closed)web.loadUrl(PAGE+"peer.html");});}
        @JavascriptInterface public void scan(){
            runOnUiThread(()->startActivityForResult(new Intent().setClassName(SyncActivity.this,"org.mango.controldeck.DeckScan").putExtra("hub",true),1));
        }
        @JavascriptInterface public void close(){runOnUiThread(SyncActivity.this::finish);}
        @JavascriptInterface public void request(int id,String request){
            if(closed)return;
            io.execute(()->{
                try{
                    String resp=dispatch(new JSONObject(request)).toString();
                    final int size=128*1024;
                    for(int off=0;off<resp.length();){
                        int end=Math.min(off+size,resp.length());
                        if(end<resp.length()&&Character.isHighSurrogate(resp.charAt(end-1)))end--;
                        String part=JSONObject.quote(resp.substring(off,end));
                        js("window.batch"+id+(off==0?"=":"+=")+part);off=end;
                    }
                    js("nativeResult("+id+",JSON.parse(window.batch"+id+"));delete window.batch"+id);
                }catch(Exception e){js("nativeResult("+id+",{error:'Нет связи или доступ закрыт. Проверьте адрес, права и свободное место.'})");}
            });
        }
    }
}
