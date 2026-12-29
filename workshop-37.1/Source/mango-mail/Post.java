package app.mango.bridge;
import android.app.Activity;
import android.webkit.*;
import android.os.Bundle;

import android.content.Intent;
import android.view.WindowManager;
import org.json.*;
import java.io.*;

import java.util.UUID;
import java.util.concurrent.*;

import java.util.regex.*;


public final class Post extends Activity {
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private WebView web;
    private volatile boolean closed,visible,bundled;
    private MailCore core;
    private String pendingScan;
    private SafeDocuments documents;
    private static final String[] ASSETS={"index.html","post.js","post.css","mobile.js","mobile.css","business.js","flows.js","suite373.js","suite373.css","market373.js","market373.css","player373.js","player373.css","care373.js","care373.css","guard-core376.js","guard-zip376.js","guard376.js","guard376.css"};
    boolean trusted(){return visible && !closed && web!=null && (PAGE+"index.html").equals(web.getUrl());}
    void exportResult(int result){notifyJS("window.finishExport373&&finishExport373("+result+")");}
    void guardResult(int result){notifyJS("window.guardExportDone376&&guardExportDone376("+result+")");}
    private boolean bridgeReady(){return visible && bundled && !closed;}
    private static final String PAGE="https://post.mango.invalid/";
    static final Pattern QR=MailCore.QR;
    private static String id(){return UUID.randomUUID().toString().replace("-","");}
    private void notifyJS(String code){runOnUiThread(()->{if(!closed&&web!=null&&(PAGE+"index.html").equals(web.getUrl()))web.evaluateJavascript(code,null);});}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String identity=getPreferences(MODE_PRIVATE).getString("identity","");
        if(identity.isEmpty()){
            identity=id()+id();
            if(!getPreferences(MODE_PRIVATE).edit().putString("identity",identity).commit()){finish();return;}
        }
        core=new MailCore(new File(getNoBackupFilesDir(),"mail.json"),identity);
        web=new WebView(this);WebSettings cfg=web.getSettings();
        cfg.setAllowFileAccess(false);cfg.setAllowContentAccess(false);cfg.setJavaScriptEnabled(true);cfg.setSupportMultipleWindows(false);
        cfg.setDomStorageEnabled(true);cfg.setGeolocationEnabled(false);
        cfg.setJavaScriptCanOpenWindowsAutomatically(false);
        cfg.setAllowFileAccessFromFileURLs(false);cfg.setAllowUniversalAccessFromFileURLs(false);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){
                bundled=(PAGE+"index.html").equals(url);
                if(!bundled)finish();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                for(String file:ASSETS){
                    if("GET".equals(r.getMethod())&&(PAGE+file).equals(r.getUrl().toString())&&r.isForMainFrame()==file.endsWith(".html")){
                        try{return new WebResourceResponse(file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html","UTF-8",getAssets().open(file));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Offline",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        documents=new SafeDocuments(this,io);
        web.setWebChromeClient(documents);
        if(android.os.Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,w)->{
            android.graphics.Insets i=w.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
            v.setPadding(i.left,i.top,i.right,i.bottom);return android.view.WindowInsets.CONSUMED;
        });
        web.addJavascriptInterface(new Client(),"MangoPost");
        setContentView(web);web.loadUrl(PAGE+"index.html");
    }
    @Override protected void onResume(){super.onResume();if(core==null)return;visible=core.visible=true;
        if(pendingScan!=null){String code=pendingScan;pendingScan=null;notifyJS("scanned("+JSONObject.quote(code)+")");}
        notifyJS("window.sync&&sync()");}
    @Override protected void onPause(){visible=false;if(core!=null)core.visible=false;super.onPause();}
    @Override public void onBackPressed(){
        if(!trusted()){super.onBackPressed();return;}
        web.evaluateJavascript("!!(window.back373 && back373())",r->{
            if(!"true".equals(r)&&!closed)moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy(){closed=true;if(documents!=null)documents.cancel();if(core!=null)core.close();io.shutdown();if(web!=null)web.destroy();super.onDestroy();}
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(documents!=null)documents.result(request,result,data);
        if(request==9&&result==RESULT_OK&&data!=null){
            String code=data.getStringExtra("qr");
            if(code!=null&&QR.matcher(code).matches())pendingScan=code;
        }
    }
    public final class Client {
        // @JavascriptInterface is called off the UI thread. Use the navigation flag, never web.getUrl().
        @JavascriptInterface public String permissions(){
            return bridgeReady()?GuardPermissions.read(getPackageManager(),getPackageName()):"[]";
        }
        @JavascriptInterface public boolean guardStart(String name,int size){
            return bridgeReady() && documents.guardStart(name,size);
        }
        @JavascriptInterface public boolean guardChunk(String encoded){
            return bridgeReady() && documents.guardChunk(encoded);
        }
        @JavascriptInterface public void guardAbort(){documents.guardAbort();}
        @JavascriptInterface public boolean guardFinish(){
            if(!bridgeReady()||!documents.guardSeal())return false;
            runOnUiThread(()->documents.guardPick());return true;
        }
        @JavascriptInterface public void saveFile(String name,String data){
            runOnUiThread(()->{if(!closed)documents.save(name,data);});
        }
        @JavascriptInterface public void openMotion(String script,String profile){
            if(script==null || script.length()>6000 || profile==null || profile.length()>128)return;
            runOnUiThread(()->{if(trusted()) startActivity(new Intent(Post.this,Motion.class).putExtra("script",script).putExtra("profile",profile));});
        }
        @JavascriptInterface public void openForma(String profile){
            if(profile==null || profile.length()>128)return;
            runOnUiThread(()->{if(trusted()) startActivity(new Intent(Post.this,Motion.class).putExtra("forma",true).putExtra("profile",profile));});
        }
        @JavascriptInterface public void scan(){runOnUiThread(()->{if(trusted())startActivityForResult(new Intent(Post.this,Scan.class),9);});}
        @JavascriptInterface public void request(int n,String json){
            if(closed || json==null)return;
            if(json.length()>11*1024*1024){notifyJS("receive("+n+",{error:'Превышен размер хранилища. Создайте копию и освободите место.'})");return;}
            io.execute(()->{
                try{JSONObject input=new JSONObject(json);
                    if("cache373".equals(input.optString("op"))){
                        runOnUiThread(()->{
                            if(!trusted()){notifyJS("receive("+n+",{error:'Откройте приложение'})");return;}
                            web.clearCache(true);
                            notifyJS("receive("+n+",{ok:true})");
                        });
                        return;
                    }
                    String result=core.perform(input).toString();
                    notifyJS("receive("+n+",JSON.parse("+JSONObject.quote(result)+"))");}
                catch(Exception err){notifyJS("receive("+n+",{error:'Проверьте Wi-Fi, QR и доступ к почте. Очередь сохраняется на устройстве.'})");}
            });
        }
    }
}
