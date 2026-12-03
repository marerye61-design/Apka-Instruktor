package pl.apkainstruktor.app;

import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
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
    private File pendingApkFile;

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

        webView.setWebViewClient(new WebViewClient() {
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

        webView.loadUrl("https://appassets.androidplatform.net/index.html");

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

        checkForUpdates();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pendingApkFile != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (getPackageManager().canRequestPackageInstalls()) {
                File apk = pendingApkFile;
                pendingApkFile = null;
                installApk(apk);
            }
        }
    }

    private void checkForUpdates() {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(GITHUB_LATEST_RELEASE_URL);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setRequestProperty("User-Agent", "Apka-Instruktor-Android-Updater/1.0");

                if (conn.getResponseCode() != 200) return;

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
                if (tag.isEmpty() || compareVersions(tag, BuildConfig.VERSION_NAME) <= 0) return;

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
                if (apkUrl == null || apkUrl.isEmpty()) return;

                final String finalApkUrl = apkUrl;
                final String remoteVer = tag;
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Aktualizacja dostępna")
                            .setMessage("Dostępna jest nowa wersja aplikacji (v" + remoteVer + ").\nCzy chcesz pobrać i zainstalować aktualizację teraz?")
                            .setPositiveButton("Zaktualizuj teraz", (d, w) -> downloadAndInstallApk(finalApkUrl, remoteVer))
                            .setNegativeButton("Później", null)
                            .show();
                });
            } catch (Exception ignored) {
                // Offline or GitHub unavailable
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void downloadAndInstallApk(String apkUrl, String remoteVer) {
        int pad = Math.round(20 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad, pad, pad);

        TextView statusText = new TextView(this);
        statusText.setText("Łączenie z serwerem...");
        box.addView(statusText);

        ProgressBar progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setIndeterminate(true);
        progressBar.setMax(100);
        LinearLayout.LayoutParams pbParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        pbParams.topMargin = Math.round(12 * getResources().getDisplayMetrics().density);
        progressBar.setLayoutParams(pbParams);
        box.addView(progressBar);

        AlertDialog progressDialog = new AlertDialog.Builder(this)
                .setTitle("Aktualizacja v" + remoteVer)
                .setView(box)
                .setCancelable(false)
                .create();
        progressDialog.show();

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(getCacheDir(), "updates");
                if (!updatesDir.exists()) updatesDir.mkdirs();
                File apkFile = new File(updatesDir, "Apka-Instruktor.apk");

                String currentUrl = apkUrl;
                for (int redirects = 0; redirects < 6; redirects++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "Apka-Instruktor-Android-Updater/1.0");
                    int code = conn.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.isEmpty()) {
                            throw new IllegalStateException("Puste przekierowanie podczas pobierania.");
                        }
                        currentUrl = location;
                        continue;
                    }
                    break;
                }

                if (conn == null || conn.getResponseCode() != 200) {
                    throw new IllegalStateException("Błąd pobierania (HTTP " + (conn != null ? conn.getResponseCode() : 0) + ").");
                }

                long totalBytes = conn.getContentLengthLong();
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    byte[] buffer = new byte[16384];
                    long downloaded = 0;
                    long lastUiUpdate = 0;
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (now - lastUiUpdate >= 150) {
                            lastUiUpdate = now;
                            final long dl = downloaded;
                            runOnUiThread(() -> {
                                if (totalBytes > 0) {
                                    int pct = (int) Math.min(100, (dl * 100L) / totalBytes);
                                    progressBar.setIndeterminate(false);
                                    progressBar.setProgress(pct);
                                    statusText.setText(String.format(Locale.US,
                                            "Pobieranie aktualizacji... %d%% (%.1f / %.1f MB)",
                                            pct, dl / (1024.0 * 1024.0), totalBytes / (1024.0 * 1024.0)));
                                } else {
                                    statusText.setText(String.format(Locale.US,
                                            "Pobieranie aktualizacji... %.1f MB", dl / (1024.0 * 1024.0)));
                                }
                            });
                        }
                    }
                }

                runOnUiThread(() -> {
                    if (progressDialog.isShowing()) progressDialog.dismiss();
                    installApk(apkFile);
                });
            } catch (Exception ex) {
                runOnUiThread(() -> {
                    if (progressDialog.isShowing()) progressDialog.dismiss();
                    Toast.makeText(MainActivity.this,
                            "Nie udało się pobrać aktualizacji: " + ex.getMessage(),
                            Toast.LENGTH_LONG).show();
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void installApk(File apkFile) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingApkFile = apkFile;
            new AlertDialog.Builder(this)
                    .setTitle("Wymagane pozwolenie")
                    .setMessage("Aby zainstalować aktualizację bezpośrednio w aplikacji, zezwól w ustawieniach na instalowanie aplikacji z tego źródła.")
                    .setPositiveButton("Otwórz ustawienia", (d, w) -> {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    })
                    .setNegativeButton("Anuluj", (d, w) -> pendingApkFile = null)
                    .show();
            return;
        }

        Uri apkUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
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
