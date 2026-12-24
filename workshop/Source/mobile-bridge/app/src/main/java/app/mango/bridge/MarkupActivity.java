package app.mango.bridge;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;

// Only the bundled page receives the output bridge. Input and output use the system picker.
public final class MarkupActivity extends Activity {
    private static final String PAGE="https://review.mango.invalid/";
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private final Export output=new Export();

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(r.isForMainFrame() && PAGE.equals(r.getUrl().toString())){
                    try{return new WebResourceResponse("text/html","UTF-8",getAssets().open("Mango-Review.html"));}
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Offline",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                if(p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE)i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                String[] hints=p.getAcceptTypes();
                if(hints.length==1&&(hints[0].equals("image/*")||hints[0].equals("video/*")))i.setType(hints[0]);
                try{startActivityForResult(i,11);}catch(Exception e){chooser=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        web.addJavascriptInterface(output,"MangoFiles");
        if(android.os.Build.VERSION.SDK_INT>=35){
            web.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
        web.loadUrl(PAGE);
    }

    private void notifyUser(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    public final class Export {
        File file;
        FileOutputStream stream;
        long size;
        String name,mime;
        boolean share;
        @JavascriptInterface public synchronized boolean begin(String n,String type,boolean direct){
            if(file!=null||n==null||!n.matches("[A-Za-z0-9-]{1,75}\\.(png|md|json|mreview)"))return false;
            try{
                file=File.createTempFile("review-",".part",getCacheDir());stream=new FileOutputStream(file);
                size=0;name=n;share=direct&&n.endsWith(".mreview");
                mime=n.endsWith(".png")?"image/png":n.endsWith(".json")?"application/json":n.endsWith(".md")?"text/markdown":"application/octet-stream";
                return true;
            }catch(Exception e){abort();return false;}
        }
        @JavascriptInterface public synchronized boolean chunk(String encoded){
            if(stream==null||encoded==null||encoded.length()>65536)return false;
            try{
                byte[] part=Base64.decode(encoded,Base64.NO_WRAP);
                if((size+=part.length)>128L*1024*1024)return false;
                stream.write(part);return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public synchronized boolean finish(){
            if(stream==null||size==0)return false;
            try{stream.close();stream=null;}catch(IOException e){return false;}
            runOnUiThread(()->{
                try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mime).putExtra(Intent.EXTRA_TITLE,name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION),12);}
                catch(Exception e){abort();notifyUser("Не удалось открыть выбор папки");}
            });
            return true;
        }
        @JavascriptInterface public synchronized void abort(){
            if(stream!=null)try{stream.close();}catch(IOException ignored){}
            if(file!=null)file.delete();
            file=null;stream=null;
        }
        synchronized void write(Uri target){
            final File source=file;
            final boolean send=share;
            if(source==null)return;
            file=null;
            new Thread(()->{
                try{
                    try(InputStream in=new FileInputStream(source);OutputStream out=getContentResolver().openOutputStream(target,"w")){
                        if(out==null)throw new IOException();
                        byte[] b=new byte[65536];int n;
                        while((n=in.read(b))!=-1)out.write(b,0,n);
                    }
                    runOnUiThread(()->{
                        if(isDestroyed()||isFinishing())return;
                        notifyUser("Файл сохранён");
                        if(send)startActivity(new Intent(MarkupActivity.this,DirectActivity.class)
                            .setData(target).putExtra("mangoReview",true).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                    });
                }catch(Exception e){runOnUiThread(()->notifyUser("Не удалось сохранить файл. Проверьте свободное место."));}
                finally{source.delete();}
            },"review-export").start();
        }
    }

    @Override protected void onActivityResult(int req,int code,Intent data){
        super.onActivityResult(req,code,data);
        Uri uri=code==RESULT_OK&&data!=null?data.getData():null;
        if(req==11&&chooser!=null){
            ArrayList<Uri> files=new ArrayList<>();
            ClipData clip=code==RESULT_OK&&data!=null?data.getClipData():null;
            if(clip!=null){
                for(int i=0;i<clip.getItemCount();i++){
                    Uri v=clip.getItemAt(i).getUri();
                    if(v!=null&&"content".equals(v.getScheme()))files.add(v);
                }
            }else if(uri!=null&&"content".equals(uri.getScheme()))files.add(uri);
            chooser.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));chooser=null;
        }
        if(req==12){if(uri!=null&&"content".equals(uri.getScheme()))output.write(uri);else output.abort();}
    }
    @Override protected void onPause(){web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();}
    @Override protected void onDestroy(){
        if(chooser!=null)chooser.onReceiveValue(null);
        output.abort();web.removeJavascriptInterface("MangoFiles");web.destroy();super.onDestroy();
    }
}
