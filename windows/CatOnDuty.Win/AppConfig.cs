using System.Globalization;
using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace CatOnDuty.Win;

public sealed class AppConfig
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private static readonly JsonSerializerOptions CompactJsonOptions = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public string Toy { get; set; } = "yarn";
    public double Scale { get; set; } = 1.5;
    public string Theme { get; set; } = "dark";
    public bool GlassBackdrop { get; set; } = true;
    public int SleepAfterSec { get; set; } = 180;
    public double? WindowLeft { get; set; }
    public double? WindowTop { get; set; }

    [JsonIgnore]
    public static string ConfigFilePath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        "CatOnDuty",
        "config.json");

    public void Normalize()
    {
        Toy = Toy is "yarn" or "fish" or "butterfly" or "laser" or "paperplane"
            ? Toy
            : "yarn";
        Theme = Theme == "light" ? "light" : "dark";
        Scale = Scale switch
        {
            <= 1.25 => 1.0,
            >= 1.75 => 2.0,
            _ => 1.5
        };
        SleepAfterSec = SleepAfterSec is 15 or 60 or 180 or 300 ? SleepAfterSec : 180;
    }

    public static AppConfig Load()
    {
        try
        {
            var path = ConfigFilePath;
            if (File.Exists(path))
            {
                var json = File.ReadAllText(path);
                var cfg = JsonSerializer.Deserialize<AppConfig>(json, JsonOptions);
                if (cfg != null)
                {
                    cfg.Normalize();
                    return cfg;
                }
            }
        }
        catch
        {
            // Fall back to default configuration on read/parse error.
        }

        var defaults = new AppConfig();
        defaults.Normalize();
        return defaults;
    }

    public void Save()
    {
        try
        {
            Normalize();
            var path = ConfigFilePath;
            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir))
            {
                Directory.CreateDirectory(dir);
            }

            var json = JsonSerializer.Serialize(this, JsonOptions);
            File.WriteAllText(path, json);
        }
        catch
        {
            // Ignore transient persistence errors.
        }
    }

    public string BuildWidgetUrl()
    {
        Normalize();
        var scaleStr = Scale == Math.Truncate(Scale)
            ? ((int)Scale).ToString(CultureInfo.InvariantCulture)
            : Scale.ToString("0.#", CultureInfo.InvariantCulture);
        var glassStr = GlassBackdrop ? "1" : "0";
        return $"https://catonduty.local/index.html?widget=1&scale={scaleStr}&theme={Theme}&toy={Toy}&glass={glassStr}&sleepAfter={SleepAfterSec}";
    }

    public string ToHostConfigMessageJson()
    {
        Normalize();
        var msg = new
        {
            type = "config",
            payload = new
            {
                toy = Toy,
                scale = Scale,
                theme = Theme,
                glassBackdrop = GlassBackdrop,
                sleepAfterSec = SleepAfterSec
            }
        };
        return JsonSerializer.Serialize(msg, CompactJsonOptions);
    }
}
