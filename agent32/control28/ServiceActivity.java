package app.mango.bridge;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.*;
import android.hardware.Camera;
import android.location.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;
import java.util.zip.*;

/** Attended tests. No background service, file path access, or inbound commands. */
public final class ServiceActivity extends Activity {
    static final int INK=0xff103d35, GREEN=0xff006c56, FAINT=0xffddf2e9, GOLD=0xffffbd54, RED=0xffa42c43;
    static final String[] tabs={"Обзор","Тесты","Artex","Архив","Журнал"};
    final Handler main=new Handler(Looper.getMainLooper());
    final ExecutorService work=Executors.newSingleThreadExecutor();
    String referenceId,expected;
    final ArrayList<Uri> chosen=new ArrayList<>();
    JSONObject tests=new JSONObject(),privileged=new JSONObject(),current;
    LinearLayout content;ScrollView scroll;TextView message;
    int page;String resumeTest;
    byte[] export;
    AlertDialog active;
    Runnable release;
    boolean busy;
    int px(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    GradientDrawable shape(int color,int radius){GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(px(radius));return bg;}
    LinearLayout box(LinearLayout parent,boolean row){
        LinearLayout b=new LinearLayout(this);b.setOrientation(row?0:1);
        if(parent!=null)parent.addView(b,-1,-2);return b;
    }
    LinearLayout panel(){
        LinearLayout b=box(content,false);
        b.setPadding(px(16),px(11),px(16),px(16));b.setBackground(shape(Color.WHITE,20));
        ((LinearLayout.LayoutParams)b.getLayoutParams()).topMargin=px(12);return b;
    }
    TextView text(LinearLayout p,String s,int size,int color){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);t.setLineSpacing(px(2),1);
        t.setPadding(0,px(6),0,px(5));if(size>=18)t.setTypeface(Typeface.DEFAULT_BOLD);p.addView(t,-1,-2);return t;
    }
    Button button(LinearLayout p,String s,int color,Runnable action){
        Button b=new Button(this);b.setText(s);b.setTextColor(color==GREEN?Color.WHITE:INK);b.setTextSize(15);
        b.setAllCaps(false);b.setBackground(shape(color,14));b.setMinWidth(0);b.setMinimumWidth(0);b.setPadding(px(13),px(9),px(13),px(9));
        b.setFilterTouchesWhenObscured(true);b.setOnClickListener(v->action.run());
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(p.getOrientation()==0?-2:-1,-2);
        lp.topMargin=px(7);if(p.getOrientation()==0)lp.rightMargin=px(6);p.addView(b,lp);return b;
    }
    EditText field(LinearLayout p,String s){
        EditText e=new EditText(this);e.setHint(s);e.setTextColor(INK);e.setHintTextColor(0xff5e756f);
        e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
        p.addView(e,-1,-2);return e;
    }
    void announce(String s){if(!isFinishing()&&!isDestroyed()){message.setText(s);Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}}
    void confirm(String title,String detail,Runnable action){
        new AlertDialog.Builder(this).setTitle(title).setMessage(detail).setNegativeButton("Отмена",null)
            .setPositiveButton("Продолжить",(d,i)->action.run()).show();
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root=box(null,false);root.setBackgroundColor(0xfff2f7f4);
        root.setOnApplyWindowInsetsListener((v,i)->{root.setPadding(px(14)+i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop()+px(6),
            px(14)+i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
        TextView heading=text(root,"‹  Mango Mobile Service",23,INK);heading.setOnClickListener(v->finish());
        HorizontalScrollView nav=new HorizontalScrollView(this);LinearLayout row=box(null,true);
        nav.addView(row);root.addView(nav,-1,-2);
        for(int i=0;i<tabs.length;i++){int n=i;button(row,tabs[n],FAINT,()->show(n));}
        message=text(root,"Локально  ·  Android "+Build.VERSION.RELEASE,14,GREEN);
        scroll=new ScrollView(this);content=box(null,false);content.setPadding(0,0,0,px(28));
        scroll.addView(content);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
        show(0);
    }
    JSONObject snapshot(){return PhoneReport.snapshot(this,tests,privileged);}
    void show(int n){
        page=n;content.removeAllViews();current=snapshot();scroll.scrollTo(0,0);
        if(!busy)message.setText(tabs[n]+"   /   Локально на телефоне");
        switch(n){case 0:overview();break;case 1:checks();break;case 2:advisor();break;case 3:backup();break;case 4:history();}
    }
    String stat(String k,String unit){return current.has(k)?current.optString(k)+unit:"—";}
    void overview(){
        LinearLayout top=panel();top.setBackground(shape(INK,20));
        text(top,Build.MANUFACTURER+"   /   Android "+Build.VERSION.RELEASE,14,FAINT);
        text(top,Build.MODEL,25,Color.WHITE);
        text(top,stat("level"," %")+"     "+stat("temp"," °C")+"     "+stat("mv"," мВ"),19,GOLD);
        text(top,stat("power","")+"  ·  "+stat("health","")+"  ·  Циклы "+stat("cycles",""),14,FAINT);
        button(top,"Обновить показатели",GOLD,()->show(0));
        LinearLayout info=panel();text(info,"Система",20,INK);
        text(info,stat("chip","")+"  ·  "+stat("abi","")+"  ·  Ядер "+stat("cores","")+
             "\nОЗУ свободно "+stat("available","")+" из "+stat("ram"," МиБ")+
             "\nМесто "+stat("free","")+" из "+stat("storage"," МиБ")+
             "\nЭкран "+stat("display","")+"\nДатчиков "+stat("sensors","")+
             "\nУстройство "+Build.DEVICE+"\nСборка "+Build.DISPLAY+"\nПатч "+Build.VERSION.SECURITY_PATCH,15,INK);
        text(info,"Wi-Fi · "+stat("wifi","")+"\nBluetooth · "+stat("bluetooth","")+"\nGPS · "+stat("gps",""),15,GREEN);
        button(info,"Проверить компоненты",GREEN,()->show(1));
        LinearLayout r=panel();text(r,"Root и Magisk",19,INK);
        text(r,stat("root","")+"\n"+stat("magisk","")+"\nСкрытые установки могут не определяться.",15,INK);
        button(r,"Проверить с Root",FAINT,()->confirm("Запросить права su?",
            "Только чтение UID, версии Magisk и числа циклов батареи. Разрешайте однократно. Для остальных функций Root не нужен.",()->{
            if(busy)return;busy=true;message.setText("Проверяю доступ…");
            work.execute(()->{JSONObject probe=PhoneReport.probeRoot();main.post(()->{
                if(isDestroyed())return;busy=false;privileged=probe;if(page==0)show(0);announce(probe.optString("root"));});});
        }));
        LinearLayout id=panel();text(id,"Проверка IMEI",19,INK);
        EditText imei=field(id,"15 цифр");imei.setInputType(2);imei.setSaveEnabled(false);imei.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        TextView line=text(id,"Номер не сохраняется. Проверяется только формат.",14,GREEN);
        button(id,"Проверить контрольную цифру",FAINT,()->{
            boolean ok=PhoneReport.imei(imei.getText().toString().trim());imei.setText("");
            line.setText(ok?"Формат и контрольная цифра верны. Статус устройства неизвестен.":"Проверьте 15 цифр IMEI.");
        });
        extraTools(id,imei,line);
        reportButtons(panel());
    }
    void reportButtons(LinearLayout p){
        text(p,"Отчёт",19,INK);text(p,"Модель, параметры и отметки тестов. Заметки остаются на телефоне.",14,INK);
        button(p,"Передать на ПК по QR",GREEN,()->startActivity(new Intent(this,CenterActivity.class).putExtra("report",snapshot().toString())));
        button(p,"Сохранить JSON",FAINT,()->saveReport(snapshot().toString(),"Mango-Mobile.json"));
        button(p,"Записать в журнал",FAINT,()->show(4));
    }
    void advisor(){
        LinearLayout p=panel();text(p,"Artex  /  Диагностика",21,INK);
        text(p,current.optString("artex"),16,INK);
        text(p,"Подбор проверки по описанию симптомов работает на устройстве. Это ориентир для диагностики.",14,GREEN);
        EditText query=field(p,"Например, «греется телефон»");
        TextView answer=text(p,"",16,INK);
        button(p,"Подобрать проверку",GREEN,()->answer.setText(ArtexService.help(this,query.getText().toString())));
        button(p,"Перейти к тестам",FAINT,()->show(1));
    }
    void checks(){
        LinearLayout p=panel();text(p,"Проверка компонентов",20,INK);
        text(p,"Всего тестов 10. Отмечайте результат после проверки. Снимки, речь и координаты не сохраняются.",15,INK);
        for(String k:PhoneReport.labels.keySet()){
            String v=tests.optString(k);
            button(p,PhoneReport.labels.get(k)+"   ·   "+("ok".equals(v)?"Исправно":"fail".equals(v)?"Проблема":"skip".equals(v)?"Пропущено":"Начать"),"ok".equals(v)?FAINT:"fail".equals(v)?GOLD:GREEN,()->start(k));
        }
        button(p,"Новая проверка",FAINT,()->confirm("Очистить отметки?","Записи в журнале сохранятся.",()->{tests=new JSONObject();show(1);}));
        reportButtons(panel());
    }
    void mark(String k,String state){PhoneReport.put(tests,k,state);show(1);}
    void start(String k){
        String permission=k.equals("microphone")?Manifest.permission.RECORD_AUDIO:
            (k.equals("front")||k.equals("rear"))?Manifest.permission.CAMERA:
            k.equals("bt")&&Build.VERSION.SDK_INT>=31?Manifest.permission.BLUETOOTH_CONNECT:
            k.equals("gps")?Manifest.permission.ACCESS_FINE_LOCATION:null;
        if(permission!=null&&checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED){
            resumeTest=k;requestPermissions(k.equals("gps")?new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,permission}:new String[]{permission},31);return;
        }
        LinearLayout view=box(null,false);view.setPadding(px(20),0,px(20),0);
        TextView hint=text(view,"",15,INK);
        AlertDialog d=new AlertDialog.Builder(this).setTitle(PhoneReport.labels.get(k)).setView(view)
            .setPositiveButton("Исправно",(a,i)->mark(k,"ok")).setNegativeButton("Сбой",(a,i)->mark(k,"fail"))
            .setNeutralButton("Пропуск",(a,i)->mark(k,"skip")).create();
        active=d;d.setOnDismissListener(a->{if(active==d)stopTest();});d.show();
        try{
            switch(k){
                case "screen":
                    hint.setText("Касайтесь поля для смены цвета. Осмотрите экран на каждом фоне.");
                    final int[] colors={Color.WHITE,Color.RED,Color.GREEN,Color.BLUE,Color.BLACK,Color.GRAY};
                    View color=new View(this);color.setBackgroundColor(colors[0]);int[] index={0};
                    color.setOnClickListener(v->v.setBackgroundColor(colors[++index[0]%colors.length]));view.addView(color,-1,px(238));break;
                case "touch":hint.setText("Проведите по всем 48 участкам поля.");view.addView(new Grid(hint),-1,px(270));break;
                case "speaker":
                    hint.setText("Убавьте громкость, отключите наушники. Проверьте, слышен ли короткий тон.");
                    ToneGenerator tone=new ToneGenerator(AudioManager.STREAM_MUSIC,30);release=tone::release;
                    button(view,"Воспроизвести",GREEN,()->tone.startTone(ToneGenerator.TONE_DTMF_5,750));break;
                case "microphone":mic(hint);break;
                case "rear":case "front":camera(view,hint,k.equals("front"));break;
                case "sensor":sensors(hint);break;
                case "wifi":hint.setText(PhoneReport.wifi(this)+"\nДля проверки передачи отправьте отчёт на ПК по Wi-Fi.");break;
                case "bt":hint.setText(PhoneReport.bluetooth(this)+"\nПроверьте соединение с известным аксессуаром в настройках Android.");break;
                case "gps":gps(hint);break;
            }
        }catch(Exception e){hint.setText("Тест недоступен. Проверьте разрешения и занятость устройства.");d.getButton(-1).setEnabled(false);}
    }
    @Override public void onRequestPermissionsResult(int req,String[] permissions,int[] results){
        super.onRequestPermissionsResult(req,permissions,results);
        if(req!=31||resumeTest==null)return;String k=resumeTest;resumeTest=null;
        if(results.length>0&&results[results.length-1]==PackageManager.PERMISSION_GRANTED)start(k);
        else{mark(k,"skip");announce("Нет разрешения для теста.");}
    }
    final class Grid extends View{
        Paint paint=new Paint();boolean[] seen=new boolean[48];TextView hint;
        Grid(TextView h){super(ServiceActivity.this);hint=h;}
        protected void onDraw(Canvas c){
            float w=getWidth()/6f,h=getHeight()/8f;
            for(int n=0;n<48;n++){float x=n%6*w,y=n/6*h;paint.setColor(seen[n]?GREEN:FAINT);c.drawRect(x+1,y+1,x+w-1,y+h-1,paint);}
        }
        public boolean onTouchEvent(MotionEvent e){
            for(int i=0;i<e.getPointerCount();i++){
                int x=(int)(6*e.getX(i)/getWidth()),y=(int)(8*e.getY(i)/getHeight());
                if(x>=0&&x<6&&y>=0&&y<8)seen[x+y*6]=true;
            }
            int count=0;for(boolean a:seen)if(a)count++;hint.setText("Участков проверено "+count+" из 48");invalidate();return true;
        }
    }
    void mic(TextView t){
        int rate=16000;
        AudioRecord rec=new AudioRecord(MediaRecorder.AudioSource.MIC,rate,AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,Math.max(8192,AudioRecord.getMinBufferSize(rate,16,2)));
        java.util.concurrent.atomic.AtomicBoolean running=new java.util.concurrent.atomic.AtomicBoolean(true);
        release=()->{running.set(false);try{rec.stop();}catch(Exception ignored){}rec.release();};
        rec.startRecording();
        t.setText("Говорите рядом с микрофоном. Тест длится 6 секунд.");
        new Thread(()->{
            short[] b=new short[1600];int peak=0;long end=SystemClock.elapsedRealtime()+6000;
            while(running.get()&&SystemClock.elapsedRealtime()<end){
                int n;try{n=rec.read(b,0,b.length);}catch(RuntimeException e){break;}if(n<=0)break;
                int amp=0;for(int i=0;i<n;i++)amp=Math.max(amp,Math.abs((int)b[i]));
                peak=Math.max(amp,peak);int v=amp;
                main.post(()->{if(running.get())t.setText("Говорите в микрофон. Амплитуда "+v+" из 32768.");});
            }
            int max=peak;Arrays.fill(b,(short)0);
            main.post(()->{if(running.get()&&release!=null){release.run();release=null;t.setText("Пик "+max+" из 32768. Сравните с уровнем в тишине.");}});
        },"Mango audio meter").start();
    }
    @SuppressWarnings("deprecation")
    void camera(LinearLayout p,TextView hint,boolean front){
        Camera.CameraInfo info=new Camera.CameraInfo();int id=-1;
        for(int i=0;i<Camera.getNumberOfCameras();i++){
            Camera.getCameraInfo(i,info);if(info.facing==(front?1:0)){id=i;break;}
        }
        if(id<0)throw new IllegalStateException();
        Camera cam=Camera.open(id);
        release=()->{try{cam.stopPreview();}catch(Exception ignored){}cam.release();};
        int angle=getWindowManager().getDefaultDisplay().getRotation()*90;
        cam.setDisplayOrientation(front?(720-info.orientation-angle)%360:(360+info.orientation-angle)%360);
        TextureView texture=new TextureView(this);
        hint.setText("Проверьте изображение и резкость. Только предпросмотр.");
        texture.setSurfaceTextureListener(new TextureView.SurfaceTextureListener(){
            public void onSurfaceTextureAvailable(SurfaceTexture s,int w,int h){
                try{cam.setPreviewTexture(s);cam.startPreview();}catch(Exception e){hint.setText("Не удалось запустить камеру.");}
            }
            public void onSurfaceTextureSizeChanged(SurfaceTexture s,int w,int h){}
            public boolean onSurfaceTextureDestroyed(SurfaceTexture s){return true;}
            public void onSurfaceTextureUpdated(SurfaceTexture s){}
        });
        p.addView(texture,-1,px(250));
    }
    void sensors(TextView t){
        SensorManager sm=getSystemService(SensorManager.class);
        Map<Integer,String> values=new LinkedHashMap<>();
        SensorEventListener watch=new SensorEventListener(){
            public void onAccuracyChanged(Sensor s,int a){}
            public void onSensorChanged(SensorEvent e){
                StringBuilder line=new StringBuilder(e.sensor.getName()).append("\n");
                for(int i=0;i<Math.min(3,e.values.length);i++)line.append(String.format(Locale.ROOT,"%.2f  ",e.values[i]));
                values.put(e.sensor.getType(),line.toString());t.setText(String.join("\n",values.values()));
            }
        };
        release=()->sm.unregisterListener(watch);
        t.setText("Наклоните телефон и закройте датчик освещения.");
        for(int id:new int[]{1,4,5,8,2}){
            Sensor s=sm.getDefaultSensor(id);
            if(s!=null&&sm.registerListener(watch,s,SensorManager.SENSOR_DELAY_NORMAL))values.put(id,s.getName()+" · ожидание");
        }
        if(values.isEmpty())t.setText("Нет доступных датчиков для теста.");
    }
    void gps(TextView t){
        LocationManager loc=getSystemService(LocationManager.class);
        if(!loc.isProviderEnabled("gps")){t.setText("GPS выключен или недоступен.");return;}
        t.setText("Ожидание GPS до 60 секунд. Выйдите на открытое место. Координаты не записываются.");
        final Runnable[] cleanup=new Runnable[1];
        LocationListener l=new LocationListener(){
            public void onLocationChanged(Location x){
                if(active==null||release!=cleanup[0])return;
                t.setText("GPS получил позицию. Точность около "+Math.round(x.getAccuracy())+" м.");release.run();release=null;
            }
            public void onStatusChanged(String s,int a,Bundle b){}
            public void onProviderDisabled(String p){}
            public void onProviderEnabled(String p){}

        };
        Runnable timeout=()->{if(active!=null&&release!=null){release.run();release=null;t.setText("Нет фиксации за минуту. Повторите под открытым небом.");}};
        release=()->{main.removeCallbacks(timeout);loc.removeUpdates(l);};cleanup[0]=release;
        loc.requestLocationUpdates("gps",1000,0,l);main.postDelayed(timeout,60000);
    }

    void stopTest(){
        active=null;Runnable end=release;release=null;if(end!=null)try{end.run();}catch(Exception ignored){}
    }
    @Override protected void onPause(){
        if(active!=null){active.dismiss();stopTest();}super.onPause();
    }
    @Override protected void onDestroy(){
        stopTest();work.shutdownNow();super.onDestroy();
    }
    SharedPreferences db(){return getSharedPreferences("service30",MODE_PRIVATE);}
    JSONArray entries(){
        try{return new JSONArray(db().getString("log","[]"));}catch(Exception e){return new JSONArray();}
    }
    void history(){
        LinearLayout p=panel();text(p,"Журнал обслуживания",20,INK);
        text(p,"Последние 40 записей хранятся в приложении. Экспорт включает ваши заметки.",14,INK);
        EditText note=field(p,"Симптом, замена детали или результат ремонта");
        button(p,"Сохранить проверку",GREEN,()->{
            JSONArray list=entries();JSONObject item=snapshot();
            PhoneReport.put(item,"note",note.getText().toString());list.put(item);
            if(list.length()>40)list.remove(0);
            db().edit().putString("log",list.toString()).apply();show(4);announce("Запись добавлена");
        });
        JSONArray list=entries();if(list.length()==0)return;
        button(p,"Экспорт журнала",FAINT,()->saveReport(list.toString(),"Mango-History.json"));
        button(p,"Очистить журнал",FAINT,()->confirm("Удалить журнал?","Записи на этом устройстве будут удалены.",()->{db().edit().remove("log").apply();show(4);}));
        for(int i=list.length()-1;i>=0;i--){
            JSONObject item=list.optJSONObject(i);if(item==null)continue;
            LinearLayout card=panel();text(card,DateFormat.getDateTimeInstance().format(new Date(item.optLong("time"))),16,GREEN);
            text(card,item.optString("note")+"\n"+item.optString("artex"),15,INK);
            button(card,"Открыть запись",FAINT,()->new AlertDialog.Builder(this).setTitle(item.optString("model")).setMessage(item.toString()).setPositiveButton("Закрыть",null).show());
        }
    }
    Intent local(Intent i){return i.addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY,true);}
    void saveReport(String s,String name){
        if(busy)return;export=s.getBytes(StandardCharsets.UTF_8);
        startActivityForResult(local(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE,name)),42);
    }
    void backup(){
        LinearLayout p=panel();text(p,"Локальная копия",21,INK);
        text(p,"Выберите до 100 файлов из доступных Android папок. ZIP не зашифрован. Укажите место на устройстве или USB-накопителе. Данные других приложений не читаются.",15,INK);
        text(p,"Выбрано файлов · "+chosen.size(),16,GREEN);
        button(p,"Выбрать файлы",FAINT,()->{
            if(!busy)startActivityForResult(local(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true)),40);
        });
        button(p,"Создать ZIP",GREEN,()->{
            if(chosen.isEmpty()||busy){announce("Сначала выберите файлы.");return;}
            startActivityForResult(local(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/zip").putExtra(Intent.EXTRA_TITLE,"Mango-"+System.currentTimeMillis()+".zip")),41);
        });
        text(p,"Для восстановления откройте ZIP в приложении «Файлы» и извлеките содержимое в новую папку.",14,INK);
        reportButtons(panel());
    }
    String fileName(Uri u){
        try(Cursor c=getContentResolver().query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst()&&!c.isNull(0)){
                String n=c.getString(0).replaceAll("[^\\p{L}\\p{N}_. -]","_").trim();
                if(n.length()>0)return n.substring(0,Math.min(n.length(),124));
            }
        }catch(Exception ignored){}return "file";
    }
    void archive(OutputStream out,List<Uri> files)throws IOException{
        byte[] bytes=new byte[65536];int index=0;
        try(ZipOutputStream z=new ZipOutputStream(out)){
            for(Uri u:files){
                z.putNextEntry(new ZipEntry(String.format(Locale.ROOT,"%03d-",++index)+fileName(u)));
                try(InputStream in=getContentResolver().openInputStream(u)){
                    if(in==null)throw new IOException();int n;
                    while((n=in.read(bytes))!=-1){if(Thread.interrupted())throw new InterruptedIOException();z.write(bytes,0,n);}
                }
                z.closeEntry();
            }
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK||data==null||busy){referenceId=null;expected=null;return;}
        if(request==43||request==44){
            Uri doc=data.getData();
            if(doc==null||!"content".equals(doc.getScheme()))return;
            String pattern=request==43?referenceId:expected;
            referenceId=null;expected=null;
            if(pattern==null){announce("Повторите проверку.");return;}
            busy=true;message.setText("Читаю файл локально…");
            work.execute(()->{
                String answer;
                try(InputStream stream=getContentResolver().openInputStream(doc)){
                    answer=request==43?reference(stream,pattern):verifyFile(stream,pattern);
                }catch(Exception e){answer="Не удалось прочитать файл. Проверьте формат и размер.";}
                final String resultText=answer;
                main.post(()->{busy=false;if(!isFinishing()&&!isDestroyed()){
                    message.setText("Проверка завершена");
                    new AlertDialog.Builder(this).setTitle("Результат проверки").setMessage(resultText).setPositiveButton("Закрыть",null).show();
                }});
            });return;
        }
        if(request==40){
            LinkedHashSet<Uri> files=new LinkedHashSet<>();ClipData clip=data.getClipData();
            if(clip!=null)for(int i=0;i<clip.getItemCount();i++)files.add(clip.getItemAt(i).getUri());
            else files.add(data.getData());
            files.removeIf(u->u==null||!"content".equals(u.getScheme()));
            if(files.size()>100){announce("Выберите до 100 файлов.");return;}
            chosen.clear();chosen.addAll(files);show(3);return;
        }
        Uri dest=data.getData();
        if(dest==null||!"content".equals(dest.getScheme())||chosen.contains(dest))return;
        if((request!=41&&request!=42)||(request==41&&chosen.isEmpty())||(request==42&&export==null)){announce("Повторите сохранение.");return;}
        busy=true;message.setText("Сохранение… Не закрывайте раздел.");
        ArrayList<Uri> files=new ArrayList<>(chosen);byte[] json=export;
        work.execute(()->{
            try{
                try(OutputStream out=getContentResolver().openOutputStream(dest,"w")){
                    if(out==null)throw new IOException();
                    if(request==41)archive(out,files);else out.write(json);
                }
                main.post(()->{busy=false;announce(request==41?"ZIP сохранён. Проверьте содержимое.":"JSON сохранён.");});
            }catch(Exception e){main.post(()->{busy=false;announce("Ошибка записи. Удалите неполную копию и повторите.");});}
        });
    }
    void extraTools(LinearLayout id,EditText imei,TextView result){
        button(id,"Проверить по своему JSON",FAINT,()->{
            if(busy)return;
            String code=imei.getText().toString().trim();imei.setText("");
            if(!PhoneReport.imei(code)){result.setText("Введите корректный IMEI.");return;}
            referenceId=code;
            startActivityForResult(local(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")),43);
        });
        text(id,"Формат справочника описан на ПК во вкладке «IMEI и гарантия». Сведения зависят от даты и источника выгрузки.",14,INK);
        LinearLayout p=panel();text(p,"Гарантия по чеку",19,INK);
        EditText date=field(p,"Дата покупки ГГГГ-ММ-ДД"),months=field(p,"Срок в месяцах");
        months.setInputType(2);TextView end=text(p,"",15,GREEN);
        button(p,"Рассчитать",FAINT,()->{
            try{
                int count=Integer.parseInt(months.getText().toString());if(count<1||count>240)throw new IllegalArgumentException();
                java.time.LocalDate d=java.time.LocalDate.parse(date.getText().toString().trim());
                end.setText("Ориентировочно до "+d.plusMonths(count)+". Проверьте условия производителя.");
            }catch(Exception e){end.setText("Укажите дату и срок от 1 до 240 месяцев.");}
        });
        LinearLayout f=panel();text(f,"Прошивки",19,INK);
        String vendor=Build.MANUFACTURER.toLowerCase(Locale.ROOT);
        String source=vendor.contains("google")?"developers.google.com/android/ota":vendor.contains("samsung")?"samsung.com · Smart Switch":
            vendor.contains("xiaomi")?"mi.com/global/support":vendor.contains("motorola")?"support.motorola.com · Software Fix":
            vendor.contains("sony")?"sony.com · Xperia Companion":"Официальная поддержка производителя";
        text(f,source+"\nКод устройства · "+Build.DEVICE+"\nСравните регион и модель вручную. Каталог пакетов доступен на ПК.",15,INK);
        EditText hash=field(f,"Ожидаемый SHA-256");
        button(f,"Проверить локальный пакет",GREEN,()->{
            if(busy)return;String h=hash.getText().toString().trim();
            if(!h.matches("[a-fA-F0-9]{64}")){announce("Введите 64 символа SHA-256.");return;}
            expected=h;startActivityForResult(local(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")),44);
        });
    }
    static String verifyFile(InputStream in,String expected)throws Exception{
        java.security.MessageDigest md=java.security.MessageDigest.getInstance("SHA-256");
        byte[] data=new byte[131072];int n;long size=0;
        while((n=in.read(data))!=-1){if(Thread.interrupted())throw new InterruptedIOException();md.update(data,0,n);size+=n;}
        if(size==0)throw new IOException();
        StringBuilder hex=new StringBuilder();for(byte b:md.digest())hex.append(String.format(Locale.ROOT,"%02x",b&255));
        return (expected.equalsIgnoreCase(hex.toString())?"SHA-256 совпал. Совместимость устройства проверьте отдельно.":"SHA-256 отличается. Не используйте пакет.")+"\n"+hex;
    }
    static String reference(InputStream stream,String code)throws Exception{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();int n;byte[] chunk=new byte[8192];
        while((n=stream.read(chunk))!=-1){if(bytes.size()+n>4194304)throw new IOException();bytes.write(chunk,0,n);}
        JSONObject r=new JSONObject(bytes.toString("UTF-8"));
        String source=r.getString("source").trim();if(source.isEmpty()||source.length()>120)throw new IOException();
        String date=java.time.LocalDate.parse(r.getString("date")).toString();
        JSONArray items=r.getJSONArray("items");String found=null;
        for(int i=0;i<items.length();i++){
            JSONObject entry=items.getJSONObject(i);String value=entry.getString("imei");
            if(!PhoneReport.imei(value)||!Arrays.asList("listed","clear").contains(entry.getString("status")))throw new IOException();
            if(!code.equals(value))continue;
            if(found!=null)throw new IOException();
            found="listed".equals(entry.getString("status"))?"В этом списке есть ограничение.":"По этой выгрузке ограничений нет.";
            if(entry.has("warrantyUntil"))found+="\nПо выгрузке гарантия до "+java.time.LocalDate.parse(entry.getString("warrantyUntil"));
        }
        return source+" · "+date+"\n"+(found==null?"Записи нет. Статус неизвестен.":found)+"\nОнлайн-проверка не выполнялась.";
    }
}
