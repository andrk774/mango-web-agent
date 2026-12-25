package app.mango.bridge;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.*;
import android.hardware.Camera;
import android.widget.*;
import android.Manifest;
import android.content.pm.PackageManager;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
public final class Scan extends Activity implements SurfaceHolder.Callback {
    private Camera camera;
    private SurfaceView view;
    private boolean resumed;
    private final ExecutorService reader=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean(false);
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        TextView hint=new TextView(this);hint.setText("Наведите камеру на QR в разделе «ID и устройства»");hint.setPadding(32,88,32,30);hint.setTextSize(18);root.addView(hint);
        view=new SurfaceView(this);view.getHolder().addCallback(this);root.addView(view,-1,-1);setContentView(root);
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.CAMERA},7);
    }
    @Override public void onRequestPermissionsResult(int n,String[] p,int[] grants){
        super.onRequestPermissionsResult(n,p,grants);
        if(grants.length==0||grants[0]!=PackageManager.PERMISSION_GRANTED)finish();else start();
    }
    @Override public void onResume(){super.onResume();resumed=true;start();}
    @Override public void onPause(){resumed=false;release();super.onPause();}
    @Override public void onDestroy(){reader.shutdownNow();super.onDestroy();}
    public void surfaceCreated(SurfaceHolder h){start();}
    public void surfaceDestroyed(SurfaceHolder h){release();}
    public void surfaceChanged(SurfaceHolder h,int f,int w,int t){}
    void release(){if(camera!=null){camera.setPreviewCallback(null);camera.release();camera=null;}}
    void start(){
        if(!resumed||camera!=null||!view.getHolder().getSurface().isValid()||checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)return;
        try{
            camera=Camera.open();Camera.Parameters p=camera.getParameters();
            if(p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)){
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);camera.setParameters(p);
            }
            Camera.Size size=camera.getParameters().getPreviewSize();
            camera.setDisplayOrientation(90);camera.setPreviewDisplay(view.getHolder());
            camera.setPreviewCallback((raw,c)->{
                if(!resumed||raw==null||!busy.compareAndSet(false,true))return;
                final byte[] copy=raw.clone();
                reader.execute(()->{
                    try{
                        LuminanceSource y=new PlanarYUVLuminanceSource(copy,size.width,size.height,0,0,size.width,size.height,false);
                        String s=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(y))).getText();
                        if(Post.QR.matcher(s).matches())runOnUiThread(()->{if(resumed){setResult(RESULT_OK,new Intent().putExtra("qr",s));finish();}});
                    }catch(Exception ignored){}finally{busy.set(false);}
                });
            });camera.startPreview();
        }catch(Exception e){release();Toast.makeText(this,"Камера недоступна. Вставьте код вручную.",Toast.LENGTH_LONG).show();finish();}
    }
}
