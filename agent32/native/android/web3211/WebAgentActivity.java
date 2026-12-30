package app.mango.bridge;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Private, local-only Web Agent document. No desktop, account or Control Deck bridges. */
public final class WebAgentActivity extends Activity {
    private static final String PAGE = "https://offline.webagent.invalid/";
    private static final String ASSET = "web-agent/offline3211.html";
    private static final int OPEN = 41, SAVE = 42;
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;
    private boolean writing;
    private AlertDialog dialog;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        final String html;
        try (InputStream input = getAssets().open(ASSET);
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int n;
            while ((n = input.read(buffer)) != -1) bytes.write(buffer, 0, n);
            html = bytes.toString("UTF-8");
        } catch (IOException e) {
            message("Не удалось открыть локальный Web Agent.");
            finish();
            return;
        }
        try {
            web = new WebView(this);
        } catch (RuntimeException e) {
            message("Для Web Agent включите Android System WebView.");
            finish();
            return;
        }
        WebSettings settings = web.getSettings();
        settings.setBlockNetworkLoads(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Offline", null,
                        new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> receive,
                                                        FileChooserParams params) {
                if (!ready() || busy() || params.getMode() != FileChooserParams.MODE_OPEN) {
                    receive.onReceiveValue(null);
                    return true;
                }
                chooser = receive;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                            .putExtra(Intent.EXTRA_LOCAL_ONLY, true), OPEN);
                } catch (RuntimeException e) {
                    chooser = null;
                    receive.onReceiveValue(null);
                    message("Не удалось открыть системный выбор файла.");
                }
                return true;
            }
            @Override public boolean onJsConfirm(WebView v, String url, String text, JsResult result) {
                return ask(text, result, true);
            }
            @Override public boolean onJsAlert(WebView v, String url, String text, JsResult result) {
                return ask(text, result, false);
            }
        });
        web.addJavascriptInterface(new LocalExport(), "MangoWebFiles");
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets padding = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                view.setPadding(padding.left, padding.top, padding.right, padding.bottom);
                return insets;
            });
        }
        setContentView(web);
        web.loadDataWithBaseURL(PAGE, html, "text/html", "UTF-8", PAGE);
    }

    private boolean ready() {
        return web != null && !isFinishing() && !isDestroyed() && PAGE.equals(web.getUrl());
    }

    private boolean busy() { return chooser != null || pending != null || writing; }

    private boolean ask(String text, JsResult result, boolean confirm) {
        if (!ready() || dialog != null) {
            result.cancel();
            return true;
        }
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("Mango Web Agent")
                .setMessage(text).setPositiveButton(android.R.string.ok, (d, i) -> result.confirm())
                .setOnCancelListener(d -> result.cancel());
        if (confirm) b.setNegativeButton(android.R.string.cancel, (d, i) -> result.cancel());
        dialog = b.create();
        dialog.setOnDismissListener(d -> dialog = null);
        dialog.show();
        return true;
    }

    private void message(String text) {
        Toast.makeText(getApplicationContext(), text, Toast.LENGTH_LONG).show();
    }

    private final class LocalExport {
        @JavascriptInterface public void save(String name, String text) {
            if (text == null || text.length() > MAX_BYTES) {
                runOnUiThread(() -> message("Размер экспорта превышает 8 МиБ."));
                return;
            }
            final byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            runOnUiThread(() -> {
                if (!ready()) return;
                if (busy()) { message("Сначала завершите текущую операцию."); return; }
                if (bytes.length > MAX_BYTES) { message("Размер экспорта превышает 8 МиБ."); return; }
                String filename = name != null && name.matches("[\\p{L}\\p{N}_][\\p{L}\\p{N}_. -]{0,115}")
                        ? name : "Mango-Web-Agent.txt";
                String lower = filename.toLowerCase(Locale.ROOT);
                String mime = "text/plain";
                if (lower.endsWith(".json")) mime = "application/json";
                else if (lower.endsWith(".html")) mime = "text/html";
                else if (lower.endsWith(".csv")) mime = "text/csv";
                else if (lower.endsWith(".md")) mime = "text/markdown";
                else if (!lower.endsWith(".txt")) filename += ".txt";
                pending = bytes;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                            .putExtra(Intent.EXTRA_TITLE, filename)
                            .putExtra(Intent.EXTRA_LOCAL_ONLY, true), SAVE);
                } catch (RuntimeException e) {
                    pending = null;
                    message("Не удалось выбрать место сохранения.");
                }
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = data == null ? null : data.getData();
        boolean picked = result == RESULT_OK && uri != null && "content".equals(uri.getScheme());
        if (request == OPEN && chooser != null) {
            ValueCallback<Uri[]> receive = chooser;
            chooser = null;
            receive.onReceiveValue(picked && ready() ? new Uri[]{uri} : null);
        } else if (request == SAVE) {
            byte[] bytes = pending;
            pending = null;
            if (!picked) return;
            if (bytes == null) { message("Экспорт прерван. Сохраните файл повторно."); return; }
            writing = true;
            writer.execute(() -> {
                boolean ok = false;
                try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                    if (output == null) throw new IOException();
                    output.write(bytes);
                    ok = true;
                } catch (IOException | RuntimeException e) {
                    ok = false;
                }
                final boolean saved = ok;
                runOnUiThread(() -> {
                    writing = false;
                    message(saved ? "Файл сохранён." : "Не удалось записать файл. Проверьте место и повторите.");
                });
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
        if (dialog != null) dialog.cancel();
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = null;
        pending = null;
        writer.shutdown();
        if (web != null) {
            web.removeJavascriptInterface("MangoWebFiles");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
