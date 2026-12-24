package app.mango.bridge;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** One explicitly chosen file per QR. No storage access, session or control is shared. */
public final class DirectActivity extends Activity {
    static final long LIMIT=128L*1024*1024;
    final ExecutorService pool=Executors.newSingleThreadExecutor();
    private volatile boolean busy;
    private volatile HttpsURLConnection connection;
    private String invitation, direction, suggested;
    private File received;
    private TextView status,profile;
    private LinearLayout body;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String s,int size){
        TextView t=new TextView(this);t.setTextColor(0xff143c34);t.setTextSize(size);
        if(size>=19)t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0,dp(14),0,dp(9));t.setText(s);body.addView(t,-1,-2);return t;
    }
    private void button(String title,Runnable run){
        Button b=new Button(this);b.setText(title);b.setTextSize(16);b.setTextColor(Color.WHITE);b.setAllCaps(false);
        b.setFilterTouchesWhenObscured(true);
        GradientDrawable bg=new GradientDrawable();bg.setColor(0xff16644e);bg.setCornerRadius(dp(16));b.setBackground(bg);
        b.setOnClickListener(v->{if(!busy)run.run();});
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(9);body.addView(b,lp);
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        ScrollView view=new ScrollView(this);view.setBackgroundColor(0xfff5f6f0);
        body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);body.setPadding(dp(22),dp(40),dp(22),dp(48));
        view.addView(body);setContentView(view);
        text("Mango Direct",31);
        text("На ПК откройте «Обмен с телефоном». Подключитесь к одной сети Wi-Fi. Для передачи не нужен вход в аккаунт.",16);
        button("Передать файл на ПК",()->scan("upload"));
        button("Получить файл с ПК",()->scan("download"));
        status=text("Разрешён один файл до 128 МиБ. Сверьте адрес и отпечаток на обоих экранах.",16);
        button("Сохранить полученный файл",()->{if(received!=null)save();else status.setText("Сначала получите файл с ПК.");});
        text("Mango ID",22);
        profile=text("",15);
        button("Вход через браузер",()->startActivity(new Intent(this,MangoLogin.class)));
        button("Забыть профиль на телефоне",()->{MangoLogin.clear();refresh();});
        button("Назад",this::finish);
        if(saved==null&&getIntent().getBooleanExtra("mangoReview",false)&&getIntent().getData()!=null)scan("upload");
    }
    void refresh(){profile.setText(MangoLogin.status());}
    @Override protected void onResume(){super.onResume();refresh();}
    void scan(String mode){
        direction=mode;
        startActivityForResult(new Intent().setClassName(this,"org.mango.controldeck.DeckScan").putExtra("hub",true),1);
    }
    static final class TransferMessage extends IOException {
        TransferMessage(String message){super(message);}
    }
    private void report(String s){runOnUiThread(()->{if(!isDestroyed()&&!isFinishing())status.setText(s);});}
    interface Job{void run()throws Exception;}
    void work(Job task){
        busy=true;status.setText("Подтвердите запрос на ПК. Идёт обмен…");
        pool.submit(()->{
            try{task.run();}
            catch(TransferMessage e){report(e.getMessage());}
            catch(Exception e){report("Передача не завершена. Проверьте сеть, код, размер и имя файла. Повторите с новым QR.");}
            finally{if(connection!=null)connection.disconnect();connection=null;busy=false;}
        });
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        Uri review=req==1&&getIntent().getBooleanExtra("mangoReview",false)?getIntent().getData():null;
        if(req==1&&getIntent().getBooleanExtra("mangoReview",false))setIntent(new Intent());
        if(busy||result!=RESULT_OK||data==null)return;
        if(req==1){
            String qr=data.getStringExtra("pair");
            if(!LocalLink.hub(qr)||direction==null){status.setText("Откройте обмен файлами на ПК и отсканируйте его QR повторно.");return;}
            invitation=qr.replace("://hub/","://lan/");
            new android.app.AlertDialog.Builder(this).setTitle("Сверьте данные с ПК")
                .setMessage(LocalLink.peer(invitation)+"\nПродолжайте только при совпадении адреса и отпечатка.")
                .setNegativeButton("Отмена",null).setPositiveButton("Совпадают",(d,w)->{
                    if(direction.equals("upload")){
                        if(review!=null&&"content".equals(review.getScheme())){
                            work(()->upload(review));
                        }else startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),2);
                    }
                    else work(this::download);
                }).show();return;
        }
        Uri uri=data.getData();if(uri==null||!"content".equals(uri.getScheme()))return;
        if(req==2&&invitation!=null)work(()->upload(uri));
        if(req==3&&received!=null)work(()->{
            try(InputStream in=new FileInputStream(received);OutputStream out=getContentResolver().openOutputStream(uri,"w")){
                copy(in,out,received.length(),null);
            }
            received.delete();received=null;runOnUiThread(()->status.setText("Файл сохранён"));
        });
    }
    static long copy(InputStream in,OutputStream out,long limit,MessageDigest hash)throws Exception{
        if(in==null||out==null||limit<=0||limit>LIMIT)throw new IOException();
        long total=0;byte[] buf=new byte[65536];
        for(int n;(n=in.read(buf))!=-1;){
            total+=n;
            if(total>limit)throw new TransferMessage("Размер файла превысил допустимый предел. Проверьте файл и повторите обмен.");
            if(Thread.interrupted())throw new IOException();
            out.write(buf,0,n);
            if(hash!=null)hash.update(buf,0,n);
        }
        return total;
    }
    static JSONObject json(HttpsURLConnection c)throws Exception{
        if(c.getResponseCode()!=200)throw new IOException();
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try(InputStream in=c.getInputStream()){copy(in,out,65536,null);}
        return new JSONObject(out.toString("UTF-8"));
    }
    static String hex(byte[] data){
        StringBuilder s=new StringBuilder();for(byte b:data)s.append(String.format(Locale.ROOT,"%02x",b&255));return s.toString();
    }
    JSONObject prepare(LocalLink link,String mode,byte[] data)throws Exception{
        String pin=invitation.substring(invitation.lastIndexOf('/')+1);
        HttpsURLConnection c=connection=link.direct("prepare-"+mode+"?pin="+pin);
        try{
            c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
            c.setFixedLengthStreamingMode(data.length);
            try(OutputStream out=c.getOutputStream()){out.write(data);}
            int code=c.getResponseCode();
            if(code==403)throw new TransferMessage("ПК не подтвердил передачу. Проверьте направление обмена и повторите запрос.");
            if(code==409)throw new TransferMessage("Код занят или уже использован. Создайте новый QR на ПК.");
            if(code==400)throw new TransferMessage("Проверьте имя файла. Нужен непустой файл до 128 МиБ.");
            return json(c);
        }finally{c.disconnect();}
    }
    void upload(Uri uri)throws Exception{
        String name="File.bin";
        try(android.database.Cursor row=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(row!=null&&row.moveToFirst()&&!row.isNull(0))name=row.getString(0);
        }
        File tmp=File.createTempFile("direct-up-",".tmp",getCacheDir());
        try{
            MessageDigest hash=MessageDigest.getInstance("SHA-256");
            try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(tmp)){copy(in,out,LIMIT,hash);}
            LocalLink link=new LocalLink(null,invitation);
            JSONObject file=new JSONObject().put("id","one").put("fileName",name).put("size",tmp.length()).put("fileType","application/octet-stream").put("sha256",hex(hash.digest()));
            JSONObject info=new JSONObject().put("alias","Mango Bridge").put("version","2.1").put("deviceType","mobile").put("protocol","https");
            JSONObject reply=prepare(link,"upload",new JSONObject().put("info",info).put("files",new JSONObject().put("one",file)).toString().getBytes("UTF-8"));
            HttpsURLConnection c=connection=link.direct("upload?fileId=one&sessionId="+Uri.encode(reply.getString("sessionId"))+"&token="+Uri.encode(reply.getJSONObject("files").getString("one")));
            c.setRequestMethod("POST");c.setDoOutput(true);c.setFixedLengthStreamingMode(tmp.length());
            try(InputStream in=new FileInputStream(tmp);OutputStream out=c.getOutputStream()){copy(in,out,tmp.length(),null);}
            if(c.getResponseCode()==409)throw new TransferMessage("На ПК уже есть файл с таким именем. Переименуйте отправляемый файл и создайте новый QR.");
            if(c.getResponseCode()!=200)throw new IOException();
            report("Передано в Mango Received на ПК.");
        }finally{tmp.delete();}
    }
    void download()throws Exception{
        LocalLink link=new LocalLink(null,invitation);
        JSONObject r=prepare(link,"download",new byte[0]),file=r.getJSONObject("files").getJSONObject("one");
        String name=file.getString("fileName");long n=file.getLong("size");
        if(n<1||n>LIMIT||name.isEmpty()||name.contains("/")||name.contains("\\")||name.startsWith("."))throw new IOException();
        HttpsURLConnection c=connection=link.direct("download?fileId=one&sessionId="+Uri.encode(r.getString("sessionId")));
        if(c.getResponseCode()!=200)throw new IOException();
        File tmp=File.createTempFile("direct-down-",".tmp",getCacheDir());
        try{
            MessageDigest hash=MessageDigest.getInstance("SHA-256");
            try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){
                if(copy(in,out,n,hash)!=n||!hex(hash.digest()).equalsIgnoreCase(file.getString("sha256")))throw new IOException();
            }
            if(received!=null)received.delete();
            received=tmp;suggested=name;
            runOnUiThread(()->{if(!isDestroyed()&&!isFinishing()){status.setText("Файл проверен. Выберите место сохранения.");save();}});
        }finally{if(received!=tmp||isDestroyed())tmp.delete();}
    }
    void save(){startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,suggested),3);}
    @Override protected void onDestroy(){
        if(connection!=null)connection.disconnect();pool.shutdownNow();
        if(received!=null)received.delete();
        super.onDestroy();
    }
}
