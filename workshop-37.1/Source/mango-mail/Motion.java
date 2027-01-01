package app.mango.bridge;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.speech.tts.*;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

/** Local studio, isolated from mail and devices by a different origin and a separate bridge. */
public final class Motion extends Activity {
    private String origin,home,forma;
    private static final int SAVE=71, CHUNK=96*1024;
    private static final Set<String> FILES=new HashSet<>(Arrays.asList(
        "motion374.html","motion374.css","motion374.js","motion-art374.js",
        "motion-core374.js","motion-export374.js","mobile-motion.js",
        "video382.css","video382.js","video-core382.js","video-render382.js","video-zip382.js",
        "video-speech382.js","video-vosk382.js","video-ru382.tar.gz",
        "forma375.html","forma375.css","forma375.js","perf375.js","perf375.css",
        "models375.js","render375.js","engine375.js","sculta375.js"));
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final Bridge bridge=new Bridge();
    private SafeDocuments documents;
    private WebView web;
    private volatile boolean visible,closed,loaded;
    private TextToSpeech speech;
    private String utterance;
    private volatile File wav;
    private final Runnable timeout=()->voiceDone(false);

    // The 3D editor and timeline share a local origin so the current tab can transfer its frames.
    private boolean bundled(Uri uri){
        String url=uri.buildUpon().fragment(null).build().toString();
        return home.equals(url)||forma.equals(url);
    }
    private boolean trusted(){return !closed&&loaded&&visible;}
    private void dispatch(String script){
        main.post(()->{if(!closed&&loaded) web.evaluateJavascript(script,null);});
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String profile=getIntent().getStringExtra("profile");
        if(profile!=null&&!profile.isEmpty()&&!profile.matches("[0-9a-f]{32}")){finish();return;}
        String namespace=profile==null||profile.isEmpty()?"motion":
            "motion-"+UUID.nameUUIDFromBytes(profile.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        origin="https://"+namespace+".mango.invalid/";
        home=origin+"motion374.html";
        forma=origin+"forma375.html";
        web=new WebView(this);
        Security380.configure(web);
        // Only this allowlisted, offline editor plays clips after async mixing and
        // seeking. WebView's default gesture gate can stall the next clip.
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                return !r.isForMainFrame() || !"GET".equals(r.getMethod()) || !bundled(r.getUrl());
            }
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
                view.setKeepScreenOn(false);
                loaded=bundled(Uri.parse(url));
                if(!loaded)finish();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                Uri uri=req.getUrl();
                String name=uri.getLastPathSegment();
                if("GET".equals(req.getMethod())&&FILES.contains(name)&&req.isForMainFrame()==name.endsWith(".html")
                    &&(origin+name).equals(uri.buildUpon().fragment(null).clearQuery().build().toString())){
                    // Vosk's worker unpacks the archive. WebView must deliver the original gzip bytes.
                    boolean model="video-ru382.tar.gz".equals(name);
                    String type=model?"application/gzip":name.endsWith(".html")?"text/html":name.endsWith(".js")?"text/javascript":"text/css";
                    Map<String,String> headers=Security380.headers(true);
                    try{return new WebResourceResponse(type,model?null:"UTF-8",200,"OK",headers,getAssets().open(name));}
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Offline",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        documents=new SafeDocuments(this,io,this::trusted,ignored->{});
        web.setWebChromeClient(documents);
        if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((view,insets)->{
            android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
            view.setPadding(i.left,i.top,i.right,i.bottom);return android.view.WindowInsets.CONSUMED;
        });
        web.addJavascriptInterface(bridge,"StudioBridge");
        setContentView(web);
        String text=getIntent().getStringExtra("script");
        String hash=getIntent().getBooleanExtra("video",false)?"#video":
            (text==null||text.isEmpty()?"":"#text="+Uri.encode(text));
        web.loadUrl(getIntent().getBooleanExtra("forma",false)?forma:home+hash);
    }
    @Override public void onBackPressed(){
        if(!trusted()||web==null){finish();return;}
        // Let the active editor dismiss its modal or warn before losing changes.
        // A missing script, failed page or JS exception must never trap the user.
        web.evaluateJavascript("(()=>{if(typeof window.mangoBack375!=='function')return false;window.mangoBack375();return true})()",r->{
            if(!"true".equals(r)&&!closed)finish();
        });
    }
    @Override protected void onResume(){super.onResume();visible=true;}
    @Override protected void onPause(){visible=false;super.onPause();}
    @Override protected void onDestroy(){
        visible=false;closed=true;main.removeCallbacks(timeout);
        stopSpeech();bridge.voiceClear();bridge.dispose();
        if(documents!=null)documents.cancel();
        if(web!=null)web.destroy();
        io.shutdown();super.onDestroy();
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==SAVE)bridge.write(result,data);
        else if(documents!=null)documents.result(request,result,data);
    }
    private void stopSpeech(){
        utterance=null;
        if(speech!=null){speech.stop();speech.shutdown();speech=null;}
    }
    private void voiceDone(boolean ok){
        main.removeCallbacks(timeout);stopSpeech();
        if(!ok)bridge.voiceClear();
        dispatch("motionVoiceReady374("+ok+")");
    }
    private void synthesize(String text){
        if(!trusted() || text==null || text.trim().isEmpty() || text.length()>1500 || utterance!=null){
            dispatch("motionVoiceReady374(false)");return;
        }
        bridge.voiceClear();
        String id=UUID.randomUUID().toString();utterance=id;
        main.postDelayed(timeout,90000);
        try{
            wav=File.createTempFile("motion-voice-",".wav",getCacheDir());
            speech=new TextToSpeech(this,status->main.post(()->{
                if(!id.equals(utterance))return;
                if(status!=TextToSpeech.SUCCESS){voiceDone(false);return;}
                try{
                    String language=text.matches("(?s).*[а-яА-ЯЁё].*")?"ru":"en";
                    Voice best=null;
                    for(Voice voice:speech.getVoices()){
                        if(!language.equals(voice.getLocale().getLanguage())||voice.isNetworkConnectionRequired()
                            ||voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                        if(best==null||voice.getQuality()>best.getQuality())best=voice;
                    }
                    if(best==null || speech.setVoice(best)!=TextToSpeech.SUCCESS || !best.equals(speech.getVoice())){
                        voiceDone(false);return;
                    }
                    speech.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                        @Override public void onStart(String key){}
                        @Override public void onDone(String key){main.post(()->{if(id.equals(utterance))voiceDone(true);});}
                        @Override public void onError(String key){main.post(()->{if(id.equals(utterance))voiceDone(false);});}
                    });
                    if(speech.synthesizeToFile(text,new Bundle(),wav,id)!=TextToSpeech.SUCCESS)voiceDone(false);
                }catch(RuntimeException ex){voiceDone(false);}
            }));
        }catch(IOException|RuntimeException ex){voiceDone(false);}
    }
    public final class Bridge {
        private File output;
        private String mime,name;
        private boolean picking;
        private int expected,received;
        private long ramMiB(boolean total){
            if(!trusted())return -1;
            try{
                android.app.ActivityManager.MemoryInfo info=new android.app.ActivityManager.MemoryInfo();
                getSystemService(android.app.ActivityManager.class).getMemoryInfo(info);
                return (total?info.totalMem:info.availMem)/(1024*1024);
            }catch(RuntimeException ignored){return -1;}
        }
        @JavascriptInterface public long availableRamMiB(){return ramMiB(false);}
        @JavascriptInterface public long totalRamMiB(){return ramMiB(true);}
        // Scope the screen timeout override to the visible WebView, without a wake lock.
        @JavascriptInterface public void studioBusy(boolean busy) {
            main.post(()->{
                if(!closed && loaded)web.setKeepScreenOn(busy);
            });
        }
        @JavascriptInterface public void close(){main.post(()->{if(trusted())finish();});}
        @JavascriptInterface public void speak(String text){main.post(()->synthesize(text));}
        @JavascriptInterface public void cancelVoice(){
            main.post(()->{if(utterance!=null)voiceDone(false);});
        }
        @JavascriptInterface public synchronized int voiceSize(){
            return !trusted()||wav==null||wav.length()>32*1024*1024?0:(int)wav.length();
        }
        @JavascriptInterface public synchronized String voiceRead(int offset){
            int size=voiceSize();
            if(offset<0||offset>=size||offset%CHUNK!=0)return "";
            try(RandomAccessFile file=new RandomAccessFile(wav,"r")){
                byte[] bytes=new byte[Math.min(CHUNK,size-offset)];
                file.seek(offset);file.readFully(bytes);return Base64.encodeToString(bytes,Base64.NO_WRAP);
            }catch(IOException e){return "";}
        }
        @JavascriptInterface public synchronized void voiceClear(){if(wav!=null){wav.delete();wav=null;}}
        @JavascriptInterface public synchronized boolean begin(String display,int size){
            if(!trusted()||output!=null||display==null||size<=0||size>128*1024*1024)return false;
            name=display.replaceAll("[^a-zA-Zа-яА-ЯёЁ0-9._ ()-]","_");
            if(name.length()>140||name.startsWith(".")||!name.contains("."))return false;
            mime=switch(name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT)){
                case "mp4" -> "video/mp4";case "webm" -> "video/webm";
                case "gif" -> "image/gif";case "png" -> "image/png";
                case "json" -> "application/json";case "wav" -> "audio/wav";
                case "zip" -> name.toLowerCase(Locale.ROOT).endsWith(".mango.zip")?"application/zip":null;
                case "glb" -> "model/gltf-binary";case "obj" -> "model/obj";
                case "step","stp" -> "model/step";case "stl" -> "model/stl";
                case "svg" -> "image/svg+xml";
                case "srt","txt" -> "text/plain";default -> null;
            };
            if(mime==null)return false;
            try{output=File.createTempFile("motion-render-",".part",getCacheDir());}
            catch(IOException ex){return false;}
            received=0;expected=size;return true;
        }
        @JavascriptInterface public synchronized boolean append(String data){
            if(!trusted()||output==null||picking||data==null||data.length()>CHUNK*4/3)return false;
            try(FileOutputStream out=new FileOutputStream(output,true)){
                byte[] bytes=Base64.decode(data,Base64.NO_WRAP);
                if(bytes.length!=Math.min(CHUNK,expected-received)||bytes.length==0)return false;
                out.write(bytes);received+=bytes.length;return true;
            }catch(IOException|IllegalArgumentException ex){return false;}
        }
        @JavascriptInterface public synchronized boolean finishSave(){
            if(!trusted()||output==null||picking||received!=expected||output.length()!=expected)return false;
            picking=true;
            main.post(()->{
                if(!trusted()){write(RESULT_CANCELED,null);return;}
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                        .putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,name),SAVE);
                }catch(RuntimeException e){dispose();dispatch("motionExportDone374(-1)");}
            });
            return true;
        }
        @JavascriptInterface public synchronized void abortSave(){if(!picking)dispose();}
        synchronized void dispose(){if(output!=null)output.delete();output=null;picking=false;}
        synchronized void write(int result,Intent data){
            if(output==null||!picking)return;
            Uri uri=data==null?null:data.getData();
            if(result!=RESULT_OK){dispose();dispatch("motionExportDone374(0)");return;}
            if(uri==null||!"content".equals(uri.getScheme())||uri.getAuthority()==null
                ||uri.getAuthority().contains("@")||uri.getAuthority().startsWith(getPackageName())){
                dispose();dispatch("motionExportDone374(-1)");return;
            }
            File file=output;
            int size=expected;
            output=null;picking=false;
            io.execute(()->{
                try{
                    // Cache files can be evicted while Android's picker is open.
                    if(file.length()!=size)throw new IOException();
                    try(InputStream input=new FileInputStream(file);OutputStream stream=getContentResolver().openOutputStream(uri,"wt")){
                        if(stream==null)throw new IOException();
                        byte[] buf=new byte[65536];
                        int copied=0;
                        for(int n;(n=input.read(buf))!=-1;){stream.write(buf,0,n);copied+=n;}
                        if(copied!=size)throw new IOException();
                        stream.flush();
                    }
                    dispatch("motionExportDone374(1)");
                }catch(Exception e){dispatch("motionExportDone374(-1)");}
                finally{file.delete();}
            });
        }
    }
}
