import AppKit
import Foundation

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate, MenuBarCatControllerDelegate {
    private var settings = AppSettings.load()
    private let petStore = PetProfileStore()
    private var menuBarCat: MenuBarCatController?
    private var menu: NSMenu!
    private let monitor = WorkBuddyMonitor()
    private var appNapActivity: NSObjectProtocol?

    private var currentState: CatState = .idle
    private var hasHandledInitialReady = false
    private var lastSignal = HostSignalPayload(
        workBuddyRunning: false,
        isActive: false,
        tailType: .none,
        tokenDelta: 0,
        totalTokens: 0,
        todayTotalTokens: 0,
        todayDate: WorkBuddyMonitor.localDateString(for: Date())
    )

    // Dynamic menu items synced in menuNeedsUpdate(_:)
    private var statusHeaderItem: NSMenuItem!
    private var petSummaryItem: NSMenuItem!
    private var petTokenItem: NSMenuItem!
    private var renamePetItem: NSMenuItem!
    private var stageModeItems: [String: NSMenuItem] = [:]
    private var breedItems: [String: NSMenuItem] = [:]
    private var themeAutoItem: NSMenuItem!
    private var themeDarkItem: NSMenuItem!
    private var themeLightItem: NSMenuItem!
    private var toyItems: [WidgetToy: NSMenuItem] = [:]
    private var sleepItems: [Int: NSMenuItem] = [:]

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)

        // Prevent App Nap from throttling the live 60fps menu bar canvas or 350ms WorkBuddy monitor,
        // while still allowing normal Mac display and system sleep.
        appNapActivity = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiatedAllowingIdleSystemSleep],
            reason: "Cat on Duty live menu bar status lamp"
        )

        guard let distDir = resolveDistDirectory() else {
            showMissingDistAlert()
            NSApp.terminate(nil)
            return
        }

        setupMenu()

        let controller = MenuBarCatController(
            distDirectory: distDir,
            settings: settings,
            menu: menu
        )
        controller.delegate = self
        menuBarCat = controller

        monitor.onSignal = { [weak self] signal in
            guard let self = self else { return }
            self.lastSignal = signal
            self.menuBarCat?.pushSignal(signal)
            self.refreshTooltip()
        }
        monitor.start(intervalMs: 350)
    }

    func applicationWillTerminate(_ notification: Notification) {
        monitor.stop()
        if let activity = appNapActivity {
            ProcessInfo.processInfo.endActivity(activity)
            appNapActivity = nil
        }
        settings.save()
    }

    private func formattedWorkBuddySummary() -> String {
        if lastSignal.workBuddyRunning && lastSignal.isActive {
            return "WorkBuddy 干活中"
        }
        if lastSignal.workBuddyRunning {
            return "WorkBuddy 在线待命"
        }
        return "WorkBuddy 未运行"
    }

    private func effectivePetSummary() -> PetProfileSummary {
        let stored = petStore.summary
        let todayKey = WorkBuddyMonitor.localDateString(for: Date())
        if lastSignal.todayDate == todayKey {
            return stored.withTodayTokens(lastSignal.todayTotalTokens, date: todayKey)
        }
        return stored
    }

    private func refreshTooltip() {
        let pet = effectivePetSummary()
        let wbText = formattedWorkBuddySummary()
        menuBarCat?.updateTooltip("Cat on Duty v5.3.1 — \(pet.formatMenuHeader()) · \(pet.formatTokenLine()) · \(currentState.displayLabel) (\(wbText))")
    }

    // MARK: - Native Menu Bar Dropdown (NSMenu)

    private func setupMenu() {
        let m = NSMenu(title: "Cat on Duty")
        m.delegate = self

        statusHeaderItem = NSMenuItem(title: "Cat on Duty v5.3.1 · 启动中…", action: nil, keyEquivalent: "")
        statusHeaderItem.isEnabled = false
        m.addItem(statusHeaderItem)

        petSummaryItem = NSMenuItem(title: petStore.summary.formatMenuHeader(), action: nil, keyEquivalent: "")
        petSummaryItem.isEnabled = false
        m.addItem(petSummaryItem)

        petTokenItem = NSMenuItem(title: petStore.summary.formatTokenLine(), action: nil, keyEquivalent: "")
        petTokenItem.isEnabled = false
        m.addItem(petTokenItem)

        m.addItem(.separator())

        // Cat Breed submenu (v5.3.0 3 finalized breeds)
        let breedMenu = NSMenu()
        let breeds: [(id: String, label: String)] = [
            ("classic", "经典剪影（原版纯色）"),
            ("tuxedo", "奶牛猫（黑白礼服）"),
            ("calico", "三花（奶白橘黑）"),
        ]
        for entry in breeds {
            let item = makeItem(entry.label, action: #selector(handleSelectBreed(_:)))
            item.representedObject = entry.id
            breedItems[entry.id] = item
            breedMenu.addItem(item)
        }
        let breedRoot = NSMenuItem(title: "品种花色", action: nil, keyEquivalent: "")
        breedRoot.submenu = breedMenu
        m.addItem(breedRoot)

        renamePetItem = makeItem("给小猫取名…", action: #selector(handleRenamePet(_:)))
        m.addItem(renamePetItem)

        // Stage Mode submenu (v5.3.1 Auto Daily Feeding vs Manual Lv.1 / Lv.2 / Lv.3)
        let stageMenu = NSMenu()
        let stageModes: [(id: String, label: String)] = [
            ("auto", "自动养成（按今日 Token 长胖）"),
            ("1", "手动：Lv.1 小奶猫"),
            ("2", "手动：Lv.2 标准成年猫"),
            ("3", "手动：Lv.3 糯米大猫球"),
        ]
        stageModeItems.removeAll()
        for entry in stageModes {
            let item = makeItem(entry.label, action: #selector(handleSelectStageMode(_:)))
            item.representedObject = entry.id
            stageModeItems[entry.id] = item
            stageMenu.addItem(item)
        }
        let stageRoot = NSMenuItem(title: "体型形态", action: nil, keyEquivalent: "")
        stageRoot.submenu = stageMenu
        m.addItem(stageRoot)

        m.addItem(.separator())

        // Toy switcher (7 chasing toys)
        let toyMenu = NSMenu()
        toyItems.removeAll()
        for toy in WidgetToy.allCases {
            let item = makeItem(toy.menuTitle, action: #selector(handleSelectToy(_:)))
            item.representedObject = toy.rawValue
            toyItems[toy] = item
            toyMenu.addItem(item)
        }
        let toyRoot = NSMenuItem(title: "追逐玩具", action: nil, keyEquivalent: "")
        toyRoot.submenu = toyMenu
        m.addItem(toyRoot)

        // Menu bar appearance / cat color
        let themeMenu = NSMenu()
        themeAutoItem = makeItem("跟随菜单栏自动", action: #selector(handleSelectAutoTheme(_:)))
        themeDarkItem = makeItem("白色小猫（深色菜单栏）", action: #selector(handleSelectDarkTheme(_:)))
        themeLightItem = makeItem("黑色小猫（浅色菜单栏）", action: #selector(handleSelectLightTheme(_:)))
        themeMenu.addItem(themeAutoItem)
        themeMenu.addItem(themeDarkItem)
        themeMenu.addItem(themeLightItem)
        let themeRoot = NSMenuItem(title: "小猫配色", action: nil, keyEquivalent: "")
        themeRoot.submenu = themeMenu
        m.addItem(themeRoot)

        // Sleep after duration
        let sleepMenu = NSMenu()
        for (sec, label) in [
            (15, "15 秒（快速预览）"),
            (60, "60 秒（1 分钟）"),
            (180, "180 秒（默认 3 分钟）"),
            (300, "300 秒（5 分钟）"),
        ] {
            let item = makeItem(label, action: #selector(handleSelectSleepAfter(_:)))
            item.tag = sec
            sleepItems[sec] = item
            sleepMenu.addItem(item)
        }
        let sleepRoot = NSMenuItem(title: "久闲入睡时长", action: nil, keyEquivalent: "")
        sleepRoot.submenu = sleepMenu
        m.addItem(sleepRoot)

        m.addItem(.separator())

        // Manual stretch preview triggers
        let testMenu = NSMenu()
        testMenu.addItem(makeItem("预览：伸懒腰 → 蹲坐", action: #selector(handleTestStretchSit(_:))))
        testMenu.addItem(makeItem("预览：伸懒腰 → 趴睡", action: #selector(handleTestStretchSleep(_:))))
        let testRoot = NSMenuItem(title: "动画测试", action: nil, keyEquivalent: "")
        testRoot.submenu = testMenu
        m.addItem(testRoot)

        m.addItem(.separator())

        m.addItem(makeItem("检查更新…", action: #selector(handleCheckForUpdates(_:))))
        m.addItem(makeItem("退出 Cat on Duty", action: #selector(handleQuit(_:)), key: "q"))

        menu = m
    }

    private func makeItem(_ title: String, action: Selector, key: String = "") -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
        item.target = self
        return item
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        let wbLabel = formattedWorkBuddySummary()
        statusHeaderItem.title = "\(currentState.displayLabel) · \(wbLabel)"

        let pet = effectivePetSummary()
        petSummaryItem.title = pet.formatMenuHeader()
        petTokenItem.title = pet.formatTokenLine()

        let activeStageKey = pet.growthEnabled ? "auto" : "\(pet.manualStage)"
        for (modeKey, item) in stageModeItems {
            item.state = (modeKey == activeStageKey) ? .on : .off
        }

        for (breedId, item) in breedItems {
            item.state = (pet.breed == breedId) ? .on : .off
        }

        themeAutoItem.state = (settings.themeMode == .auto) ? .on : .off
        themeDarkItem.state = (settings.themeMode == .dark) ? .on : .off
        themeLightItem.state = (settings.themeMode == .light) ? .on : .off
        for (toy, item) in toyItems {
            item.state = (settings.toy == toy) ? .on : .off
        }

        for (sec, item) in sleepItems {
            item.state = (settings.sleepAfterSec == sec) ? .on : .off
        }
    }

    // MARK: - Actions

    @objc private func handleSelectBreed(_ sender: NSMenuItem) {
        guard let breedId = sender.representedObject as? String else { return }
        menuBarCat?.pushPetAction(action: "setBreed", value: breedId)
    }

    @objc private func handleRenamePet(_ sender: NSMenuItem) {
        NSApp.activate(ignoringOtherApps: true)

        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = "给小猫取个名字"
        alert.informativeText = "最多 12 个字，留空将恢复默认名字「小煤球」。"
        alert.addButton(withTitle: "保存")
        alert.addButton(withTitle: "取消")

        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 240, height: 24))
        input.placeholderString = "小煤球"
        input.stringValue = petStore.summary.petName
        alert.accessoryView = input
        alert.window.initialFirstResponder = input

        if alert.runModal() == .alertFirstButtonReturn {
            let trimmed = input.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            let finalName = trimmed.isEmpty ? "小煤球" : String(trimmed.prefix(12))
            menuBarCat?.pushPetAction(action: "setName", value: finalName)
        }
    }

    @objc private func handleSelectStageMode(_ sender: NSMenuItem) {
        guard let modeKey = sender.representedObject as? String else { return }
        if modeKey == "auto" {
            menuBarCat?.pushPetAction(action: "setStageMode", value: "auto")
        } else if let stage = Int(modeKey) {
            menuBarCat?.pushPetAction(action: "setStageMode", value: stage)
        }
    }

    @objc private func handleSelectToy(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String,
              let toy = WidgetToy(rawValue: raw) else { return }
        settings.toy = toy
        persistAndPushConfig()
    }

    @objc private func handleSelectAutoTheme(_ sender: NSMenuItem) {
        settings.themeMode = .auto
        persistAndPushConfig()
    }

    @objc private func handleSelectDarkTheme(_ sender: NSMenuItem) {
        settings.themeMode = .dark
        persistAndPushConfig()
    }

    @objc private func handleSelectLightTheme(_ sender: NSMenuItem) {
        settings.themeMode = .light
        persistAndPushConfig()
    }

    @objc private func handleSelectSleepAfter(_ sender: NSMenuItem) {
        settings.sleepAfterSec = sender.tag
        persistAndPushConfig()
    }

    @objc private func handleTestStretchSit(_ sender: NSMenuItem) {
        menuBarCat?.triggerStretch(target: "sit")
    }

    @objc private func handleTestStretchSleep(_ sender: NSMenuItem) {
        menuBarCat?.triggerStretch(target: "sleep")
    }

    @objc private func handleCheckForUpdates(_ sender: NSMenuItem) {
        checkForUpdatesManually()
    }

    @objc private func handleQuit(_ sender: NSMenuItem) {
        NSApp.terminate(nil)
    }

    private func persistAndPushConfig() {
        settings.save()
        let isDark = menuBarCat?.isMenuBarDark ?? true
        menuBarCat?.pushConfig(settings.hostConfigPayload(isMenuBarDark: isDark))
    }

    // MARK: - MenuBarCatControllerDelegate

    func menuBarCatDidBecomeReady(_ controller: MenuBarCatController, version: String) {
        guard !hasHandledInitialReady else { return }
        hasHandledInitialReady = true
        if let profileMessage = petStore.buildHostPetProfileMessageJSON() {
            controller.pushRawJSONMessage(profileMessage)
        }
        monitor.triggerImmediatePoll()
        refreshTooltip()
    }

    func menuBarCat(_ controller: MenuBarCatController, didUpdateState state: CatState, width: CGFloat) {
        currentState = state
        refreshTooltip()
    }

    func menuBarCat(_ controller: MenuBarCatController, didChangeMenuBarAppearance isDark: Bool) {
        if settings.themeMode == .auto {
            controller.pushConfig(settings.hostConfigPayload(isMenuBarDark: isDark))
        }
    }

    func menuBarCat(_ controller: MenuBarCatController, didSyncPetProfile payload: [String: Any]) {
        petStore.save(payloadDict: payload)
        refreshTooltip()
    }

    // MARK: - Lightweight Manual Update Check (On-Demand Only)

    private var isCheckingUpdates = false

    private func checkForUpdatesManually() {
        guard !isCheckingUpdates else { return }
        isCheckingUpdates = true

        let currentRaw = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "5.3.1"
        let currentDisplay = Self.formatDisplayVersion(currentRaw)
        let repoURL = "https://github.com/xiaofei0367/cat-on-duty"
        let workBuddyPrompt = "帮我把电脑上的 Cat on Duty 从 \(repoURL) 拉取最新代码更新到最新版本，并重新编译启动。"

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 6
        config.timeoutIntervalForResource = 6
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        let session = URLSession(configuration: config)

        func finishOnMain(_ block: @escaping () -> Void) {
            DispatchQueue.main.async { [weak self] in
                self?.isCheckingUpdates = false
                block()
            }
        }

        func presentResult(latestRaw: String, releaseURLString: String) {
            let latestDisplay = Self.formatDisplayVersion(latestRaw)
            let isNewer = Self.compareVersions(latestRaw, currentRaw) > 0

            finishOnMain {
                NSApp.activate(ignoringOtherApps: true)
                let alert = NSAlert()
                if isNewer {
                    alert.alertStyle = .informational
                    alert.messageText = "发现新版本 v\(latestDisplay)（当前 v\(currentDisplay)）"
                    alert.informativeText = "可打开 GitHub 查看最新版本，或复制升级口令直接发给 WorkBuddy 帮你自动更新。"
                    alert.addButton(withTitle: "复制 WorkBuddy 升级口令")
                    alert.addButton(withTitle: "打开 GitHub")
                    alert.addButton(withTitle: "稍后")
                    let response = alert.runModal()
                    if response == .alertFirstButtonReturn {
                        let pb = NSPasteboard.general
                        pb.clearContents()
                        pb.setString(workBuddyPrompt, forType: .string)
                    } else if response == .alertSecondButtonReturn,
                              let url = URL(string: releaseURLString) {
                        NSWorkspace.shared.open(url)
                    }
                } else {
                    alert.alertStyle = .informational
                    alert.messageText = "当前已是最新版本 v\(currentDisplay)"
                    alert.informativeText = "你正在使用的是 GitHub 上的最新版，无需更新。"
                    alert.addButton(withTitle: "好")
                    alert.runModal()
                }
            }
        }

        func presentError() {
            finishOnMain {
                NSApp.activate(ignoringOtherApps: true)
                let alert = NSAlert()
                alert.alertStyle = .warning
                alert.messageText = "暂时无法检查更新"
                alert.informativeText = "无法连接到 GitHub，请检查网络后重试，或手动打开仓库查看。"
                alert.addButton(withTitle: "好")
                alert.addButton(withTitle: "打开 GitHub")
                if alert.runModal() == .alertSecondButtonReturn,
                   let url = URL(string: repoURL) {
                    NSWorkspace.shared.open(url)
                }
            }
        }

        func checkFallbackReleaseAPI() {
            guard let relURL = URL(string: "https://api.github.com/repos/xiaofei0367/cat-on-duty/releases/latest") else {
                presentError()
                return
            }
            var req = URLRequest(url: relURL)
            req.setValue("CatOnDuty-Mac/5.3.1", forHTTPHeaderField: "User-Agent")
            session.dataTask(with: req) { data, response, _ in
                if let http = response as? HTTPURLResponse,
                   (200..<300).contains(http.statusCode),
                   let data = data,
                   let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                   let tag = obj["tag_name"] as? String,
                   !tag.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    let htmlURL = (obj["html_url"] as? String) ?? repoURL
                    presentResult(latestRaw: tag, releaseURLString: htmlURL)
                } else {
                    presentError()
                }
            }.resume()
        }

        guard let pkgURL = URL(string: "https://raw.githubusercontent.com/xiaofei0367/cat-on-duty/main/package.json") else {
            checkFallbackReleaseAPI()
            return
        }
        var req = URLRequest(url: pkgURL)
        req.setValue("CatOnDuty-Mac/5.3.1", forHTTPHeaderField: "User-Agent")
        session.dataTask(with: req) { data, response, _ in
            if let http = response as? HTTPURLResponse,
               (200..<300).contains(http.statusCode),
               let data = data,
               let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let version = obj["version"] as? String,
               !version.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                presentResult(latestRaw: version, releaseURLString: repoURL)
            } else {
                checkFallbackReleaseAPI()
            }
        }.resume()
    }

    private static func parseVersion(_ raw: String) -> (Int, Int, Int) {
        var cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("v") || cleaned.hasPrefix("V") {
            cleaned.removeFirst()
        }
        if let dash = cleaned.firstIndex(of: "-") {
            cleaned = String(cleaned[..<dash])
        }
        let parts = cleaned.split(separator: ".").map { max(0, Int($0) ?? 0) }
        return (
            parts.count > 0 ? parts[0] : 0,
            parts.count > 1 ? parts[1] : 0,
            parts.count > 2 ? parts[2] : 0
        )
    }

    private static func compareVersions(_ a: String, _ b: String) -> Int {
        let pa = parseVersion(a)
        let pb = parseVersion(b)
        if pa.0 != pb.0 { return pa.0 - pb.0 }
        if pa.1 != pb.1 { return pa.1 - pb.1 }
        return pa.2 - pb.2
    }

    private static func formatDisplayVersion(_ raw: String) -> String {
        let p = parseVersion(raw)
        return p.2 > 0 ? "\(p.0).\(p.1).\(p.2)" : "\(p.0).\(p.1)"
    }

    // MARK: - Error Alert

    private func showMissingDistAlert() {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = "未找到前端构建产物 dist/"
        alert.informativeText = "请先在项目根目录运行 npm run build，或通过 macos/build_mac.sh 重新打包 Cat on Duty.app（也可通过环境变量 CAT_ON_DUTY_DIST 指定 dist 目录）。"
        alert.addButton(withTitle: "好")
        alert.runModal()
    }
}
