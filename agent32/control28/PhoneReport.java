package app.mango.bridge;
import android.app.*;
import android.bluetooth.*;
import android.content.*;
import android.hardware.*;
import android.location.*;
import android.net.*;
import android.net.wifi.*;
import android.os.*;
import org.json.*;
import java.util.*;
import java.io.*;
import java.util.concurrent.TimeUnit;

final class PhoneReport {
    static final Map<String,String> labels=new LinkedHashMap<>();
    static {
        String[] ids={"screen","touch","speaker","microphone","rear","front","sensor","wifi","bt","gps"};
        String[] names={"Экран","Сетка касаний","Динамик","Микрофон","Задняя камера","Передняя камера","Датчики","Wi-Fi","Bluetooth","GPS"};
        for(int i=0;i<ids.length;i++)labels.put(ids[i],names[i]);
    }
    static void put(JSONObject r,String k,Object v){
        try{r.put(k,v);}catch(JSONException ignored){}
    }
    static String wifi(Context c){
        try{
            WifiManager w=c.getSystemService(WifiManager.class);
            if(w==null)return "Нет адаптера";
            if(!w.isWifiEnabled())return "Выключен";
            ConnectivityManager cm=c.getSystemService(ConnectivityManager.class);
            for(Network n:cm.getAllNetworks()){
                NetworkCapabilities caps=cm.getNetworkCapabilities(n);
                if(caps!=null&&caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)){
                    int speed=w.getConnectionInfo().getLinkSpeed();
                    return "Подключён"+(speed>0?" · "+speed+" Мбит/с (канал)":"");
                }
            }
            return "Включён, нет подключения";
        }catch(Exception e){return "Нет данных";}
    }
    static String bluetooth(Context c){
        try{
            BluetoothAdapter bt=c.getSystemService(BluetoothManager.class).getAdapter();
            if(bt==null)return "Нет адаптера";
            if(!bt.isEnabled())return "Выключен";
            boolean audio=bt.getProfileConnectionState(BluetoothProfile.A2DP)==BluetoothProfile.STATE_CONNECTED||
                    bt.getProfileConnectionState(BluetoothProfile.HEADSET)==BluetoothProfile.STATE_CONNECTED;
            return audio?"Аудиоустройство подключено":"Включён, без активной аудиосвязи";
        }catch(Exception e){return "Нет доступа";}
    }
    static String gps(Context c){
        try{
            LocationManager m=c.getSystemService(LocationManager.class);
            if(!m.getAllProviders().contains("gps"))return "Нет GPS";
            return m.isProviderEnabled("gps")?"Включён":"Выключен";
        }catch(Exception e){return "Нет данных";}
    }
    static JSONObject snapshot(Context c,JSONObject tests,JSONObject privileged){
        JSONObject r=new JSONObject();
        put(r,"schema","mango.mobile/1");put(r,"time",System.currentTimeMillis());
        put(r,"maker",Build.MANUFACTURER);put(r,"model",Build.MODEL);put(r,"product",Build.DEVICE);
        put(r,"build",Build.DISPLAY);put(r,"android",Build.VERSION.RELEASE);put(r,"patch",Build.VERSION.SECURITY_PATCH);
        put(r,"chip",Build.VERSION.SDK_INT>=31&&!Build.UNKNOWN.equals(Build.SOC_MODEL)?Build.SOC_MODEL:Build.HARDWARE);
        put(r,"abi",Build.SUPPORTED_ABIS.length==0?"—":Build.SUPPORTED_ABIS[0]);
        put(r,"cores",Runtime.getRuntime().availableProcessors());
        ActivityManager.MemoryInfo mem=new ActivityManager.MemoryInfo();
        c.getSystemService(ActivityManager.class).getMemoryInfo(mem);
        put(r,"ram",mem.totalMem>>20);put(r,"available",mem.availMem>>20);
        StatFs fs=new StatFs(c.getFilesDir().getPath());
        put(r,"storage",fs.getTotalBytes()>>20);put(r,"free",fs.getAvailableBytes()>>20);
        android.util.DisplayMetrics dm=c.getResources().getDisplayMetrics();
        put(r,"display",dm.widthPixels+" × "+dm.heightPixels+" · "+dm.densityDpi+" dpi");
        put(r,"sensors",c.getSystemService(SensorManager.class).getSensorList(Sensor.TYPE_ALL).size());
        Intent b=c.registerReceiver(null,new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if(b!=null){
            int level=b.getIntExtra("level",-1),scale=b.getIntExtra("scale",-1),temp=b.getIntExtra("temperature",-1000);
            if(level>=0&&scale>0&&level<=scale)put(r,"level",100*level/scale);
            if(temp>=-600&&temp<=1100)put(r,"temp",temp/10.0);
            int mv=b.getIntExtra("voltage",0);if(mv>0&&mv<=30000)put(r,"mv",mv);
            if(Build.VERSION.SDK_INT>=34&&b.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT,-1)>=0)
                put(r,"cycles",b.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT,-1));
            String[] health={"—","Неизвестно","Норма","Перегрев","Неисправен","Перенапряжение","Ошибка","Переохлаждение"};
            int h=b.getIntExtra("health",0);if(h>=0&&h<health.length)put(r,"health",health[h]);
            int plugged=b.getIntExtra("plugged",-1);
            if(plugged>=0)put(r,"power",plugged==0?"От батареи":"Внешнее питание");
        }
        put(r,"wifi",wifi(c));put(r,"bluetooth",bluetooth(c));put(r,"gps",gps(c));
        boolean su=new File("/system/bin/su").exists()||new File("/system/xbin/su").exists();
        put(r,"root",su?"Виден su, права не проверены":"Не проверялся");
        try{put(r,"magisk","Приложение "+c.getPackageManager().getPackageInfo("com.topjohnwu.magisk",0).versionName);}
        catch(Exception e){put(r,"magisk","Приложение не видно");}
        for(String k:new String[]{"root","magisk","cycles"})if(privileged.has(k))put(r,k,privileged.opt(k));
        put(r,"tests",tests);put(r,"artex",ArtexService.findings(r));
        return r;
    }
    // Called only on the phone after a foreground confirmation. No arguments from the network.
    static JSONObject probeRoot(){
        JSONObject result=new JSONObject();put(result,"root","Нет ответа или отказ");
        java.lang.Process p=null;
        try{
            p=new ProcessBuilder("su","-c","/system/bin/id -u; magisk -v 2>/dev/null || echo unknown; cat /sys/class/power_supply/battery/cycle_count 2>/dev/null").start();
            if(!p.waitFor(25,TimeUnit.SECONDS))return result;
            try(BufferedReader in=new BufferedReader(new InputStreamReader(p.getInputStream()))){
                if(!"0".equals(in.readLine()))return result;
                put(result,"root","Подтверждён UID 0");
                String v=in.readLine(),n=in.readLine();
                if(v!=null&&v.matches("[0-9][0-9A-Za-z._+ :()-]{0,68}"))put(result,"magisk","Версия "+v);
                if(n!=null&&n.matches("[0-9]{1,5}"))put(result,"cycles",Integer.parseInt(n));
            }
        }catch(Exception ignored){}finally{if(p!=null)p.destroy();}
        return result;
    }
    static boolean imei(String id){
        if(!id.matches("[0-9]{15}")||id.equals("000000000000000"))return false;
        int sum=0;
        for(int i=0;i<15;i++){int v=(id.charAt(i)-48)*(1+i%2);sum+=v/10+v%10;}
        return sum%10==0;
    }
}
