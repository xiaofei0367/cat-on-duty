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
        totalTokens: 0
    )

    // Dynamic menu items synced in menuNeedsUpdate(_:)
    private var statusHeaderItem: NSMenuItem!
    private var petSummaryItem: NSMenuItem!
    private var petTokenItem: NSMenuItem!
    private var petGrowthToggleItem: NSMenuItem!
    private var breedItems: [String: NSMenuItem] = [:]
    private var themeAutoItem: NSMenuItem!
    private var themeDarkItem: NSMenuItem!
    private var themeLightItem: NSMenuItem!
    private var toyYarnItem: NSMenuItem!
    private var toyFishItem: NSMenuItem!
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
            return "WorkBuddy 干活燃脂中"
        }
        if lastSignal.workBuddyRunning {
            return "WorkBuddy 在线待命"
        }
        return "WorkBuddy 未运行"
    }

    private func refreshTooltip() {
        let pet = petStore.summary
        let wbText = formattedWorkBuddySummary()
        menuBarCat?.updateTooltip("Cat on Duty v5.2 — \(pet.formatMenuHeader()) · \(currentState.displayLabel) (\(wbText))")
    }

    // MARK: - Native Menu Bar Dropdown (NSMenu)

    private func setupMenu() {
        let m = NSMenu(title: "Cat on Duty")
        m.delegate = self

        statusHeaderItem = NSMenuItem(title: "Cat on Duty v5.2 · 启动中…", action: nil, keyEquivalent: "")
        statusHeaderItem.isEnabled = false
        m.addItem(statusHeaderItem)

        petSummaryItem = NSMenuItem(title: petStore.summary.formatMenuHeader(), action: nil, keyEquivalent: "")
        petSummaryItem.isEnabled = false
        m.addItem(petSummaryItem)

        m.addItem(.separator())

        // Cat Breed submenu (v5.2 4 polished breeds)
        let breedMenu = NSMenu()
        let breeds: [(id: String, label: String)] = [
            ("classic", "经典剪影（原版纯色）"),
            ("tuxedo", "奶牛猫（黑白礼服）"),
            ("orange", "大橘（暖橘虎斑）"),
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

        // Pet Growth submenu
        let growthMenu = NSMenu()
        petTokenItem = NSMenuItem(title: petStore.summary.formatTokenLine(), action: nil, keyEquivalent: "")
        petTokenItem.isEnabled = false
        growthMenu.addItem(petTokenItem)
        growthMenu.addItem(.separator())

        petGrowthToggleItem = makeItem("启用干活燃脂 / 摸鱼发福", action: #selector(handleTogglePetGrowth(_:)))
        growthMenu.addItem(petGrowthToggleItem)
        growthMenu.addItem(makeItem("重置标准体重 (4.20 kg)", action: #selector(handleResetWeight(_:))))

        let growthRoot = NSMenuItem(title: "桌宠养成", action: nil, keyEquivalent: "")
        growthRoot.submenu = growthMenu
        m.addItem(growthRoot)

        m.addItem(.separator())

        // Toy switcher
        let toyMenu = NSMenu()
        toyYarnItem = makeItem("毛线球 (Yarn)", action: #selector(handleSelectYarn(_:)))
        toyFishItem = makeItem("小鱼干 (Fish)", action: #selector(handleSelectFish(_:)))
        toyMenu.addItem(toyYarnItem)
        toyMenu.addItem(toyFishItem)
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
        let tokenLabel = lastSignal.totalTokens > 0 ? " · \(lastSignal.totalTokens) tok" : ""
        statusHeaderItem.title = "\(currentState.displayLabel) · \(wbLabel)\(tokenLabel)"

        let pet = petStore.summary
        petSummaryItem.title = "\(pet.formatMenuHeader()) · \(pet.breedLabel)"
        petTokenItem.title = pet.formatTokenLine()
        petGrowthToggleItem.state = pet.growthEnabled ? .on : .off

        for (breedId, item) in breedItems {
            item.state = (pet.breed == breedId) ? .on : .off
        }

        themeAutoItem.state = (settings.themeMode == .auto) ? .on : .off
        themeDarkItem.state = (settings.themeMode == .dark) ? .on : .off
        themeLightItem.state = (settings.themeMode == .light) ? .on : .off
        toyYarnItem.state = (settings.toy == .yarn) ? .on : .off
        toyFishItem.state = (settings.toy == .fish) ? .on : .off

        for (sec, item) in sleepItems {
            item.state = (settings.sleepAfterSec == sec) ? .on : .off
        }
    }

    // MARK: - Actions

    @objc private func handleSelectBreed(_ sender: NSMenuItem) {
        guard let breedId = sender.representedObject as? String else { return }
        menuBarCat?.pushPetAction(action: "setBreed", value: breedId)
    }

    @objc private func handleTogglePetGrowth(_ sender: NSMenuItem) {
        let nextEnabled = !petStore.summary.growthEnabled
        menuBarCat?.pushPetAction(action: "setGrowthEnabled", value: nextEnabled)
    }

    @objc private func handleResetWeight(_ sender: NSMenuItem) {
        menuBarCat?.pushPetAction(action: "resetWeight")
    }

    @objc private func handleSelectYarn(_ sender: NSMenuItem) {
        settings.toy = .yarn
        persistAndPushConfig()
    }

    @objc private func handleSelectFish(_ sender: NSMenuItem) {
        settings.toy = .fish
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
