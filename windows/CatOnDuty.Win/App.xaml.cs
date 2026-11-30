using System.Windows;
using System.Windows.Threading;

namespace CatOnDuty.Win;

public partial class App : Application
{
    public App()
    {
        DispatcherUnhandledException += App_DispatcherUnhandledException;
    }

    private void App_DispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        CrashLogger.LogException("Application.DispatcherUnhandledException", e.Exception);
        e.Handled = false;
    }
}
