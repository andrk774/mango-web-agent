package app.mango.bridge;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import java.io.OutputStream;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.concurrent.Executor;

/** The system picker always asks the user. Never open a filesystem path or a remote URL. */
final class SafeDocuments extends WebChromeClient {
    private static final int PICK = 31, SAVE = 32, GUARD = 33;
    private final Activity host;
    private final java.util.function.BooleanSupplier trusted;
    private final java.util.function.IntConsumer notifyExport;
    private final Executor io;
    private volatile ValueCallback<Uri[]> callback;
    private volatile GuardPayload staged;
    private boolean picking;
    private boolean multi;
    private long pickEpoch;
    private volatile String encoded;
    // A save can outlive a profile, including a switch away and back during a system dialog.
    private volatile long exportEpoch;
    private long epoch(){return host instanceof Post app ? app.profileEpoch() : 0;}
    SafeDocuments(Post host, Executor io) { this(host,io,host::trusted,host::exportResult); }
    SafeDocuments(Activity host, Executor io, java.util.function.BooleanSupplier trusted, java.util.function.IntConsumer notifyExport) {
        this.host=host;this.io=io;this.trusted=trusted;this.notifyExport=notifyExport;
    }
    private boolean available(){ return callback==null && encoded==null && staged==null && trusted.getAsBoolean(); }
    @Override public void onPermissionRequest(android.webkit.PermissionRequest request) {
        request.deny(); // The QR scanner is a separate native activity.
    }
    @Override public void onGeolocationPermissionsShowPrompt(String origin, android.webkit.GeolocationPermissions.Callback callback) {
        callback.invoke(origin,false,false);
    }
    @Override public boolean onJsConfirm(WebView view,String url,String message,android.webkit.JsResult answer){
        if(!trusted.getAsBoolean() || host.isFinishing()){answer.cancel();return true;}
        try{
            new android.app.AlertDialog.Builder(host).setMessage(message)
                .setPositiveButton(android.R.string.ok,(dialog,which)->answer.confirm())
                .setNegativeButton(android.R.string.cancel,(dialog,which)->answer.cancel())
                .setOnCancelListener(dialog->answer.cancel()).show();
        }catch(RuntimeException ex){answer.cancel();}
        return true;
    }
    @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> answer, FileChooserParams p) {
        if (!available() || (p.getMode()!=FileChooserParams.MODE_OPEN && p.getMode()!=FileChooserParams.MODE_OPEN_MULTIPLE)) {
            answer.onReceiveValue(null);return true;
        }
        multi=p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE;
        pickEpoch=epoch();
        callback=answer;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multi).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        LinkedHashSet<String> types=new LinkedHashSet<>();
        for (String r:p.getAcceptTypes()) {
            for (String type:r.split(",")) {
                type=type.trim().toLowerCase(Locale.ROOT);
                if (host instanceof Motion && (type.equals(".zip") || type.equals(".mango.zip"))) {
                    types.add("application/zip");
                    types.add("application/x-zip-compressed");
                    // Some offline providers report custom .mango.zip archives as generic data.
                    // The editor still validates the ZIP structure, media and CRC before import.
                    types.add("application/x-zip");
                    types.add("application/octet-stream");
                } else if (host instanceof Motion && type.equals(".srt")) {
                    types.add("application/x-subrip");
                    types.add("application/srt");
                    types.add("text/plain");
                    types.add("application/octet-stream");
                } else if (type.matches("[a-z0-9.+-]+/[a-z0-9.+*-]+")) types.add(type);
                else types.add("*/*");
            }
        }
        if(!types.contains("*/*")&&!types.isEmpty()) pick.putExtra(Intent.EXTRA_MIME_TYPES,types.toArray(new String[0]));
        try {host.startActivityForResult(pick,PICK);}
        catch (RuntimeException ex) {cancel();}
        return true;
    }
    private boolean safe(Uri u) {
        return u!=null && "content".equals(u.getScheme()) && u.getAuthority()!=null &&
            !u.getAuthority().startsWith(host.getPackageName()) && !u.getAuthority().contains("@");
    }
    void save(String name,String payload) {
        if (!available() || name==null || payload==null || payload.length()>32*1024*1024) {
            notifyExport.accept(-1);return;
        }
        name=name.replaceAll("[^a-zA-Zа-яА-ЯёЁ0-9._ ()-]","_");
        String ext=name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        String mime=switch (ext) {
            case "json","geojson" -> "application/json";
            case "csv" -> "text/csv";
            case "txt","md","lrc","srt" -> "text/plain";
            case "ics" -> "text/calendar";
            case "png" -> "image/png";
            case "jpg","jpeg" -> "image/jpeg";
            case "webp" -> "image/webp";
            case "wav" -> "audio/wav";
            case "mp3" -> "audio/mpeg";
            case "webm" -> "video/webm";
            case "mp4" -> "video/mp4";
            case "pdf" -> "application/pdf";
            case "zip" -> "application/zip";
            default -> null;
        };
        if (name.length()>140 || name.startsWith(".") || !name.contains(".") || mime==null) {
            notifyExport.accept(-1);return;
        }
        exportEpoch=epoch();
        encoded=payload;
        try {
            host.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
              .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
              .putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,name),SAVE);
        } catch (RuntimeException ex) {encoded=null;notifyExport.accept(-1);}
    }
    synchronized boolean guardStart(String name,int size) {
        if(!(host instanceof Post) || staged!=null || callback!=null || encoded!=null)return false;
        GuardPayload next=new GuardPayload();
        if(!next.begin(host.getCacheDir(),name,size))return false;
        exportEpoch=epoch();
        staged=next;return true;
    }
    synchronized boolean guardChunk(String encoded){return staged!=null && staged.append(encoded);}
    synchronized boolean guardSeal(){return staged!=null && staged.seal();}
    synchronized void guardAbort(){
        if(!picking && staged!=null){staged.close();staged=null;}
    }
    synchronized void guardPick(){
        if(staged==null || picking)return;
        picking=true;
        if(!trusted.getAsBoolean() || exportEpoch!=epoch()){guardResult(Activity.RESULT_CANCELED,null);return;}
        try{
            host.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(staged.mime)
                .putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,staged.name),GUARD);
        }catch(RuntimeException ex){guardResult(Activity.RESULT_OK,null);}
    }
    private synchronized void guardResult(int result,Intent data){
        if(!picking || staged==null)return;
        GuardPayload file=staged;
        long owner=exportEpoch;
        staged=null;picking=false;
        Post app=(Post)host;
        if(owner!=epoch()){file.close();app.guardResult(0);return;}
        Uri uri=data==null?null:data.getData();
        if(result!=Activity.RESULT_OK || !safe(uri)){
            file.close();app.guardResult(result==Activity.RESULT_OK?-1:0);return;
        }
        io.execute(()->{
            if(owner!=epoch()){file.close();app.guardResult(0);return;}
            try{
                try(file;OutputStream stream=host.getContentResolver().openOutputStream(uri,"wt")){
                    if(stream==null)throw new java.io.IOException();
                    file.writeTo(stream);
                }
                app.guardResult(1);
            }catch(Exception ex){app.guardResult(-1);}
        });
    }
    void result(int request,int result,Intent data) {
        if(request==GUARD){guardResult(result,data);return;}
        if(request==PICK && callback!=null) {
            ValueCallback<Uri[]> answer=callback;callback=null;
            if(pickEpoch!=epoch()){answer.onReceiveValue(null);return;}
            LinkedHashSet<Uri> items=new LinkedHashSet<>();
            if(result==Activity.RESULT_OK && data!=null) {
                if(safe(data.getData()))items.add(data.getData());
                // Some Android document providers return a single selection only in ClipData.
                if((multi || items.isEmpty()) && data.getClipData()!=null) {
                    android.content.ClipData clip=data.getClipData();
                    if(clip.getItemCount()>(multi?128:1)){answer.onReceiveValue(null);return;}
                    for(int i=0;i<clip.getItemCount();i++) {
                        Uri u=clip.getItemAt(i).getUri();
                        if(!safe(u)){answer.onReceiveValue(null);return;}
                        items.add(u);
                    }
                }
            }
            answer.onReceiveValue(items.isEmpty()||items.size()>128?null:items.toArray(new Uri[0]));
        } else if(request==SAVE && encoded!=null) {
            long owner=exportEpoch;
            String raw=encoded;encoded=null;
            if(owner!=epoch() || result!=Activity.RESULT_OK || data==null){notifyExport.accept(0);return;}
            Uri uri=data.getData();
            if(!safe(uri)){notifyExport.accept(-1);return;}
            io.execute(()->{
                try {
                    byte[] body=android.util.Base64.decode(raw,android.util.Base64.NO_WRAP);
                    if(owner!=epoch()){notifyExport.accept(0);return;}
                    try(OutputStream stream=host.getContentResolver().openOutputStream(uri,"wt")) {
                        if(stream==null)throw new java.io.IOException();
                        stream.write(body);stream.flush();
                    }
                    notifyExport.accept(1);
                } catch(Exception ex){notifyExport.accept(-1);}
            });
        }
    }
    synchronized void cancel(){
        picking=false;guardAbort();
        if(callback!=null){ValueCallback<Uri[]> previous=callback;callback=null;previous.onReceiveValue(null);}
        encoded=null;
    }
}
