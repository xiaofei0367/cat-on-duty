using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Interop;
using System.Windows.Media.Imaging;
using Microsoft.Web.WebView2.Core;
using DrawingColor = System.Drawing.Color;
using WinForms = System.Windows.Forms;

namespace CatOnDuty.Win;

public partial class MainWindow : Window
{
    private const double SnapThresholdDip = 20.0;
    private const string VirtualHostName = "catonduty.local";

    private readonly AppConfig _config;
    private readonly SignalMonitor _signalMonitor;
    private readonly PetProfileStore _petStore;
    private readonly string _distPath;

    private CancellationTokenSource? _probeCts;
    private TrayIconManager? _trayIcon;
    private ContextMenu? _contextMenu;
    private HwndSource? _hwndSource;

    private bool _frontendReady;
    private bool _initialSignalPushed;
    private bool _isExiting;
    private bool _isCheckingUpdates;
    private int _webViewFailureCount;   // WebView2 渲染/浏览器进程连续崩溃次数
    private int _dwmLossCount;          // 桌面合成失效次数（仅用于日志限流）
    private volatile ProbeResult? _latestProbe;

    // Context menu checkable items
    private MenuItem? _petStatusItem;
    private MenuItem? _petTokenItem;
    private MenuItem? _renamePetItem;
    private MenuItem? _stageAutoItem;
    private MenuItem? _stage1Item;
    private MenuItem? _stage2Item;
    private MenuItem? _stage3Item;
    private MenuItem? _breedClassicItem;
    private MenuItem? _breedTuxedoItem;
    private MenuItem? _breedCalicoItem;
    private readonly Dictionary<string, MenuItem> _toyMenuItems = new();
    private MenuItem? _scale1Item;
    private MenuItem? _scale15Item;
    private MenuItem? _scale2Item;
    private MenuItem? _glassToggleItem;
    private MenuItem? _themeDarkItem;
    private MenuItem? _themeLightItem;
    private MenuItem? _sleep15Item;
    private MenuItem? _sleep60Item;
    private MenuItem? _sleep180Item;
    private MenuItem? _sleep300Item;
    private MenuItem? _autoStartItem;

    public MainWindow()
    {
        InitializeComponent();

        _config = AppConfig.Load();
        _signalMonitor = new SignalMonitor();
        _petStore = new PetProfileStore();
        _distPath = ResolveDistPath();

        WebView.DefaultBackgroundColor = DrawingColor.Transparent;

        ApplyWindowIcon();
        BuildContextMenu();
        SourceInitialized += MainWindow_SourceInitialized;
    }

    /// <summary>
    /// 运行中窗口的图标（任务栏按钮 / Alt+Tab 缩略图）。
    /// 必须挑最大的那一帧，BitmapFrame.Create 默认取 16x16，放大后会糊。
    /// </summary>
    private void ApplyWindowIcon()
    {
        try
        {
            var res = Application.GetResourceStream(new Uri("Assets/cat-on-duty.ico", UriKind.Relative));
            if (res?.Stream is null)
            {
                CrashLogger.LogRuntime("Window icon skipped: Assets/cat-on-duty.ico not found in resources.");
                return;
            }

            using var stream = res.Stream;
            var decoder = BitmapDecoder.Create(
                stream,
                BitmapCreateOptions.PreservePixelFormat,
                BitmapCacheOption.OnLoad);

            var best = decoder.Frames
                .OrderByDescending(f => (long)f.PixelWidth * f.PixelHeight)
                .FirstOrDefault();

            if (best is null)
            {
                CrashLogger.LogRuntime("Window icon skipped: ico has no decodable frame.");
                return;
            }

            Icon = best;
            CrashLogger.LogRuntime($"Window icon applied: {best.PixelWidth}x{best.PixelHeight} ({decoder.Frames.Count} frames).");
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("ApplyWindowIcon", ex);
        }
    }

    private void MainWindow_SourceInitialized(object? sender, EventArgs e)
    {
        var handle = new WindowInteropHelper(this).Handle;
        _hwndSource = HwndSource.FromHwnd(handle);
        if (_hwndSource?.CompositionTarget != null)
        {
            _hwndSource.CompositionTarget.BackgroundColor = System.Windows.Media.Colors.Transparent;
        }
        _hwndSource?.AddHook(WndProc);

        try
        {
            var margins = new NativeMethods.MARGINS { Left = -1, Right = -1, Top = -1, Bottom = -1 };
            NativeMethods.DwmExtendFrameIntoClientArea(handle, ref margins);

            uint borderNone = NativeMethods.DWMWA_COLOR_NONE;
            NativeMethods.DwmSetWindowAttribute(handle, NativeMethods.DWMWA_BORDER_COLOR, ref borderNone, sizeof(uint));
        }
        catch (Exception ex)
        {
            CrashLogger.LogRuntime($"DWM transparency setup warning: {ex.Message}");
        }

        RestoreOrPlaceDefaultPosition();
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        CrashLogger.LogRuntime($"MainWindow_Loaded. DistPath={_distPath} Pos=({Left},{Top}) Size=({Width}x{Height})");
        InitializeTrayIcon();
        await InitializeWebViewAsync();
    }

    private async Task InitializeWebViewAsync()
    {
        string stage = "CheckDistPath";
        try
        {
            if (!Directory.Exists(_distPath) || !File.Exists(Path.Combine(_distPath, "index.html")))
            {
                var msg = $"WebView2 stage [{stage}] failed: dist/index.html not found at {_distPath}";
                CrashLogger.LogMessage("WebView2.InitFailed", msg);
                ShowFallbackUi("Cat on Duty (missing dist)");
                return;
            }

            stage = "PrepareUserDataFolder";
            var userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "CatOnDuty",
                "WebView2");
            Directory.CreateDirectory(userDataFolder);

            WebView.DefaultBackgroundColor = DrawingColor.Transparent;
            WebView.CoreWebView2InitializationCompleted += WebView_CoreWebView2InitializationCompleted;

            stage = "CoreWebView2Environment.CreateAsync";
            var env = await CoreWebView2Environment.CreateAsync(
                browserExecutableFolder: null,
                userDataFolder: userDataFolder);

            stage = "EnsureCoreWebView2Async";
            await WebView.EnsureCoreWebView2Async(env);
            WebView.DefaultBackgroundColor = DrawingColor.Transparent;

            stage = "ConfigureCoreWebView2Settings";
            var core = WebView.CoreWebView2;
            if (core == null)
            {
                throw new InvalidOperationException("WebView.CoreWebView2 is null after EnsureCoreWebView2Async.");
            }

            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPinchZoomEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
#if DEBUG
            core.Settings.AreDevToolsEnabled = true;
#else
            core.Settings.AreDevToolsEnabled = false;
#endif

            stage = "SetVirtualHostNameToFolderMapping";
            core.SetVirtualHostNameToFolderMapping(
                VirtualHostName,
                _distPath,
                CoreWebView2HostResourceAccessKind.Allow);

            core.WebMessageReceived += CoreWebView2_WebMessageReceived;
            core.NavigationCompleted += CoreWebView2_NavigationCompleted;
            core.ProcessFailed += CoreWebView2_ProcessFailed;

            stage = "Navigate";
            var url = _config.BuildWidgetUrl();
            CrashLogger.LogRuntime($"WebView2 initialized cleanly. Navigating to: {url}");
            core.Navigate(url);

            StartSignalPollingLoop();
        }
        catch (Exception ex)
        {
            // Degrade gracefully: keep window visible & alive, never terminate the process on WebView2 failure.
            CrashLogger.LogException($"WebView2.{stage}", ex, $"Stage={stage} HResult=0x{ex.HResult:X8}");
            ShowFallbackUi($"Cat on Duty (0x{ex.HResult:X8})");
        }
    }

    private void WebView_CoreWebView2InitializationCompleted(object? sender, CoreWebView2InitializationCompletedEventArgs e)
    {
        if (!e.IsSuccess)
        {
            CrashLogger.LogException(
                "WebView2.CoreWebView2InitializationCompleted",
                e.InitializationException,
                $"IsSuccess=false HResult=0x{(e.InitializationException?.HResult ?? 0):X8}");
            ShowFallbackUi("Cat on Duty (WV2 init err)");
        }
        else
        {
            CrashLogger.LogRuntime("CoreWebView2InitializationCompleted: IsSuccess=True");
        }
    }

    private void CoreWebView2_NavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (!e.IsSuccess)
        {
            CrashLogger.LogMessage(
                "WebView2.NavigationFailed",
                $"Stage=NavigationCompleted IsSuccess=False WebErrorStatus={e.WebErrorStatus} HttpStatusCode={e.HttpStatusCode}");
            ShowFallbackUi($"Cat on Duty ({e.WebErrorStatus})");
        }
        else
        {
            CrashLogger.LogRuntime($"NavigationCompleted: IsSuccess=True HttpStatusCode={e.HttpStatusCode}");
        }
    }

    private void CoreWebView2_ProcessFailed(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        CrashLogger.LogMessage(
            "WebView2.ProcessFailed",
            $"Stage=ProcessFailed Kind={e.ProcessFailedKind} Reason={e.Reason} ExitCode={e.ExitCode}");

        Dispatcher.InvokeAsync(() =>
        {
            if (_isExiting)
            {
                return;
            }

            // 显卡进程崩了：WebView2 会自己重建 GPU 进程，画面不必藏。
            // 2026-11-30 实测：GpuProcessExited(ExitCode=34) 之后 2.4 秒 DWM 合成失效，
            // 原来在这里直接把 WebView 藏起来，等于猫再也不回来。
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.GpuProcessExited)
            {
                CrashLogger.LogRuntime("WebView2 GPU 进程退出，等待自动重建，界面保持不变");
                return;
            }

            // 渲染进程 / 浏览器进程崩了：先自己重载，连续失败两次才降级成文字提示。
            _webViewFailureCount++;
            if (_webViewFailureCount <= 2)
            {
                try
                {
                    FallbackBorder.Visibility = Visibility.Collapsed;
                    WebView.Visibility = Visibility.Visible;
                    WebView.Reload();
                    CrashLogger.LogRuntime($"WebView2 重载（第 {_webViewFailureCount} 次）");
                    return;
                }
                catch (Exception ex)
                {
                    CrashLogger.LogException("WebView2.Reload", ex);
                }
            }

            ShowFallbackUi("Cat on Duty (WV2 crashed)");
        });
    }

    /// <summary>
    /// 桌面合成被禁用（显卡崩溃 / 驱动重置 / 远程桌面接管）。
    /// 由 App 层吞掉 WM_DWMCOMPOSITIONCHANGED 引发的 COMException 后回调这里，只做限流记录，
    /// 避免每次合成变化都刷一行日志。
    /// </summary>
    public void NotifyDwmCompositionLost()
    {
        _dwmLossCount++;
        if (_dwmLossCount <= 3 || _dwmLossCount % 50 == 0)
        {
            CrashLogger.LogRuntime(
                $"桌面合成被禁用（第 {_dwmLossCount} 次）：已忽略 WM_DWMCOMPOSITIONCHANGED 异常，程序继续运行");
        }
    }

    private void ShowFallbackUi(string text)
    {
        Dispatcher.InvokeAsync(() =>
        {
            if (_isExiting)
            {
                return;
            }

            FallbackText.Text = text;
            FallbackBorder.Visibility = Visibility.Visible;
            WebView.Visibility = Visibility.Collapsed;
            if (!IsVisible)
            {
                Show();
            }
        });
    }

    private void FallbackBorder_MouseLeftButtonDown(object sender, System.Windows.Input.MouseButtonEventArgs e)
    {
        HandleDragStartMessage();
    }

    private void InitializeTrayIcon()
    {
        try
        {
            bool autoStart = AutoStartManager.IsEnabled();
            _trayIcon = new TrayIconManager(_distPath, autoStart);
            _trayIcon.ToggleVisibilityRequested += () => Dispatcher.Invoke(ToggleWindowVisibility);
            _trayIcon.ResetPositionRequested += () => Dispatcher.Invoke(ResetPositionToBottomRight);
            _trayIcon.AutoStartToggled += enabled => Dispatcher.Invoke(() => ApplyAutoStart(enabled));
            _trayIcon.CheckUpdatesRequested += () => Dispatcher.Invoke(() => _ = CheckForUpdatesAsync());
            _trayIcon.ExitRequested += () => Dispatcher.Invoke(ExitApplication);
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("InitializeTrayIcon", ex);
        }
    }

    private void StartSignalPollingLoop()
    {
        _probeCts?.Cancel();
        _probeCts = new CancellationTokenSource();
        var ct = _probeCts.Token;

        _ = Task.Run(async () =>
        {
            using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(400));
            try
            {
                while (await timer.WaitForNextTickAsync(ct))
                {
                    if (!_frontendReady)
                    {
                        continue;
                    }

                    try
                    {
                        var probe = _signalMonitor.ProbeOnce();
                        _latestProbe = probe;
                        var json = SignalMonitor.ToSignalMessageJson(probe);
                        PostJsonToFrontend(json);
                        Dispatcher.InvokeAsync(UpdateTrayTooltip);
                    }
                    catch (Exception ex)
                    {
                        CrashLogger.LogException("SignalPollingLoop.Tick", ex);
                    }
                }
            }
            catch (OperationCanceledException)
            {
                // Expected on shutdown.
            }
            catch (Exception ex)
            {
                CrashLogger.LogException("SignalPollingLoop.Fatal", ex);
            }
        }, ct);
    }

    private void PushSignalImmediately()
    {
        _ = Task.Run(() =>
        {
            try
            {
                var probe = _signalMonitor.ProbeOnce();
                _latestProbe = probe;
                var json = SignalMonitor.ToSignalMessageJson(probe);
                PostJsonToFrontend(json);
                Dispatcher.InvokeAsync(UpdateTrayTooltip);
            }
            catch (Exception ex)
            {
                CrashLogger.LogException("PushSignalImmediately", ex);
            }
        });
    }

    private void PostJsonToFrontend(string json)
    {
        if (_isExiting)
        {
            return;
        }

        _ = Dispatcher.InvokeAsync(() =>
        {
            try
            {
                if (!_isExiting && WebView.CoreWebView2 != null)
                {
                    WebView.CoreWebView2.PostWebMessageAsJson(json);
                }
            }
            catch
            {
                // Ignore if WebView2 is closing.
            }
        });
    }

    private void CoreWebView2_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            var rawJson = e.WebMessageAsJson;
            if (string.IsNullOrWhiteSpace(rawJson))
            {
                return;
            }

            using var doc = JsonDocument.Parse(rawJson);
            var root = doc.RootElement;
            if (root.ValueKind == JsonValueKind.String)
            {
                var inner = root.GetString();
                if (string.IsNullOrWhiteSpace(inner))
                {
                    return;
                }
                using var innerDoc = JsonDocument.Parse(inner);
                HandleFrontendMessage(innerDoc.RootElement);
                return;
            }

            if (root.ValueKind == JsonValueKind.Object)
            {
                HandleFrontendMessage(root);
            }
        }
        catch (Exception ex)
        {
            Trace.WriteLine($"[CatOnDuty] WebMessage parse error: {ex.Message}");
        }
    }

    private void HandleFrontendMessage(JsonElement root)
    {
        if (!root.TryGetProperty("type", out var typeProp) || typeProp.ValueKind != JsonValueKind.String)
        {
            return;
        }

        var msgType = typeProp.GetString();
        switch (msgType)
        {
            case "ready":
                HandleReadyMessage(root);
                break;

            case "state":
                HandleStateMessage(root);
                break;

            case "dragStart":
                HandleDragStartMessage();
                break;

            case "contextMenu":
                HandleContextMenuMessage(root);
                break;

            case "petProfileSync":
                if (root.TryGetProperty("payload", out var petPayload))
                {
                    _petStore.SaveFromPayloadElement(petPayload);
                    Dispatcher.InvokeAsync(SyncMenuChecks);
                }
                break;
        }
    }

    private void HandleReadyMessage(JsonElement root)
    {
        var version = root.TryGetProperty("version", out var vProp) && vProp.ValueKind == JsonValueKind.String
            ? vProp.GetString()
            : "unknown";
        Trace.WriteLine($"[CatOnDuty] Frontend ready (version={version})");
        CrashLogger.LogRuntime($"Frontend ready received (version={version})");

        // Must be strictly idempotent and NEVER push "config" back on "ready" (avoids config-ready loop).
        _frontendReady = true;
        _webViewFailureCount = 0;   // 页面真的跑起来了，崩溃计数清零
        if (!_initialSignalPushed)
        {
            _initialSignalPushed = true;
            var savedProfileMsg = _petStore.BuildHostPetProfileMessageJson();
            if (!string.IsNullOrEmpty(savedProfileMsg))
            {
                PostJsonToFrontend(savedProfileMsg);
            }
            PushSignalImmediately();
        }
    }

    private void HandleStateMessage(JsonElement root)
    {
        if (!root.TryGetProperty("width", out var wProp) || !root.TryGetProperty("height", out var hProp))
        {
            return;
        }

        if (wProp.ValueKind != JsonValueKind.Number || hProp.ValueKind != JsonValueKind.Number)
        {
            return;
        }

        double targetW = Math.Max(64.0, wProp.GetDouble() + 8.0);
        double targetH = Math.Max(56.0, hProp.GetDouble() + 8.0);

        Dispatcher.InvokeAsync(() =>
        {
            if (_isExiting)
            {
                return;
            }

            var workArea = GetCurrentScreenWorkAreaDip();
            bool anchoredRight = Math.Abs((Left + Width) - workArea.Right) <= 2.5;
            bool anchoredBottom = Math.Abs((Top + Height) - workArea.Bottom) <= 2.5;

            if (Math.Abs(Width - targetW) > 0.5)
            {
                Width = targetW;
            }

            if (Math.Abs(Height - targetH) > 0.5)
            {
                Height = targetH;
            }

            if (anchoredRight)
            {
                Left = workArea.Right - Width;
            }
            if (anchoredBottom)
            {
                Top = workArea.Bottom - Height;
            }

            ClampInsideWorkArea(workArea);
        });
    }

    private void HandleDragStartMessage()
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd == IntPtr.Zero)
        {
            return;
        }

        NativeMethods.ReleaseCapture();
        NativeMethods.SendMessage(hwnd, NativeMethods.WM_NCLBUTTONDOWN, (IntPtr)NativeMethods.HTCAPTION, IntPtr.Zero);
    }

    private void HandleContextMenuMessage(JsonElement root)
    {
        double clientX = 0;
        double clientY = 0;

        if (root.TryGetProperty("clientX", out var xProp) && xProp.ValueKind == JsonValueKind.Number)
        {
            clientX = xProp.GetDouble();
        }

        if (root.TryGetProperty("clientY", out var yProp) && yProp.ValueKind == JsonValueKind.Number)
        {
            clientY = yProp.GetDouble();
        }

        if (_contextMenu == null)
        {
            return;
        }

        SyncMenuChecks();
        Activate();

        _contextMenu.PlacementTarget = this;
        _contextMenu.Placement = PlacementMode.Relative;
        _contextMenu.HorizontalOffset = clientX;
        _contextMenu.VerticalOffset = clientY;
        _contextMenu.IsOpen = true;
    }

    private void BuildContextMenu()
    {
        var menu = new ContextMenu();

        // 状态抬头（只读）
        _petStatusItem = new MenuItem { Header = $"Cat on Duty v{UpdateChecker.CurrentVersion} · 加载中…", IsEnabled = false };
        menu.Items.Add(_petStatusItem);

        _petTokenItem = new MenuItem { Header = _petStore.Summary.FormatTokenLine(), IsEnabled = false };
        menu.Items.Add(_petTokenItem);

        menu.Items.Add(new Separator());

        // 品种花色（v5.3.0 3 款正式品种）
        var breedMenu = new MenuItem { Header = "品种花色" };
        _breedClassicItem = new MenuItem { Header = "经典剪影", IsCheckable = true };
        _breedClassicItem.Click += (_, _) => SendPetAction("setBreed", "classic");
        _breedTuxedoItem = new MenuItem { Header = "奶牛猫", IsCheckable = true };
        _breedTuxedoItem.Click += (_, _) => SendPetAction("setBreed", "tuxedo");
        _breedCalicoItem = new MenuItem { Header = "三花", IsCheckable = true };
        _breedCalicoItem.Click += (_, _) => SendPetAction("setBreed", "calico");
        breedMenu.Items.Add(_breedClassicItem);
        breedMenu.Items.Add(_breedTuxedoItem);
        breedMenu.Items.Add(_breedCalicoItem);
        menu.Items.Add(breedMenu);

        // 给小猫取名
        _renamePetItem = new MenuItem { Header = "给小猫取名…" };
        _renamePetItem.Click += (_, _) => ShowRenamePetDialog();
        menu.Items.Add(_renamePetItem);

        // 体型形态（自动养成 + 手动切形态）
        var stageMenu = new MenuItem { Header = "体型形态" };
        _stageAutoItem = new MenuItem { Header = "自动养成（按今日 Token 长胖）", IsCheckable = true };
        _stageAutoItem.Click += (_, _) => SendPetAction("setStageMode", "auto");
        _stage1Item = new MenuItem { Header = "手动：Lv.1 小奶猫", IsCheckable = true };
        _stage1Item.Click += (_, _) => SendPetAction("setStageMode", 1);
        _stage2Item = new MenuItem { Header = "手动：Lv.2 标准成年猫", IsCheckable = true };
        _stage2Item.Click += (_, _) => SendPetAction("setStageMode", 2);
        _stage3Item = new MenuItem { Header = "手动：Lv.3 糯米大猫球", IsCheckable = true };
        _stage3Item.Click += (_, _) => SendPetAction("setStageMode", 3);
        stageMenu.Items.Add(_stageAutoItem);
        stageMenu.Items.Add(_stage1Item);
        stageMenu.Items.Add(_stage2Item);
        stageMenu.Items.Add(_stage3Item);
        menu.Items.Add(stageMenu);

        menu.Items.Add(new Separator());

        // 追逐玩具（5 款可选）
        var toyMenu = new MenuItem { Header = "切换玩具" };
        _toyMenuItems.Clear();
        var toyEntries = new (string Id, string Label)[]
        {
            ("yarn", "毛线球"),
            ("fish", "小鱼干"),
            ("butterfly", "蝴蝶"),
            ("laser", "激光绿点"),
            ("paperplane", "纸飞机"),
        };
        foreach (var (toyId, toyLabel) in toyEntries)
        {
            var id = toyId;
            var item = new MenuItem { Header = toyLabel, IsCheckable = true };
            item.Click += (_, _) => UpdateConfig(c => c.Toy = id);
            _toyMenuItems[id] = item;
            toyMenu.Items.Add(item);
        }
        menu.Items.Add(toyMenu);

        // 倍率
        var scaleMenu = new MenuItem { Header = "缩放倍率" };
        _scale1Item = new MenuItem { Header = "1x", IsCheckable = true };
        _scale1Item.Click += (_, _) => UpdateConfig(c => c.Scale = 1.0);
        _scale15Item = new MenuItem { Header = "1.5x", IsCheckable = true };
        _scale15Item.Click += (_, _) => UpdateConfig(c => c.Scale = 1.5);
        _scale2Item = new MenuItem { Header = "2x", IsCheckable = true };
        _scale2Item.Click += (_, _) => UpdateConfig(c => c.Scale = 2.0);
        scaleMenu.Items.Add(_scale1Item);
        scaleMenu.Items.Add(_scale15Item);
        scaleMenu.Items.Add(_scale2Item);
        menu.Items.Add(scaleMenu);

        // 毛玻璃 / 纯透明
        _glassToggleItem = new MenuItem { Header = "毛玻璃卡片背景", IsCheckable = true };
        _glassToggleItem.Click += (_, _) => UpdateConfig(c => c.GlassBackdrop = !c.GlassBackdrop);
        menu.Items.Add(_glassToggleItem);

        // 深浅主题
        var themeMenu = new MenuItem { Header = "外观主题" };
        _themeDarkItem = new MenuItem { Header = "深色主题", IsCheckable = true };
        _themeDarkItem.Click += (_, _) => UpdateConfig(c => c.Theme = "dark");
        _themeLightItem = new MenuItem { Header = "浅色主题", IsCheckable = true };
        _themeLightItem.Click += (_, _) => UpdateConfig(c => c.Theme = "light");
        themeMenu.Items.Add(_themeDarkItem);
        themeMenu.Items.Add(_themeLightItem);
        menu.Items.Add(themeMenu);

        // 久闲入睡
        var sleepMenu = new MenuItem { Header = "久闲入睡" };
        _sleep15Item = new MenuItem { Header = "15 秒", IsCheckable = true };
        _sleep15Item.Click += (_, _) => UpdateConfig(c => c.SleepAfterSec = 15);
        _sleep60Item = new MenuItem { Header = "60 秒", IsCheckable = true };
        _sleep60Item.Click += (_, _) => UpdateConfig(c => c.SleepAfterSec = 60);
        _sleep180Item = new MenuItem { Header = "180 秒", IsCheckable = true };
        _sleep180Item.Click += (_, _) => UpdateConfig(c => c.SleepAfterSec = 180);
        _sleep300Item = new MenuItem { Header = "300 秒", IsCheckable = true };
        _sleep300Item.Click += (_, _) => UpdateConfig(c => c.SleepAfterSec = 300);
        sleepMenu.Items.Add(_sleep15Item);
        sleepMenu.Items.Add(_sleep60Item);
        sleepMenu.Items.Add(_sleep180Item);
        sleepMenu.Items.Add(_sleep300Item);
        menu.Items.Add(sleepMenu);

        menu.Items.Add(new Separator());

        // 开机自启
        _autoStartItem = new MenuItem { Header = "开机自启", IsCheckable = true };
        _autoStartItem.Click += (_, _) => ApplyAutoStart(!AutoStartManager.IsEnabled());
        menu.Items.Add(_autoStartItem);

        menu.Items.Add(new Separator());

        // 检查更新
        var checkUpdateItem = new MenuItem { Header = "检查更新…" };
        checkUpdateItem.Click += (_, _) => _ = CheckForUpdatesAsync();
        menu.Items.Add(checkUpdateItem);

        // 退出
        var exitItem = new MenuItem { Header = "退出" };
        exitItem.Click += (_, _) => ExitApplication();
        menu.Items.Add(exitItem);

        _contextMenu = menu;
        SyncMenuChecks();
    }

    private PetProfileSummary GetEffectivePetSummary()
    {
        var stored = _petStore.Summary;
        var probe = _latestProbe;
        var todayKey = SignalMonitor.FormatLocalDate(DateTime.Now);
        if (probe != null && string.Equals(probe.TodayDate, todayKey, StringComparison.Ordinal))
        {
            return stored.WithTodayTokens(probe.TodayTotalTokens, todayKey);
        }
        return stored;
    }

    private void UpdateTrayTooltip()
    {
        var pet = GetEffectivePetSummary();
        string modeTag = pet.GrowthEnabled ? "" : "·手动";
        _trayIcon?.UpdateTooltip(
            $"{pet.PetName} · Lv.{pet.Stage}{modeTag} {pet.StageTitle} · {PetProfileSummary.FormatTokens(pet.TodayTokens)}");
    }

    private void ShowRenamePetDialog()
    {
        try
        {
            var currentName = _petStore.Summary.PetName;
            var dialog = new Window
            {
                Title = "给小猫取名",
                Width = 340,
                SizeToContent = SizeToContent.Height,
                ResizeMode = ResizeMode.NoResize,
                WindowStyle = WindowStyle.ToolWindow,
                WindowStartupLocation = WindowStartupLocation.CenterScreen,
                Topmost = true,
                ShowInTaskbar = false
            };

            var root = new StackPanel { Margin = new Thickness(16) };
            root.Children.Add(new TextBlock
            {
                Text = "给你的桌面小猫取个专属昵称（最多 12 字，留空恢复「小煤球」）：",
                TextWrapping = TextWrapping.Wrap,
                Margin = new Thickness(0, 0, 0, 10)
            });

            var input = new TextBox
            {
                Text = currentName,
                MaxLength = 12,
                Padding = new Thickness(6, 4, 6, 4),
                Margin = new Thickness(0, 0, 0, 14)
            };
            root.Children.Add(input);

            var buttonRow = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Right
            };
            var cancelBtn = new Button
            {
                Content = "取消",
                Width = 72,
                Padding = new Thickness(8, 4, 8, 4),
                Margin = new Thickness(0, 0, 8, 0),
                IsCancel = true
            };
            var okBtn = new Button
            {
                Content = "保存",
                Width = 72,
                Padding = new Thickness(8, 4, 8, 4),
                IsDefault = true
            };
            okBtn.Click += (_, _) => dialog.DialogResult = true;

            buttonRow.Children.Add(cancelBtn);
            buttonRow.Children.Add(okBtn);
            root.Children.Add(buttonRow);

            dialog.Content = root;
            dialog.Loaded += (_, _) =>
            {
                input.Focus();
                input.SelectAll();
            };

            if (dialog.ShowDialog() == true)
            {
                var trimmed = (input.Text ?? string.Empty).Trim();
                var finalName = string.IsNullOrEmpty(trimmed)
                    ? "小煤球"
                    : (trimmed.Length > 12 ? trimmed[..12] : trimmed);
                SendPetAction("setName", finalName);
            }
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("ShowRenamePetDialog", ex);
        }
    }

    private void SyncMenuChecks()
    {
        var pet = GetEffectivePetSummary();
        if (_petStatusItem != null)
        {
            var probe = _latestProbe;
            var wbSuffix = probe == null
                ? ""
                : probe.IsActive
                    ? " · 干活中"
                    : probe.WorkBuddyRunning
                        ? " · WorkBuddy 在线"
                        : " · WorkBuddy 离线";
            _petStatusItem.Header = $"{pet.FormatMenuHeader()}{wbSuffix}";
        }

        if (_petTokenItem != null)
        {
            _petTokenItem.Header = pet.FormatTokenLine();
        }

        if (_stageAutoItem != null) _stageAutoItem.IsChecked = pet.GrowthEnabled;
        if (_stage1Item != null) _stage1Item.IsChecked = !pet.GrowthEnabled && pet.ManualStage == 1;
        if (_stage2Item != null) _stage2Item.IsChecked = !pet.GrowthEnabled && pet.ManualStage == 2;
        if (_stage3Item != null) _stage3Item.IsChecked = !pet.GrowthEnabled && pet.ManualStage == 3;

        if (_breedClassicItem != null) _breedClassicItem.IsChecked = pet.Breed == "classic";
        if (_breedTuxedoItem != null) _breedTuxedoItem.IsChecked = pet.Breed == "tuxedo";
        if (_breedCalicoItem != null) _breedCalicoItem.IsChecked = pet.Breed == "calico";

        foreach (var kv in _toyMenuItems)
        {
            kv.Value.IsChecked = _config.Toy == kv.Key;
        }

        if (_scale1Item != null) _scale1Item.IsChecked = Math.Abs(_config.Scale - 1.0) < 0.01;
        if (_scale15Item != null) _scale15Item.IsChecked = Math.Abs(_config.Scale - 1.5) < 0.01;
        if (_scale2Item != null) _scale2Item.IsChecked = Math.Abs(_config.Scale - 2.0) < 0.01;

        if (_glassToggleItem != null) _glassToggleItem.IsChecked = _config.GlassBackdrop;

        if (_themeDarkItem != null) _themeDarkItem.IsChecked = _config.Theme == "dark";
        if (_themeLightItem != null) _themeLightItem.IsChecked = _config.Theme == "light";

        if (_sleep15Item != null) _sleep15Item.IsChecked = _config.SleepAfterSec == 15;
        if (_sleep60Item != null) _sleep60Item.IsChecked = _config.SleepAfterSec == 60;
        if (_sleep180Item != null) _sleep180Item.IsChecked = _config.SleepAfterSec == 180;
        if (_sleep300Item != null) _sleep300Item.IsChecked = _config.SleepAfterSec == 300;

        bool autoStart = AutoStartManager.IsEnabled();
        if (_autoStartItem != null) _autoStartItem.IsChecked = autoStart;
        _trayIcon?.SyncAutoStartChecked(autoStart);
        UpdateTrayTooltip();
    }

    private void SendPetAction(string action, object? value = null)
    {
        var json = PetProfileStore.BuildPetActionMessageJson(action, value);
        PostJsonToFrontend(json);
    }

    private void UpdateConfig(Action<AppConfig> mutate)
    {
        mutate(_config);
        _config.Normalize();
        _config.Save();
        SyncMenuChecks();

        var configJson = _config.ToHostConfigMessageJson();
        PostJsonToFrontend(configJson);
    }

    private void ApplyAutoStart(bool enable)
    {
        AutoStartManager.SetEnabled(enable);
        SyncMenuChecks();
    }

    private async Task CheckForUpdatesAsync()
    {
        if (_isCheckingUpdates)
        {
            return;
        }

        _isCheckingUpdates = true;
        try
        {
            var result = await UpdateChecker.CheckAsync();
            if (_isExiting)
            {
                return;
            }

            if (result.Status == UpdateCheckStatus.UpToDate)
            {
                MessageBox.Show(
                    $"当前已是最新版本 v{result.CurrentVersion}，无需更新。",
                    "Cat on Duty · 检查更新",
                    MessageBoxButton.OK,
                    MessageBoxImage.Information);
            }
            else if (result.Status == UpdateCheckStatus.UpdateAvailable)
            {
                var choice = MessageBox.Show(
                    $"发现新版本 v{result.LatestVersion}（当前 v{result.CurrentVersion}）！\n\n点击「是」将复制升级口令到剪贴板（直接粘贴给 WorkBuddy 即可自动升级），并打开 GitHub 仓库查看。",
                    "Cat on Duty · 发现新版本",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Information);

                if (choice == MessageBoxResult.Yes)
                {
                    try
                    {
                        Clipboard.SetText(UpdateChecker.WorkBuddyUpdatePrompt);
                    }
                    catch
                    {
                        // Ignore clipboard lock errors
                    }

                    try
                    {
                        Process.Start(new ProcessStartInfo
                        {
                            FileName = result.ReleaseUrl,
                            UseShellExecute = true
                        });
                    }
                    catch (Exception ex)
                    {
                        CrashLogger.LogException("OpenUpdateUrl", ex);
                    }
                }
            }
            else
            {
                MessageBox.Show(
                    result.ErrorMessage ?? "暂时无法连接到 GitHub，请稍后再试。",
                    "Cat on Duty · 检查更新",
                    MessageBoxButton.OK,
                    MessageBoxImage.Warning);
            }
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("CheckForUpdatesAsync", ex);
        }
        finally
        {
            _isCheckingUpdates = false;
        }
    }

    private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == NativeMethods.WM_EXITSIZEMOVE)
        {
            SnapToScreenEdgesAndSave();
        }

        return IntPtr.Zero;
    }

    private void SnapToScreenEdgesAndSave()
    {
        var workArea = GetCurrentScreenWorkAreaDip();
        double w = ActualWidth > 0 ? ActualWidth : Width;
        double h = ActualHeight > 0 ? ActualHeight : Height;

        double left = Left;
        double top = Top;

        if (Math.Abs(left - workArea.Left) < SnapThresholdDip)
        {
            left = workArea.Left;
        }
        else if (Math.Abs((left + w) - workArea.Right) < SnapThresholdDip)
        {
            left = workArea.Right - w;
        }

        if (Math.Abs(top - workArea.Top) < SnapThresholdDip)
        {
            top = workArea.Top;
        }
        else if (Math.Abs((top + h) - workArea.Bottom) < SnapThresholdDip)
        {
            top = workArea.Bottom - h;
        }

        Left = Math.Clamp(left, workArea.Left, Math.Max(workArea.Left, workArea.Right - w));
        Top = Math.Clamp(top, workArea.Top, Math.Max(workArea.Top, workArea.Bottom - h));

        _config.WindowLeft = Math.Round(Left, 1);
        _config.WindowTop = Math.Round(Top, 1);
        _config.Save();
    }

    private void RestoreOrPlaceDefaultPosition()
    {
        if (_config.WindowLeft.HasValue && _config.WindowTop.HasValue
            && IsPositionOnAnyScreen(_config.WindowLeft.Value, _config.WindowTop.Value))
        {
            Left = _config.WindowLeft.Value;
            Top = _config.WindowTop.Value;
            ClampInsideWorkArea(GetCurrentScreenWorkAreaDip());
            return;
        }

        ResetPositionToBottomRight();
    }

    private void ResetPositionToBottomRight()
    {
        var workArea = SystemParameters.WorkArea;
        double w = ActualWidth > 0 ? ActualWidth : Width;
        double h = ActualHeight > 0 ? ActualHeight : Height;

        Left = Math.Max(workArea.Left, workArea.Right - w - 24);
        Top = Math.Max(workArea.Top, workArea.Bottom - h - 24);

        _config.WindowLeft = Math.Round(Left, 1);
        _config.WindowTop = Math.Round(Top, 1);
        _config.Save();
    }

    private Rect GetCurrentScreenWorkAreaDip()
    {
        try
        {
            var hwnd = new WindowInteropHelper(this).Handle;
            var screen = hwnd != IntPtr.Zero
                ? WinForms.Screen.FromHandle(hwnd)
                : WinForms.Screen.PrimaryScreen;

            if (screen != null)
            {
                var wa = screen.WorkingArea;
                var source = PresentationSource.FromVisual(this);
                if (source?.CompositionTarget != null)
                {
                    var m = source.CompositionTarget.TransformFromDevice;
                    var topLeft = m.Transform(new Point(wa.Left, wa.Top));
                    var bottomRight = m.Transform(new Point(wa.Right, wa.Bottom));
                    return new Rect(topLeft, bottomRight);
                }

                return new Rect(wa.Left, wa.Top, wa.Width, wa.Height);
            }
        }
        catch
        {
            // Fall back to primary WPF WorkArea.
        }

        return SystemParameters.WorkArea;
    }

    private void ClampInsideWorkArea(Rect workArea)
    {
        double w = ActualWidth > 0 ? ActualWidth : Width;
        double h = ActualHeight > 0 ? ActualHeight : Height;

        double clampedLeft = Math.Clamp(Left, workArea.Left, Math.Max(workArea.Left, workArea.Right - w));
        double clampedTop = Math.Clamp(Top, workArea.Top, Math.Max(workArea.Top, workArea.Bottom - h));

        if (Math.Abs(Left - clampedLeft) > 0.5)
        {
            Left = clampedLeft;
        }
        if (Math.Abs(Top - clampedTop) > 0.5)
        {
            Top = clampedTop;
        }
    }

    private bool IsPositionOnAnyScreen(double leftDip, double topDip)
    {
        try
        {
            var source = PresentationSource.FromVisual(this);
            var toDevice = source?.CompositionTarget?.TransformToDevice;
            var pt = toDevice.HasValue
                ? toDevice.Value.Transform(new Point(leftDip + 20, topDip + 20))
                : new Point(leftDip + 20, topDip + 20);

            var drawingPt = new System.Drawing.Point((int)Math.Round(pt.X), (int)Math.Round(pt.Y));
            foreach (var screen in WinForms.Screen.AllScreens)
            {
                if (screen.WorkingArea.Contains(drawingPt))
                {
                    return true;
                }
            }
        }
        catch
        {
            // Ignore screen enumeration error.
        }

        return false;
    }

    private void ToggleWindowVisibility()
    {
        if (IsVisible)
        {
            Hide();
        }
        else
        {
            Show();
            Topmost = true;
            Activate();
        }
    }

    private void ExitApplication()
    {
        if (_isExiting)
        {
            return;
        }

        _isExiting = true;
        _probeCts?.Cancel();
        _probeCts?.Dispose();
        _probeCts = null;

        _trayIcon?.Dispose();
        _trayIcon = null;

        _hwndSource?.RemoveHook(WndProc);
        _hwndSource = null;

        try
        {
            _config.WindowLeft = Math.Round(Left, 1);
            _config.WindowTop = Math.Round(Top, 1);
            _config.Save();
        }
        catch
        {
            // Ignore shutdown save errors.
        }

        Application.Current.Shutdown(0);
    }

    private void MainWindow_Closing(object? sender, CancelEventArgs e)
    {
        if (!_isExiting)
        {
            ExitApplication();
        }
    }

    private static string ResolveDistPath()
    {
        // 1) 正式安装：dist 与 exe 同级
        var adjacent = Path.Combine(AppContext.BaseDirectory, "dist");
        if (File.Exists(Path.Combine(adjacent, "index.html")))
        {
            return adjacent;
        }

        // 2) 安装到 %LOCALAPPDATA%\CatOnDuty\：exe 在 publish 子目录时仍能找回 dist
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var installed = Path.Combine(localAppData, "CatOnDuty", "dist");
        if (File.Exists(Path.Combine(installed, "index.html")))
        {
            return installed;
        }

        // 3) 仓库内开发：windows/CatOnDuty.Win/bin/<cfg>/<tfm>/ 往上找仓库根的 dist/
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (int i = 0; i < 8 && dir != null; i++, dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "dist");
            if (File.Exists(Path.Combine(candidate, "index.html")))
            {
                return candidate;
            }
        }

        return adjacent;
    }
}
