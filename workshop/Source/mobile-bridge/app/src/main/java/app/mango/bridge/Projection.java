package app.mango.bridge;
import org.mango.controldeck.R;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.*;
import android.view.*;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import org.json.JSONObject;

public final class Projection extends Service  {
    static volatile boolean running;
    static volatile Projection active;
    final ActionGate gate=new ActionGate();
    private volatile boolean actions, analysis, apps;
    private volatile JSONObject decision;
    private String notifiedId;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final HandlerThread capture = new HandlerThread("MangoScreen");
    private MediaProjection projection;
    private VirtualDisplay display;
    private volatile ImageReader reader;
    private Handler frames;
    volatile LocalLink loop;
    String sessionCode(){ return live ? "В эфире" : code; }
    private volatile String jpeg;
    private volatile boolean live, connected;
    private volatile long lastContact;
    private long lastFrame;
    private volatile boolean assistant;
    private boolean watching;
    private int density;
    private String code;
    private static final String CHANNEL = "mango_bridge";
    private static final String STOP = "app.mango.bridge.STOP";

    @Override public IBinder onBind(Intent i) { return null; }

    ActionGate.Request currentRequest() {
        return active==this && live && actions && valid() ? gate.current(SystemClock.elapsedRealtime()) : null;
    }

    void resolved(String id,String result) {
        try { decision=new JSONObject().put("id",id).put("result",result); }
        catch (org.json.JSONException ignored) {}
        refresh();
    }

    private void refresh() {
        if (running && active==this) getSystemService(NotificationManager.class).notify(26,notification());
    }

    private Notification notification() {
        Intent stop = new Intent(this,Projection.class).setAction(STOP);
        PendingIntent action = PendingIntent.getService(this, 42,stop,PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent open = PendingIntent.getActivity(this, 43, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(this,CHANNEL)
            .setSmallIcon(R.drawable.notify_screen).setContentTitle("Mango · Показ экрана на ПК")
            .setContentText("До остановки" + (assistant ? " · Доступ ИИ разрешён" : ""))
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE)
            .addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"Остановить",action).build());
        ActionGate.Request req=currentRequest();
        notifiedId=req==null ? null : req.id;
        if (req!=null) {
            Intent review=new Intent(this,ReviewActivity.class).putExtra("id",req.id);
            PendingIntent approve=PendingIntent.getActivity(this,44,review,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_CANCEL_CURRENT);
            b.setContentTitle("Mango · Экран в эфире").setContentText("Нажмите, чтобы рассмотреть запрос")
                .setContentIntent(approve)
                .addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"Проверить",approve).build());
        }
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c,Intent i) { end(null); }
    };
    private final MediaProjection.Callback callback = new MediaProjection.Callback() {
        @Override public void onStop() { end(null); }
        @Override public void onCapturedContentResize(int w,int h) {
            if (running && display!=null) resize(w,h);
        }
    };

    private boolean valid() {
        return running && getSystemService(PowerManager.class).isInteractive()
            && !getSystemService(KeyguardManager.class).isKeyguardLocked();
    }
    private final Runnable timer = new Runnable() {
        @Override public void run() {
            long now = SystemClock.elapsedRealtime();
            if (!valid() || now-lastContact > (connected ? 15000 : 60000)) {
                end("Mango · Сеанс остановлен."); return;
            }
            ActionGate.Request req=currentRequest();
            if (!java.util.Objects.equals(notifiedId,req==null ? null : req.id)) refresh();
            main.postDelayed(this,500);
        }
    };

    @Override public int onStartCommand(Intent i,int flags,int id) {
        if (i == null || STOP.equals(i.getAction())) { end(null); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;
        try {
            code = i.getStringExtra("code");
            assistant = i.getBooleanExtra("assistant",false);
            actions = i.getBooleanExtra("actions",false);
            apps = actions;
            analysis = i.getBooleanExtra("analysis",false);
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Сеанс Mango",NotificationManager.IMPORTANCE_LOW));
            if (!nm.areNotificationsEnabled() || nm.getNotificationChannel(CHANNEL).getImportance()==0) {
                end("Разрешите уведомления сеанса."); return START_NOT_STICKY;
            }
            startForeground(26,notification(),android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            lastContact = SystemClock.elapsedRealtime();
            active = this;
            running = true;
            Display panel = getSystemService(WindowManager.class).getDefaultDisplay();
            DisplayMetrics metrics = new DisplayMetrics();
            panel.getRealMetrics(metrics);
            density = metrics.densityDpi;
            if (!valid()) throw new IllegalStateException();
            if (Build.VERSION.SDK_INT>=33)
                registerReceiver(screen,new IntentFilter(Intent.ACTION_SCREEN_OFF),Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(screen,new IntentFilter(Intent.ACTION_SCREEN_OFF));
            watching = true;
            Intent data = i.getParcelableExtra("grant");
            projection = getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,data);
            projection.registerCallback(callback,main);
            capture.start();
            frames = new Handler(capture.getLooper());
            resize(metrics.widthPixels,metrics.heightPixels);
            if (display == null) throw new IllegalStateException();
            loop = new LocalLink(this,i.getStringExtra("lan"));
            loop.start();
            main.post(timer);
        } catch (Exception failure) { end("Не удалось начать показ. Проверьте разрешения и сеть."); }
        return START_NOT_STICKY;
    }

    @Override public void onConfigurationChanged(android.content.res.Configuration next) {
        super.onConfigurationChanged(next);
        // Android 14+ reports the size of the shared app, which can differ from the panel.
        if (running && display!=null && Build.VERSION.SDK_INT<34) {
            DisplayMetrics metrics=new DisplayMetrics();
            getSystemService(WindowManager.class).getDefaultDisplay().getRealMetrics(metrics);
            resize(metrics.widthPixels,metrics.heightPixels);
        }
    }

    // Keep the same user-approved projection and virtual display across rotations.
    private void resize(int width,int height) {
        if (width<=0 || height<=0) return;
        float ratio=Math.min(1f,1280f/Math.max(width,height));
        int w=Math.max(2,Math.round(width*ratio/2)*2);
        int h=Math.max(2,Math.round(height*ratio/2)*2);
        ImageReader old=reader;
        if (old!=null && old.getWidth()==w && old.getHeight()==h) return;
        ImageReader next=null;
        try {
            next=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
            final ImageReader buffer=next;
            Runnable snapshot=() -> { if (buffer==reader && running) image(buffer); };
            next.setOnImageAvailableListener(src -> {
                if (running && src==reader && !frames.hasCallbacks(snapshot))
                    frames.postDelayed(snapshot, Math.max(0,(loop==null ? 100 : loop.frameDelay)-(SystemClock.elapsedRealtime()-lastFrame)));
            },frames);
            if (display==null) {
                display=projection.createVirtualDisplay("Mango",w,h,density,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,next.getSurface(),null,main);
            } else {
                display.resize(w,h,density);
                display.setSurface(next.getSurface());
            }
            jpeg=null;
            reader=next;
            frames.post(snapshot);
            if (old!=null) frames.post(old::close);
        } catch (RuntimeException ex) {
            if (next!=null && reader!=next) next.close();
            end("Не удалось изменить размер изображения.");
        }
    }

    private void image(ImageReader source) {
        try (Image img = source.acquireLatestImage()) {
            if (img == null || !running) return;
            long now = SystemClock.elapsedRealtime();
            lastFrame = now;
            if (loop!=null && loop.support!=null && loop.support.optBoolean("paused")) {
                jpeg=null;return;
            }
            int w = img.getWidth(), h = img.getHeight();
            Image.Plane p = img.getPlanes()[0];
            int stride = p.getRowStride()/p.getPixelStride();
            Bitmap padded = Bitmap.createBitmap(stride,h,Bitmap.Config.ARGB_8888);
            java.nio.ByteBuffer pixels = p.getBuffer();
            // Some devices omit the padding after the final row.
            if (pixels.remaining() < padded.getByteCount()) {
                java.nio.ByteBuffer full = java.nio.ByteBuffer.allocate(padded.getByteCount());
                full.put(pixels);
                full.rewind();
                pixels = full;
            }
            padded.copyPixelsFromBuffer(pixels);
            Bitmap crop = Bitmap.createBitmap(padded,0,0,w,h);
            if (crop != padded) padded.recycle();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            for (int quality : new int[]{loop!=null && loop.frameDelay>85?50:72,42,23,14}) {
                buf.reset();
                crop.compress(Bitmap.CompressFormat.JPEG,quality,buf);
                if (buf.size()<=135000) break;
            }
            crop.recycle();
            if (running && reader==source) jpeg = buf.size()<=135000 ? Base64.encodeToString(buf.toByteArray(),Base64.NO_WRAP) : null;
        } catch (RuntimeException e) { if (running) end("Не удалось получить изображение."); }
    }

    public String exchange(String request) throws Exception {
        return step(new JSONObject(request)).toString();
    }

    private JSONObject step(JSONObject request) throws Exception {
        JSONObject response = new JSONObject();
        if (request.has("cmd") || request.optBoolean("stop")) { end(null); return response; }
        long now = SystemClock.elapsedRealtime();
        if (!valid() || (connected && now-lastContact>15000)) {
            end(null); return response;
        }
        lastContact = now;
        connected = true;
        boolean wasLive = live;
        live = request.optBoolean("live");
        if (wasLive && !live) { end(null); return response; }
        if (assistant && request.optBoolean("revoke")) {
            assistant = false;
            main.post(this::refresh);
        }
        if (live) {
            actions &= request.optBoolean("actions");
            analysis &= request.optBoolean("analysis");
            apps &= actions && request.optBoolean("apps");
            JSONObject p=request.optJSONObject("proposal");
            if (p==null) gate.clear();
            else gate.update(actions,assistant,apps,now,p.optString("id"),p.optLong("seq"),
                              p.optString("action"),p.optString("actor"),p.optInt("ttl"));
            JSONObject reply=decision;
            if (reply!=null && p!=null && reply.optString("id").equals(p.optString("id")))
                response.put("decision",reply);
        }
        response.put("actions",actions).put("analysis",analysis).put("apps",apps);
        response.put("ready",true).put("assistant",assistant).put("control",false).put("manual",true);
        if (!live) response.put("code",code);
        if (live && valid()) response.put("frame",jpeg);
        return response;
    }

    public void end(String message) {
        running = live = false;
        main.post(() -> {
            if (message!=null) Toast.makeText(this,message,Toast.LENGTH_SHORT).show();
            stopSelf();
        });
    }

    @Override public void onDestroy() {
        running = live = false;
        if (active==this) active=null;
        gate.clear();
        decision=null;
        main.removeCallbacksAndMessages(null);
        if (watching) unregisterReceiver(screen);
        if (loop!=null) loop.shutdown();
        if (display!=null) display.release();
        ImageReader last=reader;
        reader=null;
        if (last!=null) frames.post(last::close);
        capture.quitSafely();
        if (projection!=null) { projection.unregisterCallback(callback); projection.stop(); }
        jpeg = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
