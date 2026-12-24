package app.mango.bridge;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;


/** Foreground-only, per-phone capabilities. No automatic clipboard or filesystem access. */
public final class CenterActivity extends Activity {
    static final int GREEN=0xff006d58,INK=0xff12392f,PALE=0xffe6f4ee;
    static final int CHUNK=98304,MAX=32*1024*1024;
    final String[] names={"file","clip","voice","screen","service","assist"};
    final String[] labels={"Передавать файлы","Передавать текст","Команды Artex","Смотреть экран ПК","Принимать отчёт диагностики на ПК","Artex · подсказки и разовое подтверждение шага"};
    final CheckBox[] boxes=new CheckBox[names.length];
    final LinearLayout[] areas=new LinearLayout[names.length];
    final Handler main=new Handler(Looper.getMainLooper());
    final ScheduledExecutorService io=Executors.newSingleThreadScheduledExecutor();
    final ExecutorService recorder=Executors.newSingleThreadExecutor();
    volatile boolean ended,visible,recording,viewing;
    volatile LocalLink link;
    volatile String token;
    String invitation,code;
    LinearLayout column,pair,live;
    TextView status,detail,help,request,grant,screenNote;
    EditText text,speech;
    ImageView image;
    Button receive,decline,copy,discard,mic,show;
    JSONObject file,note,saving;
    volatile int known=-1;
    int dp(int v){return Math.round(getResources().getDisplayMetrics().density*v);}
    LinearLayout group(LinearLayout parent){
        LinearLayout g=new LinearLayout(this);g.setOrientation(LinearLayout.VERTICAL);
        parent.addView(g,-1,-2);return g;
    }
    TextView title(LinearLayout p,String s,int size){
        TextView t=new TextView(this);t.setTextSize(size);t.setTextColor(INK);t.setText(s);
        if(size>=18)t.setTypeface(Typeface.DEFAULT_BOLD);t.setPadding(0,dp(12),0,dp(7));p.addView(t,-1,-2);return t;
    }
    Button button(LinearLayout p,String s,View.OnClickListener click){
        Button b=new Button(this);b.setText(s);b.setTextColor(Color.WHITE);b.setAllCaps(false);b.setTextSize(16);
        android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();
        bg.setCornerRadius(dp(15));bg.setColor(GREEN);b.setBackground(bg);
        b.setPadding(dp(8),dp(10),dp(8),dp(10));b.setFilterTouchesWhenObscured(true);b.setOnClickListener(click);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(7);p.addView(b,lp);return b;
    }
    EditText field(LinearLayout p,String hint,int max) {
        EditText t=new EditText(this);t.setHint(hint);t.setTextColor(INK);t.setHintTextColor(GREEN);
        t.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(max)});
        p.addView(t,-1,-2);return t;
    }
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(0xfff6faf8);
        column=new LinearLayout(this);column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(20),dp(36),dp(20),dp(44));scroll.addView(column);setContentView(scroll);
        title(column,"MANGO  /  МОЯ СЕТЬ",13).setTextColor(GREEN);
        title(column,"Устройства",29);
        status=title(column,"На ПК откройте Control Deck → Устройства → Добавить телефон.",16);
        detail=title(column,"",16);detail.setTextColor(GREEN);
        button(column,"Отключиться и выйти",v->finish());
        pair=group(column);
        button(pair,"Сканировать QR компьютера",v->scan());
        title(pair,"Доступ для этого сеанса",20);
        for(int i=0;i<names.length;i++){
            CheckBox c=new CheckBox(this);c.setText(labels[i]);c.setTextColor(INK);c.setTextSize(16);
            c.setFilterTouchesWhenObscured(true);pair.addView(c);boxes[i]=c;
        }
        String serviceReport=getIntent().getStringExtra("report");
        if(serviceReport!=null)boxes[4].setChecked(true);
        title(pair,"Сравните адрес и отпечаток с ПК. Для связи выберите нужные разрешения. Экран телефона не передаётся.",15);
        button(pair,"Подтвердить и получить код",v->join());
        live=group(column);live.setVisibility(View.GONE);
        grant=title(live,"",15);
        for(int i=0;i<names.length;i++){areas[i]=group(live);areas[i].setVisibility(View.GONE);}
        title(areas[4],"Mobile Service",20);
        title(areas[4],"Технические параметры и результаты тестов. Без IMEI, координат, заметок, фото и аудио.",15);
        button(areas[4],"Отправить отчёт",v->{
            try {
                JSONObject report=serviceReport!=null?new JSONObject(serviceReport):
                        PhoneReport.snapshot(this,new JSONObject(),new JSONObject());
                new AlertDialog.Builder(this).setTitle("Передать на "+LocalLink.peer(invitation)+"?")
                    .setMessage(report.toString(2)).setNegativeButton("Отмена",null)
                    .setPositiveButton("Передать",(dialog,id)->run(()->{
                        rpc("report",new JSONObject().put("report",report).put("approved",true));
                        say("Отчёт передан на ПК.");
                    })).show();
            } catch(Exception e){say("Не удалось подготовить отчёт.");}
        });
        LinearLayout files=areas[0];
        title(files,"Файлы до 32 МиБ",20);
        button(files,"Выбрать файл для ПК",v->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),2));
        request=title(files,"",15);
        receive=button(files,"Сохранить файл с ПК",v->{
            if(file==null)return;saving=file;
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,saving.optString("name")),3);
        });
        decline=button(files,"Отклонить файл",v->{ if(file!=null) sendId("drop",file); });
        LinearLayout clip=areas[1];
        title(clip,"Текст и буфер обмена",20);
        text=field(clip,"Вставьте текст для отправки",8000);
        button(clip,"Отправить текст на ПК",v->sendText("text",text));
        help=title(clip,"",16);help.setMaxLines(8);help.setTextIsSelectable(true);
        copy=button(clip,"Скопировать текст с ПК",v->{
            if(note==null)return;
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Mango",note.optString("text")));
            sendId("clear",note);
        });
        discard=button(clip,"Отклонить текст",v->{if(note!=null)sendId("clear",note);});
        assistant(areas[5]);
        LinearLayout voice=areas[2];
        title(voice,"Artex · на вашем ПК",20);
        title(voice,"После записи подтвердите команду. Скажите «громче», «тише», «пауза», «следующий трек» или «открой пульт». Запись до 4 секунд.",15);
        mic=button(voice,"Записать команду",v->record());
        speech=field(voice,"Команда текстом",120);
        button(voice,"Выполнить команду",v->sendText("voice",speech));
        LinearLayout view=areas[3];title(view,"Окно компьютера",20);
        screenNote=title(view,"На ПК выберите окно для показа.",15);
        show=button(view,"Смотреть",v->{
            viewing=!viewing;known=-1;
            show.setText(viewing?"Остановить просмотр":"Смотреть");
            if(!viewing)image.setImageDrawable(null);
        });
        image=new ImageView(this);image.setAdjustViewBounds(true);view.addView(image,-1,-2);
    }
    EditText assistText;
    TextView assistStatus;
    Button assistAllow,assistSpeak;
    Spinner mode;
    JSONObject assistState;
    final String[] modeIds={"guide","plan","background","drive"};
    void assistant(LinearLayout p){
        title(p,"Artex  /  Помощь на экране",21);
        title(p,"Команда появится в выбранной вкладке ПК. Подтверждайте только знакомые действия. Голос обрабатывает ваш ПК.",15);
        mode=new Spinner(this);
        mode.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item,
                    new String[]{"Покажи","План","В фоне","Выполни"}));
        p.addView(mode,-1,dp(56));
        assistText=field(p,"Например, «Показать форматы»",220);
        assistSpeak=button(p,"Записать фразу",v->record(true));
        button(p,"Предложить на ПК",v->{
            String q=assistText.getText().toString().trim();
            if(q.isEmpty()||assistState==null)return;
            String serial=assistState.optString("serial");
            String choice=modeIds[mode.getSelectedItemPosition()];
            run(()->{
                rpc("assist-send",new JSONObject().put("serial",serial).put("mode",choice).put("text",q).put("approved",true));
                say("Задание передано. Сверьте шаг на ПК.");
            });
        });
        assistStatus=title(p,"Ожидание задания",17);
        assistAllow=button(p,"Разрешить один шаг",v->{
            final JSONObject step=assistState;
            if(step==null||!"preview".equals(step.optString("kind")))return;
            new AlertDialog.Builder(this).setTitle("Подтвердить только этот шаг?").setMessage(step.optString("text"))
                .setNegativeButton("Отмена",null).setPositiveButton("Разрешить один раз",(dialog,id)->{
                    if(!visible||ended||assistState==null||!step.optString("id").equals(assistState.optString("id")))return;
                    run(()->rpc("assist-yes",new JSONObject().put("serial",step.getString("serial"))
                        .put("id",step.getString("id")).put("approved",true)));
                }).show();
        });
        assistAllow.setVisibility(View.GONE);
        button(p,"Стоп · отменить очередь",v->{recording=false;run(()->rpc("assist-stop",new JSONObject()));})
            .setBackgroundColor(0xffa2313d);
    }
    void scan(){
        startActivityForResult(new Intent().setClassName(this,"org.mango.controldeck.DeckScan").putExtra("hub",true),1);
    }
    void say(String message){
        main.post(()->{if(!ended)detail.setText(message);});
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(ended||result!=RESULT_OK||data==null)return;
        if(req!=1 && (data.getData()==null || !"content".equals(data.getData().getScheme())))return;
        if(req==1){
            String value=data.getStringExtra("pair");
            if(!LocalLink.hub(value))return;
            invitation=value.replace("://hub/","://lan/");
            status.setText("Компьютер · "+LocalLink.peer(invitation));say("Сверьте отпечаток и выберите разрешения.");
        } else if(req==2 && data.getData()!=null){
            Uri u=data.getData();run(()->upload(u));
        } else if(req==3 && data.getData()!=null && saving!=null){
            Uri u=data.getData();JSONObject f=saving;saving=null;run(()->download(u,f));
        }
    }
    void join(){
        if(invitation==null){say("Сначала сканируйте QR из раздела «Устройства».");return;}
        JSONArray list=new JSONArray();
        for(int i=0;i<names.length;i++)if(boxes[i].isChecked())list.put(names[i]);
        if(list.length()==0){say("Выберите хотя бы одно разрешение.");return;}
        code=String.format(Locale.US,"%06d",new SecureRandom().nextInt(1000000));
        pair.setVisibility(View.GONE);say("Проверяю соединение…");
        io.execute(()->{
            try{
                link=new LocalLink(null,invitation);
                JSONObject r=link.join(new JSONObject().put("approved",true).put("name",Build.MODEL)
                        .put("code",code).put("scopes",list));
                token=r.getString("token");
                main.post(()->{status.setText("Введите на ПК код   "+code);say("Ожидаю подтверждение на компьютере.");});
                poll();
            }catch(Exception e){fail();}
        });
    }
    JSONObject rpc(String op,JSONObject data)throws Exception{
        if(ended||link==null||token==null)throw new IOException();
        return link.send(token,op,data);
    }
    void fail(){main.post(()->{
        if(ended)return;
        status.setText("Сеанс закрыт. Выйдите и создайте новый QR.");
        detail.setText("");live.setVisibility(View.GONE);image.setImageDrawable(null);end();
    });}
    void poll(){
        if(ended)return;
        try{
            boolean want=viewing&&visible;
            JSONObject r=rpc("status",new JSONObject().put("view",want).put("known",known));
            Bitmap pic=null;
            if(want && r.has("frame")){
                byte[] raw=Base64.decode(r.getString("frame"),Base64.NO_WRAP);
                BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(raw,0,raw.length,opts);
                if(opts.outWidth>0&&opts.outHeight>0&&(long)opts.outWidth*opts.outHeight<=2100000){
                    pic=BitmapFactory.decodeByteArray(raw,0,raw.length);
                    known=r.getInt("seq");
                }
            }
            Bitmap frame=pic;
            main.post(()->{if(!ended)render(r,frame);});
            if(!ended)io.schedule(this::poll,want?75:650,TimeUnit.MILLISECONDS);
        }catch(Exception e){fail();}
    }
    void render(JSONObject state,Bitmap frame){
        if(!"live".equals(state.optString("state")))return;
        if(live.getVisibility()!=View.VISIBLE){
            live.setVisibility(View.VISIBLE);status.setText("Подключено · "+LocalLink.peer(invitation));detail.setText("");
        }
        JSONArray a=state.optJSONArray("scopes");Set<String> enabled=new HashSet<>();
        if(a!=null)for(int i=0;i<a.length();i++)enabled.add(a.optString(i));
        grant.setText(enabled.isEmpty()?"Доступ приостановлен на ПК":"Разрешения действуют до отключения.");
        for(int i=0;i<names.length;i++)areas[i].setVisibility(enabled.contains(names[i])?View.VISIBLE:View.GONE);
        file=state.optJSONObject("incoming");note=state.optJSONObject("note");
        request.setText(file==null?(state.optBoolean("pending")?"Файл ожидает приёма на ПК.":""):
             "Файл · "+file.optString("name")+" · "+file.optLong("size")+" Б");
        for(View v:new View[]{receive,decline})v.setVisibility(file==null?View.GONE:View.VISIBLE);
        String message=note==null?"":note.optString("text");
        if(!help.getText().toString().equals(message))help.setText(message);
        for(View v:new View[]{copy,discard})v.setVisibility(note==null?View.GONE:View.VISIBLE);
        if(!enabled.contains("clip"))text.setText("");
        if(!enabled.contains("voice")){speech.setText("");if(!assistRecording)recording=false;}
        assistState=state.optJSONObject("assist");
        if(assistState==null){
            assistText.setText("");if(assistRecording)recording=false;
            assistStatus.setText("");assistAllow.setVisibility(View.GONE);
        }else{
            boolean preview="preview".equals(assistState.optString("kind"));
            boolean accepted=assistState.optBoolean("accepted");
            assistStatus.setText(!assistState.has("id")?"Ожидание задания":(accepted?"Подтверждено":preview?"Запрос ПК":"Передано на ПК")
                +"  ·  "+assistState.optInt("seconds")+" с\n"+assistState.optString("text"));
            assistAllow.setVisibility(preview&&!accepted?View.VISIBLE:View.GONE);
        }
        if(!enabled.contains("screen")){viewing=false;show.setText("Смотреть");}
        if(!viewing||!state.has("seq")){
            image.setImageDrawable(null);known=-1;screenNote.setText("На ПК выберите окно для показа.");
        }else{
            screenNote.setText("Идёт показ с ПК");
            if(frame!=null && visible)image.setImageBitmap(frame);
        }
    }
    interface Work {void perform()throws Exception;}
    void run(Work work){
        if(ended)return;
        io.execute(()->{try{work.perform();}catch(Exception e){say("Действие не выполнено. Проверьте доступ, размер файла и связь.");}});
    }
    void sendId(String op,JSONObject obj){
        run(()->rpc(op,new JSONObject().put("id",obj.getString("id"))));
    }
    void sendText(String op,EditText field){
        String s=field.getText().toString();
        if(s.trim().isEmpty())return;
        run(()->{
            JSONObject r=rpc(op,new JSONObject().put("text",s).put("approved",true));
            say(r.optString("message","Текст отправлен."));
            main.post(()->{if(field.getText().toString().equals(s))field.setText("");});
        });
    }
    void upload(Uri u)throws Exception{
        ContentResolver provider=getContentResolver();String name;long size;
        try(Cursor c=provider.query(u,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)){
            if(c==null||!c.moveToFirst()||c.isNull(1))throw new IOException();
            name=c.getString(0);size=c.getLong(1);
        }
        if(size<0||size>MAX){say("Предел одного файла — 32 МиБ.");return;}
        String id=rpc("put",new JSONObject().put("name",name).put("size",size)).getString("id");
        try(InputStream in=provider.openInputStream(u)){
            byte[] bytes=new byte[CHUNK];int pos=0;
            while(pos<size){
                int n=in.read(bytes,0,(int)Math.min(CHUNK,size-pos));if(n<=0)throw new IOException();
                rpc("chunk",new JSONObject().put("id",id).put("offset",pos)
                  .put("data",Base64.encodeToString(bytes,0,n,Base64.NO_WRAP)));
                pos+=n;say("Отправлено "+100L*pos/size+" %");
            }
        }catch(Exception e){rpc("cancel",new JSONObject().put("id",id));throw e;}
        say("Файл передан. Примите его на компьютере.");
    }
    void download(Uri u,JSONObject doc)throws Exception{
        String id=doc.getString("id");int n=doc.getInt("size");
        if(n>MAX||n<0)throw new IOException();
        try(OutputStream out=getContentResolver().openOutputStream(u,"wt")){
            for(int i=0;i<n;){
                JSONObject res=rpc("read",new JSONObject().put("id",id).put("offset",i));
                byte[] bytes=Base64.decode(res.getString("data"),Base64.NO_WRAP);
                if(bytes.length==0||bytes.length>n-i)throw new IOException();
                out.write(bytes);i+=bytes.length;say("Получено "+100L*i/n+" %");
            }
        }
        rpc("drop",new JSONObject().put("id",id));say("Файл сохранён.");
    }
    @SuppressWarnings("MissingPermission")
    volatile boolean assistRecording;
    void record(){record(false);}
    void record(boolean assist){
        if(recording){mic.setEnabled(false);recording=false;return;}
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},42);say("После разрешения снова нажмите запись.");return;
        }
        assistRecording=assist;recording=true;(assist?assistSpeak:mic).setText("Завершить запись");
        recorder.execute(()->{
            AudioRecord a=null;
            try{
                int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
                a=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,Math.max(min*2,16384));
                a.startRecording();byte[] bytes=new byte[128000];int used=0;
                while(visible&&!ended&&recording&&used<bytes.length){
                    int n=a.read(bytes,used,Math.min(3200,bytes.length-used));if(n<=0)throw new IOException();used+=n;
                }
                if(used>=3200&&visible&&!ended){
                    String data=Base64.encodeToString(bytes,0,used,Base64.NO_WRAP);
                    run(()->{
                        if(assist){
                            JSONObject heard=rpc("assist-listen",new JSONObject().put("approved",true).put("audio",data));
                            main.post(()->{if(!ended&&visible&&assistState!=null){
                                assistText.setText(heard.optString("text"));
                                say("Проверьте текст, затем нажмите «Предложить на ПК».");
                            }});
                            return;
                        }
                        JSONObject result=rpc("voice",new JSONObject().put("approved",true).put("audio",data));
                        String candidate=result.optString("candidate","");
                        if(candidate.isEmpty()){say(result.optString("message"));return;}
                        main.post(()->{
                            if(!visible||ended||isFinishing()||areas[2].getVisibility()!=View.VISIBLE)return;
                            String tip=candidate.equals("пауза")||candidate.equals("продолжить")?
                                "Переключить воспроизведение на ПК?":"Выполнить на подключённом компьютере?";
                            new AlertDialog.Builder(this).setTitle("Artex · "+candidate).setMessage(tip)
                                .setNegativeButton("Отмена",null).setPositiveButton("Выполнить",(dialog,id)->{
                                    if(!ended&&visible)run(()->say(rpc("voice",new JSONObject().put("text",candidate)
                                        .put("approved",true)).optString("message")));
                                }).show();
                        });
                    });
                }
            }catch(Exception e){say("Микрофон недоступен.");}
            finally{
                if(a!=null)a.release();recording=false;
                main.post(()->{assistSpeak.setText("Записать фразу");mic.setEnabled(true);mic.setText("Записать команду");});
            }
        });
    }
    @Override protected void onStart(){super.onStart();visible=true;}
    @Override protected void onStop(){visible=false;recording=false;known=-1;image.setImageDrawable(null);super.onStop();}
    void end(){
        if(ended)return;ended=true;recording=false;
        io.execute(()->{try{if(token!=null)link.send(token,"stop",new JSONObject());}catch(Exception ignored){}});
        io.shutdown();recorder.shutdownNow();
    }
    @Override protected void onDestroy(){end();super.onDestroy();}
}
