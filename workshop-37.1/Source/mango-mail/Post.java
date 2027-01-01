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
    private final ExecutorService checks=Executors.newSingleThreadExecutor();
    private final AvInput377 input=new AvInput377();
    private final java.util.concurrent.atomic.AtomicBoolean checking=new java.util.concurrent.atomic.AtomicBoolean();
    private int waitingForCvd;
    private static final int PICK_CVD=377;
    private void avResult(int seq,String json) {
        checking.set(false);
        if (!closed)notifyJS("window.MangoAV377 && MangoAV377.receive("+seq+",JSON.parse("+JSONObject.quote(json)+"))");
    }
    private void avTask(int seq,String op,File temp,android.net.Uri uri) {
        try {
            checks.execute(()->{
                String result;
                try {
                    switch(op) {
                        case "status": result=ClamMobile377.status(Post.this);break;
                        case "install": result=ClamMobile377.install(Post.this,uri);break;
                        case "scan": result=ClamMobile377.scan(Post.this,temp,"selection.bin");break;
                        default: throw new IOException();
                    }
                } catch (Exception e) {result="{\"error\":\"Не удалось запустить ClamAV.\"}";}
                finally {if (temp!=null)temp.delete();}
                avResult(seq,result);
            });
        } catch(RejectedExecutionException e) {
            if(temp!=null)temp.delete();
            avResult(seq,"null");
        }
    }
    private void pickCvd(int seq) {
        if (!trusted()){avResult(seq,"null");return;}
        try {
            waitingForCvd=seq;
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            startActivityForResult(pick,PICK_CVD);
        } catch (RuntimeException failed) {
            waitingForCvd=0;
            avResult(seq,"{\"error\":\"Нет приложения для выбора файла.\"}");
        }
    }
    private static final int PICK_APK = 383;
    private int pendingApk;
    private long apkEpoch;
    private String apkProfile;
    private Apk383.Reference apkRef;

    private void pickApk(int seq, String profile, Apk383.Reference ref) {
        if (pendingApk != 0 || !trusted() || !core.active(profile)) {
            notifyJS("receive("+seq+",{error:'Откройте текущий профиль и завершите выбор файла.'})");
            return;
        }
        pendingApk = seq;
        apkProfile = profile;
        apkEpoch = profileEpoch();
        apkRef = ref;
        try {
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setType("*/*")
                .putExtra(Intent.EXTRA_LOCAL_ONLY,true)
                .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/vnd.android.package-archive",
                    "application/zip", "application/octet-stream"});
            startActivityForResult(pick, PICK_APK);
        } catch (RuntimeException ex) {
            pendingApk=0; apkRef=null; apkProfile=null;
            notifyJS("receive("+seq+",{error:'Нет приложения для выбора APK.'})");
        }
    }

    private void apkSelected(android.net.Uri uri) {
        final int seq = pendingApk;
        final String profile = apkProfile;
        final long epoch = apkEpoch;
        final Apk383.Reference ref = apkRef;
        pendingApk=0; apkRef=null; apkProfile=null;
        if (seq == 0 || closed) return;
        if (uri == null) {
            notifyJS("receive("+seq+",{cancelled:true})");
            return;
        }
        checks.execute(()->{
            try {
                if (closed || !core.active(profile) || epoch != profileEpoch()) throw new IOException();
                JSONObject report = Apk383.read(Post.this,uri,ref);
                if (closed || !core.active(profile) || epoch != profileEpoch()) throw new IOException();
                sendDesk(seq,report);
            } catch (Exception unavailable) {
                notifyJS("receive("+seq+",{error:'Не удалось проверить APK. Проверьте файл, свободное место и выбранный профиль.'})");
            }
        });
    }

    private void openPartner(int seq, String profile, String key) {
        // Explicit user action only. Never forward the active profile, paths or mail.
        if (!trusted() || !core.active(profile)) {
            notifyJS("receive("+seq+",{error:'Вернитесь в текущий профиль.'})");
            return;
        }
        String[] ids = switch (key) {
            case "messenger" -> new String[]{"com.mango.messenger", "com.mango.messenger.debug"};
            case "atlas" -> new String[]{"ru.atlas.one", "ru.atlas.one.review411"};
            default -> new String[0];
        };
        for (String id : ids) {
            try {
                Intent launch = getPackageManager().getLaunchIntentForPackage(id);
                if (launch == null) continue;
                startActivity(launch);
                notifyJS("receive("+seq+",{opened:true})");
                return;
            } catch (RuntimeException ignored) {}
        }
        notifyJS("receive("+seq+",{error:'Приложение не установлено или недоступно в этом профиле Android.'})");
    }

    private WebView web;
    private DeskFiles378 desktop;
    private Scratch379 scratch;
    private final Monitor379 monitor = new Monitor379();

    private void reportSecurity(int n, String profile){
        try {
            if(!trusted() || !core.active(profile))throw new IOException();
            sendDesk(n,Security380.status(this,web,PAGE+"index.html"));
        } catch(Exception e){
            notifyJS("receive("+n+",{error:'Вернитесь в выбранный профиль и повторите проверку.'})");
        }
    }

    private void openAppSettings(int n, String profile) {
        if (!trusted() || !core.active(profile)) {deskError(n); return;}
        try {
            Intent details = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.fromParts("package", getPackageName(), null));
            startActivity(details);
            notifyJS("receive("+n+",{opened:true})");
        } catch (RuntimeException unavailable) {
            notifyJS("receive("+n+",{error:'Откройте настройки приложения вручную.'})");
        }
    }

    private static final int TREE=378;
    private int choosing;
    private String chosenProfile;
    private void sendDesk(int n,JSONObject data) {
        notifyJS("receive("+n+",JSON.parse("+JSONObject.quote(data.toString())+"))");
    }
    private void deskError(int n) {
        notifyJS("receive("+n+",{error:'Папка недоступна. Проверьте разрешения, ключ устройства, размер файла и свободное место.'})");
    }
    private void pickTree(int n,String profile){
        if(!trusted()||choosing!=0||!core.active(profile)){deskError(n);return;}
        choosing=n;chosenProfile=profile;
        try {
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            startActivityForResult(i,TREE);
        } catch(RuntimeException e){choosing=0;deskError(n);}
    }
    private void captureWorkspace(int n, String profile) {
        if(!trusted()||!core.active(profile)){deskError(n);return;}
        try {
            float scale=Math.min(1f,1800f/Math.max(web.getWidth(),web.getHeight()));
            android.graphics.Bitmap bitmap=android.graphics.Bitmap.createBitmap(
                (int)(web.getWidth()*scale),(int)(web.getHeight()*scale),android.graphics.Bitmap.Config.ARGB_8888);
            android.graphics.Canvas canvas=new android.graphics.Canvas(bitmap);
            canvas.scale(scale,scale);
            canvas.translate(-web.getScrollX(),-web.getScrollY());
            web.draw(canvas);
            io.execute(()->{
                try (ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    if(!bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out))throw new IOException();
                    String encoded=android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP);
                    runOnUiThread(()->{
                        if(!trusted()||!core.active(profile)){deskError(n);return;}
                        documents.save("Mango-Desktop.png",encoded);
                        notifyJS("receive("+n+",{ok:true})");
                    });
                }catch(Exception e){deskError(n);}
                finally{bitmap.recycle();}
            });
        }catch(RuntimeException e){deskError(n);}
    }
    private volatile boolean closed,visible,bundled;
    private MailCore core;
    private String pendingScan;
    private SafeDocuments documents;
    private static final String[] ASSETS={"index.html","post.js","post.css","mobile.js","mobile.css","business.js","flows.js","suite373.js","suite373.css","market373.js","market373.css","player373.js","player373.css","care373.js","care373.css","space379.css","pro379.css","space379.js","pro379.js","monitor379.js","desk378.js","desk378.css","vault378.js","vault378.css","widgets378.js","widgets378.css","av377.js","guard-core376.js","documents381.js","guard-zip376.js","security380.js","security380.css","guard376.js","guard376.css","video-speech382.js","voice383.js","center383.js","center383.css","android383.js"};
    boolean trusted(){return bridgeReady() && web!=null && (PAGE+"index.html").equals(web.getUrl());}
    void exportResult(int result){notifyJS("window.finishExport373&&finishExport373("+result+")");}
    void guardResult(int result){notifyJS("window.guardExportDone376&&guardExportDone376("+result+")");}
    long profileEpoch(){return core.profileEpoch();}
    private boolean bridgeReady(){return visible && bundled && !closed;}
    private static final String PAGE="https://post.mango.invalid/";
    static final Pattern QR=MailCore.QR;
    private static String id(){return UUID.randomUUID().toString().replace("-","");}
    private void notifyJS(String code){runOnUiThread(()->{if(!closed&&web!=null&&(PAGE+"index.html").equals(web.getUrl()))web.evaluateJavascript(code,null);});}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        desktop=new DeskFiles378(this);
        scratch=new Scratch379(getCacheDir());
        if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String identity=getPreferences(MODE_PRIVATE).getString("identity","");
        if(identity.isEmpty()){
            identity=id()+id();
            if(!getPreferences(MODE_PRIVATE).edit().putString("identity",identity).commit()){finish();return;}
        }
        core=new MailCore(new File(getNoBackupFilesDir(),"mail.json"),identity);
        web=new WebView(this);
        Security380.configure(web);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){
                bundled=(PAGE+"index.html").equals(url);
                if(!bundled)finish();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                // The mail document may not run WebAssembly. Only the fixed worker
                // has the studio policy. Preserve the original model archive bytes.
                if ("GET".equals(r.getMethod()) && !r.isForMainFrame()) {
                    String url = r.getUrl().toString();
                    boolean worker = (PAGE+"video-vosk382.js").equals(url);
                    if (worker || (PAGE+"video-ru382.tar.gz").equals(url)) {
                        String name = worker ? "video-vosk382.js" : "video-ru382.tar.gz";
                        try { return new WebResourceResponse(worker?"text/javascript":"application/gzip",
                            worker?"UTF-8":null,200,"OK",Security380.headers(worker),getAssets().open(name)); }
                        catch (IOException ignored) {}
                    }
                }
                for(String file:ASSETS){
                    if("GET".equals(r.getMethod())&&(PAGE+file).equals(r.getUrl().toString())&&r.isForMainFrame()==file.endsWith(".html")){
                        try{return new WebResourceResponse(file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html","UTF-8",200,"OK",Security380.headers(false),getAssets().open(file));}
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
    @Override protected void onDestroy(){closed=true;input.close();checks.shutdown();if(documents!=null)documents.cancel();if(core!=null)core.close();if(desktop!=null)io.execute(desktop::close);io.shutdown();if(web!=null)web.destroy();super.onDestroy();}
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if (request == PICK_APK) {
            apkSelected(result == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if(request==TREE){
            int n=choosing;String profile=chosenProfile;choosing=0;chosenProfile=null;
            if(n==0)return;
            if(!core.active(profile)){deskError(n);return;}
            if(result!=RESULT_OK||data==null||data.getData()==null)notifyJS("receive("+n+",{cancelled:true})");
            else io.execute(()->{try{if(!core.active(profile))throw new IOException();sendDesk(n,desktop.attach(profile,data.getData()));}catch(Exception ex){deskError(n);}});
            return;
        }
        if(request==PICK_CVD) {
            int seq=waitingForCvd;
            waitingForCvd=0;
            if(seq<=0)return;
            android.net.Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
            if(uri==null || !"content".equals(uri.getScheme()))avResult(seq,"{\"cancelled\":true}");
            else avTask(seq,"install",null,uri);
            return;
        }
        if(documents!=null)documents.result(request,result,data);
        if(request==9&&result==RESULT_OK&&data!=null){
            String code=data.getStringExtra("qr");
            if(code!=null&&QR.matcher(code).matches())pendingScan=code;
        }
    }
    public final class Client {
        // @JavascriptInterface is called off the UI thread. Use the navigation flag, never web.getUrl().
        @JavascriptInterface public boolean avBegin(int seq,int bytes) {
            return bridgeReady() && !checking.get() && input.begin(getCacheDir(),seq,bytes);
        }
        @JavascriptInterface public boolean avChunk(int seq,String encoded) {
            return bridgeReady() && input.chunk(seq,encoded);
        }
        @JavascriptInterface public void avAbort(int seq) {input.abort(seq);}
        @JavascriptInterface public boolean avRun(int seq,String op) {
            if(!bridgeReady() || seq<=0 || !("status".equals(op)||"scan".equals(op)||"install".equals(op))
                || !checking.compareAndSet(false,true))return false;
            if("install".equals(op)) {
                runOnUiThread(()->pickCvd(seq));
            } else {
                File temp="scan".equals(op)?input.take(seq):null;
                if("scan".equals(op)&&temp==null){checking.set(false);return false;}
                avTask(seq,op,temp,null);
            }
            return true;
        }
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
        @JavascriptInterface public boolean selectProfile380(String profile) {
            return bundled && !closed && core.select(profile);
        }
        @JavascriptInterface public boolean validPair380(String qr) {
            return bridgeReady() && MailCore.validPair(qr);
        }
        @JavascriptInterface public void saveFile(String name,String data){
            runOnUiThread(()->{if(!closed)documents.save(name,data);});
        }
        @JavascriptInterface public void openMotion(String script,String profile){
            if(script==null || script.length()>6000 || profile==null || profile.length()>128)return;
            runOnUiThread(()->{if(trusted() && core.active(profile.isEmpty()?"local":profile)) startActivity(new Intent(Post.this,Motion.class).putExtra("script",script).putExtra("profile",profile));});
        }
        @JavascriptInterface public void openVideo(String profile){
            if(profile==null || profile.length()>128)return;
            runOnUiThread(()->{
                if(trusted() && core.active(profile.isEmpty()?"local":profile))
                    startActivity(new Intent(Post.this,Motion.class).putExtra("video",true).putExtra("profile",profile));
            });
        }
        @JavascriptInterface public void openForma(String profile){
            if(profile==null || profile.length()>128)return;
            runOnUiThread(()->{if(trusted() && core.active(profile.isEmpty()?"local":profile)) startActivity(new Intent(Post.this,Motion.class).putExtra("forma",true).putExtra("profile",profile));});
        }
        @JavascriptInterface public void scan(){runOnUiThread(()->{if(trusted())startActivityForResult(new Intent(Post.this,Scan.class),9);});}
        @JavascriptInterface public void request(int n,String json){
            if(closed || n<=0 || json==null)return;
            if(!bundled){notifyJS("receive("+n+",{error:'Откройте Почту'})");return;}
            if(json.length()>11*1024*1024){notifyJS("receive("+n+",{error:'Превышен размер хранилища. Создайте копию и освободите место.'})");return;}
            io.execute(()->{
                try{JSONObject input=new JSONObject(json);
                    String action=input.optString("op");
                    if (!bundled || closed) return;
                    if (!"load".equals(action) && !"save".equals(action) && !bridgeReady()) throw new IOException();
                    if ("join".equals(action) && !Boolean.TRUE.equals(input.opt("approved"))) throw new IOException();
                    if ("apk383".equals(action) || "partner383".equals(action)) {
                        String profile = input.getString("profile");
                        if (!core.active(profile)) throw new IOException();
                        if ("apk383".equals(action)) {
                            Apk383.Reference ref = new Apk383.Reference(input.has("catalog") ? input.getJSONObject("catalog") : null);
                            runOnUiThread(() -> pickApk(n,profile,ref));
                        } else {
                            String app = input.getString("key");
                            runOnUiThread(() -> openPartner(n,profile,app));
                        }
                        return;
                    }
                    if ("security380".equals(action)) {
                        String profile = input.getString("profile");
                        if (!core.active(profile) || !"status".equals(input.getJSONObject("request").getString("action")))
                            throw new IOException();
                        runOnUiThread(() -> reportSecurity(n,profile));
                        return;
                    }
                    if ("monitor379".equals(action)) {
                        try {
                            String profile = input.getString("profile");
                            JSONObject req = input.getJSONObject("request");
                            String op = req.getString("action");
                            if (!bridgeReady() || !core.active(profile)) throw new IOException();
                            if ("snapshot".equals(op)) sendDesk(n, monitor.snapshot(Post.this, profile));
                            else if ("settings".equals(op) && "app".equals(req.optString("target"))
                                    && Boolean.TRUE.equals(req.opt("approved")))
                                runOnUiThread(() -> openAppSettings(n,profile));
                            else throw new IOException();
                        } catch (Exception ex) {
                            notifyJS("receive("+n+",{error:'Монитор недоступен. Вернитесь в Mango и повторите.'})");
                        }
                        return;
                    }
                    if(action.equals("vault378")||action.equals("desk378")||action.equals("pick378")||action.equals("capture378")){
                        if(!bridgeReady()){deskError(n);return;}
                        try {
                            String profile=input.getString("profile");
                            if(!core.active(profile))throw new IOException();
                            if(action.equals("pick378"))runOnUiThread(()->pickTree(n,profile));
                            else if(action.equals("capture378"))runOnUiThread(()->captureWorkspace(n,profile));
                            else if(action.equals("vault378"))sendDesk(n,Vault378.command(Post.this,profile,input.getJSONObject("request")));
                            else {
                                JSONObject req = input.getJSONObject("request");
                                String op = req.getString("action");
                                if ("cachePreview".equals(op) || "cacheClean".equals(op))
                                    sendDesk(n, scratch.command(profile, req));
                                else sendDesk(n, desktop.command(profile, req));
                            }
                        } catch(Exception ex){deskError(n);}
                        return;
                    }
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
