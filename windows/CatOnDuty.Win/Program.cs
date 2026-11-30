using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;

namespace CatOnDuty.Win;

public static class Program
{
    private const string SingleInstanceMutexName = @"Local\CatOnDuty.SingleInstance.Widget";
    private static Mutex? _singleInstanceMutex;

    [STAThread]
    public static int Main(string[] args)
    {
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
        {
            CrashLogger.LogObject("AppDomain.UnhandledException", e.ExceptionObject, e.IsTerminating);
        };

        TaskScheduler.UnobservedTaskException += (_, e) =>
        {
            CrashLogger.LogException("TaskScheduler.UnobservedTaskException", e.Exception);
        };

        if (args.Any(a => string.Equals(a, "--selftest", StringComparison.OrdinalIgnoreCase)))
        {
            return RunSelftest();
        }

        bool allowMulti = args.Any(a => string.Equals(a, "--allow-multi", StringComparison.OrdinalIgnoreCase));
        if (!allowMulti)
        {
            bool createdNew;
            Mutex? mutex = null;
            try
            {
                mutex = new Mutex(initiallyOwned: true, name: SingleInstanceMutexName, createdNew: out createdNew);
            }
            catch (Exception ex)
            {
                CrashLogger.LogException("Program.SingleInstanceMutex", ex);
                createdNew = true;
            }

            if (!createdNew)
            {
                mutex?.Dispose();
                CrashLogger.LogRuntime("Another CatOnDuty instance is already running. Activating existing window and exiting.");
                ActivateExistingInstanceWindow();
                return 0;
            }

            _singleInstanceMutex = mutex;
        }

        try
        {
            CrashLogger.LogRuntime($"Starting CatOnDuty. BaseDir={AppContext.BaseDirectory}");
            var app = new App();
            app.InitializeComponent();
            return app.Run();
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("Program.Main", ex);
            throw;
        }
        finally
        {
            if (_singleInstanceMutex != null)
            {
                GC.KeepAlive(_singleInstanceMutex);
                try
                {
                    _singleInstanceMutex.ReleaseMutex();
                }
                catch
                {
                    // Ignore if already released or not owned on this thread.
                }

                _singleInstanceMutex.Dispose();
                _singleInstanceMutex = null;
            }
        }
    }

    private static void ActivateExistingInstanceWindow()
    {
        try
        {
            using var currentProcess = Process.GetCurrentProcess();
            var currentPid = (uint)currentProcess.Id;
            var processName = currentProcess.ProcessName;

            var siblingPids = new HashSet<uint>();
            foreach (var proc in Process.GetProcessesByName(processName))
            {
                try
                {
                    var pid = (uint)proc.Id;
                    if (pid != currentPid)
                    {
                        siblingPids.Add(pid);
                    }
                }
                finally
                {
                    proc.Dispose();
                }
            }

            if (siblingPids.Count == 0)
            {
                return;
            }

            IntPtr targetHwnd = IntPtr.Zero;
            NativeMethods.EnumWindows((hWnd, lParam) =>
            {
                if (!NativeMethods.IsWindowVisible(hWnd))
                {
                    return true;
                }

                NativeMethods.GetWindowThreadProcessId(hWnd, out uint windowPid);
                if (siblingPids.Contains(windowPid))
                {
                    targetHwnd = hWnd;
                    return false;
                }

                return true;
            }, IntPtr.Zero);

            if (targetHwnd != IntPtr.Zero)
            {
                NativeMethods.ShowWindow(targetHwnd, NativeMethods.SW_RESTORE);
                NativeMethods.SetForegroundWindow(targetHwnd);
            }
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("Program.ActivateExistingInstanceWindow", ex);
        }
    }

    private static int RunSelftest()
    {
        try
        {
            if (!Console.IsOutputRedirected)
            {
                NativeMethods.AttachConsole(NativeMethods.ATTACH_PARENT_PROCESS);
            }

            try
            {
                Console.OutputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
            }
            catch
            {
                // Expected in WinExe when stdout is redirected without a Win32 console handle.
            }

            var monitor = new SignalMonitor();
            var result = monitor.ProbeOnce();
            var json = SignalMonitor.ToSelftestJson(result);

            using var stdout = Console.OpenStandardOutput();
            using var writer = new StreamWriter(stdout, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false), leaveOpen: true);
            writer.WriteLine(json);
            writer.Flush();
            return 0;
        }
        catch (Exception ex)
        {
            CrashLogger.LogException("Program.RunSelftest", ex);
            return 1;
        }
    }
}
