package app.mango.bridge;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** Offline business workspace. Independent browser origin, database and document picker. */
public final class BusinessActivity extends Activity {
    private static final int OPEN = 60, SAVE = 61, CAMERA = 62, PERMISSION = 63;
    private static final int GRANTS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean();
    private final List<File> photos = new ArrayList<>();
    private WebView web;
    private BizStore store, suite;
    private volatile boolean closed;
    private ValueCallback<Uri[]> chooser;
    private boolean multiple, images;
    private File photo, export;
    private AlertDialog dialog;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new BizStore(new File(getNoBackupFilesDir(), "business-322.db"));
        suite = new BizStore(new File(getNoBackupFilesDir(), "suite-323.db"), true);
        expireExports();
        BizPhoto.expire(this);
        try {
            web = new WebView(this);
        } catch (RuntimeException failure) {
            message("Для работы нужен Android System WebView.");
            finish();
            return;
        }
        WebSettings s = web.getSettings();
        s.setBlockNetworkLoads(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setGeolocationEnabled(false);
        s.setDomStorageEnabled(true);
        s.setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
                String name = BizFiles.route(r.getUrl().toString(), r.getMethod(), r.isForMainFrame());
                if (name != null && !closed) {
                    try {
                        String mime = BizFiles.mime(name);
                        String encoding = mime.startsWith("text/") || mime.equals("application/json") ? "UTF-8" : null;
                        Map<String,String> headers = new HashMap<>();
                        headers.put("Cache-Control", "no-store");
                        headers.put("X-Content-Type-Options", "nosniff");
                        headers.put("Referrer-Policy", "no-referrer");
                        // No Content-Encoding: the OCR worker inflates traineddata.gz itself.
                        return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                                getAssets().open("biz322/" + name));
                    } catch (IOException unavailable) { /* fall through to the local error */ }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Offline", null,
                        new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                message("Окно закрыто системой. Откройте «Бизнес» снова. Сохранённые записи останутся на устройстве.");
                finish();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams p) {
                int mode = p.getMode();
                if (!ready() || (mode != FileChooserParams.MODE_OPEN && mode != FileChooserParams.MODE_OPEN_MULTIPLE)
                        || !busy.compareAndSet(false, true)) {
                    result.onReceiveValue(null);
                    return true;
                }
                chooser = result;
                multiple = mode == FileChooserParams.MODE_OPEN_MULTIPLE;
                images = acceptsCameraPhoto(p.getAcceptTypes());
                if (images && p.isCaptureEnabled() && !multiple) {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) camera();
                    else try { requestPermissions(new String[]{Manifest.permission.CAMERA}, PERMISSION); }
                    catch (RuntimeException unavailable) { documents(); }
                } else documents();
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public boolean onJsConfirm(WebView v, String url, String text, JsResult r) {
                return ask(text, r, true);
            }
            @Override public boolean onJsAlert(WebView v, String url, String text, JsResult r) {
                return ask(text, r, false);
            }
        });
        web.addJavascriptInterface(new LocalBusiness(), "MangoBiz");
        web.addJavascriptInterface(new LocalSuite(), "MangoSuite");
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets pad = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                view.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return insets;
            });
        }
        setContentView(web);
        web.loadUrl(BizFiles.PAGE);
        if (android.os.Build.VERSION.SDK_INT >= 33) Back33.install(this);
    }

    // Legacy key and predictive back both use the same dirty-state check.
    private static final class Back33 {
        static void install(BusinessActivity activity) {
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, activity::requestClose);
        }
    }

    private boolean checkingBack;
    @Override public void onBackPressed() { requestClose(); }

    private void requestClose() {
        if (closed || isFinishing() || dialog != null) return;
        if (busy.get()) { message("Дождитесь завершения операции с файлом."); return; }
        if (!ready()) { finish(); return; }
        if (checkingBack) return;
        checkingBack = true;
        web.evaluateJavascript("typeof window.MangoBusinessDirty==='function' && window.MangoBusinessDirty()", value -> {
            checkingBack = false;
            if (!ready() || dialog != null || busy.get()) return;
            if ("false".equals(value)) { finish(); return; }
            dialog = new AlertDialog.Builder(this).setTitle("Закрыть раздел?")
                    .setMessage("Несохранённые изменения будут потеряны. Текущая операция может прерваться.")
                    .setPositiveButton("Выйти", (d, i) -> finish())
                    .setNegativeButton("Остаться", (d, i) -> { })
                    .create();
            dialog.setOnDismissListener(d -> dialog = null);
            dialog.show();
        });
    }

    private boolean ready() {
        if (closed || web == null || isFinishing() || isDestroyed()) return false;
        String url = web.getUrl();
        return BizFiles.PAGE.equals(url) || (url != null && url.startsWith(BizFiles.PAGE + "#"));
    }
    private void message(String text) {
        Toast.makeText(getApplicationContext(), text, Toast.LENGTH_LONG).show();
    }
    private boolean ask(String text, JsResult result, boolean confirm) {
        if (!ready() || dialog != null) { result.cancel(); return true; }
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("Бизнес")
                .setMessage(text).setPositiveButton(android.R.string.ok, (d, i) -> result.confirm())
                .setOnCancelListener(d -> result.cancel());
        if (confirm) b.setNegativeButton(android.R.string.cancel, (d, i) -> result.cancel());
        dialog = b.create();
        dialog.setOnDismissListener(d -> dialog = null);
        dialog.show();
        return true;
    }

    // WebView may supply a single comma-separated accept value or one MIME type per entry.
    // The camera returns a JPEG. Leave the document picker open to mixed file types.
    static boolean acceptsCameraPhoto(String[] types) {
        if (types == null) return false;
        boolean jpeg = false;
        for (String entry : types) {
            if (entry == null) return false;
            for (String value : entry.split(",")) {
                String type = value.trim().toLowerCase(java.util.Locale.ROOT);
                if (!type.startsWith("image/")) return false;
                if (type.equals("image/*") || type.equals("image/jpeg")) jpeg = true;
            }
        }
        return jpeg;
    }

    private void documents() {
        if (chooser == null) return;
        try {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(images ? "image/*" : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple).putExtra(Intent.EXTRA_LOCAL_ONLY, true), OPEN);
        } catch (RuntimeException e) {
            selected(null);
            message("Выбор файла недоступен.");
        }
    }
    private void selected(Uri[] files) {
        ValueCallback<Uri[]> receiver = chooser;
        chooser = null;
        busy.set(false);
        if (receiver != null) receiver.onReceiveValue(ready() ? files : null);
    }
    private void camera() {
        try {
            photo = BizPhoto.create(this);
            Uri uri = BizPhoto.uri(photo);
            Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                    .putExtra(MediaStore.EXTRA_OUTPUT, uri).addFlags(GRANTS);
            capture.setClipData(ClipData.newRawUri("Mango", uri));
            startActivityForResult(capture, CAMERA);
        } catch (IOException | RuntimeException failure) {
            releasePhoto(false);
            message("Камера недоступна. Выберите изображение.");
            documents();
        }
    }
    private Uri releasePhoto(boolean keep) {
        File file = photo;
        photo = null;
        if (file == null) return null;
        Uri uri = BizPhoto.uri(file);
        try { revokeUriPermission(uri, GRANTS); } catch (RuntimeException ignored) { }
        if (keep && file.length() > 0 && file.length() <= BizFiles.MAX) {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            if (bounds.outWidth > 0 && bounds.outHeight > 0) {
                photos.add(file);
                return uri;
            }
        }
        file.delete();
        if (keep) message("Не удалось прочитать фото. Выберите файл до 24 МиБ.");
        return null;
    }
    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (request == PERMISSION && chooser != null) {
            if (grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED) camera();
            else documents();
        }
    }
    static boolean allowed(Uri uri) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
                && !uri.getAuthority().isEmpty() && !uri.getAuthority().contains("app.mango.bridge");
    }
    static Uri[] files(Intent data, boolean multiple) {
        LinkedHashSet<Uri> unique = new LinkedHashSet<>();
        ClipData list = data.getClipData();
        if (list != null) {
            if (list.getItemCount() > 64 || (!multiple && list.getItemCount() > 1)) return null;
            for (int i = 0; i < list.getItemCount(); i++) {
                Uri uri = list.getItemAt(i).getUri();
                if (!allowed(uri)) return null;
                unique.add(uri);
            }
        } else if (allowed(data.getData())) unique.add(data.getData());
        return unique.isEmpty() ? null : unique.toArray(new Uri[0]);
    }

    private void expireExports() {
        File[] items = getCacheDir().listFiles();
        if (items != null) for (File f : items)
            if (f.getName().startsWith("biz322-export-") && f.isFile()
                    && f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
    }
    private final class LocalSuite {
        @JavascriptInterface public String read() { return closed ? null : suite.read(); }
        @JavascriptInterface public boolean write(String json) { return !closed && suite.write(json); }
    }

    private final class LocalBusiness {
        @JavascriptInterface public String read() { return closed ? null : store.read(); }
        @JavascriptInterface public boolean write(String json) { return !closed && store.write(json); }
        @JavascriptInterface public boolean save(String name, String encoded) {
            if (closed || !busy.compareAndSet(false, true)) return false;
            File stage = null;
            try {
                stage = File.createTempFile("biz322-export-", ".tmp", getCacheDir());
                try (OutputStream out = new BufferedOutputStream(new FileOutputStream(stage))) {
                    BizFiles.decode(encoded, out);
                }
                final File file = stage;
                final String title = BizFiles.name(name);
                runOnUiThread(() -> {
                    if (!ready()) { file.delete(); busy.set(false); return; }
                    export = file;
                    try {
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                .addCategory(Intent.CATEGORY_OPENABLE).setType(BizFiles.mime(title))
                                .putExtra(Intent.EXTRA_TITLE, title).putExtra(Intent.EXTRA_LOCAL_ONLY, true), SAVE);
                    } catch (RuntimeException unavailable) {
                        export = null;
                        file.delete();
                        busy.set(false);
                        message("Не удалось выбрать место сохранения.");
                    }
                });
                return true;
            } catch (IOException | RuntimeException failure) {
                if (stage != null) stage.delete();
                busy.set(false);
                return false;
            }
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        boolean ok = result == RESULT_OK;
        if (request == OPEN && chooser != null) {
            Uri[] picked = ok && data != null ? files(data, multiple) : null;
            if (ok && picked == null) message("Выберите до 64 локальных файлов.");
            selected(picked);
        } else if (request == CAMERA && chooser != null) {
            Uri uri = releasePhoto(ok);
            selected(uri == null ? null : new Uri[]{uri});
        } else if (request == SAVE) {
            File file = export;
            export = null;
            Uri uri = data == null ? null : data.getData();
            if (file == null) {
                if (ok) message("Сохранение прервано. Повторите экспорт.");
                return;
            }
            if (!ok || !allowed(uri)) { file.delete(); busy.set(false); return; }
            writer.execute(() -> {
                boolean good;
                try (InputStream in = new FileInputStream(file);
                     OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    byte[] buffer = new byte[65536];
                    int n;
                    while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                    good = true;
                } catch (IOException | RuntimeException e) { good = false; }
                finally { file.delete(); busy.set(false); }
                final boolean success = good;
                runOnUiThread(() -> message(success ? "Файл сохранён." : "Ошибка записи. Проверьте место и повторите."));
            });
        }
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }
    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy() {
        closed = true;
        if (dialog != null) dialog.cancel();
        if (chooser != null) selected(null);
        releasePhoto(false);
        for (File file : photos) file.delete();
        if (export != null) export.delete();
        writer.shutdown();
        store.close();
        suite.close();
        if (web != null) {
            web.removeJavascriptInterface("MangoBiz");
            web.removeJavascriptInterface("MangoSuite");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
