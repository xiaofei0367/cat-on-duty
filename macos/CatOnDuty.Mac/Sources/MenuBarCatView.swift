import AppKit
import Foundation
import WebKit

/// Breaks the strong retain cycle between WKUserContentController and its message handler.
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(target: WKScriptMessageHandler) {
        self.target = target
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

/// Transparent WKWebView embedded directly inside `NSStatusItem.button`.
/// Returning `nil` from `hitTest(_:)` passes all mouse clicks cleanly through to the
/// native `NSStatusBarButton` so standard macOS menu bar highlight and NSMenu work natively.
private final class PassthroughMenuBarWebView: WKWebView {
    override func hitTest(_ point: NSPoint) -> NSView? {
        return nil
    }
}

protocol MenuBarCatControllerDelegate: AnyObject {
    func menuBarCatDidBecomeReady(_ controller: MenuBarCatController, version: String)
    func menuBarCat(_ controller: MenuBarCatController, didUpdateState state: CatState, width: CGFloat)
    func menuBarCat(_ controller: MenuBarCatController, didChangeMenuBarAppearance isDark: Bool)
    func menuBarCat(_ controller: MenuBarCatController, didSyncPetProfile payload: [String: Any])
}

/// Embeds the unified v6.0 `dist/index.html?widget=1&menubar=1` renderer directly inside
/// the macOS top menu bar (`NSStatusItem.button`) with dynamic width (`42pt` idle <-> `62pt` busy),
/// transparent backdrop, automatic dark/light menu bar appearance tracking, and the exact same
/// Host <-> Page JSON bridge as Windows 11.
final class MenuBarCatController: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private static let handlerName = "catOnDuty"
    private static let defaultIdleWidth: CGFloat = 42.0
    private static let menuBarHeight: CGFloat = 22.0

    weak var delegate: MenuBarCatControllerDelegate?

    let statusItem: NSStatusItem
    private let schemeHandler: DistSchemeHandler
    private let webView: PassthroughMenuBarWebView
    private var appearanceObservation: NSKeyValueObservation?
    private var isPageReady = false
    private var pendingMessages: [String] = []
    private var currentWidth: CGFloat = MenuBarCatController.defaultIdleWidth

    var isMenuBarDark: Bool {
        guard let button = statusItem.button else { return true }
        return button.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
    }

    init(distDirectory: URL, settings: AppSettings, menu: NSMenu) {
        self.schemeHandler = DistSchemeHandler(distRoot: distDirectory)
        self.statusItem = NSStatusBar.system.statusItem(withLength: Self.defaultIdleWidth)

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: DistSchemeHandler.scheme)

        let controller = WKUserContentController()
        let shimSource = """
        (function () {
          if (!window.chrome) { window.chrome = {}; }
          if (!window.chrome.webview) {
            window.chrome.webview = {
              postMessage: function (msg) {
                if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.catOnDuty) {
                  if (!window.__CAT_ON_DUTY_WK_NATIVE__) {
                    window.webkit.messageHandlers.catOnDuty.postMessage(msg);
                  }
                }
              },
              addEventListener: function () {},
              removeEventListener: function () {}
            };
          }
          window.__CAT_ON_DUTY_WK_NATIVE__ = true;
        })();
        """
        controller.addUserScript(
            WKUserScript(source: shimSource, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        config.userContentController = controller

        let initialRect = NSRect(x: 0, y: 0, width: Self.defaultIdleWidth, height: Self.menuBarHeight)
        self.webView = PassthroughMenuBarWebView(frame: initialRect, configuration: config)

        super.init()

        controller.add(WeakScriptMessageHandler(target: self), name: Self.handlerName)

        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        webView.translatesAutoresizingMaskIntoConstraints = false
        if #available(macOS 13.3, *) {
            webView.isInspectable = true
        }

        statusItem.menu = menu

        if let button = statusItem.button {
            button.title = ""
            button.image = NSImage(size: NSSize(width: Self.defaultIdleWidth, height: Self.menuBarHeight))
            button.toolTip = "Cat on Duty v5.3.1"
            button.addSubview(webView)

            let minHeightConstraint = webView.heightAnchor.constraint(greaterThanOrEqualToConstant: Self.menuBarHeight)
            minHeightConstraint.priority = NSLayoutConstraint.Priority(999)
            NSLayoutConstraint.activate([
                webView.leadingAnchor.constraint(equalTo: button.leadingAnchor),
                webView.trailingAnchor.constraint(equalTo: button.trailingAnchor),
                webView.topAnchor.constraint(equalTo: button.topAnchor),
                webView.bottomAnchor.constraint(equalTo: button.bottomAnchor),
                minHeightConstraint,
            ])

            // Automatically track macOS menu bar dark/light appearance changes (wallpaper or system theme)
            appearanceObservation = button.observe(\.effectiveAppearance, options: [.new]) { [weak self] _, _ in
                guard let self = self else { return }
                DispatchQueue.main.async {
                    self.delegate?.menuBarCat(self, didChangeMenuBarAppearance: self.isMenuBarDark)
                }
            }
        }

        loadMenuBarWidget(settings: settings)
    }

    deinit {
        appearanceObservation?.invalidate()
        webView.configuration.userContentController.removeScriptMessageHandler(forName: Self.handlerName)
    }

    func updateTooltip(_ text: String) {
        statusItem.button?.toolTip = text
    }

    func loadMenuBarWidget(settings: AppSettings) {
        isPageReady = false
        let url = settings.menuBarWidgetURL(
            isMenuBarDark: isMenuBarDark,
            scheme: DistSchemeHandler.scheme,
            host: "app"
        )
        webView.load(URLRequest(url: url))
    }

    // MARK: - Host -> Page Messaging (identical JSON schema to Windows WebView2)

    func pushSignal(_ payload: HostSignalPayload) {
        struct Envelope: Encodable {
            let type = "signal"
            let payload: HostSignalPayload
        }
        sendEnvelope(Envelope(payload: payload))
    }

    func pushConfig(_ payload: HostConfigPayload) {
        struct Envelope: Encodable {
            let type = "config"
            let payload: HostConfigPayload
        }
        sendEnvelope(Envelope(payload: payload))
    }

    func triggerStretch(target: String) {
        struct Envelope: Encodable {
            let type = "triggerStretch"
            let target: String
        }
        sendEnvelope(Envelope(target: target))
    }

    func pushRawJSONMessage(_ json: String) {
        if !isPageReady {
            if pendingMessages.count > 16 {
                pendingMessages.removeFirst()
            }
            pendingMessages.append(json)
            return
        }
        evaluateJSONMessage(json)
    }

    func pushPetAction(action: String, value: Any? = nil) {
        guard let json = PetProfileStore.buildPetActionMessageJSON(action: action, value: value) else {
            return
        }
        pushRawJSONMessage(json)
    }

    private func sendEnvelope<T: Encodable>(_ envelope: T) {
        guard let data = try? JSONEncoder().encode(envelope),
              let json = String(data: data, encoding: .utf8) else {
            return
        }
        pushRawJSONMessage(json)
    }

    private func evaluateJSONMessage(_ json: String) {
        let js = "window.postMessage(\(json), '*');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func flushPendingMessages() {
        let queued = pendingMessages
        pendingMessages.removeAll()
        for json in queued {
            evaluateJSONMessage(json)
        }
    }

    // MARK: - Page -> Host Messaging

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName else { return }

        let dict: [String: Any]
        if let bodyDict = message.body as? [String: Any] {
            dict = bodyDict
        } else if let bodyStr = message.body as? String,
                  let data = bodyStr.data(using: .utf8),
                  let parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
            dict = parsed
        } else {
            return
        }

        guard let type = dict["type"] as? String else { return }

        switch type {
        case "ready":
            let version = (dict["version"] as? String) ?? "5.3.1"
            isPageReady = true
            flushPendingMessages()
            delegate?.menuBarCatDidBecomeReady(self, version: version)

        case "state":
            let stateRaw = (dict["state"] as? String) ?? "idle"
            let state = CatState(rawValue: stateRaw) ?? .idle
            let requestedWidth = cgFloatValue(dict["width"]) ?? (state == .busy ? 60.0 : Self.defaultIdleWidth)
            resizeStatusItem(width: requestedWidth)
            delegate?.menuBarCat(self, didUpdateState: state, width: requestedWidth)

        case "petProfileSync":
            if let payload = dict["payload"] as? [String: Any] {
                delegate?.menuBarCat(self, didSyncPetProfile: payload)
            }

        default:
            break
        }
    }

    private func resizeStatusItem(width: CGFloat) {
        let targetWidth = max(38.0, min(80.0, ceil(width)))
        if abs(currentWidth - targetWidth) < 0.5 { return }
        currentWidth = targetWidth
        statusItem.length = targetWidth
        if let button = statusItem.button {
            button.image = NSImage(size: NSSize(width: targetWidth, height: Self.menuBarHeight))
        }
    }

    private func cgFloatValue(_ raw: Any?) -> CGFloat? {
        if let d = raw as? Double { return CGFloat(d) }
        if let i = raw as? Int { return CGFloat(i) }
        if let n = raw as? NSNumber { return CGFloat(n.doubleValue) }
        return nil
    }
}
