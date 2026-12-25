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
    private volatile boolean closed,visible;
    private MailCore core;
    private String pendingScan;
    private static final String PAGE="https://post.mango.invalid/";
    static final Pattern QR=MailCore.QR;
    private static String id(){return UUID.randomUUID().toString().replace("-","");}
    private void notifyJS(String code){runOnUiThread(()->{if(!closed&&web!=null&&(PAGE+"index.html").equals(web.getUrl()))web.evaluateJavascript(code,null);});}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String identity=getPreferences(MODE_PRIVATE).getString("identity","");
        if(identity.isEmpty()){
            identity=id()+id();
            if(!getPreferences(MODE_PRIVATE).edit().putString("identity",identity).commit()){finish();return;}
        }
        core=new MailCore(new File(getNoBackupFilesDir(),"mail.json"),identity);
        web=new WebView(this);WebSettings cfg=web.getSettings();
        cfg.setAllowFileAccess(false);cfg.setAllowContentAccess(false);cfg.setJavaScriptEnabled(true);cfg.setSupportMultipleWindows(false);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                for(String file:new String[]{"index.html","post.js","post.css"}){
                    if((PAGE+file).equals(r.getUrl().toString())&&r.isForMainFrame()==file.endsWith(".html")){
                        try{return new WebResourceResponse(file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html","UTF-8",getAssets().open(file));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Offline",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient());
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
    @Override protected void onDestroy(){closed=true;if(core!=null)core.close();io.shutdown();if(web!=null)web.destroy();super.onDestroy();}
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==9&&result==RESULT_OK&&data!=null){
            String code=data.getStringExtra("qr");
            if(code!=null&&QR.matcher(code).matches())pendingScan=code;
        }
    }
    public final class Client {
        @JavascriptInterface public void scan(){runOnUiThread(()->{if(visible&&!closed)startActivityForResult(new Intent(Post.this,Scan.class),9);});}
        @JavascriptInterface public void request(int n,String json){
            if(closed)return;
            io.execute(()->{
                try{String result=core.perform(new JSONObject(json)).toString();
                    notifyJS("receive("+n+",JSON.parse("+JSONObject.quote(result)+"))");}
                catch(Exception err){notifyJS("receive("+n+",{error:'Проверьте Wi-Fi, QR и доступ к почте. Очередь сохраняется на устройстве.'})");}
            });
        }
    }
}
