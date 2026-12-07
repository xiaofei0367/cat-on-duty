using System.Net.Http;
using System.Reflection;
using System.Text.Json;

namespace CatOnDuty.Win;

public enum UpdateCheckStatus
{
    UpToDate,
    UpdateAvailable,
    Error
}

public sealed record UpdateCheckResult(
    UpdateCheckStatus Status,
    string CurrentVersion,
    string LatestVersion,
    string ReleaseUrl,
    string? ErrorMessage = null);

/// <summary>
/// 轻量手动检查更新：仅在用户点击「检查更新…」时向 GitHub 发起一次只读查询，平时绝不后台联网。
/// </summary>
public static class UpdateChecker
{
    public static string CurrentVersion { get; } = ReadAssemblyVersion();
    public const string RepoUrl = "https://github.com/xiaofei0367/cat-on-duty";
    public const string WorkBuddyUpdatePrompt =
        "帮我把电脑上的 Cat on Duty 从 https://github.com/xiaofei0367/cat-on-duty 拉取最新代码更新到最新版本，并重新编译启动。";

    private const string RawPackageJsonUrl =
        "https://raw.githubusercontent.com/xiaofei0367/cat-on-duty/main/package.json";
    private const string ReleasesApiUrl =
        "https://api.github.com/repos/xiaofei0367/cat-on-duty/releases/latest";

    private static readonly HttpClient Http = CreateHttpClient();

    private static string ReadAssemblyVersion()
    {
        var v = Assembly.GetExecutingAssembly().GetName().Version;
        if (v is null)
        {
            return "0.0.0";
        }

        var major = v.Major >= 0 ? v.Major : 0;
        var minor = v.Minor >= 0 ? v.Minor : 0;
        var build = v.Build >= 0 ? v.Build : 0;
        return $"{major}.{minor}.{build}";
    }

    private static HttpClient CreateHttpClient()
    {
        var client = new HttpClient
        {
            Timeout = TimeSpan.FromSeconds(6)
        };
        client.DefaultRequestHeaders.UserAgent.ParseAdd($"CatOnDuty-Win/{CurrentVersion}");
        client.DefaultRequestHeaders.CacheControl = new System.Net.Http.Headers.CacheControlHeaderValue
        {
            NoCache = true
        };
        return client;
    }

    public static async Task<UpdateCheckResult> CheckAsync(CancellationToken ct = default)
    {
        var currentDisplay = FormatDisplayVersion(CurrentVersion);

        // 1. Primary: main branch package.json
        try
        {
            using var resp = await Http.GetAsync(RawPackageJsonUrl, ct);
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync(ct);
                using var doc = JsonDocument.Parse(json);
                if (doc.RootElement.TryGetProperty("version", out var verProp)
                    && verProp.ValueKind == JsonValueKind.String)
                {
                    var latestRaw = verProp.GetString()?.Trim();
                    if (!string.IsNullOrEmpty(latestRaw))
                    {
                        var latestDisplay = FormatDisplayVersion(latestRaw);
                        var cmp = CompareVersions(latestRaw, CurrentVersion);
                        return new UpdateCheckResult(
                            cmp > 0 ? UpdateCheckStatus.UpdateAvailable : UpdateCheckStatus.UpToDate,
                            currentDisplay,
                            latestDisplay,
                            RepoUrl);
                    }
                }
            }
        }
        catch
        {
            // Fall through to GitHub Releases API
        }

        // 2. Fallback: GitHub Releases latest tag
        try
        {
            using var resp = await Http.GetAsync(ReleasesApiUrl, ct);
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync(ct);
                using var doc = JsonDocument.Parse(json);
                if (doc.RootElement.TryGetProperty("tag_name", out var tagProp)
                    && tagProp.ValueKind == JsonValueKind.String)
                {
                    var latestRaw = tagProp.GetString()?.Trim();
                    if (!string.IsNullOrEmpty(latestRaw))
                    {
                        var latestDisplay = FormatDisplayVersion(latestRaw);
                        var url = RepoUrl;
                        if (doc.RootElement.TryGetProperty("html_url", out var urlProp)
                            && urlProp.ValueKind == JsonValueKind.String)
                        {
                            var candidate = urlProp.GetString();
                            if (!string.IsNullOrEmpty(candidate) && candidate.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                            {
                                url = candidate;
                            }
                        }

                        var cmp = CompareVersions(latestRaw, CurrentVersion);
                        return new UpdateCheckResult(
                            cmp > 0 ? UpdateCheckStatus.UpdateAvailable : UpdateCheckStatus.UpToDate,
                            currentDisplay,
                            latestDisplay,
                            url);
                    }
                }
            }
        }
        catch
        {
            // Both endpoints unreachable
        }

        return new UpdateCheckResult(
            UpdateCheckStatus.Error,
            currentDisplay,
            currentDisplay,
            RepoUrl,
            "暂时无法连接到 GitHub，请检查网络或稍后再试。");
    }

    private static (int Major, int Minor, int Patch) ParseVersion(string raw)
    {
        var cleaned = raw.Trim().TrimStart('v', 'V');
        var dashIdx = cleaned.IndexOf('-');
        if (dashIdx >= 0) cleaned = cleaned[..dashIdx];

        var parts = cleaned.Split('.');
        int major = parts.Length > 0 && int.TryParse(parts[0], out var a) && a >= 0 ? a : 0;
        int minor = parts.Length > 1 && int.TryParse(parts[1], out var b) && b >= 0 ? b : 0;
        int patch = parts.Length > 2 && int.TryParse(parts[2], out var c) && c >= 0 ? c : 0;
        return (major, minor, patch);
    }

    private static int CompareVersions(string a, string b)
    {
        var pa = ParseVersion(a);
        var pb = ParseVersion(b);
        if (pa.Major != pb.Major) return pa.Major.CompareTo(pb.Major);
        if (pa.Minor != pb.Minor) return pa.Minor.CompareTo(pb.Minor);
        return pa.Patch.CompareTo(pb.Patch);
    }

    private static string FormatDisplayVersion(string raw)
    {
        var (major, minor, patch) = ParseVersion(raw);
        return patch > 0 ? $"{major}.{minor}.{patch}" : $"{major}.{minor}";
    }
}
