package app.mango.bridge;

import android.Manifest;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.security.NetworkSecurityPolicy;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Bundled UI policy. Call only on the UI thread. No permission prompts or network I/O. */
final class Security380 {
    private static final String SIGNER_19 =
        "2d13b21194163218d9a0fe6a02652ab02003af8179e5212591a5e9739a81de7d";
    private static final String BASE = "default-src 'none'; style-src 'self' 'unsafe-inline'; "
        + "img-src 'self' blob: data:; media-src blob: data:; frame-src 'none'; "
        + "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; ";
    private static final String MAIL = BASE + "script-src 'self'; connect-src 'self' blob: data:; worker-src 'self'";
    private static final String STUDIO = BASE + "script-src 'self' 'wasm-unsafe-eval'; "
        + "connect-src 'self' blob: data:; worker-src 'self' blob:";

    static void configure(WebView view) {
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        view.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
    }

    static Map<String,String> headers(boolean studio) {
        Map<String,String> h = new HashMap<>();
        h.put("Content-Security-Policy", studio ? STUDIO : MAIL);
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Cache-Control", "no-store");
        h.put("Referrer-Policy", "no-referrer");
        h.put("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
        return h;
    }

    private static boolean signer(Activity activity) {
        byte[] digest = new byte[32];
        for (int i=0; i<digest.length; i++)
            digest[i]=(byte)Integer.parseInt(SIGNER_19.substring(i*2,i*2+2),16);
        return activity.getPackageManager().hasSigningCertificate(
            activity.getPackageName(), digest, PackageManager.CERT_INPUT_SHA256);
    }

    private static JSONObject check(String id, String label, boolean ok, String yes, String no)
            throws JSONException {
        return new JSONObject().put("id", id).put("label", label).put("ok", ok).put("detail", ok ? yes : no);
    }

    private static JSONObject permission(Activity a, String id, String label, String name)
            throws JSONException {
        return new JSONObject().put("id", id).put("label", label)
            .put("granted", a.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED);
    }

    static JSONObject status(Activity a, WebView view, String page) throws Exception {
        WebSettings s = view.getSettings();
        int flags = a.getApplicationInfo().flags;
        boolean restricted = !s.getAllowFileAccess() && !s.getAllowContentAccess()
            && !s.getAllowUniversalAccessFromFileURLs() && !s.getAllowFileAccessFromFileURLs()
            && !s.getJavaScriptCanOpenWindowsAutomatically() && !s.supportMultipleWindows()
            && !CookieManager.getInstance().acceptThirdPartyCookies(view)
            && s.getCacheMode() == WebSettings.LOAD_NO_CACHE;
        boolean tls = !NetworkSecurityPolicy.getInstance().isCleartextTrafficPermitted()
            && s.getMixedContentMode() == WebSettings.MIXED_CONTENT_NEVER_ALLOW;
        boolean privacy = (a.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE) != 0
            && (flags & (ApplicationInfo.FLAG_ALLOW_BACKUP | ApplicationInfo.FLAG_DEBUGGABLE)) == 0
            && view.getImportantForAutofill() == View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            && view.getImportantForContentCapture() == View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS;
        boolean limited = true;
        String pkg = a.getPackageName();
        String[] requested = a.getPackageManager().getPackageInfo(pkg, PackageManager.GET_PERMISSIONS).requestedPermissions;
        if (requested != null) for (String name : requested)
            if (!Manifest.permission.CAMERA.equals(name) && !Manifest.permission.INTERNET.equals(name)) limited=false;
        JSONArray checks = new JSONArray()
            .put(check("signer", "Подпись приложения", signer(a),
                "Android подтвердил сертификат Почты 2.0.", "Сертификат выпуска 2.0 не подтверждён. Проверьте источник APK."))
            .put(check("origin", "Источник интерфейса", page.equals(view.getUrl()),
                "Открыта встроенная страница Почты.", "Адрес страницы не совпадает со встроенным."))
            .put(check("renderer", "Доступ WebView", restricted,
                "Прямой доступ к файлам, сторонние cookie и всплывающие окна отключены.",
                "Проверьте ограничения WebView."))
            .put(check("tls", "Соединения", tls,
                "Android запрещает открытый HTTP и смешанное содержимое.", "Проверьте настройки HTTP."))
            .put(check("private", "Конфиденциальность", privacy,
                "Защищённое окно. Автозаполнение, отладка и резервное копирование Android отключены.",
                "Проверьте защиту окна и настройки приложения."))
            .put(check("permissions", "Разрешения APK", limited,
                "В списке разрешений только камера и сеть.", "APK запрашивает дополнительные разрешения."));
        JSONArray permissions = new JSONArray()
            .put(permission(a, "camera", "Камера для QR", Manifest.permission.CAMERA))
            .put(permission(a, "internet", "Сеть для связи с ПК", Manifest.permission.INTERNET));
        return new JSONObject().put("platform", "android")
            .put("version", a.getPackageManager().getPackageInfo(pkg, 0).versionName)
            .put("checks", checks).put("permissions", permissions);
    }
}
