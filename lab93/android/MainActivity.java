package app.mango.widgets;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.widget.*;

public class MainActivity extends Activity {
    static final String KEY = "server";
    static String base(Context c) {
        return c.getSharedPreferences(KEY, MODE_PRIVATE).getString(KEY,"");
    }
    static String parse(String input) {
        try {
            java.net.URI u = new java.net.URI(input.trim());
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost()==null || u.getRawUserInfo()!=null) return "";
            String path = u.getPath();
            if (!("".equals(path)||"/".equals(path)||"/agent".equals(path)||"/agent/".equals(path))) return "";
            return "https://" + u.getRawAuthority() + "/agent/";
        } catch(Exception bad) {return "";}
    }
    public void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout layout=new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);layout.setPadding(42,64,42,24);
        TextView label=new TextView(this);
        label.setText("Mango · виджет запуска\n\nВставьте свою HTTPS-ссылку на Mango. После сохранения добавьте виджет Mango через меню главного экрана Android. Для доступа к Cloud используйте браузер, где выполнен вход.");
        label.setTextSize(17);layout.addView(label);
        EditText url=new EditText(this);url.setSingleLine(true);url.setHint("https://…/agent/");
        url.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        url.setText(base(this));layout.addView(url);
        Button save=new Button(this);save.setText("Сохранить адрес");layout.addView(save);
        save.setOnClickListener(v->{
            String s=parse(url.getText().toString());
            if (s.isEmpty()) {url.setError("Нужна HTTPS-ссылка на главную страницу Mango");return;}
            url.setText(s);
            getSharedPreferences(KEY,MODE_PRIVATE).edit().putString(KEY,s).apply();
            AppWidgetManager m=AppWidgetManager.getInstance(this);
            new Tiles().onUpdate(this,m,m.getAppWidgetIds(new ComponentName(this,Tiles.class)));
            Toast.makeText(this,"Адрес сохранён",Toast.LENGTH_LONG).show();
        });
        Button start=new Button(this);start.setText("Открыть панель");layout.addView(start);
        start.setOnClickListener(v->{
            if(base(this).isEmpty()){url.setError("Сначала сохраните адрес");return;}
            startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(base(this)+"#plugins/widgets")));
        });
        setContentView(layout);
    }
    public static class Tiles extends AppWidgetProvider {
        public void onUpdate(Context c,AppWidgetManager m,int[] ids) {
            String root=base(c);
            int[] slots={R.id.home,R.id.tasks,R.id.recent,R.id.cut};
            String[] paths={"#plugins/widgets","","#plugins/recent","#plugins/autocut"};
            for (int id:ids) {
                RemoteViews views=new RemoteViews(c.getPackageName(),R.layout.main);
                for(int i=0;i<slots.length;i++) {
                    Intent in=root.isEmpty()?new Intent(c,MainActivity.class):new Intent(Intent.ACTION_VIEW,Uri.parse(root+paths[i]));
                    views.setOnClickPendingIntent(slots[i],PendingIntent.getActivity(c,i,in,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
                }
                m.updateAppWidget(id,views);
            }
        }
    }
}
