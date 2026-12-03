using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;

namespace CatOnDuty.Win;

public sealed class PetProfileSummary
{
    public const long Stage2ThresholdTokens = 20_000_000L;
    public const long Stage3ThresholdTokens = 100_000_000L;

    public string PetName { get; set; } = "小煤球";
    public string Breed { get; set; } = "classic";
    public bool GrowthEnabled { get; set; } = true;
    public int ManualStage { get; set; } = 2;
    public long TodayTokens { get; set; }
    public long TotalTokensAllTime { get; set; }
    public string TodayDate { get; set; } = SignalMonitor.FormatLocalDate(DateTime.Now);

    public int Stage => !GrowthEnabled
        ? ManualStage
        : TodayTokens < Stage2ThresholdTokens
            ? 1
            : TodayTokens < Stage3ThresholdTokens
                ? 2
                : 3;

    public string StageTitle => Stage switch
    {
        1 => "小奶猫",
        2 => "标准成年猫",
        _ => "糯米大猫球"
    };

    public string BreedDisplayName => Breed switch
    {
        "tuxedo" => "奶牛猫",
        "calico" => "三花",
        _ => "经典剪影"
    };

    public PetProfileSummary WithTodayTokens(long todayTokens, string todayDate)
    {
        long safeTokens = Math.Max(0, todayTokens);
        return new PetProfileSummary
        {
            PetName = PetName,
            Breed = Breed,
            GrowthEnabled = GrowthEnabled,
            ManualStage = ManualStage,
            TodayTokens = safeTokens,
            TotalTokensAllTime = Math.Max(TotalTokensAllTime, safeTokens),
            TodayDate = todayDate
        };
    }

    public string FormatMenuHeader()
    {
        string modeSuffix = GrowthEnabled ? "" : "（手动档）";
        return $"{PetName} · {BreedDisplayName} · Lv.{Stage} {StageTitle}{modeSuffix}";
    }

    public string FormatTokenLine()
    {
        if (!GrowthEnabled)
        {
            return $"手动固定 Lv.{Stage} {StageTitle}（今日已用 {FormatTokens(TodayTokens)}）";
        }

        string targetHint = TodayTokens < Stage2ThresholdTokens
            ? "距成年 20M"
            : TodayTokens < Stage3ThresholdTokens
                ? "距大猫球 100M"
                : "已满格";

        return $"今日投喂 {FormatTokens(TodayTokens)}（{targetHint} · 00:00 重置）";
    }

    public static string FormatTokens(long tokens)
    {
        long safe = Math.Max(0, tokens);
        if (safe >= 1_000_000) return (safe / 1_000_000.0).ToString("0.0", CultureInfo.InvariantCulture) + "M";
        if (safe >= 1_000) return (safe / 1_000.0).ToString("0.0", CultureInfo.InvariantCulture) + "k";
        return safe.ToString(CultureInfo.InvariantCulture);
    }
}

/// <summary>
/// Atomic local persistence for the v5.3.0 electronic pet profile
/// (%APPDATA%\CatOnDuty\pet-profile.json). The React engine remains the sole
/// authority for growth math; the native host only stores/replays the JSON blob
/// and extracts display metadata for menus.
/// </summary>
public sealed class PetProfileStore
{
    private static readonly UTF8Encoding Utf8NoBom = new(encoderShouldEmitUTF8Identifier: false);
    private static readonly JsonSerializerOptions CompactJsonOptions = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly object _ioLock = new();

    public static string ProfileFilePath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        "CatOnDuty",
        "pet-profile.json");

    public PetProfileSummary Summary { get; private set; } = new();

    public PetProfileStore()
    {
        LoadSummaryFromDisk();
    }

    public string? LoadRawProfileJson()
    {
        lock (_ioLock)
        {
            try
            {
                var path = ProfileFilePath;
                if (!File.Exists(path))
                {
                    return null;
                }

                var raw = File.ReadAllText(path, Utf8NoBom);
                if (string.IsNullOrWhiteSpace(raw))
                {
                    return null;
                }

                using var doc = JsonDocument.Parse(raw);
                if (doc.RootElement.ValueKind != JsonValueKind.Object)
                {
                    return null;
                }

                Summary = ParseSummary(doc.RootElement);
                return raw;
            }
            catch (Exception ex)
            {
                CrashLogger.LogRuntime($"PetProfileStore.Load warning: {ex.Message}");
                return null;
            }
        }
    }

    public void SaveFromPayloadElement(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        lock (_ioLock)
        {
            try
            {
                Summary = ParseSummary(payload);

                var path = ProfileFilePath;
                var dir = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(dir))
                {
                    Directory.CreateDirectory(dir);
                }

                var rawJson = payload.GetRawText();
                var tmpPath = path + ".tmp";
                File.WriteAllText(tmpPath, rawJson, Utf8NoBom);
                File.Move(tmpPath, path, overwrite: true);
            }
            catch (Exception ex)
            {
                CrashLogger.LogRuntime($"PetProfileStore.Save warning: {ex.Message}");
            }
        }
    }

    public string? BuildHostPetProfileMessageJson()
    {
        var raw = LoadRawProfileJson();
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        return $"{{\"type\":\"petProfile\",\"payload\":{raw}}}";
    }

    public static string BuildPetActionMessageJson(string action, object? value = null)
    {
        var msg = new
        {
            type = "petAction",
            action,
            value
        };
        return JsonSerializer.Serialize(msg, CompactJsonOptions);
    }

    private void LoadSummaryFromDisk()
    {
        _ = LoadRawProfileJson();
    }

    private static PetProfileSummary ParseSummary(JsonElement obj)
    {
        var todayKey = SignalMonitor.FormatLocalDate(DateTime.Now);
        var s = new PetProfileSummary { TodayDate = todayKey };

        if (obj.TryGetProperty("petName", out var nameProp) && nameProp.ValueKind == JsonValueKind.String)
        {
            var name = nameProp.GetString()?.Trim();
            if (!string.IsNullOrEmpty(name))
            {
                s.PetName = name;
            }
        }

        // v5.3.0: orange temporarily retired; legacy 'orange' falls back to 'classic'
        if (obj.TryGetProperty("breed", out var breedProp) && breedProp.ValueKind == JsonValueKind.String)
        {
            var breed = breedProp.GetString()?.Trim();
            if (breed is "classic" or "tuxedo" or "calico")
            {
                s.Breed = breed;
            }
        }

        if (obj.TryGetProperty("growthEnabled", out var geProp)
            && (geProp.ValueKind == JsonValueKind.True || geProp.ValueKind == JsonValueKind.False))
        {
            s.GrowthEnabled = geProp.GetBoolean();
        }

        if (TryGetLong(obj, "manualStage", out var rawManual) && rawManual is >= 1 and <= 3)
        {
            s.ManualStage = (int)rawManual;
        }

        string storedDate = todayKey;
        if (obj.TryGetProperty("todayDate", out var dateProp) && dateProp.ValueKind == JsonValueKind.String)
        {
            var d = dateProp.GetString()?.Trim();
            if (!string.IsNullOrEmpty(d))
            {
                storedDate = d;
            }
        }

        long rawToday = 0;
        if (TryGetLong(obj, "todayTokens", out var v2Today))
        {
            rawToday = v2Today;
        }
        else if (TryGetLong(obj, "todayTokensBurned", out var v1Today))
        {
            rawToday = v1Today;
        }

        s.TodayTokens = string.Equals(storedDate, todayKey, StringComparison.Ordinal)
            ? Math.Max(0, rawToday)
            : 0;

        long rawAllTime = 0;
        if (TryGetLong(obj, "totalTokensAllTime", out var v2Total))
        {
            rawAllTime = v2Total;
        }
        else if (TryGetLong(obj, "totalTokensBurned", out var v1Total))
        {
            rawAllTime = v1Total;
        }

        s.TotalTokensAllTime = Math.Max(s.TodayTokens, Math.Max(0, rawAllTime));

        return s;
    }

    private static bool TryGetLong(JsonElement obj, string propName, out long value)
    {
        if (obj.TryGetProperty(propName, out var prop) && prop.ValueKind == JsonValueKind.Number)
        {
            if (prop.TryGetInt64(out var l))
            {
                value = l;
                return true;
            }
            if (prop.TryGetDouble(out var d))
            {
                value = (long)Math.Round(d);
                return true;
            }
        }
        value = 0;
        return false;
    }
}
