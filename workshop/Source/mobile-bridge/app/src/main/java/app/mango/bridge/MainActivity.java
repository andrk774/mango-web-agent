package app.mango.bridge;
import org.mango.controldeck.R;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.media.projection.*;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.view.*;
import android.widget.*;
import java.security.SecureRandom;
import java.util.*;

public final class MainActivity extends Activity {
    private LinearLayout body;
    private String invite, code, pending;
    private boolean grantAI, grantActions, grantAnalysis, asking;
    private CheckBox assistant, actions, analysis;

    private boolean dark, showingSession;
    private int page, panel, ink, muted, soft, accent;
    private Button notifyButton;
    private static final int AMBER = 0xffffbe58, NAVY = 0xff0e2931;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dark = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        page = dark ? 0xff081819 : 0xfff4f7f6;
        panel = dark ? 0xff112729 : Color.WHITE;
        ink = dark ? 0xffeff9f7 : 0xff112e33;
        muted = dark ? 0xffb0c5c4 : 0xff526a70;
        soft = dark ? 0xff15413b : 0xffdef5ea;
        accent = dark ? 0xff80e5c7 : 0xff006e60;
        getWindow().setStatusBarColor(page);
        getWindow().setNavigationBarColor(page);
        getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(page);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(18),dp(22),dp(18),dp(32));
        scroll.setOnApplyWindowInsetsListener((v,insets) -> {
            int top=insets.getSystemWindowInsetTop(), bottom=insets.getSystemWindowInsetBottom();
            body.setPadding(dp(18)+insets.getSystemWindowInsetLeft(),dp(18)+top,
                dp(18)+insets.getSystemWindowInsetRight(),dp(28)+bottom);
            return insets;
        });
        int maxWidth = Math.min(getResources().getDisplayMetrics().widthPixels,dp(590));
        scroll.addView(body,new FrameLayout.LayoutParams(maxWidth,-2,Gravity.CENTER_HORIZONTAL));
        scroll.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob) -> {
            int width=Math.min(r-l,dp(590));
            if (width>0 && width!=body.getLayoutParams().width) {
                body.getLayoutParams().width=width;
                body.requestLayout();
            }
        });
        setContentView(scroll);
        readLink(getIntent());
    }

    @Override protected void onResume() {
        super.onResume();
        if (body!=null && showingSession!=Projection.running && !asking) {
            invite=null;
            form();
        }
        refreshPermission();
    }

    @Override protected void onNewIntent(Intent in) {
        super.onNewIntent(in);
        if (!asking) readLink(in);
    }

    private void readLink(Intent in) {
        invite = null;
        code = String.format(Locale.US, "%06d", new SecureRandom().nextInt(1000000));
        form();
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private android.graphics.drawable.GradientDrawable box(int color,int radius) {
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }

    private LinearLayout block(LinearLayout parent,int bg,boolean horizontal,int gap) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(horizontal ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        if (horizontal) layout.setGravity(Gravity.CENTER_VERTICAL);
        if (bg!=0) {
            layout.setPadding(dp(20),dp(20),dp(20),dp(20));
            layout.setBackground(box(bg,22));
        }
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1,-2);
        params.topMargin=dp(gap);
        parent.addView(layout,params);
        return layout;
    }

    private TextView text(LinearLayout parent,String label,int size,int color,boolean bold,int top) {
        TextView t=new TextView(this);
        t.setTextSize(size);
        t.setText(label);
        t.setTextColor(color);
        t.setIncludeFontPadding(false);
        t.setLineSpacing(dp(3),1f);
        if (bold) {
            t.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            t.setLetterSpacing(-.02f);
        }
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2,-2);
        params.topMargin=dp(top);
        parent.addView(t,params);
        return t;
    }

    private Button button(String label,int bg,int color,View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        b.setMinHeight(dp(54));
        b.setPadding(dp(12),dp(12),dp(12),dp(12));
        b.setStateListAnimator(null);
        b.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x28000000),box(bg,16),null));
        b.setTextColor(color);
        b.setFilterTouchesWhenObscured(true);
        b.setOnClickListener(click);
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);
        params.topMargin=dp(13);
        body.addView(b,params);
        return b;
    }

    private void step(LinearLayout parent,int n,String description) {
        LinearLayout row=block(parent,0,true,14);
        TextView count=text(row,String.valueOf(n),14,accent,true,0);
        count.setGravity(Gravity.CENTER);
        count.setBackground(box(soft,12));
        count.setLayoutParams(new LinearLayout.LayoutParams(dp(34),dp(34)));
        TextView instruction=text(row,description,15,ink,false,0);
        instruction.setPadding(dp(13),0,0,0);
    }

    private void say(String text) { Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }

    private void refreshPermission() {
        if (notifyButton!=null) notifyButton.setVisibility(
            getSystemService(NotificationManager.class).areNotificationsEnabled() ? View.GONE : View.VISIBLE);
    }

    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(request,permissions,results);
        if (request==4) refreshPermission();
    }

    private CheckBox consent(LinearLayout parent,String label) {
        CheckBox box=new CheckBox(this);
        box.setText(label);
        box.setTextSize(15);
        box.setTextColor(ink);
        box.setFilterTouchesWhenObscured(true);
        box.setButtonTintList(android.content.res.ColorStateList.valueOf(accent));
        box.setPadding(dp(8),dp(10),0,dp(10));
        box.setMinHeight(dp(52));
        parent.addView(box,-1,-2);
        return box;
    }

    private void form() {
        body.removeAllViews();
        notifyButton=null;
        showingSession=Projection.running;
        LinearLayout bar=block(body,0,true,0);
        ImageView logo=new ImageView(this);
        logo.setImageResource(R.drawable.mango);
        bar.addView(logo,dp(36),dp(36));
        text(bar,"Mango",23,ink,true,0).setPadding(dp(7),0,dp(14),0);
        text(bar,"Mobile Bridge  0.10",13,muted,true,0);

        LinearLayout hero=block(body,NAVY,false,20);
        hero.setBackground(new android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            new int[]{0xff0d2631,0xff145053}));
        ((android.graphics.drawable.GradientDrawable)hero.getBackground()).setCornerRadius(dp(24));
        TextView label=text(hero,"MOBILE BRIDGE",12,0xff90e7ca,true,0);
        label.setLetterSpacing(.12f);
        if (showingSession) {
            text(hero,"Показ экрана",27,Color.WHITE,true,12);
            text(hero,"Сеанс можно остановить здесь или в уведомлении Mango.",16,0xffc5dfdf,false,10);
            text(hero,Projection.active==null?"":Projection.active.sessionCode(),32,AMBER,true,8);
            text(hero,"Введите эти цифры на ПК. Сверните приложение, чтобы показать выбранное окно.",15,Color.WHITE,false,8);
            button("Проверить запрос",soft,accent,v -> {
                Projection session=Projection.active;
                ActionGate.Request req=session==null ? null : session.currentRequest();
                if (req==null) say("Нет активных запросов.");
                else startActivity(new Intent(this,ReviewActivity.class).putExtra("id",req.id));
            });
            button("Остановить показ",0xffc73443,Color.WHITE,v -> {
                stopService(new Intent(this,Projection.class));
                finish();
            });
            body.addView(new SessionPanel(this,ink,accent),-1,-2);
            return;
        }
        if (invite!=null) {
            text(hero,"Код для компьютера",21,Color.WHITE,true,14);
            TextView digits=text(hero,code,36,AMBER,true,10);
            digits.setLetterSpacing(.14f);
            text(hero,"Введите код на своём ПК после подтверждения показа.",15,0xffc5dfdf,false,9);
        } else {
            text(hero,"Телефон и компьютер",27,Color.WHITE,true,12);
            ImageView scene=new ImageView(this);
            scene.setImageResource(R.drawable.devices);
            scene.setScaleType(ImageView.ScaleType.FIT_CENTER);
            scene.setAdjustViewBounds(true);
            scene.setPadding(0,dp(12),0,0);
            hero.addView(scene,-1,dp(168));
        }

        LinearLayout info=block(body,panel,false,14);
        if (invite==null) {
            body.removeView(info);
            button("Синхронизация задач  ·  Mango ID",soft,accent,v -> startActivity(new Intent(this,SyncActivity.class)));
            button("Mango Review  ·  Правки",soft,accent,v -> startActivity(new Intent(this,MarkupActivity.class)));
            button("Mango Direct  ·  Файлы и Mango ID",AMBER,NAVY,v ->
                startActivity(new Intent(this,DirectActivity.class)));
            button("Control Deck  ·  Управлять ПК", AMBER, NAVY, v ->
                startActivity(new Intent().setClassName(this,"org.mango.controldeck.MainActivity")));
            button("Показать экран телефона на ПК", soft,accent,v->
                startActivityForResult(new Intent().setClassName(this,"org.mango.controldeck.DeckScan").putExtra("bridge",true),28));
            button("Устройства · Файлы и Artex",soft,accent,v ->
                startActivity(new Intent(this,CenterActivity.class)));
            button("Mobile Service · Диагностика",AMBER,NAVY,v ->
                startActivity(new Intent(this,ServiceActivity.class)));
            body.addView(info);
        }
        text(info,invite!=null ? "До ручной остановки" : "Локальное подключение",19,ink,true,0);
        if (invite!=null) {
            text(info,"Выберите одно приложение, если Android предложит выбор. При показе всего экрана видны уведомления. Звук не передаётся.",15,muted,false,10);
            text(info,"Сверьте адрес и отпечаток с экраном своего ПК",14,muted,true,12);
            text(info,LocalLink.peer(invite),17,accent,true,8);
            actions=consent(info,"Разрешить компьютеру предлагать действия. Каждый запрос я подтвержу на телефоне.");
        } else {
            step(info,1,"Откройте Control Deck в Mango на ПК. Подключитесь к одной домашней сети.");
            step(info,2,"Для пульта выберите «Управлять ПК». Для трансляции выберите «Экран телефона» на ПК и нажмите кнопку показа здесь.");
            step(info,3,"Для файлов, текста, голоса и просмотра ПК откройте «Устройства» на обоих экранах. Сканируйте QR выбранного режима.");
        }
        if (invite!=null && Build.VERSION.SDK_INT>=33) {
            notifyButton=button("Разрешить уведомления",soft,accent,v ->
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},4));
            refreshPermission();
        }
        if (invite!=null) {
            button("Подтвердить показ экрана",AMBER,NAVY,v -> request());
            button("Отмена",panel,muted,v -> readLink(new Intent()));
        } else {
            button("Открыть приложение на телефоне",panel,ink,v->showApps());
        }
        text(body,"Эфир идёт до ручной остановки. Показ завершится при блокировке телефона или потере связи.",14,muted,false,16);
    }

    private void openLocal(LaunchApp app) {
        try { AppLauncher.open(this,app); }
        catch (RuntimeException e) { say(app.title+" недоступно. Проверьте установку приложения."); }
    }

    private void showApps() {
        LaunchApp[] list=LaunchApp.values();
        String[] labels=new String[list.length];
        for (int n=0;n<list.length;n++) labels[n]=list[n].title;
        new AlertDialog.Builder(this)
            .setTitle("Открыть на этом телефоне")
            .setItems(labels,(dialog,n) -> openLocal(list[n]))
            .setNegativeButton("Закрыть",null).show();
    }

    private void request() {
        if (asking || Projection.running || invite == null) return;
        if (!getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            say("Включите уведомления Mango для кнопки остановки."); return;
        }
        grantAI = false;
        grantActions = actions.isChecked();
        grantAnalysis = false;
        pending = invite;
        MediaProjectionManager mgr = getSystemService(MediaProjectionManager.class);
        Intent prompt = mgr.createScreenCaptureIntent();
        asking = true;
        startActivityForResult(prompt, 8);
    }

    @Override protected void onActivityResult(int request, int result, Intent grant) {
        if (request==28) {
            String text=grant==null?null:grant.getStringExtra("pair");
            if(result==RESULT_OK&&LocalLink.accepts(text)&&!Projection.running){
                invite=text;
                code=String.format(Locale.US,"%06d",new SecureRandom().nextInt(1000000));
                form();
            }
            return;
        }
        if (request != 8) return;
        asking = false;
        if (result != RESULT_OK || grant == null || pending == null || Projection.running) return;
        Intent service = new Intent(this, Projection.class).putExtra("grant", grant)
                .putExtra("lan",pending).putExtra("actions",grantActions).putExtra("code",code);
        try {
            startForegroundService(service);
            body.postDelayed(()->{if(!isFinishing())form();},450);
            pending = invite = null;
        } catch (RuntimeException error) {
            stopService(new Intent(this,Projection.class));
            say("Не удалось запустить показ.");
        }
    }
}
