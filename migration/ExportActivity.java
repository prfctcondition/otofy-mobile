package com.otofy.bridge;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

// Standalone intermediate APK. No network permissions, external scripts or JS bridge.
public final class ExportActivity extends Activity {
    private WebView web;
    private Button save;
    private TextView message;
    private byte[] snapshot;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(48, 160, 48, 48);
        message = new TextView(this);
        message.setTextSize(19);
        message.setText("Otofy · чтение коллекции…");
        layout.addView(message);
        save = new Button(this);
        save.setText("Сохранить копию / Export");
        save.setEnabled(false);
        save.setOnClickListener(v -> {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/octet-stream");
            intent.putExtra(Intent.EXTRA_TITLE, "Otofy-alpha.json");
            startActivityForResult(intent, 44);
        });
        layout.addView(save);
        web = new WebView(this);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                try (java.io.InputStream in = getAssets().open("snapshot.js")) {
                    java.io.ByteArrayOutputStream js = new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[4096];
                    int n;
                    while ((n = in.read(chunk)) != -1) js.write(chunk, 0, n);
                    web.evaluateJavascript(js.toString("UTF-8"), ExportActivity.this::ready);
                } catch (Exception e) { failed(); }
            }
        });
        layout.addView(web, 1, 1);
        setContentView(layout);
        web.loadDataWithBaseURL("https://localhost/", "<!doctype html><title>Otofy</title>", "text/html", "UTF-8", null);
    }

    private void ready(String value) {
        try {
            JSONObject data = new JSONObject(value);
            snapshot = value.getBytes(StandardCharsets.UTF_8);
            if (snapshot.length > 8388608) { failed(); return; }
            message.setText("Otofy · Alpha\n\nПлейлисты / Playlists · " + data.getJSONArray("otofy_mobile_playlists").length()
                + "\nИзбранное / Likes · " + data.getJSONArray("otofy_mobile_liked").length()
                + "\n\nСохраните файл и откройте его в Otofy Preview → Обмен и перенос.\n\n");
            save.setEnabled(true);
        } catch (Exception e) { failed(); }
    }
    private void failed() { message.setText("Нет данных или ошибка чтения. Не удаляйте приложение. / No readable collection. Keep the app installed."); }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 44 || result != RESULT_OK || data == null || snapshot == null) return;
        Uri uri = data.getData();
        if (uri == null || !"content".equals(uri.getScheme())) return;
        save.setEnabled(false);
        new Thread(() -> {
            try {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) { out.write(snapshot); }
                runOnUiThread(() -> message.setText("Копия сохранена / Saved"));
            } catch (Exception e) {
                runOnUiThread(() -> message.setText("Ошибка записи / Save failed"));
            } finally { runOnUiThread(() -> save.setEnabled(true)); }
        }).start();
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
