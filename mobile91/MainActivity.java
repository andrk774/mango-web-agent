package app.mango.offline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintManager;
import android.util.Base64;
import android.view.View;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

public final class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private byte[] pending;
    private static final int OPEN=1, SAVE=2;

    private void tell(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web.requestApplyInsets();
        WebSettings config = web.getSettings();
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setBlockNetworkLoads(true);
        config.setSupportMultipleWindows(false);
        config.setJavaScriptCanOpenWindowsAutomatically(false);
        config.setDomStorageEnabled(true);
        config.setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams p) {
                if (picker!=null) { callback.onReceiveValue(null); return true; }
                picker=callback;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, OPEN); }
                catch(RuntimeException e) { picker.onReceiveValue(null); picker=null; tell("Выбор файла недоступен."); }
                return true;
            }
        });
        web.addJavascriptInterface(new Output(), "MangoFiles");
        try (InputStream in = getAssets().open("index.html"); ByteArrayOutputStream html = new ByteArrayOutputStream()){
            byte[] chunk=new byte[8192]; int n;
            while((n=in.read(chunk))!=-1) html.write(chunk,0,n);
            web.loadDataWithBaseURL("https://offline.mango.invalid/",html.toString("UTF-8"),"text/html","UTF-8",null);
        }catch(IOException e){ tell("Не удалось прочитать встроенную страницу."); }
    }

    public final class Output {
        @JavascriptInterface public void printPage() {
            runOnUiThread(()->{
                PrintManager manager=(PrintManager)getSystemService(PRINT_SERVICE);
                if(manager!=null) manager.print("Mango",web.createPrintDocumentAdapter("Mango"),null);
            });
        }
        @JavascriptInterface public void exportFile(String name,String encoded) {
            if(name==null||encoded==null||!name.matches("(?i)[^/\\\\\\p{Cntrl}]{1,150}\\.(docx|pptx|xlsx|json|txt|csv|xml)")) {
                runOnUiThread(()-> tell("Проверьте имя и расширение файла."));return;
            }
            if(encoded.length()>28000000) { runOnUiThread(()->tell("Превышен размер выгрузки."));return; }
            final byte[] data;
            try { data=Base64.decode(encoded,Base64.DEFAULT); } catch(IllegalArgumentException e){return;}
            runOnUiThread(()->{
                if(pending!=null||isFinishing())return;
                pending=data;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,name);
                try {startActivityForResult(i,SAVE);}
                catch(RuntimeException e){pending=null;tell("Не удалось открыть сохранение.");}
            });
        }
    }

    @Override protected void onActivityResult(int code,int status,Intent result){
        super.onActivityResult(code,status,result);
        if(code==OPEN&&picker!=null) {
            Uri[] chosen=null;
            if(status==RESULT_OK&&result!=null) {
                if(result.getClipData()!=null) {
                    int count=Math.min(30,result.getClipData().getItemCount());
                    chosen=new Uri[count];
                    for(int j=0;j<count;j++)chosen[j]=result.getClipData().getItemAt(j).getUri();
                }else if(result.getData()!=null) chosen=new Uri[]{result.getData()};
                if(chosen!=null) for(Uri item:chosen) if(item==null||!"content".equals(item.getScheme())) {chosen=null;break;}
            }
            picker.onReceiveValue(chosen);picker=null;
        }else if(code==SAVE){
            final byte[] data=pending;pending=null;
            if(data==null||status!=RESULT_OK||result==null||result.getData()==null){
                tell("Файл не сохранён. При необходимости повторите экспорт.");return;
            }
            final Uri destination=result.getData();
            if(!"content".equals(destination.getScheme()))return;
            new Thread(()->{
                try {
                    try(OutputStream out=getContentResolver().openOutputStream(destination,"wt")){
                        if(out==null)throw new IOException();out.write(data);
                    }
                    runOnUiThread(()->tell("Файл сохранён."));
                }catch(Exception e){runOnUiThread(()->tell("Не удалось записать файл. Повторите экспорт."));}
            }).start();
        }
    }
    @Override public void onBackPressed(){
        new AlertDialog.Builder(this).setTitle("Закрыть Mango?")
            .setMessage("Перед выходом сохраните проект.")
            .setNegativeButton("Остаться",null).setPositiveButton("Закрыть",(dialog,which)->finish()).show();
    }
    @Override protected void onDestroy(){
        if(picker!=null)picker.onReceiveValue(null);
        web.removeJavascriptInterface("MangoFiles");web.destroy();super.onDestroy();
    }
}
