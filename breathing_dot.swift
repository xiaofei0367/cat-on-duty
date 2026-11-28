import Cocoa
import AppKit
import Foundation
import ImageIO

// 状态感知工作灯 v5.0 (Q版萌猫精灵图 + 极简黑白模板风 + 绿/黄状态小灯)
//  跟随 WorkBuddy:
//    - 干活中 (busy, 56x18pt)  : 6帧奔跑Q版萌猫追毛线球(或小鱼干)
//    - 完成瞬间 (flash, 28x18pt): 快闪3下提醒"完成, 切回去看"
//    - 已完成 (idle, 28x18pt)   : 正面坐猫自然眨眼 + 右下角亮绿小圆点
//    - 未运行 (noWB, 32x18pt)   : 趴睡打盹猫 + 柔和呼吸 z + 右上角亮黄小圆点
//  信号:
//    - WorkBuddy 是否运行: proc 匹配 /Applications/WorkBuddy.app/
//    - 是否干活: ~/.workbuddy/projects/<workspace>/*.jsonl 尾部最后一条有效记录类型

final class AppDelegate: NSObject, NSApplicationDelegate {

    // 版本常量: 菜单里显示用, 改版本时更新这里(编译进 exe, 不受 Info.plist 影响)
    private let appVersion = "5.0"

    private enum ToyType: String {
        case yarn
        case fish
    }

    private enum State { case busy, idle, flash, noWB }

    private var statusItem: NSStatusItem!
    private var displayTimer: Timer?
    private var sampleTimer: Timer?
    private var yarnMenuItem: NSMenuItem?
    private var fishMenuItem: NSMenuItem?

    private var lastSeenActivity: Date?
    private var everActive = false
    private var state: State = .idle

    // 追逐物偏好(默认毛线球, 菜单可切换并持久化)
    private var chaseToy: ToyType = {
        if let saved = UserDefaults.standard.string(forKey: "chaseToy"),
           let toy = ToyType(rawValue: saved) {
            return toy
        }
        return .yarn
    }()

    // 预览开关: 优先级 命令行 --demo=x > 环境变量 WB_LAMP_DEMO > UserDefaults "demoMode"
    // 值: busy | idle | noWB, 恒定显示该画面, 不依赖真实会话
    private let demoMode: String? = {
        for a in CommandLine.arguments where a.hasPrefix("--demo=") {
            return String(a.dropFirst("--demo=".count))
        }
        if let e = ProcessInfo.processInfo.environment["WB_LAMP_DEMO"], !e.isEmpty { return e }
        return UserDefaults.standard.string(forKey: "demoMode")
    }()

    // 动画时钟与状态
    private var chaseTime: CGFloat = 0
    private var chaseFrame = 0
    private var chaseTick = 0
    private var idleTime: CGFloat = 0
    private var sleepTime: CGFloat = 0

    private var flashOn = false
    private var flashTick = 0
    private let flashTotal = 6
    private var flashCounter = 0

    // 各态逻辑尺寸 (高度固定 18pt, Retina 下 36px)
    private let barH: CGFloat = 18
    private let busyW: CGFloat = 56
    private let idleW: CGFloat = 28
    private let sleepW: CGFloat = 32

    // 记录当前设置的宽度, 只在状态切换时改一次(避免每帧动态改导致渲染不稳)
    private var lastSetWidth: CGFloat = 0

    // v2.5 收尾冷静窗口
    private let defaultCalmAfter: TimeInterval = 4.0
    private var writeIntervals: [TimeInterval] = []
    private var lastActivityTime: Date?

    private var effectiveCalmAfter: TimeInterval {
        guard !writeIntervals.isEmpty else { return defaultCalmAfter }
        let avg = writeIntervals.reduce(0, +) / Double(writeIntervals.count)
        return min(max(avg * 1.5 + 1.0, 1.5), 8.0)
    }

    // 精灵图缓存
    private var runSprites: [CGImage] = []
    private var sitOpenSprite: CGImage?
    private var sitBlinkSprite: CGImage?
    private var sleepSprite: CGImage?
    private var yarnSprite: CGImage?
    private var fishSprite: CGImage?

    func applicationDidFinishLaunching(_ notification: Notification) {
        loadSprites()

        // 无头自检模式: 导出深/浅色各态实渲染 PNG 后立即退出
        if let dumpDir = ProcessInfo.processInfo.environment["WB_LAMP_DUMP_DIR"], !dumpDir.isEmpty {
            dumpVerificationPNGs(to: dumpDir)
            NSApplication.shared.terminate(nil)
            return
        }

        statusItem = NSStatusBar.system.statusItem(withLength: idleW)
        lastSetWidth = idleW
        updateToolTip()

        let menu = NSMenu()
        let versionItem = NSMenuItem(title: "Cat on Duty v\(appVersion)", action: nil, keyEquivalent: "")
        versionItem.isEnabled = false
        menu.addItem(versionItem)
        menu.addItem(NSMenuItem.separator())

        let yarnItem = NSMenuItem(title: "追逐物：毛线球", action: #selector(selectYarn), keyEquivalent: "")
        yarnItem.target = self
        menu.addItem(yarnItem)
        yarnMenuItem = yarnItem

        let fishItem = NSMenuItem(title: "追逐物：小鱼干", action: #selector(selectFish), keyEquivalent: "")
        fishItem.target = self
        menu.addItem(fishItem)
        fishMenuItem = fishItem
        syncToyMenuState()

        menu.addItem(NSMenuItem.separator())
        let quitItem = NSMenuItem(title: "退出", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)
        statusItem.menu = menu

        statusItem.button?.image = renderSittingCatImage(dark: isDarkMenuBar(), blink: false, alpha: 1.0)

        displayTimer = Timer.scheduledTimer(timeInterval: 1.0 / 60.0, target: self, selector: #selector(displayTick), userInfo: nil, repeats: true)
        RunLoop.main.add(displayTimer!, forMode: .common)
        sampleTimer = Timer.scheduledTimer(timeInterval: 1.0, target: self, selector: #selector(sampleActivity), userInfo: nil, repeats: true)
        RunLoop.main.add(sampleTimer!, forMode: .common)
        sampleActivity()
    }

    // MARK: - 菜单动作
    @objc private func selectYarn() {
        chaseToy = .yarn
        UserDefaults.standard.set(chaseToy.rawValue, forKey: "chaseToy")
        syncToyMenuState()
        updateToolTip()
    }

    @objc private func selectFish() {
        chaseToy = .fish
        UserDefaults.standard.set(chaseToy.rawValue, forKey: "chaseToy")
        syncToyMenuState()
        updateToolTip()
    }

    private func syncToyMenuState() {
        yarnMenuItem?.state = (chaseToy == .yarn) ? .on : .off
        fishMenuItem?.state = (chaseToy == .fish) ? .on : .off
    }

    private func updateToolTip() {
        let toyName = (chaseToy == .yarn) ? "毛线球" : "小鱼干"
        statusItem?.button?.toolTip = "Cat on Duty — 奔跑追\(toyName)=干活中, 坐猫绿灯=完成, 趴睡黄灯=agent offline"
    }

    @objc private func quitApp() {
        displayTimer?.invalidate()
        sampleTimer?.invalidate()
        NSApplication.shared.terminate(nil)
    }

    // MARK: - 精灵加载
    private func spriteDirectory() -> URL? {
        let fm = FileManager.default
        var candidates: [URL] = []
        if let res = Bundle.main.resourceURL {
            candidates.append(res.appendingPathComponent("sprites"))
        }
        let exeDir = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
        candidates.append(exeDir.appendingPathComponent("sprites"))
        candidates.append(URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("sprites"))
        for dir in candidates where fm.fileExists(atPath: dir.appendingPathComponent("cat_run_0@2x.png").path) {
            return dir
        }
        return nil
    }

    private func loadPNG(_ dir: URL, _ filename: String) -> CGImage? {
        let url = dir.appendingPathComponent(filename)
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }

    private func loadSprites() {
        guard let dir = spriteDirectory() else { return }
        runSprites = (0..<6).compactMap { loadPNG(dir, "cat_run_\($0)@2x.png") }
        sitOpenSprite = loadPNG(dir, "cat_sit_open@2x.png")
        sitBlinkSprite = loadPNG(dir, "cat_sit_blink@2x.png")
        sleepSprite = loadPNG(dir, "cat_sleep@2x.png")
        yarnSprite = loadPNG(dir, "toy_yarn@2x.png")
        fishSprite = loadPNG(dir, "toy_fish@2x.png")
    }

    // MARK: - v2.5 内容三态信号判定
    private enum TailType { case toolRunning, justSent, msgDone, none }

    private func latestSessionTail() -> TailType {
        let projectsDir = "\(NSHomeDirectory())/.workbuddy/projects"
        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(atPath: projectsDir) else { return .none }

        var latestPath: String?
        var latest: Date?
        for entry in entries {
            let projPath = projectsDir + "/" + entry
            if let files = try? fm.contentsOfDirectory(atPath: projPath) {
                for fi in files where fi.hasSuffix(".jsonl") {
                    let p = projPath + "/" + fi
                    if let attrs = try? fm.attributesOfItem(atPath: p),
                       let mtime = attrs[.modificationDate] as? Date {
                        if latest == nil || mtime > latest! {
                            latest = mtime
                            latestPath = p
                        }
                    }
                }
            }
        }
        guard let path = latestPath else { return .none }
        return tailType(of: path)
    }

    private func tailType(of path: String) -> TailType {
        guard let handle = try? FileHandle(forReadingFrom: URL(fileURLWithPath: path)) else { return .none }
        defer { try? handle.close() }
        let fileSize = (try? handle.seekToEnd()) ?? 0
        let tailLen = min(Int(fileSize), 64 * 1024)
        guard tailLen > 0 else { return .none }
        handle.seek(toFileOffset: UInt64(Int(fileSize) - tailLen))
        guard let data = try? handle.read(upToCount: tailLen) else { return .none }
        guard let text = String(data: data, encoding: .utf8) else { return .none }

        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
        for line in lines.reversed() {
            guard !line.isEmpty else { continue }
            guard let obj = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else {
                continue
            }
            guard let type = obj["type"] as? String else { continue }
            if type == "function_call" || type == "function_call_result" {
                return .toolRunning
            }
            if type == "message" {
                let role = obj["role"] as? String
                return (role == "user") ? .justSent : .msgDone
            }
        }
        return .none
    }

    @objc private func sampleActivity() {
        if let dm = demoMode {
            statusItem.isVisible = true
            switch dm {
            case "idle": state = .idle
            case "noWB": state = .noWB
            default:     state = .busy
            }
            return
        }
        let now = Date()
        let wbRunning = isWorkBuddyRunning()
        statusItem.isVisible = true
        if !wbRunning {
            if state != .noWB { state = .noWB }
            everActive = false
            lastSeenActivity = nil
            return
        }
        if state == .noWB { state = .idle }

        let tail = latestSessionTail()
        let running = (tail == .toolRunning || tail == .justSent)
        if running {
            lastSeenActivity = now
            everActive = true
        }

        switch state {
        case .idle:
            if running { state = .busy }
        case .busy:
            if running {
                lastSeenActivity = now
                everActive = true
            } else if everActive, let la = lastSeenActivity {
                if now.timeIntervalSince(la) > effectiveCalmAfter {
                    state = .flash
                    flashCounter = 0
                    flashTick = 0
                    idleTime = 0
                }
            } else if !everActive {
                state = .idle
            }
        case .flash:
            if flashCounter >= flashTotal {
                state = .idle
                everActive = false
                idleTime = 0
            }
        case .noWB:
            break
        }
    }

    @objc private func displayTick() {
        guard let button = statusItem.button else { return }
        let dark = isDarkMenuBar()

        switch state {
        case .idle:
            applyWidth(idleW)
            idleTime += 1.0 / 60.0
            let blinkPhase = idleTime.truncatingRemainder(dividingBy: 3.2)
            let isBlinking = blinkPhase > 2.98
            // ⚠️ 必须每帧重绘: 系统会自行重绘菜单栏, 缓存住会丢图标
            button.image = renderSittingCatImage(dark: dark, blink: isBlinking, alpha: 1.0)
        case .busy:
            applyWidth(busyW)
            chaseTime += 1.0 / 60.0
            chaseTick += 1
            if chaseTick >= 5 {
                chaseTick = 0
                chaseFrame = (chaseFrame + 1) % 6
            }
            button.image = renderChaseImage(dark: dark, toy: chaseToy, time: chaseTime, frame: chaseFrame)
        case .flash:
            applyWidth(idleW)
            flashTick += 1
            if flashTick % 18 == 0 {
                flashOn.toggle()
                flashCounter += 1
            }
            button.image = renderSittingCatImage(dark: dark, blink: false, alpha: flashOn ? 1.0 : 0.18)
        case .noWB:
            applyWidth(sleepW)
            sleepTime += 1.0 / 60.0
            button.image = renderSleepingCatImage(dark: dark, time: sleepTime)
        }
    }

    private func applyWidth(_ w: CGFloat) {
        if lastSetWidth != w {
            statusItem.length = w
            lastSetWidth = w
        }
    }

    private func isDarkMenuBar() -> Bool {
        guard let button = statusItem?.button else { return true }
        return button.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
    }

    // MARK: - Retina @2x 绘制核心
    private func makeRetinaCanvas(width: CGFloat, height: CGFloat, drawBlock: (CGContext) -> Void) -> (NSImage, NSBitmapImageRep) {
        let pxW = Int(width * 2)
        let pxH = Int(height * 2)
        let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: pxW,
            pixelsHigh: pxH,
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .deviceRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        )!
        rep.size = NSSize(width: width, height: height)

        NSGraphicsContext.saveGraphicsState()
        let nsCtx = NSGraphicsContext(bitmapImageRep: rep)!
        NSGraphicsContext.current = nsCtx
        let cg = nsCtx.cgContext
        // Note: setting rep.size = (width, height) on a 2x pixel rep already configures a 2.0x Retina CTM.
        cg.interpolationQuality = .high
        drawBlock(cg)
        NSGraphicsContext.restoreGraphicsState()

        let img = NSImage(size: NSSize(width: width, height: height))
        img.addRepresentation(rep)
        return (img, rep)
    }

    private func drawTemplateSprite(
        _ sprite: CGImage?,
        in rect: CGRect,
        color: NSColor,
        rotation: CGFloat = 0,
        ctx: CGContext
    ) {
        guard let sprite = sprite else { return }
        ctx.saveGState()
        ctx.translateBy(x: rect.midX, y: rect.midY)
        if rotation != 0 {
            ctx.rotate(by: rotation)
        }
        let localRect = CGRect(x: -rect.width / 2.0, y: -rect.height / 2.0, width: rect.width, height: rect.height)
        // 用透明层 + sourceIn 精准保留 PNG 抗锯齿 Alpha 并着色为纯模板色
        ctx.beginTransparencyLayer(in: localRect, auxiliaryInfo: nil)
        ctx.draw(sprite, in: localRect)
        ctx.setBlendMode(.sourceIn)
        ctx.setFillColor(color.cgColor)
        ctx.fill(localRect)
        ctx.endTransparencyLayer()
        ctx.restoreGState()
    }

    private func drawBadgeDot(
        center: CGPoint,
        radius: CGFloat,
        fillColor: NSColor,
        dark: Bool,
        alpha: CGFloat,
        ctx: CGContext
    ) {
        ctx.saveGState()
        let outR = radius + 0.55
        let ringColor: NSColor = dark
            ? NSColor(srgbRed: 0.12, green: 0.12, blue: 0.13, alpha: alpha)
            : NSColor(srgbRed: 0.16, green: 0.17, blue: 0.20, alpha: 0.35 * alpha)
        ctx.setFillColor(ringColor.cgColor)
        ctx.fillEllipse(in: CGRect(x: center.x - outR, y: center.y - outR, width: outR * 2, height: outR * 2))

        ctx.setFillColor(fillColor.withAlphaComponent(alpha).cgColor)
        ctx.fillEllipse(in: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
        ctx.restoreGState()
    }

    private func foregroundColor(dark: Bool, alpha: CGFloat = 1.0) -> NSColor {
        return dark
            ? NSColor(srgbRed: 0.96, green: 0.97, blue: 0.98, alpha: alpha)
            : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.12, alpha: alpha)
    }

    // 1. 干活中 (56 x 18 pt)
    private func renderChaseImage(dark: Bool, toy: ToyType, time: CGFloat, frame: Int) -> NSImage {
        return renderChaseRep(dark: dark, toy: toy, time: time, frame: frame).0
    }

    private func renderChaseRep(dark: Bool, toy: ToyType, time: CGFloat, frame: Int) -> (NSImage, NSBitmapImageRep) {
        return makeRetinaCanvas(width: busyW, height: barH) { ctx in
            let fg = foregroundColor(dark: dark)

            // 脚后 2 条向左流动的速度线 (y 轴向上, 底部=0)
            ctx.saveGState()
            ctx.setStrokeColor(fg.withAlphaComponent(0.37).cgColor)
            ctx.setLineWidth(1.0)
            ctx.setLineCap(.round)
            for i in 0..<2 {
                let offset = (time * 18.0 + CGFloat(i) * 3.5).truncatingRemainder(dividingBy: 6.0)
                let lx = 6.0 - offset
                let ly: CGFloat = 5.0 + CGFloat(i) * 2.0
                ctx.move(to: CGPoint(x: lx, y: ly))
                ctx.addLine(to: CGPoint(x: lx + 2.5, y: ly))
                ctx.strokePath()
            }
            ctx.restoreGState()

            // 奔跑猫 (24 x 18 pt)
            let sway = sin(time * 2.2) * 1.1
            let catX = 5.0 + sway
            let catBob = abs(sin(CGFloat(frame) * .pi / 3.0)) * 0.75
            let catImg = runSprites.isEmpty ? nil : runSprites[frame % runSprites.count]
            drawTemplateSprite(catImg, in: CGRect(x: catX, y: catBob, width: 24.0, height: 18.0), color: fg, ctx: ctx)

            // 追逐物: 间距周期收放 ("总差一点抓不到")
            let gap = 5.0 + 4.0 * (0.5 + 0.5 * sin(time * 1.3))
            let toyX = catX + 24.0 + gap - 2.0
            switch toy {
            case .yarn:
                let toyY = 2.0 + abs(sin(time * 3.8)) * 1.5
                let rot = -time * 4.5
                drawTemplateSprite(yarnSprite, in: CGRect(x: toyX, y: toyY, width: 9.0, height: 9.0),
                                   color: fg, rotation: rot, ctx: ctx)
            case .fish:
                let toyY = 2.5 + sin(time * 5.0) * 1.25
                let rot = sin(time * 5.0) * 0.18
                drawTemplateSprite(fishSprite, in: CGRect(x: toyX, y: toyY, width: 11.0, height: 9.0),
                                   color: fg, rotation: rot, ctx: ctx)
            }
        }
    }

    // 2. 完成/闪烁 (28 x 18 pt)
    private func renderSittingCatImage(dark: Bool, blink: Bool, alpha: CGFloat) -> NSImage {
        return renderSittingCatRep(dark: dark, blink: blink, alpha: alpha).0
    }

    private func renderSittingCatRep(dark: Bool, blink: Bool, alpha: CGFloat) -> (NSImage, NSBitmapImageRep) {
        return makeRetinaCanvas(width: idleW, height: barH) { ctx in
            let fg = foregroundColor(dark: dark, alpha: alpha)
            let sprite = blink ? sitBlinkSprite : sitOpenSprite
            drawTemplateSprite(sprite, in: CGRect(x: 3.0, y: 0.0, width: 17.0, height: 18.0), color: fg, ctx: ctx)

            let green: NSColor = dark
                ? NSColor(srgbRed: 0.19, green: 0.82, blue: 0.35, alpha: 1.0)
                : NSColor(srgbRed: 0.13, green: 0.71, blue: 0.27, alpha: 1.0)
            drawBadgeDot(center: CGPoint(x: 22.5, y: 4.5), radius: 2.4, fillColor: green,
                         dark: dark, alpha: max(0.2, alpha), ctx: ctx)
        }
    }

    // 3. WorkBuddy 未开 (32 x 18 pt)
    private func renderSleepingCatImage(dark: Bool, time: CGFloat) -> NSImage {
        return renderSleepingCatRep(dark: dark, time: time).0
    }

    private func renderSleepingCatRep(dark: Bool, time: CGFloat) -> (NSImage, NSBitmapImageRep) {
        return makeRetinaCanvas(width: sleepW, height: barH) { ctx in
            let fg = foregroundColor(dark: dark)
            drawTemplateSprite(sleepSprite, in: CGRect(x: 2.5, y: 0.0, width: 22.0, height: 18.0), color: fg, ctx: ctx)

            // 极简小 z 柔和起伏 (y 轴向上)
            let zLift = sin(time * 2.0) * 1.0
            let zAlpha = 0.72 + 0.26 * (0.5 + 0.5 * sin(time * 2.0))
            let zx: CGFloat = 21.0
            let zy: CGFloat = 10.5 + zLift
            ctx.saveGState()
            ctx.setStrokeColor(fg.withAlphaComponent(zAlpha).cgColor)
            ctx.setLineWidth(1.0)
            ctx.setLineCap(.round)
            ctx.setLineJoin(.round)
            ctx.move(to: CGPoint(x: zx, y: zy + 2.5))
            ctx.addLine(to: CGPoint(x: zx + 2.5, y: zy + 2.5))
            ctx.addLine(to: CGPoint(x: zx, y: zy))
            ctx.addLine(to: CGPoint(x: zx + 2.5, y: zy))
            ctx.strokePath()
            ctx.restoreGState()

            let yellow: NSColor = dark
                ? NSColor(srgbRed: 1.00, green: 0.84, blue: 0.04, alpha: 1.0)
                : NSColor(srgbRed: 0.93, green: 0.69, blue: 0.00, alpha: 1.0)
            drawBadgeDot(center: CGPoint(x: 27.0, y: 13.0), radius: 2.4, fillColor: yellow,
                         dark: dark, alpha: 1.0, ctx: ctx)
        }
    }

    // MARK: - 无头实渲染自检导出
    private func dumpVerificationPNGs(to dir: String) {
        let fm = FileManager.default
        try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let samples: [(String, NSBitmapImageRep)] = [
            ("dark_busy_yarn.png", renderChaseRep(dark: true, toy: .yarn, time: 0.4, frame: 1).1),
            ("light_busy_yarn.png", renderChaseRep(dark: false, toy: .yarn, time: 0.4, frame: 1).1),
            ("dark_busy_fish.png", renderChaseRep(dark: true, toy: .fish, time: 0.4, frame: 1).1),
            ("light_busy_fish.png", renderChaseRep(dark: false, toy: .fish, time: 0.4, frame: 1).1),
            ("dark_idle_open.png", renderSittingCatRep(dark: true, blink: false, alpha: 1.0).1),
            ("light_idle_open.png", renderSittingCatRep(dark: false, blink: false, alpha: 1.0).1),
            ("dark_idle_blink.png", renderSittingCatRep(dark: true, blink: true, alpha: 1.0).1),
            ("light_idle_blink.png", renderSittingCatRep(dark: false, blink: true, alpha: 1.0).1),
            ("dark_noWB.png", renderSleepingCatRep(dark: true, time: 0.8).1),
            ("light_noWB.png", renderSleepingCatRep(dark: false, time: 0.8).1),
        ]
        for (name, rep) in samples {
            if let data = rep.representation(using: .png, properties: [:]) {
                try? data.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name))
            }
        }
    }

    private func isWorkBuddyRunning() -> Bool {
        return wb_is_running() != 0
    }
}

// ------------------ C 桥接 (WorkBuddy 进程检测) ------------------
@_silgen_name("is_workbuddy_running")
func wb_is_running() -> Int32

// ------------------ 入口 ------------------
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
