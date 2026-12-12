package pl.apkainstruktor.app;

import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private static final String GITHUB_LATEST_RELEASE_URL =
            "https://api.github.com/repos/marerye61-design/Apka-Instruktor/releases/latest";

    private WebView webView;
    private WebViewAssetLoader assetLoader;

    public class NativeBridge {
        @JavascriptInterface
        public String getPlatform() {
            return "android";
        }

        @JavascriptInterface
        public String getDeviceId() {
            String id = Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID);
            return id != null ? id : "";
        }

        @JavascriptInterface
        public String getDeviceLabel() {
            String mfg = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
            String model = Build.MODEL != null ? Build.MODEL.trim() : "";
            String combined = (mfg + " " + model).trim();
            return combined.isEmpty() ? "Android" : combined;
        }

        @JavascriptInterface
        public void checkForUpdatesManual() {
            checkForUpdates(true);
        }
    }

    @Override
    protected void attachBaseContext(Context newBase) {
        Configuration config = new Configuration(newBase.getResources().getConfiguration());
        config.fontScale = 1.0f;
        Context fixedContext = newBase.createConfigurationContext(config);
        super.attachBaseContext(fixedContext);
    }

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);

        webView.addJavascriptInterface(new NativeBridge(), "ApkaNative");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.setWebChromeClient(new WebChromeClient());

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (request.isForMainFrame() && host != null && !"appassets.androidplatform.net".equals(host)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception ignored) { }
                }
                return false;
            }

            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("appassets.androidplatform.net".equals(uri.getHost())
                        && ("/".equals(uri.getPath()) || uri.getPath() == null || uri.getPath().isEmpty())) {
                    uri = uri.buildUpon().path("/index.html").build();
                }
                return assetLoader.shouldInterceptRequest(uri);
            }
        });

        webView.setBackgroundColor(0xFF0C1322);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        checkForUpdates(false, () -> runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed() && webView != null && webView.getUrl() == null) {
                webView.loadUrl("https://appassets.androidplatform.net/index.html");
            }
        }));
    }

    private void checkForUpdates(boolean manual) {
        checkForUpdates(manual, null);
    }

    private void checkForUpdates(boolean manual, @Nullable Runnable onProceed) {
        Runnable proceed = () -> {
            if (onProceed != null) onProceed.run();
        };
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(GITHUB_LATEST_RELEASE_URL);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(4000);
                conn.setRequestProperty("User-Agent", "Apka-Instruktor-Android-Updater/1.0");

                if (conn.getResponseCode() != 200) {
                    if (manual) showInfoDialog("Aktualizacje", "Nie udało się sprawdzić aktualizacji (HTTP " + conn.getResponseCode() + ").");
                    proceed.run();
                    return;
                }

                StringBuilder sb = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line);
                    }
                }

                JSONObject root = new JSONObject(sb.toString());
                String tag = root.optString("tag_name", "").replaceFirst("^[vV]", "");
                if (tag.isEmpty() || compareVersions(tag, BuildConfig.VERSION_NAME) <= 0) {
                    if (manual) showInfoDialog("Aktualizacje", "Masz najnowszą wersję aplikacji (v" + BuildConfig.VERSION_NAME + ").");
                    proceed.run();
                    return;
                }

                String apkUrl = null;
                JSONArray assets = root.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.getJSONObject(i);
                        String name = asset.optString("name", "");
                        if (name.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                            apkUrl = asset.optString("browser_download_url", null);
                            break;
                        }
                    }
                }
                if (apkUrl == null || apkUrl.isEmpty()) {
                    if (manual) showInfoDialog("Aktualizacje", "Masz najnowszą wersję aplikacji (v" + BuildConfig.VERSION_NAME + ").");
                    proceed.run();
                    return;
                }

                final String finalApkUrl = apkUrl;
                final String remoteVer = tag;
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Aktualizacja dostępna")
                            .setMessage("Dostępna jest nowa wersja aplikacji (v" + remoteVer + "). Czy chcesz pobrać aktualizację teraz?")
                            .setPositiveButton("Pobierz aktualizację", (d, w) -> {
                                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(finalApkUrl));
                                startActivity(intent);
                                proceed.run();
                            })
                            .setNegativeButton("Później", (d, w) -> proceed.run())
                            .setOnCancelListener(d -> proceed.run())
                            .show();
                });
            } catch (Exception ex) {
                if (manual) showInfoDialog("Aktualizacje", "Brak połączenia z serwerem aktualizacji.");
                proceed.run();
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void showInfoDialog(String title, String message) {
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            new AlertDialog.Builder(MainActivity.this)
                    .setTitle(title)
                    .setMessage(message)
                    .setPositiveButton("OK", null)
                    .show();
        });
    }

    private static int compareVersions(@NonNull String a, @NonNull String b) {
        String[] pa = a.split("\\.");
        String[] pb = b.split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? parseIntSafe(pa[i]) : 0;
            int vb = i < pb.length ? parseIntSafe(pb[i]) : 0;
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }
}
