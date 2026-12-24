package app.mango.bridge;
import org.mango.controldeck.R;

import android.app.Activity;
import android.graphics.*;
import android.util.Base64;
import android.view.View;
import android.widget.*;
import org.json.*;

/** Support messages only after the phone owner accepts. Markers stay on a frozen image. */
final class SessionPanel extends LinearLayout {
    private final TextView log;
    private final ImageView picture;
    private final Button allow,pause,send;
    private final EditText input;
    private String last;
    SessionPanel(Activity a,int ink,int accent) {
        super(a);
        setOrientation(VERTICAL);
        setPadding(12,20,12,20);
        log=new TextView(a);
        log.setTextColor(ink);
        log.setTextSize(16);
        addView(log);
        picture=new ImageView(a);
        picture.setAdjustViewBounds(true);
        picture.setMaxHeight((int)(a.getResources().getDisplayMetrics().heightPixels*.48));
        addView(picture);
        allow=button(a,"Включить чат и метки",accent,v->task("accept",""));
        pause=button(a,"Пауза",accent,v->task("pause",""));
        input=new EditText(a);
        input.setHint("Ответ на ПК");
        input.setTextColor(ink);
        input.setHintTextColor(accent);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(240)});
        addView(input);
        send=button(a,"Отправить",accent,v->{
            String text=input.getText().toString().trim();
            if(!text.isEmpty()){task("say",text);input.setText("");}
        });
        update();
    }
    private Button button(Activity a,String label,int color,OnClickListener l){
        Button b=new Button(a);b.setText(label);b.setTextColor(color);b.setAllCaps(false);
        b.setFilterTouchesWhenObscured(true);b.setOnClickListener(l);addView(b);return b;
    }
    private LocalLink link(){
        Projection p=Projection.active;
        return p==null?null:p.loop;
    }
    private void task(String op,String text){
        LocalLink s=link();if(s!=null)s.message(op,text);
    }
    private final Runnable refresh=()->{update();if(isAttachedToWindow())postDelayed(this.refreshTask(),650);};
    private Runnable refreshTask(){return refresh;}
    @Override protected void onAttachedToWindow(){super.onAttachedToWindow();post(refresh);}
    @Override protected void onDetachedFromWindow(){removeCallbacks(refresh);super.onDetachedFromWindow();}
    private void update(){
        LocalLink s=link();
        JSONObject state=s==null?null:s.support;
        boolean active=state!=null&&state.optBoolean("active");
        allow.setVisibility(state!=null&&!active?VISIBLE:GONE);
        for(View v:new View[]{pause,input,send})v.setVisibility(active?VISIBLE:GONE);
        if(!active){log.setText(state==null?"Ожидание компьютера…":"Чат и подсказки с компьютера выключены.");return;}
        boolean paused=state.optBoolean("paused");
        pause.setText(paused?"Продолжить показ":"Приостановить показ");
        pause.setOnClickListener(v->task(paused?"resume":"pause",""));
        JSONArray lines=state.optJSONArray("messages");
        StringBuilder out=new StringBuilder(paused?"Показ на паузе\n":"Чат с компьютером\n");
        if(lines!=null)for(int i=0;i<lines.length();i++){
            JSONObject line=lines.optJSONObject(i);
            if(line!=null)out.append("owner".equals(line.optString("author"))?"ПК · ":"Вы · ").append(line.optString("text")).append("\n");
        }
        log.setText(out.toString());
        JSONObject mark=state.optJSONObject("mark");
        String data=s.markedImage;
        if(mark==null||!mark.optString("id").equals(s.markId)||data==null){
            picture.setImageDrawable(null);last=null;return;
        }
        if(mark.optString("id").equals(last))return;
        try{
            byte[] jpg=Base64.decode(data,Base64.NO_WRAP);
            BitmapFactory.Options o=new BitmapFactory.Options();
            o.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(jpg,0,jpg.length,o);
            if(o.outWidth<1||o.outHeight<1||(long)o.outWidth*o.outHeight>3000000L)return;
            o.inJustDecodeBounds=false;o.inMutable=true;
            Bitmap b=BitmapFactory.decodeByteArray(jpg,0,jpg.length,o);
            Canvas c=new Canvas(b);
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setStrokeWidth(7);p.setStyle(Paint.Style.STROKE);p.setColor(0xffffaf16);
            c.drawCircle((float)mark.optDouble("x")*b.getWidth(),(float)mark.optDouble("y")*b.getHeight(),25,p);
            picture.setImageBitmap(b);last=mark.optString("id");
        }catch(RuntimeException ignored){}
    }
}
