using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;

namespace CatOnDuty.Win;

public sealed class PetProfileSummary
{
    public string PetName { get; set; } = "小煤球";
    public string Breed { get; set; } = "classic";
    public double WeightKg { get; set; } = 4.2;
    public bool GrowthEnabled { get; set; } = true;
    public long TodayTokensBurned { get; set; }
    public long TotalTokensBurned { get; set; }

    public int Stage => WeightKg < 4.0 ? 1 : WeightKg < 5.8 ? 2 : 3;

    public string StageTitle => Stage switch
    {
        1 => "小奶猫",
        2 => "标准形态",
        _ => "糯米大猫球"
    };

    public string BreedDisplayName => Breed switch
    {
        "tuxedo" => "奶牛猫",
        "orange" => "大橘",
        "calico" => "三花",
        _ => "经典剪影"
    };

    public string FormatMenuHeader()
    {
        var weightStr = WeightKg.ToString("0.00", CultureInfo.InvariantCulture);
        return $"{PetName} · {weightStr} kg · Lv.{Stage} {StageTitle}";
    }

    public string FormatTokenLine()
    {
        return $"今日燃脂 {FormatTokens(TodayTokensBurned)} · 累计 {FormatTokens(TotalTokensBurned)} Tokens";
    }

    private static string FormatTokens(long tokens)
    {
        if (tokens >= 1_000_000) return (tokens / 1_000_000.0).ToString("0.00", CultureInfo.InvariantCulture) + "M";
        if (tokens >= 1_000) return (tokens / 1_000.0).ToString("0.0", CultureInfo.InvariantCulture) + "K";
        return tokens.ToString(CultureInfo.InvariantCulture);
    }
}

/// <summary>
/// Atomic local persistence for the v5.2 electronic pet profile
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
        var s = new PetProfileSummary();

        if (obj.TryGetProperty("petName", out var nameProp) && nameProp.ValueKind == JsonValueKind.String)
        {
            var name = nameProp.GetString()?.Trim();
            if (!string.IsNullOrEmpty(name))
            {
                s.PetName = name;
            }
        }

        if (obj.TryGetProperty("breed", out var breedProp) && breedProp.ValueKind == JsonValueKind.String)
        {
            var breed = breedProp.GetString()?.Trim();
            if (breed is "classic" or "tuxedo" or "orange" or "calico")
            {
                s.Breed = breed;
            }
        }

        if (obj.TryGetProperty("weightKg", out var weightProp) && weightProp.ValueKind == JsonValueKind.Number
            && weightProp.TryGetDouble(out var weight))
        {
            s.WeightKg = Math.Clamp(weight, 3.0, 9.0);
        }

        if (obj.TryGetProperty("growthEnabled", out var geProp)
            && (geProp.ValueKind == JsonValueKind.True || geProp.ValueKind == JsonValueKind.False))
        {
            s.GrowthEnabled = geProp.GetBoolean();
        }

        if (obj.TryGetProperty("todayTokensBurned", out var todayProp) && todayProp.ValueKind == JsonValueKind.Number
            && todayProp.TryGetInt64(out var todayTokens))
        {
            s.TodayTokensBurned = Math.Max(0, todayTokens);
        }

        if (obj.TryGetProperty("totalTokensBurned", out var totalProp) && totalProp.ValueKind == JsonValueKind.Number
            && totalProp.TryGetInt64(out var totalTokens))
        {
            s.TotalTokensBurned = Math.Max(0, totalTokens);
        }

        return s;
    }
}
