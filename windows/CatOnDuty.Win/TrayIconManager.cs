using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using WinForms = System.Windows.Forms;

namespace CatOnDuty.Win;

public sealed class TrayIconManager : IDisposable
{
    private readonly WinForms.NotifyIcon _notifyIcon;
    private readonly WinForms.ContextMenuStrip _menu;
    private readonly WinForms.ToolStripMenuItem _autoStartItem;
    private readonly Icon _icon;
    private bool _disposed;

    public event Action? ToggleVisibilityRequested;
    public event Action? ResetPositionRequested;
    public event Action<bool>? AutoStartToggled;
    public event Action? CheckUpdatesRequested;
    public event Action? ExitRequested;

    public TrayIconManager(string distPath, bool initialAutoStart)
    {
        _icon = LoadTrayIcon(distPath);
        _menu = new WinForms.ContextMenuStrip();

        var toggleItem = new WinForms.ToolStripMenuItem("显示 / 隐藏");
        toggleItem.Click += (_, _) => ToggleVisibilityRequested?.Invoke();
        _menu.Items.Add(toggleItem);

        var resetPosItem = new WinForms.ToolStripMenuItem("重置位置到右下角");
        resetPosItem.Click += (_, _) => ResetPositionRequested?.Invoke();
        _menu.Items.Add(resetPosItem);

        _menu.Items.Add(new WinForms.ToolStripSeparator());

        _autoStartItem = new WinForms.ToolStripMenuItem("开机自启")
        {
            CheckOnClick = true,
            Checked = initialAutoStart
        };
        _autoStartItem.Click += (_, _) => AutoStartToggled?.Invoke(_autoStartItem.Checked);
        _menu.Items.Add(_autoStartItem);

        _menu.Items.Add(new WinForms.ToolStripSeparator());

        var checkUpdateItem = new WinForms.ToolStripMenuItem("检查更新…");
        checkUpdateItem.Click += (_, _) => CheckUpdatesRequested?.Invoke();
        _menu.Items.Add(checkUpdateItem);

        var exitItem = new WinForms.ToolStripMenuItem("退出");
        exitItem.Click += (_, _) => ExitRequested?.Invoke();
        _menu.Items.Add(exitItem);

        _notifyIcon = new WinForms.NotifyIcon
        {
            Icon = _icon,
            Text = "Cat on Duty",
            ContextMenuStrip = _menu,
            Visible = true
        };

        _notifyIcon.DoubleClick += (_, _) => ToggleVisibilityRequested?.Invoke();
    }

    public void SyncAutoStartChecked(bool enabled)
    {
        if (!_disposed)
        {
            _autoStartItem.Checked = enabled;
        }
    }

    public void UpdateTooltip(string text)
    {
        if (_disposed || string.IsNullOrWhiteSpace(text))
        {
            return;
        }
        // WinForms NotifyIcon.Text enforces a 63-character limit on older shells
        _notifyIcon.Text = text.Length <= 63 ? text : text[..62] + "…";
    }

    /// <summary>
    /// 优先用仓库官方图标（与 exe / 任务栏同一份 ico），失败才退回旧的「精灵图现画」。
    /// </summary>
    private static Icon LoadTrayIcon(string distPath)
    {
        return TryLoadOfficialIcon() ?? LoadStaticCatIcon(distPath);
    }

    private static Icon? TryLoadOfficialIcon()
    {
        try
        {
            var res = System.Windows.Application.GetResourceStream(
                new Uri("Assets/cat-on-duty.ico", UriKind.Relative));

            if (res?.Stream is null)
            {
                return null;
            }

            using var source = res.Stream;
            using var buffer = new MemoryStream();
            source.CopyTo(buffer);

            // 按系统实际托盘尺寸取最合适的一档（100% = 16px，150% = 24px），避免被二次缩放糊掉
            var wanted = WinForms.SystemInformation.SmallIconSize;
            buffer.Position = 0;

            using var sized = new Icon(buffer, wanted);
            var clone = (Icon)sized.Clone();
            CrashLogger.LogRuntime($"Tray icon applied from ico: requested {wanted.Width}x{wanted.Height}, got {clone.Width}x{clone.Height}.");
            return clone;
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("TryLoadOfficialIcon", ex);
            return null;
        }
    }

    private static Icon LoadStaticCatIcon(string distPath)
    {
        try
        {
            var spritePath = Path.Combine(distPath, "sprites", "cat_sit_open@2x.png");
            if (File.Exists(spritePath))
            {
                using var src = new Bitmap(spritePath);
                using var canvas = new Bitmap(32, 32);
                using (var g = Graphics.FromImage(canvas))
                {
                    g.Clear(Color.Transparent);
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.PixelOffsetMode = PixelOffsetMode.Half;

                    // Draw crisp pixel-art cat centered inside 32x32 tray icon.
                    int targetW = 30;
                    int targetH = Math.Max(1, (int)Math.Round(src.Height * (targetW / (double)src.Width)));
                    if (targetH > 30)
                    {
                        targetH = 30;
                        targetW = Math.Max(1, (int)Math.Round(src.Width * (targetH / (double)src.Height)));
                    }

                    int x = (32 - targetW) / 2;
                    int y = (32 - targetH) / 2;
                    g.DrawImage(src, new Rectangle(x, y, targetW, targetH));
                }

                IntPtr hIcon = canvas.GetHicon();
                try
                {
                    using var temp = Icon.FromHandle(hIcon);
                    return (Icon)temp.Clone();
                }
                finally
                {
                    NativeMethods.DestroyIcon(hIcon);
                }
            }
        }
        catch
        {
            // Fall through to fallback icon.
        }

        using var fallbackBmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(fallbackBmp))
        {
            g.Clear(Color.Transparent);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using var brush = new SolidBrush(Color.FromArgb(255, 245, 166, 35));
            g.FillEllipse(brush, 4, 4, 24, 24);
        }

        IntPtr hFallback = fallbackBmp.GetHicon();
        try
        {
            using var temp = Icon.FromHandle(hFallback);
            return (Icon)temp.Clone();
        }
        finally
        {
            NativeMethods.DestroyIcon(hFallback);
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _notifyIcon.Visible = false;
        _notifyIcon.Dispose();
        _menu.Dispose();
        _icon.Dispose();
    }
}
