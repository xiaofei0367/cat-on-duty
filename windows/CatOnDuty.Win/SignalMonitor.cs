using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;

namespace CatOnDuty.Win;

public sealed class ProbeResult
{
    public int ProcessCount { get; init; }
    public bool WorkBuddyRunning { get; init; }
    public bool IsActive { get; init; }
    public string TailType { get; init; } = "none";
    public long TokenDelta { get; init; }
    public long TotalTokens { get; init; }
    public double EffectiveCalmAfterSec { get; init; } = 4.0;
    public string? LatestLogFile { get; init; }
    public string? LatestLogLastWriteUtc { get; init; }
    public int TotalLines { get; init; }
    public int ValidJsonLines { get; init; }
}

public sealed class SignalMonitor
{
    private const int MaxTailBytes = 64 * 1024;
    private const int MaxDeltaReadBytes = 256 * 1024;
    private const double DefaultCalmAfterSec = 4.0;

    private static readonly UTF8Encoding LenientUtf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: false);
    private static readonly JsonSerializerOptions CompactJsonOptions = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };
    private static readonly JsonSerializerOptions IndentedJsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly object _probeLock = new();
    private readonly string _projectsRoot;
    private string? _trackedFilePath;
    private long _trackedFileLength;
    private long _trackedTotalTokens;
    private DateTime? _lastWriteActivityUtc;
    private readonly Queue<double> _writeIntervalsSec = new();

    public SignalMonitor(string? projectsRoot = null)
    {
        _projectsRoot = projectsRoot ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            ".workbuddy",
            "projects");
    }

    public ProbeResult ProbeOnce()
    {
        lock (_probeLock)
        {
            try
            {
                return ProbeOnceCore();
            }
            catch (Exception ex)
            {
                CrashLogger.LogException("SignalMonitor.ProbeOnce", ex);
                return new ProbeResult
                {
                    ProcessCount = 0,
                    WorkBuddyRunning = false,
                    IsActive = false,
                    TailType = "none",
                    TokenDelta = 0,
                    TotalTokens = _trackedTotalTokens,
                    EffectiveCalmAfterSec = DefaultCalmAfterSec
                };
            }
        }
    }

    private ProbeResult ProbeOnceCore()
    {
        int processCount = CountWorkBuddyProcesses();
        bool workBuddyRunning = processCount > 0;

        string tailType = "none";
        long tokenDelta = 0;
        long totalTokens = _trackedTotalTokens;
        int totalLines = 0;
        int validJsonLines = 0;
        string? latestFilePath = null;
        DateTime? latestWriteUtc = null;

        var latestFile = FindLatestJsonlFile(_projectsRoot);
        if (latestFile != null)
        {
            latestFilePath = latestFile.FullName;

            try
            {
                latestWriteUtc = latestFile.LastWriteTimeUtc;

                using var fs = new FileStream(
                    latestFile.FullName,
                    FileMode.Open,
                    FileAccess.Read,
                    FileShare.ReadWrite | FileShare.Delete);

                long fileLength = fs.Length;
                string tailText = ReadTailText(fs, fileLength, MaxTailBytes);
                var tailParsed = ParseTailText(tailText);

                tailType = tailParsed.TailType;
                totalLines = tailParsed.TotalLines;
                validJsonLines = tailParsed.ValidJsonLines;

                if (!string.Equals(_trackedFilePath, latestFile.FullName, StringComparison.OrdinalIgnoreCase)
                    || fileLength < _trackedFileLength)
                {
                    _trackedFilePath = latestFile.FullName;
                    _trackedFileLength = fileLength;
                    _trackedTotalTokens = tailParsed.TokenSum;
                    totalTokens = _trackedTotalTokens;
                    tokenDelta = 0;
                }
                else if (fileLength > _trackedFileLength)
                {
                    long deltaBytes = fileLength - _trackedFileLength;
                    long readStart = deltaBytes > MaxDeltaReadBytes
                        ? fileLength - MaxDeltaReadBytes
                        : _trackedFileLength;
                    int sliceLen = (int)Math.Min(MaxDeltaReadBytes, Math.Max(0, fileLength - readStart));
                    string appendedText = ReadSliceText(fs, readStart, sliceLen);
                    long appendedTokens = SumTokensInText(appendedText);

                    tokenDelta = Math.Max(0, appendedTokens);
                    _trackedTotalTokens += tokenDelta;
                    _trackedFileLength = fileLength;
                    totalTokens = _trackedTotalTokens;

                    RecordWriteInterval(DateTime.UtcNow);
                }
                else
                {
                    totalTokens = _trackedTotalTokens;
                    tokenDelta = 0;
                }
            }
            catch (Exception ex)
            {
                // Transient IO errors (e.g. file moved/locked/shrunk) yield safe defaults for this tick.
                CrashLogger.LogRuntime($"SignalMonitor transient file read warning ({latestFilePath}): {ex.GetType().Name}: {ex.Message}");
            }
        }

        double effectiveCalmAfterSec = ComputeEffectiveCalmAfterSec();
        bool isActive = tailType is "toolRunning" or "justSent" || tokenDelta > 0;

        return new ProbeResult
        {
            ProcessCount = processCount,
            WorkBuddyRunning = workBuddyRunning,
            IsActive = isActive,
            TailType = tailType,
            TokenDelta = tokenDelta,
            TotalTokens = totalTokens,
            EffectiveCalmAfterSec = effectiveCalmAfterSec,
            LatestLogFile = latestFilePath,
            LatestLogLastWriteUtc = latestWriteUtc?.ToString("O"),
            TotalLines = totalLines,
            ValidJsonLines = validJsonLines
        };
    }

    public static string ToSignalMessageJson(ProbeResult result)
    {
        var msg = new
        {
            type = "signal",
            payload = new
            {
                workBuddyRunning = result.WorkBuddyRunning,
                isActive = result.IsActive,
                tailType = result.TailType,
                tokenDelta = result.TokenDelta,
                totalTokens = result.TotalTokens,
                effectiveCalmAfterSec = result.EffectiveCalmAfterSec
            }
        };
        return JsonSerializer.Serialize(msg, CompactJsonOptions);
    }

    public static string ToSelftestJson(ProbeResult result)
    {
        return JsonSerializer.Serialize(result, IndentedJsonOptions);
    }

    private static int CountWorkBuddyProcesses()
    {
        Process[]? processes = null;
        try
        {
            processes = Process.GetProcessesByName("WorkBuddy");
            int count = 0;
            foreach (var p in processes)
            {
                try
                {
                    if (string.Equals(p.ProcessName, "WorkBuddy", StringComparison.OrdinalIgnoreCase))
                    {
                        count++;
                    }
                }
                catch
                {
                    // Process exited during enumeration.
                }
            }
            return count;
        }
        catch
        {
            return 0;
        }
        finally
        {
            if (processes != null)
            {
                foreach (var p in processes)
                {
                    try { p.Dispose(); } catch { }
                }
            }
        }
    }

    private static FileInfo? FindLatestJsonlFile(string rootDir)
    {
        if (string.IsNullOrWhiteSpace(rootDir) || !Directory.Exists(rootDir))
        {
            return null;
        }

        FileInfo? latest = null;
        var pendingDirs = new Stack<string>();
        pendingDirs.Push(rootDir);

        while (pendingDirs.Count > 0)
        {
            var currentDir = pendingDirs.Pop();

            try
            {
                foreach (var filePath in Directory.EnumerateFiles(currentDir, "*.jsonl"))
                {
                    try
                    {
                        var info = new FileInfo(filePath);
                        if (latest == null || info.LastWriteTimeUtc > latest.LastWriteTimeUtc)
                        {
                            latest = info;
                        }
                    }
                    catch
                    {
                        // Ignore inaccessible individual files.
                    }
                }
            }
            catch
            {
                // Ignore inaccessible directories.
            }

            try
            {
                foreach (var subDir in Directory.EnumerateDirectories(currentDir))
                {
                    pendingDirs.Push(subDir);
                }
            }
            catch
            {
                // Ignore inaccessible subdirectories.
            }
        }

        return latest;
    }

    private static string ReadTailText(FileStream fs, long fileLength, int maxBytes)
    {
        long actualLength = Math.Min(fileLength, fs.Length);
        if (actualLength <= 0 || maxBytes <= 0)
        {
            return string.Empty;
        }

        long startOffset = actualLength > maxBytes ? actualLength - maxBytes : 0;
        int bytesToRead = (int)(actualLength - startOffset);
        if (bytesToRead <= 0)
        {
            return string.Empty;
        }

        fs.Seek(startOffset, SeekOrigin.Begin);
        return ReadExactString(fs, bytesToRead);
    }

    private static string ReadSliceText(FileStream fs, long offset, int length)
    {
        long actualLength = fs.Length;
        if (length <= 0 || actualLength <= 0 || offset >= actualLength)
        {
            return string.Empty;
        }

        long safeOffset = Math.Max(0, offset);
        int safeLength = (int)Math.Min(length, actualLength - safeOffset);
        if (safeLength <= 0)
        {
            return string.Empty;
        }

        fs.Seek(safeOffset, SeekOrigin.Begin);
        return ReadExactString(fs, safeLength);
    }

    private static string ReadExactString(FileStream fs, int count)
    {
        var buffer = new byte[count];
        int totalRead = 0;
        while (totalRead < count)
        {
            int n = fs.Read(buffer, totalRead, count - totalRead);
            if (n <= 0)
            {
                break;
            }
            totalRead += n;
        }

        return totalRead > 0 ? LenientUtf8.GetString(buffer, 0, totalRead) : string.Empty;
    }

    private readonly record struct TailParseSummary(string TailType, int TotalLines, int ValidJsonLines, long TokenSum);

    private static TailParseSummary ParseTailText(string text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return new TailParseSummary("none", 0, 0, 0);
        }

        var rawLines = text.Split('\n');
        var nonEmptyLines = new List<string>(rawLines.Length);
        foreach (var raw in rawLines)
        {
            var trimmed = raw.Trim();
            if (trimmed.Length > 0)
            {
                nonEmptyLines.Add(trimmed);
            }
        }

        string detectedTail = "none";
        int validJsonLines = 0;
        long tokenSum = 0;

        for (int i = nonEmptyLines.Count - 1; i >= 0; i--)
        {
            var line = nonEmptyLines[i];
            try
            {
                using var doc = JsonDocument.Parse(line);
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                validJsonLines++;
                tokenSum += ExtractTokensFromRecord(root);

                if (detectedTail == "none"
                    && root.TryGetProperty("type", out var typeProp)
                    && typeProp.ValueKind == JsonValueKind.String)
                {
                    var typeVal = typeProp.GetString();
                    if (typeVal == "function_call" || typeVal == "function_call_result")
                    {
                        detectedTail = "toolRunning";
                    }
                    else if (typeVal == "message")
                    {
                        bool isUser = root.TryGetProperty("role", out var roleProp)
                                      && roleProp.ValueKind == JsonValueKind.String
                                      && roleProp.GetString() == "user";
                        detectedTail = isUser ? "justSent" : "msgDone";
                    }
                }
            }
            catch
            {
                // Skip truncated or invalid JSON lines (common on the first line of a 64KB tail cut).
            }
        }

        return new TailParseSummary(detectedTail, nonEmptyLines.Count, validJsonLines, tokenSum);
    }

    private static long SumTokensInText(string text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return 0;
        }

        long sum = 0;
        foreach (var raw in text.Split('\n'))
        {
            var line = raw.Trim();
            if (line.Length == 0)
            {
                continue;
            }

            try
            {
                using var doc = JsonDocument.Parse(line);
                if (doc.RootElement.ValueKind == JsonValueKind.Object)
                {
                    sum += ExtractTokensFromRecord(doc.RootElement);
                }
            }
            catch
            {
                // Ignore partial line.
            }
        }

        return sum;
    }

    private static long ExtractTokensFromRecord(JsonElement root)
    {
        // Check common usage locations in priority order, returning from the first matching object
        // to avoid double-counting when both usage and rawUsage exist on the same record.
        if (TryGetUsageObject(root, "usage", out var topUsage))
        {
            return ExtractTokensFromUsageObject(topUsage);
        }

        if (root.TryGetProperty("providerData", out var providerData) && providerData.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(providerData, "usage", out var pdUsage))
            {
                return ExtractTokensFromUsageObject(pdUsage);
            }
            if (TryGetUsageObject(providerData, "rawUsage", out var pdRawUsage))
            {
                return ExtractTokensFromUsageObject(pdRawUsage);
            }
        }

        if (root.TryGetProperty("message", out var msgObj) && msgObj.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(msgObj, "usage", out var msgUsage))
            {
                return ExtractTokensFromUsageObject(msgUsage);
            }
        }

        if (root.TryGetProperty("_meta", out var metaObj) && metaObj.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(metaObj, "usage", out var metaUsage))
            {
                return ExtractTokensFromUsageObject(metaUsage);
            }
        }

        return 0;
    }

    private static bool TryGetUsageObject(JsonElement parent, string propName, out JsonElement usage)
    {
        if (parent.TryGetProperty(propName, out usage) && usage.ValueKind == JsonValueKind.Object)
        {
            return true;
        }

        usage = default;
        return false;
    }

    private static long ExtractTokensFromUsageObject(JsonElement usage)
    {
        if (TryGetPositiveLong(usage, "total_tokens", out var total)
            || TryGetPositiveLong(usage, "totalTokens", out total))
        {
            return total;
        }

        long input = 0;
        if (!TryGetPositiveLong(usage, "input_tokens", out input)
            && !TryGetPositiveLong(usage, "inputTokens", out input))
        {
            TryGetPositiveLong(usage, "prompt_tokens", out input);
        }

        long output = 0;
        if (!TryGetPositiveLong(usage, "output_tokens", out output)
            && !TryGetPositiveLong(usage, "outputTokens", out output))
        {
            TryGetPositiveLong(usage, "completion_tokens", out output);
        }

        return Math.Max(0, input + output);
    }

    private static bool TryGetPositiveLong(JsonElement obj, string propName, out long value)
    {
        if (obj.TryGetProperty(propName, out var el) && el.ValueKind == JsonValueKind.Number)
        {
            if (el.TryGetInt64(out var l) && l > 0)
            {
                value = l;
                return true;
            }
            if (el.TryGetDouble(out var d) && d > 0)
            {
                value = (long)Math.Round(d);
                return true;
            }
        }

        value = 0;
        return false;
    }

    private void RecordWriteInterval(DateTime nowUtc)
    {
        if (_lastWriteActivityUtc.HasValue)
        {
            double dtSec = (nowUtc - _lastWriteActivityUtc.Value).TotalSeconds;
            if (dtSec > 0.05 && dtSec < 30.0)
            {
                while (_writeIntervalsSec.Count >= 6)
                {
                    _writeIntervalsSec.Dequeue();
                }
                _writeIntervalsSec.Enqueue(dtSec);
            }
        }

        _lastWriteActivityUtc = nowUtc;
    }

    private double ComputeEffectiveCalmAfterSec()
    {
        if (_writeIntervalsSec.Count == 0)
        {
            return DefaultCalmAfterSec;
        }

        double avg = _writeIntervalsSec.Average();
        return Math.Round(Math.Clamp(avg * 1.5 + 1.0, 1.5, 8.0), 2);
    }
}
