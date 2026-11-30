import Foundation
import WebKit

/// Serves the built Vite `dist/` directory to WKWebView over a dedicated same-origin
/// custom scheme (`catonduty://app/...`), mirroring WebView2's virtual host mapping
/// so ES module scripts, CSS, PNG sprites, and Canvas rendering work with zero CORS issues.
final class DistSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "catonduty"
    private let distRoot: URL

    init(distRoot: URL) {
        self.distRoot = distRoot.standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let requestURL = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorBadURL))
            return
        }

        var relativePath = requestURL.path
        if relativePath.isEmpty || relativePath == "/" {
            relativePath = "/index.html"
        }
        if relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }

        let targetURL = distRoot.appendingPathComponent(relativePath).standardizedFileURL

        // Strictly prevent path traversal outside distRoot
        let rootPrefix = distRoot.path.hasSuffix("/") ? distRoot.path : distRoot.path + "/"
        guard targetURL.path == distRoot.path || targetURL.path.hasPrefix(rootPrefix) else {
            sendError(task: urlSchemeTask, url: requestURL, statusCode: 403, message: "Forbidden")
            return
        }

        guard FileManager.default.fileExists(atPath: targetURL.path),
              let data = try? Data(contentsOf: targetURL) else {
            sendError(task: urlSchemeTask, url: requestURL, statusCode: 404, message: "Not Found")
            return
        }

        let mime = Self.mimeType(forPathExtension: targetURL.pathExtension)
        let headers: [String: String] = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
        ]

        if let response = HTTPURLResponse(
            url: requestURL,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) {
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            urlSchemeTask.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotDecodeRawData))
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Synchronous local file responses finish immediately inside start(_:).
    }

    private func sendError(task: WKURLSchemeTask, url: URL, statusCode: Int, message: String) {
        let body = Data(message.utf8)
        let headers: [String: String] = [
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": String(body.count),
        ]
        if let response = HTTPURLResponse(
            url: url,
            statusCode: statusCode,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) {
            task.didReceive(response)
            task.didReceive(body)
            task.didFinish()
        } else {
            task.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorFileDoesNotExist))
        }
    }

    private static func mimeType(forPathExtension ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        default: return "application/octet-stream"
        }
    }
}
