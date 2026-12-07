using System.Diagnostics;
using System.Globalization;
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
    public long TodayTotalTokens { get; init; }
    public string TodayDate { get; init; } = string.Empty;
    public double EffectiveCalmAfterSec { get; init; } = 4.0;
    public string? LatestLogFile { get; init; }
    public string? LatestLogLastWriteUtc { get; init; }
    public int TotalLines { get; init; }
    public int ValidJsonLines { get; init; }
}

public sealed class SignalMonitor
{
    private const int MaxTailBytes = 64 * 1024;
    private const int ChunkReadBytes = 64 * 1024;
    private const double DefaultCalmAfterSec = 4.0;
    private const double ActiveFreshWindowSec = 45.0;
    private const double RecentWriteWindowSec = 2.8;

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

    private sealed class FileDailyState
    {
        public long ByteOffset;
        public DateTime LastWriteTimeUtc = DateTime.MinValue;
        public long FileLength;
        public string TailType = "none";
        public long TodayTokens;
        public int TotalLines;
        public int ValidJsonLines;
        public int RecordCounter;
        public readonly Dictionary<string, long> DedupTokensById = new(StringComparer.Ordinal);
    }

    private readonly object _probeLock = new();
    private readonly string _projectsRoot;
    private string _trackedDate;
    private readonly Dictionary<string, FileDailyState> _dailyStatesByPath = new(StringComparer.OrdinalIgnoreCase);
    private bool _hasCompletedInitialScan;
    private long _lastTodayTotalTokens;
    private DateTime? _lastWriteActivityUtc;
    private readonly Queue<double> _writeIntervalsSec = new();

    public SignalMonitor(string? projectsRoot = null)
    {
        _projectsRoot = projectsRoot ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            ".workbuddy",
            "projects");
        _trackedDate = FormatLocalDate(DateTime.Now);
    }

    public static string FormatLocalDate(DateTime localTime)
    {
        return localTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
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
                    TotalTokens = _lastTodayTotalTokens,
                    TodayTotalTokens = _lastTodayTotalTokens,
                    TodayDate = _trackedDate,
                    EffectiveCalmAfterSec = DefaultCalmAfterSec
                };
            }
        }
    }

    private ProbeResult ProbeOnceCore()
    {
        var nowLocal = DateTime.Now;
        var nowUtc = nowLocal.ToUniversalTime();
        var todayKey = FormatLocalDate(nowLocal);
        var startOfTodayUtc = nowLocal.Date.ToUniversalTime();

        // Local 00:00 natural-day rollover: clear per-file cache and rescan today's logs
        if (!string.Equals(todayKey, _trackedDate, StringComparison.Ordinal))
        {
            _trackedDate = todayKey;
            _dailyStatesByPath.Clear();
            _hasCompletedInitialScan = false;
            _lastTodayTotalTokens = 0;
        }

        int processCount = CountWorkBuddyProcesses();
        bool workBuddyRunning = processCount > 0;

        var allFiles = DiscoverAllJsonlFiles(_projectsRoot);

        // 1. Always scan all logs modified on/after local 00:00 (even if WorkBuddy is closed)
        //    so restarting Cat on Duty immediately recovers today's accurate fed stage.
        var activeTodayPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var grewPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long todayTotalTokens = 0;
        long aggregateDelta = 0;

        foreach (var info in allFiles)
        {
            if (info.LastWriteTimeUtc < startOfTodayUtc)
            {
                // allFiles is sorted descending by LastWriteTimeUtc
                break;
            }

            var path = info.FullName;
            activeTodayPaths.Add(path);

            bool hadPrior = _dailyStatesByPath.TryGetValue(path, out var state);
            if (!hadPrior || state == null)
            {
                state = new FileDailyState();
                _dailyStatesByPath[path] = state;
            }

            long prevLength = state.FileLength;
            long prevTokens = state.TodayTokens;

            try
            {
                long currentLength = info.Length;
                if (currentLength < state.ByteOffset)
                {
                    state = new FileDailyState();
                    _dailyStatesByPath[path] = state;
                }

                bool needsRead = !hadPrior
                    || currentLength > state.ByteOffset
                    || info.LastWriteTimeUtc != state.LastWriteTimeUtc;

                if (needsRead)
                {
                    bool fileMtimeIsToday = string.Equals(
                        FormatLocalDate(info.LastWriteTime),
                        todayKey,
                        StringComparison.Ordinal);

                    ScanIncremental(path, todayKey, fileMtimeIsToday, state);
                }

                if (hadPrior && state.FileLength > prevLength)
                {
                    grewPaths.Add(path);
                    RecordWriteInterval(nowUtc);
                }

                state.LastWriteTimeUtc = info.LastWriteTimeUtc;
            }
            catch (Exception ex)
            {
                CrashLogger.LogRuntime($"SignalMonitor transient file read warning ({path}): {ex.GetType().Name}: {ex.Message}");
            }

            todayTotalTokens += state.TodayTokens;

            if (_hasCompletedInitialScan)
            {
                long tokenIncrease = Math.Max(0, state.TodayTokens - prevTokens);
                if (tokenIncrease > 0)
                {
                    aggregateDelta += tokenIncrease;
                }
            }
        }

        // Prune deleted or aged-out files from cache
        if (_dailyStatesByPath.Count > activeTodayPaths.Count)
        {
            var staleKeys = _dailyStatesByPath.Keys.Where(k => !activeTodayPaths.Contains(k)).ToList();
            foreach (var key in staleKeys)
            {
                _dailyStatesByPath.Remove(key);
            }
        }

        _lastTodayTotalTokens = todayTotalTokens;

        // 2. Determine live WorkBuddy activity from top 6 most-recently-modified logs
        string selectedTail = "none";
        bool wbActiveDetected = false;
        long latestFileTokens = todayTotalTokens;
        int totalLines = 0;
        int validJsonLines = 0;
        string? latestFilePath = allFiles.Count > 0 ? allFiles[0].FullName : null;
        DateTime? latestWriteUtc = allFiles.Count > 0 ? allFiles[0].LastWriteTimeUtc : null;

        if (allFiles.Count > 0 && _dailyStatesByPath.TryGetValue(allFiles[0].FullName, out var newestState))
        {
            totalLines = newestState.TotalLines;
            validJsonLines = newestState.ValidJsonLines;
        }

        if (workBuddyRunning)
        {
            int inspectCount = Math.Min(6, allFiles.Count);
            for (int i = 0; i < inspectCount; i++)
            {
                var info = allFiles[i];
                var path = info.FullName;
                string fileTail;
                long fileTokens;

                if (_dailyStatesByPath.TryGetValue(path, out var state))
                {
                    fileTail = state.TailType;
                    fileTokens = state.TodayTokens;
                }
                else
                {
                    fileTail = ReadTailOnly(path);
                    fileTokens = 0;
                }

                if (i == 0 && fileTokens > 0)
                {
                    latestFileTokens = fileTokens;
                }

                double ageSec = Math.Max(0.0, (nowUtc - info.LastWriteTimeUtc).TotalSeconds);
                bool fileGrew = grewPaths.Contains(path);
                bool tailIsRunning = fileTail is "toolRunning" or "justSent";
                bool freshRunning = tailIsRunning && ageSec <= ActiveFreshWindowSec;
                bool freshWrite = (fileGrew || ageSec <= RecentWriteWindowSec) && fileTail != "msgDone";

                if (aggregateDelta > 0 || freshRunning || freshWrite)
                {
                    wbActiveDetected = true;
                    if (selectedTail == "none" || tailIsRunning)
                    {
                        selectedTail = fileTail;
                    }
                    if (fileTokens > 0)
                    {
                        latestFileTokens = fileTokens;
                    }
                }
                else if (i == 0 && selectedTail == "none")
                {
                    selectedTail = fileTail;
                }
            }
        }

        _hasCompletedInitialScan = true;

        double effectiveCalmAfterSec = ComputeEffectiveCalmAfterSec();
        bool isActive = workBuddyRunning && wbActiveDetected;

        return new ProbeResult
        {
            ProcessCount = processCount,
            WorkBuddyRunning = workBuddyRunning,
            IsActive = isActive,
            TailType = workBuddyRunning ? selectedTail : "none",
            TokenDelta = workBuddyRunning ? aggregateDelta : 0,
            TotalTokens = Math.Max(latestFileTokens, todayTotalTokens),
            TodayTotalTokens = todayTotalTokens,
            TodayDate = todayKey,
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
                todayTotalTokens = result.TodayTotalTokens,
                todayDate = result.TodayDate
            }
        };
        return JsonSerializer.Serialize(msg, CompactJsonOptions);
    }

    public static string ToSelftestJson(ProbeResult result)
    {
        return JsonSerializer.Serialize(result, IndentedJsonOptions);
    }

    private static int _lastProcessCount = -1;

    private static int CountWorkBuddyProcesses()
    {
        Process[]? processes = null;
        int count = 0;
        try
        {
            processes = Process.GetProcesses();
            foreach (var p in processes)
            {
                try
                {
                    if (IsWorkBuddyMainProcess(p))
                    {
                        count++;
                    }
                }
                catch
                {
                    // Process exited or became inaccessible during enumeration.
                }
            }
        }
        catch
        {
            count = 0;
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

        int previousCount = Interlocked.Exchange(ref _lastProcessCount, count);
        if (previousCount != count)
        {
            CrashLogger.LogRuntime($"SignalMonitor.ProcessCount changed: {previousCount} -> {count}");
        }

        return count;
    }

    private static bool IsWorkBuddyMainProcess(Process process)
    {
        string processName = process.ProcessName;
        if (string.IsNullOrWhiteSpace(processName))
        {
            return false;
        }

        string? executablePath = null;
        try
        {
            executablePath = process.MainModule?.FileName;
        }
        catch
        {
            // MainModule.FileName may throw (Access Denied / 32-64 bit mismatch / exited).
        }

        // Exclude helper plugins and update service (path check takes precedence).
        if (!string.IsNullOrEmpty(executablePath))
        {
            if (executablePath.Contains(@"\.workbuddy\plugins\", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            string fileName = Path.GetFileName(executablePath);
            if (fileName.Contains("UpdateService", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
        }

        if (processName.Contains("UpdateService", StringComparison.OrdinalIgnoreCase)
            || string.Equals(processName, "workbuddy-cu", StringComparison.OrdinalIgnoreCase)
            || string.Equals(processName, "workbuddy-cua", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        // A1: Legacy exact process name ("WorkBuddy", case-insensitive).
        if (string.Equals(processName, "WorkBuddy", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        // A2: Executable located under "\Program Files\WorkBuddy\" (e.g. WorkBuddy-app.exe).
        if (!string.IsNullOrEmpty(executablePath))
        {
            return executablePath.Contains(@"\Program Files\WorkBuddy\", StringComparison.OrdinalIgnoreCase);
        }

        // C fallback: When executable path is unavailable, match ProcessName starting with "WorkBuddy" without "-cu".
        return processName.StartsWith("WorkBuddy", StringComparison.OrdinalIgnoreCase)
            && !processName.Contains("-cu", StringComparison.OrdinalIgnoreCase);
    }

    private static List<FileInfo> DiscoverAllJsonlFiles(string rootDir)
    {
        var result = new List<FileInfo>();
        if (string.IsNullOrWhiteSpace(rootDir) || !Directory.Exists(rootDir))
        {
            return result;
        }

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
                        result.Add(new FileInfo(filePath));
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

        result.Sort((a, b) => b.LastWriteTimeUtc.CompareTo(a.LastWriteTimeUtc));
        return result;
    }

    /// <summary>
    /// Streams newly appended bytes from <paramref name="state"/>.ByteOffset in 64KB chunks.
    /// Advances ByteOffset only past complete newline-terminated lines (or a valid trailing JSON line).
    /// </summary>
    private static void ScanIncremental(string filePath, string todayKey, bool fileMtimeIsToday, FileDailyState state)
    {
        using var fs = new FileStream(
            filePath,
            FileMode.Open,
            FileAccess.Read,
            FileShare.ReadWrite | FileShare.Delete);

        long fileLength = fs.Length;
        state.FileLength = fileLength;
        if (fileLength <= state.ByteOffset)
        {
            return;
        }

        fs.Seek(state.ByteOffset, SeekOrigin.Begin);

        var buffer = new byte[ChunkReadBytes];
        using var pending = new MemoryStream();
        long consumedOffset = state.ByteOffset;

        while (true)
        {
            int bytesRead = fs.Read(buffer, 0, buffer.Length);
            if (bytesRead <= 0)
            {
                break;
            }

            pending.Write(buffer, 0, bytesRead);
            byte[] data = pending.GetBuffer();
            int len = (int)pending.Length;
            int searchStart = 0;

            while (searchStart < len)
            {
                int nlIdx = Array.IndexOf(data, (byte)'\n', searchStart, len - searchStart);
                if (nlIdx < 0)
                {
                    break;
                }

                int lineBytes = nlIdx - searchStart;
                ProcessLineBytes(data, searchStart, lineBytes, todayKey, fileMtimeIsToday, state);
                consumedOffset += (lineBytes + 1);
                searchStart = nlIdx + 1;
            }

            if (searchStart > 0)
            {
                int remaining = len - searchStart;
                if (remaining > 0)
                {
                    Buffer.BlockCopy(data, searchStart, data, 0, remaining);
                }
                pending.SetLength(remaining);
            }
        }

        // If EOF doesn't end with '\n' yet, consume trailing bytes only if they form valid JSON.
        if (pending.Length > 0)
        {
            byte[] tailData = pending.GetBuffer();
            int tailLen = (int)pending.Length;
            if (ProcessLineBytes(tailData, 0, tailLen, todayKey, fileMtimeIsToday, state))
            {
                consumedOffset += tailLen;
            }
        }

        state.ByteOffset = consumedOffset;
    }

    private static bool ProcessLineBytes(
        byte[] buffer,
        int offset,
        int count,
        string todayKey,
        bool fileMtimeIsToday,
        FileDailyState state)
    {
        if (count <= 0)
        {
            return true;
        }

        string line = LenientUtf8.GetString(buffer, offset, count).Trim();
        if (line.Length == 0)
        {
            return true;
        }

        state.TotalLines++;
        try
        {
            using var doc = JsonDocument.Parse(line);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return true;
            }

            state.ValidJsonLines++;

            var tail = ExtractTailType(root);
            if (tail != null)
            {
                state.TailType = tail;
            }

            long tokens = ExtractTokensFromRecord(root);
            if (tokens > 0 && RecordBelongsToToday(root, todayKey, fileMtimeIsToday))
            {
                state.RecordCounter++;
                string dedupKey = ExtractRecordDedupKey(root) ?? $"__line_{state.RecordCounter}";
                if (state.DedupTokensById.TryGetValue(dedupKey, out long prev))
                {
                    if (tokens > prev)
                    {
                        state.DedupTokensById[dedupKey] = tokens;
                        state.TodayTokens += (tokens - prev);
                    }
                }
                else
                {
                    state.DedupTokensById[dedupKey] = tokens;
                    state.TodayTokens += tokens;
                }
            }

            return true;
        }
        catch
        {
            return false;
        }
    }

    private static string ReadTailOnly(string filePath)
    {
        try
        {
            using var fs = new FileStream(
                filePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite | FileShare.Delete);

            long length = fs.Length;
            if (length <= 0)
            {
                return "none";
            }

            long startOffset = length > MaxTailBytes ? length - MaxTailBytes : 0;
            int bytesToRead = (int)(length - startOffset);
            if (bytesToRead <= 0)
            {
                return "none";
            }

            fs.Seek(startOffset, SeekOrigin.Begin);
            var buffer = new byte[bytesToRead];
            int totalRead = 0;
            while (totalRead < bytesToRead)
            {
                int n = fs.Read(buffer, totalRead, bytesToRead - totalRead);
                if (n <= 0) break;
                totalRead += n;
            }

            if (totalRead <= 0)
            {
                return "none";
            }

            var text = LenientUtf8.GetString(buffer, 0, totalRead);
            var rawLines = text.Split('\n');
            for (int i = rawLines.Length - 1; i >= 0; i--)
            {
                var line = rawLines[i].Trim();
                if (line.Length == 0) continue;
                try
                {
                    using var doc = JsonDocument.Parse(line);
                    if (doc.RootElement.ValueKind != JsonValueKind.Object) continue;
                    var tail = ExtractTailType(doc.RootElement);
                    if (tail != null) return tail;
                }
                catch
                {
                    // Skip truncated first line or invalid line
                }
            }
        }
        catch
        {
            // Ignore transient lock/read errors
        }

        return "none";
    }

    private static string? ExtractTailType(JsonElement root)
    {
        if (root.TryGetProperty("type", out var typeProp) && typeProp.ValueKind == JsonValueKind.String)
        {
            var typeVal = typeProp.GetString();
            if (typeVal == "function_call" || typeVal == "function_call_result")
            {
                return "toolRunning";
            }
            if (typeVal == "message")
            {
                bool isUser = root.TryGetProperty("role", out var roleProp)
                              && roleProp.ValueKind == JsonValueKind.String
                              && roleProp.GetString() == "user";
                return isUser ? "justSent" : "msgDone";
            }
        }
        return null;
    }

    private static string? ExtractRecordDedupKey(JsonElement root)
    {
        if (root.TryGetProperty("message", out var msgObj)
            && msgObj.ValueKind == JsonValueKind.Object
            && msgObj.TryGetProperty("id", out var msgIdProp)
            && msgIdProp.ValueKind == JsonValueKind.String)
        {
            var id = msgIdProp.GetString();
            if (!string.IsNullOrEmpty(id)) return "msg:" + id;
        }

        if (root.TryGetProperty("requestId", out var reqProp) && reqProp.ValueKind == JsonValueKind.String)
        {
            var id = reqProp.GetString();
            if (!string.IsNullOrEmpty(id)) return "req:" + id;
        }

        if (root.TryGetProperty("request_id", out var reqSnakeProp) && reqSnakeProp.ValueKind == JsonValueKind.String)
        {
            var id = reqSnakeProp.GetString();
            if (!string.IsNullOrEmpty(id)) return "req:" + id;
        }

        if (root.TryGetProperty("id", out var idProp) && idProp.ValueKind == JsonValueKind.String)
        {
            var id = idProp.GetString();
            if (!string.IsNullOrEmpty(id)) return "id:" + id;
        }

        return null;
    }

    private static bool RecordBelongsToToday(JsonElement root, string todayKey, bool fileMtimeIsToday)
    {
        string[] fieldNames = { "timestamp", "created_at", "createdAt", "time", "ts" };
        foreach (var field in fieldNames)
        {
            if (root.TryGetProperty(field, out var prop) && TryParseRecordLocalDate(prop, out var localDate))
            {
                return string.Equals(localDate, todayKey, StringComparison.Ordinal);
            }
        }

        if (root.TryGetProperty("message", out var msgObj)
            && msgObj.ValueKind == JsonValueKind.Object
            && msgObj.TryGetProperty("timestamp", out var msgTs)
            && TryParseRecordLocalDate(msgTs, out var msgLocalDate))
        {
            return string.Equals(msgLocalDate, todayKey, StringComparison.Ordinal);
        }

        return fileMtimeIsToday;
    }

    private static bool TryParseRecordLocalDate(JsonElement prop, out string localDate)
    {
        localDate = string.Empty;
        if (prop.ValueKind == JsonValueKind.String)
        {
            var raw = prop.GetString()?.Trim();
            if (string.IsNullOrEmpty(raw)) return false;

            if (DateTimeOffset.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var dto))
            {
                localDate = FormatLocalDate(dto.ToLocalTime().DateTime);
                return true;
            }
            if (double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var numeric))
            {
                return TryEpochToLocalDate(numeric, out localDate);
            }
            return false;
        }

        if (prop.ValueKind == JsonValueKind.Number && prop.TryGetDouble(out var num))
        {
            return TryEpochToLocalDate(num, out localDate);
        }

        return false;
    }

    private static bool TryEpochToLocalDate(double raw, out string localDate)
    {
        localDate = string.Empty;
        try
        {
            if (raw > 1_000_000_000_000.0)
            {
                var dt = DateTimeOffset.FromUnixTimeMilliseconds((long)raw).ToLocalTime().DateTime;
                localDate = FormatLocalDate(dt);
                return true;
            }
            if (raw > 1_000_000_000.0)
            {
                var dt = DateTimeOffset.FromUnixTimeSeconds((long)raw).ToLocalTime().DateTime;
                localDate = FormatLocalDate(dt);
                return true;
            }
        }
        catch
        {
            // Ignore out-of-range epoch values
        }
        return false;
    }

    /// <summary>
    /// Extracts total tokens (input + output + cache_read + cache_creation / total_tokens)
    /// across WorkBuddy / OpenAI / Anthropic JSONL usage layouts without double-counting.
    /// </summary>
    private static long ExtractTokensFromRecord(JsonElement root)
    {
        if (TryGetUsageObject(root, "usage", out var topUsage))
        {
            long val = ExtractTokensFromUsageObject(topUsage);
            if (val > 0) return val;
        }

        if (root.TryGetProperty("message", out var msgObj) && msgObj.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(msgObj, "usage", out var msgUsage))
            {
                long val = ExtractTokensFromUsageObject(msgUsage);
                if (val > 0) return val;
            }
        }

        if (root.TryGetProperty("providerData", out var providerData) && providerData.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(providerData, "usage", out var pdUsage))
            {
                long val = ExtractTokensFromUsageObject(pdUsage);
                if (val > 0) return val;
            }
            if (TryGetUsageObject(providerData, "rawUsage", out var pdRawUsage))
            {
                long val = ExtractTokensFromUsageObject(pdRawUsage);
                if (val > 0) return val;
            }
        }

        if (root.TryGetProperty("_meta", out var metaObj) && metaObj.ValueKind == JsonValueKind.Object)
        {
            if (TryGetUsageObject(metaObj, "usage", out var metaUsage))
            {
                long val = ExtractTokensFromUsageObject(metaUsage);
                if (val > 0) return val;
            }
        }

        return ExtractTokensFromUsageObject(root);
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
            && !TryGetPositiveLong(usage, "inputTokens", out input)
            && !TryGetPositiveLong(usage, "prompt_tokens", out input))
        {
            TryGetPositiveLong(usage, "promptTokens", out input);
        }

        long output = 0;
        if (!TryGetPositiveLong(usage, "output_tokens", out output)
            && !TryGetPositiveLong(usage, "outputTokens", out output)
            && !TryGetPositiveLong(usage, "completion_tokens", out output))
        {
            TryGetPositiveLong(usage, "completionTokens", out output);
        }

        long cacheRead = 0;
        if (!TryGetPositiveLong(usage, "cache_read_input_tokens", out cacheRead)
            && !TryGetPositiveLong(usage, "cacheReadInputTokens", out cacheRead)
            && !TryGetPositiveLong(usage, "cached_tokens", out cacheRead))
        {
            TryGetPositiveLong(usage, "cachedTokens", out cacheRead);
        }

        long cacheCreate = 0;
        if (!TryGetPositiveLong(usage, "cache_creation_input_tokens", out cacheCreate))
        {
            TryGetPositiveLong(usage, "cacheCreationInputTokens", out cacheCreate);
        }

        return Math.Max(0, input + output + cacheRead + cacheCreate);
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
