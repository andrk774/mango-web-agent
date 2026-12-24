package app.mango.bridge;
import org.mango.controldeck.R;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.media.AudioManager;
import android.os.*;
import android.provider.Settings;
import android.view.WindowManager;
import android.widget.Toast;

/** Private activity reached only by opening a Mango notification or the foreground app. */
public final class ReviewActivity extends Activity {
    private Projection session;
    private ActionGate.Request request;
    private AlertDialog dialog;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable guard=new Runnable() {
        public void run() {
            if (session==null || request==null || session.currentRequest()!=request) finish();
            else handler.postDelayed(this,300);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        session=Projection.active;
        if (session!=null) request=session.currentRequest();
        if (request==null || !request.id.equals(getIntent().getStringExtra("id"))) {
            finish(); return;
        }
        String source="ai".equals(request.actor) ? "помощника ИИ" : "компьютера";
        dialog=new AlertDialog.Builder(this)
            .setTitle(ActionGate.label(request.action)+"?")
            .setMessage("Запрос от "+source+". Разрешение действует один раз. При показе всего экрана новое окно будет видно на подключённом ПК.")
            .setPositiveButton("Выполнить", (d,i)->answer(true))
            .setNegativeButton("Отклонить", (d,i)->answer(false))
            .setOnCancelListener(d->answer(false))
            .create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setFilterTouchesWhenObscured(true);
        handler.post(guard);
    }

    private void answer(boolean accept) {
        if (session.currentRequest()!=request || !session.gate.consume(request,SystemClock.elapsedRealtime())) {
            finish(); return;
        }
        String result="declined";
        if (accept) {
            try {
                LaunchApp app=LaunchApp.find(request.action);
                if (app!=null) {
                    AppLauncher.open(this,app);
                    result="launched";
                } else {
                    perform(request.action);
                    result="accepted";
                }
            }
            catch (RuntimeException e) {
                result="unavailable";
                LaunchApp app=LaunchApp.find(request.action);
                Toast.makeText(this,app==null ? "Действие недоступно на этом устройстве." :
                    app.title+" недоступно. Проверьте установку приложения.",Toast.LENGTH_LONG).show();
            }
        }
        session.resolved(request.id,result);
        finish();
    }

    private void perform(String code) {
        Intent i;
        switch (code) {
            case "calculator": i=Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,Intent.CATEGORY_APP_CALCULATOR); break;
            case "calendar": i=Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,Intent.CATEGORY_APP_CALENDAR); break;
            case "wifi": i=new Intent(Settings.ACTION_WIFI_SETTINGS); break;
            case "bluetooth": i=new Intent(Settings.ACTION_BLUETOOTH_SETTINGS); break;
            case "display": i=new Intent(Settings.ACTION_DISPLAY_SETTINGS); break;
            case "sound": i=new Intent(Settings.ACTION_SOUND_SETTINGS); break;
            case "louder": case "quieter":
                AudioManager audio=getSystemService(AudioManager.class);
                if (audio.isVolumeFixed()) throw new IllegalStateException();
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC,
                    code.equals("louder") ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER,
                    AudioManager.FLAG_SHOW_UI);
                return;
            default: throw new IllegalArgumentException();
        }
        startActivity(i);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(guard);
        if (dialog!=null) dialog.dismiss();
        super.onDestroy();
    }
}
