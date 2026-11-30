using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Threading;

namespace CatOnDuty.Win;

public partial class App : Application
{
    /// <summary>
    /// ERROR_DWM_COMPOSITION_DISABLED (0x80263001)。
    /// 显卡进程崩溃、驱动重置、远程桌面接管、显示器热插拔时，DWM 会短暂关掉桌面合成。
    /// WPF 的 WindowChrome 收到 WM_DWMCOMPOSITIONCHANGED 会去调 DwmExtendFrameIntoClientArea，
    /// 此刻必抛这个 COMException —— 它不是我们的 bug，窗口本身还活着。
    /// 2026-11-30 实测：WebView2 GPU 进程退出后 2.4 秒，程序就是被这一条带走的。
    /// </summary>
    private const int DWM_E_COMPOSITION_DISABLED = unchecked((int)0x80263001);

    public App()
    {
        DispatcherUnhandledException += App_DispatcherUnhandledException;
    }

    private void App_DispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        if (e.Exception is COMException com && com.HResult == DWM_E_COMPOSITION_DISABLED)
        {
            // 吞掉，进程继续活着。玻璃层会在桌面合成恢复后由 WPF 自己重新应用。
            e.Handled = true;
            (Current?.MainWindow as MainWindow)?.NotifyDwmCompositionLost();
            return;
        }

        // 其他异常仍然如实记录并让进程退出 —— 不掩盖真正的 bug。
        CrashLogger.LogException("Application.DispatcherUnhandledException", e.Exception);
        e.Handled = false;
    }
}
