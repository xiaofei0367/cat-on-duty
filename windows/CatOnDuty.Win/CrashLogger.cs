using System.IO;
using System.Text;

namespace CatOnDuty.Win;

public static class CrashLogger
{
    private static readonly object SyncRoot = new();

    public static string LogFilePath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CatOnDuty",
        "crash.log");

    public static string RuntimeLogFilePath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CatOnDuty",
        "runtime.log");

    public static void LogException(string source, Exception? ex, string? extra = null)
    {
        try
        {
            var sb = new StringBuilder();
            sb.AppendLine("============================================================");
            sb.AppendLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff zzz}] [EXCEPTION/{source}]");
            sb.AppendLine($"PID: {Environment.ProcessId} | BaseDir: {AppContext.BaseDirectory}");
            if (!string.IsNullOrWhiteSpace(extra))
            {
                sb.AppendLine($"Extra: {extra}");
            }

            if (ex != null)
            {
                sb.AppendLine($"Type: {ex.GetType().FullName}");
                sb.AppendLine($"HResult: 0x{ex.HResult:X8}");
                sb.AppendLine(ex.ToString());
            }
            else
            {
                sb.AppendLine("Exception object was null.");
            }

            WriteRaw(sb.ToString());
        }
        catch
        {
            // Never throw from crash logger.
        }
    }

    public static void LogObject(string source, object? exceptionObject, bool isTerminating)
    {
        if (exceptionObject is Exception ex)
        {
            LogException(source, ex, $"IsTerminating={isTerminating}");
            return;
        }

        LogMessage($"EXCEPTION/{source}", $"Non-Exception object (IsTerminating={isTerminating}): {exceptionObject}");
    }

    public static void LogMessage(string category, string message)
    {
        try
        {
            var line = $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff zzz}] [{category}] {message}{Environment.NewLine}";
            WriteRaw(LogFilePath, line);
        }
        catch
        {
            // Never throw from crash logger.
        }
    }

    public static void LogRuntime(string message)
    {
        try
        {
            var line = $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff zzz}] [PID:{Environment.ProcessId}] {message}{Environment.NewLine}";
            WriteRaw(RuntimeLogFilePath, line);
        }
        catch
        {
            // Never throw from runtime logger.
        }
    }

    private static void WriteRaw(string content)
    {
        WriteRaw(LogFilePath, content);
    }

    private static void WriteRaw(string path, string content)
    {
        lock (SyncRoot)
        {
            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir))
            {
                Directory.CreateDirectory(dir);
            }

            File.AppendAllText(path, content, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        }
    }
}
