import Foundation

enum WidgetTheme: String, Codable {
    case dark
    case light
}

enum MenuBarThemeMode: String, Codable {
    case auto
    case dark
    case light
}

enum WidgetToy: String, Codable, CaseIterable {
    case yarn
    case fish
    case butterfly
    case laser
    case paperplane

    var menuTitle: String {
        switch self {
        case .yarn: return "毛线球 (Yarn)"
        case .fish: return "小鱼干 (Fish)"
        case .butterfly: return "蝴蝶 (Butterfly)"
        case .laser: return "激光绿点 (Green Laser)"
        case .paperplane: return "纸飞机 (Paper Plane)"
        }
    }
}

enum TailType: String, Codable {
    case toolRunning
    case justSent
    case msgDone
    case none
}

enum CatState: String, Codable {
    case busy
    case stretchToSit
    case idle
    case stretchToSleep
    case sleep

    var displayLabel: String {
        switch self {
        case .busy: return "工作中（奔跑追玩具）"
        case .stretchToSit: return "任务完成（伸懒腰坐下）"
        case .idle: return "待命中（蹲坐守玩具）"
        case .stretchToSleep: return "久闲入睡（伸懒腰趴下）"
        case .sleep: return "休眠中（趴睡）"
        }
    }
}

struct HostSignalPayload: Codable, Equatable {
    let workBuddyRunning: Bool
    let isActive: Bool
    let tailType: TailType
    let tokenDelta: Int64
    let totalTokens: Int64
    let todayTotalTokens: Int64
    let todayDate: String
}

struct HostConfigPayload: Codable, Equatable {
    let theme: WidgetTheme
    let toy: WidgetToy
    let scale: Double
    let glassBackdrop: Bool
    let sleepAfterSec: Int
}

struct AppSettings: Codable {
    var themeMode: MenuBarThemeMode = .auto
    var toy: WidgetToy = .yarn
    var sleepAfterSec: Int = 180

    private static let storageKey = "com.catonduty.mac.menubar.settings.v51"

    init() {}

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        themeMode = (try? container.decodeIfPresent(MenuBarThemeMode.self, forKey: .themeMode)) ?? .auto
        toy = (try? container.decodeIfPresent(WidgetToy.self, forKey: .toy)) ?? .yarn
        sleepAfterSec = (try? container.decodeIfPresent(Int.self, forKey: .sleepAfterSec)) ?? 180
    }

    static func load() -> AppSettings {
        guard let data = UserDefaults.standard.data(forKey: storageKey),
              var decoded = try? JSONDecoder().decode(AppSettings.self, from: data) else {
            return AppSettings()
        }
        if ![15, 60, 180, 300].contains(decoded.sleepAfterSec) {
            decoded.sleepAfterSec = 180
        }
        return decoded
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) {
            UserDefaults.standard.set(data, forKey: Self.storageKey)
        }
    }

    func resolvedTheme(isMenuBarDark: Bool) -> WidgetTheme {
        switch themeMode {
        case .auto: return isMenuBarDark ? .dark : .light
        case .dark: return .dark
        case .light: return .light
        }
    }

    func hostConfigPayload(isMenuBarDark: Bool) -> HostConfigPayload {
        HostConfigPayload(
            theme: resolvedTheme(isMenuBarDark: isMenuBarDark),
            toy: toy,
            scale: 1.0,
            glassBackdrop: false,
            sleepAfterSec: sleepAfterSec
        )
    }

    /// Builds the menu-bar widget URL sharing the exact same `dist/index.html?widget=1`
    /// engine as Windows (`menubar=1&scale=1&glass=0` for 1:1 native macOS menu bar fit;
    /// URL uses `sleepAfter`, whereas runtime config messages use `sleepAfterSec`).
    func menuBarWidgetURL(isMenuBarDark: Bool, scheme: String = "catonduty", host: String = "app") -> URL {
        var components = URLComponents()
        components.scheme = scheme
        components.host = host
        components.path = "/index.html"
        components.queryItems = [
            URLQueryItem(name: "widget", value: "1"),
            URLQueryItem(name: "menubar", value: "1"),
            URLQueryItem(name: "scale", value: "1"),
            URLQueryItem(name: "theme", value: resolvedTheme(isMenuBarDark: isMenuBarDark).rawValue),
            URLQueryItem(name: "toy", value: toy.rawValue),
            URLQueryItem(name: "glass", value: "0"),
            URLQueryItem(name: "sleepAfter", value: String(sleepAfterSec)),
        ]
        return components.url!
    }
}

/// Three-tier dist/ directory resolver (mirrors Windows ResolveDistPath — zero hardcoded paths):
/// 1. `CAT_ON_DUTY_DIST` environment variable override
/// 2. Bundled `Cat on Duty.app/Contents/Resources/dist`
/// 3. Walk upward from executable path and current working directory looking for `dist/index.html`
func resolveDistDirectory() -> URL? {
    let fm = FileManager.default

    func isValidDist(_ url: URL) -> Bool {
        let indexURL = url.appendingPathComponent("index.html")
        return fm.fileExists(atPath: indexURL.path)
    }

    // Tier 1: explicit env var
    if let envPath = ProcessInfo.processInfo.environment["CAT_ON_DUTY_DIST"], !envPath.isEmpty {
        let expanded = (envPath as NSString).expandingTildeInPath
        let url = URL(fileURLWithPath: expanded, isDirectory: true).standardizedFileURL
        if isValidDist(url) {
            return url
        }
    }

    // Tier 2: inside .app bundle Resources/dist
    if let resourceURL = Bundle.main.resourceURL {
        let bundledDist = resourceURL.appendingPathComponent("dist", isDirectory: true).standardizedFileURL
        if isValidDist(bundledDist) {
            return bundledDist
        }
    }

    // Tier 3: walk up from executable directory and CWD
    var searchRoots: [URL] = []
    if let execURL = Bundle.main.executableURL {
        searchRoots.append(execURL.deletingLastPathComponent())
    }
    searchRoots.append(URL(fileURLWithPath: fm.currentDirectoryPath, isDirectory: true))

    for root in searchRoots {
        var current = root.standardizedFileURL
        for _ in 0..<6 {
            let candidate = current.appendingPathComponent("dist", isDirectory: true)
            if isValidDist(candidate) {
                return candidate
            }
            let parent = current.deletingLastPathComponent()
            if parent.path == current.path { break }
            current = parent
        }
    }

    return nil
}
