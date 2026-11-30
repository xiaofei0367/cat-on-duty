import AppKit
import Darwin
import Foundation

/// Monitors local WorkBuddy process liveness and reads only the trailing 64KB
/// (read-only, non-locking) of `~/.workbuddy/projects/*/*.jsonl` session logs
/// to emit the exact same v5.1 `HostSignalPayload` contract as the Windows shell.
final class WorkBuddyMonitor {
    private static let tailReadBytes: UInt64 = 64 * 1024
    private static let defaultCalmAfterSec: Double = 4.0
    private static let activeFreshWindowSec: TimeInterval = 45.0
    private static let recentWriteWindowSec: TimeInterval = 2.8

    private let queue = DispatchQueue(label: "com.catonduty.mac.monitor", qos: .utility)
    private var timer: DispatchSourceTimer?
    private let projectsDir: URL

    private struct SessionSnapshot {
        var fileSize: UInt64
        var mtime: Date
        var totalTokens: Int
    }

    private var snapshotsByPath: [String: SessionSnapshot] = [:]
    private var hasCompletedInitialScan = false

    var onSignal: ((HostSignalPayload) -> Void)?

    init() {
        let home = FileManager.default.homeDirectoryForCurrentUser
        self.projectsDir = home
            .appendingPathComponent(".workbuddy", isDirectory: true)
            .appendingPathComponent("projects", isDirectory: true)
    }

    func start(intervalMs: Int = 350) {
        stop()
        let source = DispatchSource.makeTimerSource(queue: queue)
        source.schedule(deadline: .now(), repeating: .milliseconds(intervalMs))
        source.setEventHandler { [weak self] in
            self?.pollOnce()
        }
        timer = source
        source.resume()
    }

    func stop() {
        timer?.cancel()
        timer = nil
    }

    func triggerImmediatePoll() {
        queue.async { [weak self] in
            self?.pollOnce()
        }
    }

    private func pollOnce() {
        let running = Self.isWorkBuddyRunning()
        guard running else {
            hasCompletedInitialScan = true
            let payload = HostSignalPayload(
                workBuddyRunning: false,
                isActive: false,
                tailType: .none,
                tokenDelta: 0,
                totalTokens: 0,
                effectiveCalmAfterSec: Self.defaultCalmAfterSec
            )
            emit(payload)
            return
        }

        let now = Date()
        let recentFiles = findRecentSessionLogs(limit: 6)

        var selectedTail: TailType = .none
        var activeDetected = false
        var aggregateDelta = 0
        var latestTotalTokens = 0

        for (index, entry) in recentFiles.enumerated() {
            let parsed = readTailAndTokens(at: entry.url, fileSize: entry.fileSize)
            let prev = snapshotsByPath[entry.url.path]

            var delta = 0
            if let prev = prev {
                if parsed.totalTokens > prev.totalTokens {
                    delta = parsed.totalTokens - prev.totalTokens
                }
            } else if hasCompletedInitialScan && parsed.totalTokens > 0 && now.timeIntervalSince(entry.mtime) <= 10.0 {
                // Brand new session file created while app is running
                delta = parsed.totalTokens
            }

            let fileGrew = (prev != nil && entry.fileSize > prev!.fileSize)
            snapshotsByPath[entry.url.path] = SessionSnapshot(
                fileSize: entry.fileSize,
                mtime: entry.mtime,
                totalTokens: parsed.totalTokens
            )

            aggregateDelta += delta
            if index == 0 {
                latestTotalTokens = parsed.totalTokens
            }

            let age = now.timeIntervalSince(entry.mtime)
            let tailIsRunning = (parsed.tailType == .toolRunning || parsed.tailType == .justSent)
            let freshRunning = tailIsRunning && age <= Self.activeFreshWindowSec
            let freshWrite = (fileGrew || age <= Self.recentWriteWindowSec) && parsed.tailType != .msgDone

            if delta > 0 || freshRunning || freshWrite {
                activeDetected = true
                if selectedTail == .none || tailIsRunning {
                    selectedTail = parsed.tailType
                }
                if parsed.totalTokens > 0 {
                    latestTotalTokens = parsed.totalTokens
                }
            } else if index == 0 && selectedTail == .none {
                selectedTail = parsed.tailType
            }
        }

        hasCompletedInitialScan = true

        let payload = HostSignalPayload(
            workBuddyRunning: true,
            isActive: activeDetected,
            tailType: selectedTail,
            tokenDelta: aggregateDelta,
            totalTokens: latestTotalTokens,
            effectiveCalmAfterSec: Self.defaultCalmAfterSec
        )
        emit(payload)
    }

    private func emit(_ payload: HostSignalPayload) {
        DispatchQueue.main.async { [weak self] in
            self?.onSignal?(payload)
        }
    }

    // MARK: - WorkBuddy Process Detection (macOS)

    /// Checks both NSWorkspace GUI apps and BSD process table (`proc_listallpids` + `proc_pidpath`).
    /// Matches main WorkBuddy processes while excluding helper binaries (`workbuddy-cua` / `workbuddy-cu`).
    private static func isWorkBuddyRunning() -> Bool {
        // 1. Fast check via NSWorkspace runningApplications
        for app in NSWorkspace.shared.runningApplications {
            let names = [
                app.localizedName,
                app.executableURL?.lastPathComponent,
                app.bundleIdentifier,
            ].compactMap { $0?.lowercased() }

            if names.contains(where: { isMainWorkBuddyName($0) }) {
                return true
            }
        }

        // 2. Fallback check via Darwin proc_listallpids (catches non-GUI / helper-free daemons)
        let pidCount = proc_listallpids(nil, 0)
        guard pidCount > 0 else { return false }

        var pids = [pid_t](repeating: 0, count: Int(pidCount) + 64)
        let bytesReturned = pids.withUnsafeMutableBytes { buf -> Int32 in
            proc_listallpids(buf.baseAddress, Int32(buf.count))
        }
        guard bytesReturned > 0 else { return false }

        let actualCount = Int(bytesReturned) / MemoryLayout<pid_t>.size
        let pathCapacity = Int(MAXPATHLEN) * 4
        var pathBuffer = [CChar](repeating: 0, count: pathCapacity)

        for i in 0..<actualCount {
            let pid = pids[i]
            if pid <= 0 { continue }
            let len = pathBuffer.withUnsafeMutableBufferPointer { buf -> Int32 in
                proc_pidpath(pid, buf.baseAddress, UInt32(buf.count))
            }
            if len <= 0 { continue }
            let fullPath = String(cString: pathBuffer)
            let execName = (fullPath as NSString).lastPathComponent.lowercased()
            if isMainWorkBuddyName(execName) {
                return true
            }
        }

        return false
    }

    private static func isMainWorkBuddyName(_ name: String) -> Bool {
        if name.contains("workbuddy-cua") || name.contains("workbuddy-cu") {
            return false
        }
        return name == "workbuddy"
            || name == "workbuddy.app"
            || name.contains("workbuddy helper")
            || name.hasPrefix("com.tencent.workbuddy")
            || (name.contains("workbuddy") && !name.contains("cua") && !name.contains("-cu"))
    }

    // MARK: - Session Log Discovery & 64KB Tail-Only Reader

    private struct LogFileEntry {
        let url: URL
        let mtime: Date
        let fileSize: UInt64
    }

    private func findRecentSessionLogs(limit: Int) -> [LogFileEntry] {
        let fm = FileManager.default
        guard fm.fileExists(atPath: projectsDir.path),
              let workspaceDirs = try? fm.contentsOfDirectory(
                  at: projectsDir,
                  includingPropertiesForKeys: [.isDirectoryKey],
                  options: [.skipsHiddenFiles]
              ) else {
            return []
        }

        var entries: [LogFileEntry] = []
        let keys: Set<URLResourceKey> = [.contentModificationDateKey, .fileSizeKey, .isRegularFileKey]

        for dir in workspaceDirs {
            guard (try? dir.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true,
                  let files = try? fm.contentsOfDirectory(
                      at: dir,
                      includingPropertiesForKeys: Array(keys),
                      options: [.skipsHiddenFiles]
                  ) else {
                continue
            }

            for fileURL in files where fileURL.pathExtension.lowercased() == "jsonl" {
                guard let rv = try? fileURL.resourceValues(forKeys: keys),
                      rv.isRegularFile == true,
                      let mtime = rv.contentModificationDate else {
                    continue
                }
                let size = UInt64(max(0, rv.fileSize ?? 0))
                entries.append(LogFileEntry(url: fileURL, mtime: mtime, fileSize: size))
            }
        }

        entries.sort { $0.mtime > $1.mtime }
        if entries.count > limit {
            return Array(entries.prefix(limit))
        }
        return entries
    }

    private struct TailParseResult {
        let tailType: TailType
        let totalTokens: Int
    }

    /// Reads at most the final 64KB of a `.jsonl` file in non-locking read-only mode,
    /// extracts both `tailType` (matching `jsonlParser.ts`) and token `usage` totals.
    private func readTailAndTokens(at url: URL, fileSize: UInt64) -> TailParseResult {
        guard let handle = try? FileHandle(forReadingFrom: url) else {
            return TailParseResult(tailType: .none, totalTokens: 0)
        }
        defer { try? handle.close() }

        let sliced = fileSize > Self.tailReadBytes
        let offset = sliced ? (fileSize - Self.tailReadBytes) : 0
        do {
            try handle.seek(toOffset: offset)
        } catch {
            return TailParseResult(tailType: .none, totalTokens: 0)
        }

        guard let data = try? handle.read(upToCount: Int(Self.tailReadBytes)),
              !data.isEmpty else {
            return TailParseResult(tailType: .none, totalTokens: 0)
        }

        // Decode leniently in case a 64KB slice landed inside a multi-byte UTF-8 sequence
        let text = String(decoding: data, as: UTF8.self)
        var lines = text.split(separator: "\n", omittingEmptySubsequences: true)
        if sliced && !lines.isEmpty {
            lines.removeFirst()
        }

        var detectedTail: TailType = .none
        var maxObservedTokens = 0

        for rawLine in lines.reversed() {
            let trimmed = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty { continue }
            guard let lineData = trimmed.data(using: .utf8),
                  let obj = (try? JSONSerialization.jsonObject(with: lineData)) as? [String: Any] else {
                continue
            }

            if let tokens = extractTokenCount(from: obj), tokens > maxObservedTokens {
                maxObservedTokens = tokens
            }

            if detectedTail == .none, let type = obj["type"] as? String {
                if type == "function_call" || type == "function_call_result" {
                    detectedTail = .toolRunning
                } else if type == "message" {
                    let role = (obj["role"] as? String) ?? ""
                    detectedTail = (role == "user") ? .justSent : .msgDone
                }
            }
        }

        return TailParseResult(tailType: detectedTail, totalTokens: maxObservedTokens)
    }

    private func extractTokenCount(from record: [String: Any]) -> Int? {
        // Check nested `usage` dictionary first, then top-level fields
        let containers: [[String: Any]] = [
            record["usage"] as? [String: Any],
            (record["message"] as? [String: Any])?["usage"] as? [String: Any],
            record,
        ].compactMap { $0 }

        for dict in containers {
            if let total = intValue(dict["total_tokens"]), total > 0 {
                return total
            }
            let input = intValue(dict["input_tokens"]) ?? 0
            let output = intValue(dict["output_tokens"]) ?? 0
            let cached = intValue(dict["cached_tokens"]) ?? 0
            let sum = input + output + cached
            if sum > 0 {
                return sum
            }
        }
        return nil
    }

    private func intValue(_ raw: Any?) -> Int? {
        if let n = raw as? Int { return n }
        if let n = raw as? NSNumber { return n.intValue }
        return nil
    }
}
