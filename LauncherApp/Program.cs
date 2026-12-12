using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace ApkaInstruktor;

internal static class Program
{
    private static readonly Assembly Asm = Assembly.GetExecutingAssembly();
    private static readonly Dictionary<string, string> ResourceMap = BuildResourceMap();
    private static readonly string AppDataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Apka-Instruktor");
    private static readonly Version CurrentVersion = GetCurrentVersion();
    private const string GithubLatestReleaseUrl =
        "https://api.github.com/repos/marerye61-design/Apka-Instruktor/releases/latest";

    private static Version GetCurrentVersion()
    {
        var v = Asm.GetName().Version;
        if (v == null) return new Version(1, 0, 0);
        return new Version(v.Major, v.Minor, Math.Max(0, v.Build));
    }

    [STAThread]
    private static void Main()
    {
        Directory.CreateDirectory(AppDataDir);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        if (Environment.GetEnvironmentVariable("APKA_DEV") != "1" && RunStartupUpdateCheck())
        {
            return;
        }

        int port = FindAvailablePort(3847);
        string baseUrl = $"http://127.0.0.1:{port}/";

        using var cts = new CancellationTokenSource();
        var listener = new HttpListener();
        listener.Prefixes.Add(baseUrl);
        listener.Start();

        _ = Task.Run(() => ServeLoop(listener, cts.Token));

        using var form = new MainForm(baseUrl);
        form.FormClosed += (_, _) =>
        {
            cts.Cancel();
            try { listener.Stop(); } catch { }
        };

        Application.Run(form);
    }

    private static bool RunStartupUpdateCheck()
    {
        bool updating = false;
        using var splash = new Form
        {
            Text = "Apka-Instruktor",
            Width = 380,
            Height = 125,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
            ControlBox = false,
            StartPosition = FormStartPosition.CenterScreen,
            BackColor = Color.FromArgb(12, 19, 34),
            ForeColor = Color.FromArgb(248, 250, 252),
            Icon = LoadAppIcon()
        };
        var lbl = new Label
        {
            Text = $"Sprawdzanie aktualizacji (v{CurrentVersion})...",
            Left = 20,
            Top = 18,
            Width = 325,
            Height = 22
        };
        var bar = new ProgressBar
        {
            Left = 20,
            Top = 48,
            Width = 325,
            Height = 20,
            Style = ProgressBarStyle.Marquee
        };
        splash.Controls.Add(lbl);
        splash.Controls.Add(bar);

        splash.Shown += async (_, _) =>
        {
            try
            {
                using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
                client.DefaultRequestHeaders.UserAgent.ParseAdd("Apka-Instruktor-Updater/1.0");
                string json = await client.GetStringAsync(GithubLatestReleaseUrl);
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;

                if (root.TryGetProperty("tag_name", out var tagEl))
                {
                    string tag = (tagEl.GetString() ?? "").TrimStart('v', 'V');
                    if (Version.TryParse(tag, out var remoteVersion) && remoteVersion > CurrentVersion)
                    {
                        string? downloadUrl = null;
                        if (root.TryGetProperty("assets", out var assetsEl) && assetsEl.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var asset in assetsEl.EnumerateArray())
                            {
                                string name = asset.TryGetProperty("name", out var n) ? (n.GetString() ?? "") : "";
                                if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) &&
                                    asset.TryGetProperty("browser_download_url", out var u))
                                {
                                    downloadUrl = u.GetString();
                                    break;
                                }
                            }
                        }

                        if (!string.IsNullOrWhiteSpace(downloadUrl))
                        {
                            var answer = MessageBox.Show(
                                splash,
                                $"Dostępna jest nowa wersja aplikacji (v{remoteVersion}).\nCzy chcesz pobrać i zainstalować aktualizację teraz?",
                                "Aktualizacja Apka-Instruktor",
                                MessageBoxButtons.YesNo,
                                MessageBoxIcon.Information);
                            if (answer == DialogResult.Yes)
                            {
                                updating = true;
                                await DownloadAndApplyUpdateAsync(splash, downloadUrl, remoteVersion);
                                return;
                            }
                        }
                    }
                }
            }
            catch
            {
                // Offline or timeout — proceed straight to app launch
            }
            if (!splash.IsDisposed) splash.Close();
        };

        Application.Run(splash);
        return updating;
    }

    private static async Task CheckForUpdatesAsync(Form form, bool manual = false)
    {
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(5) };
            client.DefaultRequestHeaders.UserAgent.ParseAdd("Apka-Instruktor-Updater/1.0");
            string json = await client.GetStringAsync(GithubLatestReleaseUrl);
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            if (!root.TryGetProperty("tag_name", out var tagEl))
            {
                if (manual && !form.IsDisposed && form.IsHandleCreated)
                    form.BeginInvoke(new Action(() => MessageBox.Show(form, $"Masz najnowszą wersję aplikacji (v{CurrentVersion}).", "Aktualizacje", MessageBoxButtons.OK, MessageBoxIcon.Information)));
                return;
            }
            string tag = (tagEl.GetString() ?? "").TrimStart('v', 'V');
            if (!Version.TryParse(tag, out var remoteVersion) || remoteVersion <= CurrentVersion)
            {
                if (manual && !form.IsDisposed && form.IsHandleCreated)
                    form.BeginInvoke(new Action(() => MessageBox.Show(form, $"Masz najnowszą wersję aplikacji (v{CurrentVersion}).", "Aktualizacje", MessageBoxButtons.OK, MessageBoxIcon.Information)));
                return;
            }

            string? downloadUrl = null;
            if (root.TryGetProperty("assets", out var assetsEl) && assetsEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var asset in assetsEl.EnumerateArray())
                {
                    string name = asset.TryGetProperty("name", out var n) ? (n.GetString() ?? "") : "";
                    if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) &&
                        asset.TryGetProperty("browser_download_url", out var u))
                    {
                        downloadUrl = u.GetString();
                        break;
                    }
                }
            }
            if (string.IsNullOrWhiteSpace(downloadUrl))
            {
                if (manual && !form.IsDisposed && form.IsHandleCreated)
                    form.BeginInvoke(new Action(() => MessageBox.Show(form, $"Masz najnowszą wersję aplikacji (v{CurrentVersion}).", "Aktualizacje", MessageBoxButtons.OK, MessageBoxIcon.Information)));
                return;
            }

            if (form.IsDisposed || !form.IsHandleCreated) return;
            form.BeginInvoke(new Action(async () =>
            {
                var answer = MessageBox.Show(
                    form,
                    $"Dostępna jest nowa wersja aplikacji (v{remoteVersion}).\nCzy chcesz pobrać i zainstalować aktualizację teraz?",
                    "Aktualizacja Apka-Instruktor",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Information);
                if (answer == DialogResult.Yes)
                {
                    await DownloadAndApplyUpdateAsync(form, downloadUrl, remoteVersion);
                }
            }));
        }
        catch
        {
            if (manual && !form.IsDisposed && form.IsHandleCreated)
                form.BeginInvoke(new Action(() => MessageBox.Show(form, "Nie udało się połączyć z serwerem aktualizacji.", "Aktualizacje", MessageBoxButtons.OK, MessageBoxIcon.Warning)));
        }
    }

    private static async Task DownloadAndApplyUpdateAsync(Form form, string downloadUrl, Version remoteVersion)
    {
        string origTitle = form.Text;
        using var progressForm = new Form
        {
            Text = $"Aktualizacja v{remoteVersion}",
            Width = 420,
            Height = 140,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
            ControlBox = false,
            StartPosition = FormStartPosition.CenterParent,
            BackColor = Color.FromArgb(19, 29, 49),
            ForeColor = Color.FromArgb(248, 250, 252)
        };
        var statusLabel = new Label
        {
            Text = "Łączenie z serwerem...",
            Left = 20,
            Top = 20,
            Width = 365,
            Height = 24
        };
        var progressBar = new ProgressBar
        {
            Left = 20,
            Top = 54,
            Width = 365,
            Height = 24,
            Minimum = 0,
            Maximum = 100,
            Style = ProgressBarStyle.Marquee
        };
        progressForm.Controls.Add(statusLabel);
        progressForm.Controls.Add(progressBar);
        progressForm.Show(form);

        try
        {
            form.Text = $"Pobieranie aktualizacji v{remoteVersion}...";
            string tempExe = Path.Combine(Path.GetTempPath(), "Apka-Instruktor-update.exe");
            using (var client = new HttpClient { Timeout = TimeSpan.FromMinutes(3) })
            {
                client.DefaultRequestHeaders.UserAgent.ParseAdd("Apka-Instruktor-Updater/1.0");
                using var resp = await client.GetAsync(downloadUrl, HttpCompletionOption.ResponseHeadersRead);
                resp.EnsureSuccessStatusCode();
                long? totalBytes = resp.Content.Headers.ContentLength;
                await using var inStream = await resp.Content.ReadAsStreamAsync();
                await using var outStream = new FileStream(tempExe, FileMode.Create, FileAccess.Write, FileShare.None, 16384, true);

                byte[] buffer = new byte[16384];
                long downloaded = 0;
                int read;
                while ((read = await inStream.ReadAsync(buffer)) > 0)
                {
                    await outStream.WriteAsync(buffer.AsMemory(0, read));
                    downloaded += read;
                    if (totalBytes.HasValue && totalBytes.Value > 0)
                    {
                        int pct = (int)Math.Min(100, (downloaded * 100L) / totalBytes.Value);
                        progressBar.Style = ProgressBarStyle.Continuous;
                        progressBar.Value = pct;
                        statusLabel.Text = $"Pobieranie aktualizacji v{remoteVersion}... {pct}% ({downloaded / 1048576.0:F1} / {totalBytes.Value / 1048576.0:F1} MB)";
                    }
                    else
                    {
                        statusLabel.Text = $"Pobieranie aktualizacji v{remoteVersion}... {downloaded / 1048576.0:F1} MB";
                    }
                }
            }

            statusLabel.Text = "Instalowanie aktualizacji i restartowanie aplikacji...";
            progressBar.Style = ProgressBarStyle.Continuous;
            progressBar.Value = 100;

            string? currentExe = Environment.ProcessPath;
            if (string.IsNullOrWhiteSpace(currentExe)) return;

            string cmdPath = Path.Combine(Path.GetTempPath(), "apka_update.cmd");
            int pid = Environment.ProcessId;
            string script = $@"@echo off
chcp 65001 >NUL
:waitloop
tasklist /FI ""PID eq {pid}"" 2>NUL | find ""{pid}"" >NUL
if not errorlevel 1 (
  timeout /t 1 /nobreak >NUL
  goto waitloop
)
set tries=0
:copyloop
copy /y ""{tempExe}"" ""{currentExe}"" >NUL 2>&1
if not errorlevel 1 goto launch
set /a tries+=1
if %tries% GEQ 10 goto launch
timeout /t 1 /nobreak >NUL
goto copyloop
:launch
start """" ""{currentExe}""
del /q ""{tempExe}"" >NUL 2>&1
del /q ""%~f0"" >NUL 2>&1
";
            await File.WriteAllTextAsync(cmdPath, script, new UTF8Encoding(false));

            Process.Start(new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = $"/c \"{cmdPath}\"",
                CreateNoWindow = true,
                UseShellExecute = false
            });
            progressForm.Close();
            Application.Exit();
        }
        catch (Exception ex)
        {
            progressForm.Close();
            form.Text = origTitle;
            MessageBox.Show(form, $"Nie udało się zaktualizować aplikacji: {ex.Message}", "Błąd aktualizacji", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private sealed class MainForm : Form
    {
        private readonly WebView2 _webView;
        private readonly WebView2? _mobileWebView;
        private readonly string _url;
        private readonly bool _isDev = Environment.GetEnvironmentVariable("APKA_DEV") == "1";

        public MainForm(string url)
        {
            _url = url;
            Text = _isDev
                ? "Apka-Instruktor — Kopia lokalna (PC + Podgląd Android)"
                : "Apka-Instruktor — Baza Pytań PoRD (PC)";
            Width = _isDev ? 1560 : 1280;
            Height = _isDev ? 900 : 860;
            MinimumSize = new Size(920, 640);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(15, 23, 42);
            Icon = LoadAppIcon();

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(15, 23, 42)
            };
            Controls.Add(_webView);

            if (_isDev)
            {
                var mobileHost = new Panel
                {
                    Dock = DockStyle.Right,
                    Width = 428,
                    Padding = new Padding(8, 0, 8, 8),
                    BackColor = Color.FromArgb(9, 14, 26)
                };
                var mobileHeader = new Panel
                {
                    Dock = DockStyle.Top,
                    Height = 36,
                    BackColor = Color.FromArgb(9, 14, 26)
                };
                var mobileLabel = new Label
                {
                    Text = "📱 Podgląd Android (412 px)",
                    ForeColor = Color.FromArgb(203, 213, 225),
                    Dock = DockStyle.Left,
                    Width = 240,
                    TextAlign = ContentAlignment.MiddleLeft,
                    Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
                };
                var reloadBtn = new Button
                {
                    Text = "🔄 Odśwież",
                    Dock = DockStyle.Right,
                    Width = 96,
                    FlatStyle = FlatStyle.Flat,
                    ForeColor = Color.FromArgb(248, 250, 252),
                    BackColor = Color.FromArgb(30, 41, 59),
                    Cursor = Cursors.Hand
                };
                reloadBtn.FlatAppearance.BorderColor = Color.FromArgb(51, 65, 85);
                mobileHeader.Controls.Add(mobileLabel);
                mobileHeader.Controls.Add(reloadBtn);

                _mobileWebView = new WebView2
                {
                    Dock = DockStyle.Fill,
                    DefaultBackgroundColor = Color.FromArgb(15, 23, 42)
                };
                reloadBtn.Click += (_, _) => { try { _mobileWebView.Reload(); } catch { } };

                mobileHost.Controls.Add(_mobileWebView);
                mobileHost.Controls.Add(mobileHeader);
                Controls.Add(mobileHost);
            }

            Load += async (_, _) => await InitWebViewAsync();
        }

        private async Task ConfigureWebViewAsync(WebView2 wv, CoreWebView2Environment env, string desktopJson)
        {
            await wv.EnsureCoreWebView2Async(env);
            wv.CoreWebView2.Settings.AreDefaultContextMenusEnabled = _isDev;
            wv.CoreWebView2.Settings.IsStatusBarEnabled = false;
            wv.CoreWebView2.Settings.IsBuiltInErrorPageEnabled = true;
            wv.CoreWebView2.NewWindowRequested += (_, args) =>
            {
                if (Uri.TryCreate(args.Uri, UriKind.Absolute, out var uri) &&
                    (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) &&
                    !uri.IsLoopback)
                {
                    args.Handled = true;
                    try
                    {
                        Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
                    }
                    catch { }
                }
            };
            wv.CoreWebView2.WebMessageReceived += (_, args) =>
            {
                if (args.TryGetWebMessageAsString() == "check-update")
                {
                    _ = Task.Run(() => CheckForUpdatesAsync(this, manual: true));
                }
            };
            await wv.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync($"window.ApkaDesktop = {desktopJson};");
            wv.Source = new Uri(_url);
        }

        private async Task InitWebViewAsync()
        {
            string userDataFolder = Path.Combine(AppDataDir, "webview2_data");
            Directory.CreateDirectory(userDataFolder);
            var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
            string desktopJson = JsonSerializer.Serialize(new
            {
                platform = "windows",
                deviceId = GetMachineGuid(),
                deviceLabel = Environment.MachineName
            });
            await ConfigureWebViewAsync(_webView, env, desktopJson);
            if (_mobileWebView != null)
            {
                await ConfigureWebViewAsync(_mobileWebView, env, desktopJson);
            }
        }

        private static string GetMachineGuid()
        {
            try
            {
                object? val = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Cryptography", "MachineGuid", "");
                return val?.ToString()?.Trim() ?? "";
            }
            catch
            {
                return "";
            }
        }
    }

    private static Icon LoadAppIcon()
    {
        try
        {
            using Stream? s = Asm.GetManifestResourceStream("ApkaInstruktor.app.ico");
            if (s != null) return new Icon(s);
        }
        catch { }
        return SystemIcons.Application;
    }

    private static Dictionary<string, string> BuildResourceMap()
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        const string prefix = "ApkaInstruktor.";
        foreach (string resName in Asm.GetManifestResourceNames())
        {
            if (resName.StartsWith(prefix, StringComparison.Ordinal))
            {
                string key = resName.Substring(prefix.Length);
                map[key] = resName;
            }
        }
        return map;
    }

    private static int FindAvailablePort(int preferred)
    {
        try
        {
            var l = new TcpListener(IPAddress.Loopback, preferred);
            l.Start();
            l.Stop();
            return preferred;
        }
        catch
        {
            var l = new TcpListener(IPAddress.Loopback, 0);
            l.Start();
            int port = ((IPEndPoint)l.LocalEndpoint).Port;
            l.Stop();
            return port;
        }
    }

    private static async Task ServeLoop(HttpListener listener, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            HttpListenerContext ctx;
            try
            {
                ctx = await listener.GetContextAsync();
            }
            catch
            {
                break;
            }
            _ = Task.Run(() => HandleRequest(ctx), ct);
        }
    }

    private static void HandleRequest(HttpListenerContext ctx)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        try
        {
            string path = Uri.UnescapeDataString(req.Url?.AbsolutePath ?? "/");

            string? resKey = null;
            string mime = "application/octet-stream";

            if (path.StartsWith("/images/", StringComparison.OrdinalIgnoreCase))
            {
                string file = path.Substring("/images/".Length).Replace('/', '.').Replace('\\', '.');
                resKey = $"data.images.{file}";
                mime = "image/jpeg";
            }
            else
            {
                string rel = path == "/" ? "index.html" : path.TrimStart('/');
                resKey = $"public.{rel.Replace('/', '.').Replace('\\', '.')}";
                mime = GetMimeType(rel);
            }

            if (resKey != null && ResourceMap.TryGetValue(resKey, out string? fullResName))
            {
                using Stream? s = Asm.GetManifestResourceStream(fullResName);
                if (s != null)
                {
                    using var ms = new MemoryStream();
                    s.CopyTo(ms);
                    WriteBytes(res, 200, mime, ms.ToArray());
                    return;
                }
            }

            WriteBytes(res, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not found"));
        }
        catch (Exception ex)
        {
            WriteBytes(res, 500, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(ex.Message));
        }
    }

    private static void WriteBytes(HttpListenerResponse res, int status, string contentType, byte[] data)
    {
        res.StatusCode = status;
        res.ContentType = contentType;
        res.ContentLength64 = data.Length;
        res.Headers["Cache-Control"] = "no-store";
        res.OutputStream.Write(data, 0, data.Length);
        res.OutputStream.Close();
    }

    private static string GetMimeType(string file)
    {
        return Path.GetExtension(file).ToLowerInvariant() switch
        {
            ".html" => "text/html; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".js" => "application/javascript; charset=utf-8",
            ".json" => "application/json; charset=utf-8",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".svg" => "image/svg+xml",
            _ => "application/octet-stream"
        };
    }
}
