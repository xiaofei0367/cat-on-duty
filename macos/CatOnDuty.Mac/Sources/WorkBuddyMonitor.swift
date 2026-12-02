import AppKit
import Darwin
import Foundation

/// Monitors local WorkBuddy process liveness and scans `~/.workbuddy/projects/*/*.jsonl`
/// in non-locking read-only mode to emit the v5.3.0 `HostSignalPayload` contract shared with Windows:
/// - Full-day startup scan of all `.jsonl` logs modified today (sum of input/output/cache tokens, ID-deduplicated)
/// - O(delta) incremental byte-offset polling every 350ms
/// - Local 00:00 natural-day rollover that resets `todayTotalTokens` back to 0
final class WorkBuddyMonitor {
    private static let tailReadBytes: UInt64 = 64 * 1024
    private static let chunkReadBytes: Int = 64 * 1024
    private static let activeFreshWindowSec: TimeInterval = 45.0
    private static let recentWriteWindowSec: TimeInterval = 2.8

    private let queue = DispatchQueue(label: "com.catonduty.mac.monitor", qos: .utility)
    private var timer: DispatchSourceTimer?
    private let projectsDir: URL

    private struct FileDailyState {
        var byteOffset: UInt64 = 0
        var mtime: Date = .distantPast
        var fileSize: UInt64 = 0
        var tailType: TailType = .none
        var todayTokens: Int64 = 0
        var dedupTokensById: [String: Int64] = [:]
        var recordCounter: Int = 0
    }

    private var trackedDate: String = ""
    private var dailyStatesByPath: [String: FileDailyState] = [:]
    private var hasCompletedInitialScan = false

    private let isoFormatterWithFractional: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private let isoFormatterPlain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    var onSignal: ((HostSignalPayload) -> Void)?

    init() {
        let home = FileManager.default.homeDirectoryForCurrentUser
        self.projectsDir = home
            .appendingPathComponent(".workbuddy", isDirectory: true)
            .appendingPathComponent("projects", isDirectory: true)
        self.trackedDate = Self.localDateString(for: Date())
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
        let now = Date()
        let todayKey = Self.localDateString(for: now)
        let startOfToday = Calendar.current.startOfDay(for: now)

        // Local 00:00 natural-day rollover: clear per-file cache and rescan today's logs
        if todayKey != trackedDate {
            trackedDate = todayKey
            dailyStatesByPath.removeAll()
            hasCompletedInitialScan = false
        }

        let wbRunning = Self.isWorkBuddyRunning()
        let allEntries = discoverAllSessionLogs()

        // 1. Always scan all logs modified on/after local 00:00 (even if WorkBuddy is closed)
        //    so restarting Cat on Duty immediately recovers today's accurate fed stage.
        var activeTodayPaths = Set<String>()
        var todayTotalTokens: Int64 = 0
        var aggregateDelta: Int64 = 0
        var latestTotalTokens: Int64 = 0
        var grewPaths = Set<String>()

        for entry in allEntries where entry.mtime >= startOfToday {
            let path = entry.url.path
            activeTodayPaths.insert(path)

            var state = dailyStatesByPath[path] ?? FileDailyState()
            let hadPriorState = dailyStatesByPath[path] != nil
            let prevSize = state.fileSize
            let prevTokens = state.todayTokens

            if entry.fileSize < state.byteOffset {
                // File was truncated or recreated
                state = FileDailyState()
            }

            let needsRead = !hadPriorState || entry.fileSize > state.byteOffset || entry.mtime != state.mtime
            if needsRead {
                let fileMtimeIsToday = Self.localDateString(for: entry.mtime) == todayKey
                scanIncremental(
                    url: entry.url,
                    fileSize: entry.fileSize,
                    todayKey: todayKey,
                    fileMtimeIsToday: fileMtimeIsToday,
                    state: &state
                )
            }

            if hadPriorState && entry.fileSize > prevSize {
                grewPaths.insert(path)
            }

            state.fileSize = entry.fileSize
            state.mtime = entry.mtime
            dailyStatesByPath[path] = state

            todayTotalTokens += state.todayTokens

            if hasCompletedInitialScan {
                let tokenIncrease = max(0, state.todayTokens - prevTokens)
                if tokenIncrease > 0 {
                    aggregateDelta += tokenIncrease
                }
            }
        }

        // Prune deleted files from cache
        if dailyStatesByPath.count > activeTodayPaths.count {
            dailyStatesByPath = dailyStatesByPath.filter { activeTodayPaths.contains($0.key) }
        }

        // 2. Determine live WorkBuddy activity from the top 6 most-recently-modified logs
        var selectedTail: TailType = .none
        var wbActiveDetected = false

        if wbRunning {
            let recentFiles = Array(allEntries.prefix(6))
            for (index, entry) in recentFiles.enumerated() {
                let path = entry.url.path
                let tailType: TailType
                let fileTokens: Int64

                if let state = dailyStatesByPath[path] {
                    tailType = state.tailType
                    fileTokens = state.todayTokens
                } else {
                    tailType = readTailOnly(at: entry.url, fileSize: entry.fileSize)
                    fileTokens = 0
                }

                if index == 0 {
                    latestTotalTokens = fileTokens
                }

                let age = now.timeIntervalSince(entry.mtime)
                let fileGrew = grewPaths.contains(path)
                let tailIsRunning = (tailType == .toolRunning || tailType == .justSent)
                let freshRunning = tailIsRunning && age <= Self.activeFreshWindowSec
                let freshWrite = (fileGrew || age <= Self.recentWriteWindowSec) && tailType != .msgDone

                if aggregateDelta > 0 || freshRunning || freshWrite {
                    wbActiveDetected = true
                    if selectedTail == .none || tailIsRunning {
                        selectedTail = tailType
                    }
                    if fileTokens > 0 {
                        latestTotalTokens = fileTokens
                    }
                } else if index == 0 && selectedTail == .none {
                    selectedTail = tailType
                }
            }
        }

        hasCompletedInitialScan = true

        let payload = HostSignalPayload(
            workBuddyRunning: wbRunning,
            isActive: wbRunning && wbActiveDetected,
            tailType: wbRunning ? selectedTail : .none,
            tokenDelta: wbRunning ? aggregateDelta : 0,
            totalTokens: wbRunning ? max(latestTotalTokens, todayTotalTokens) : todayTotalTokens,
            todayTotalTokens: todayTotalTokens,
            todayDate: todayKey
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

    // MARK: - Session Log Discovery & Incremental Daily Token Scanner

    private struct LogFileEntry {
        let url: URL
        let mtime: Date
        let fileSize: UInt64
    }

    private func discoverAllSessionLogs() -> [LogFileEntry] {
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
        return entries
    }

    /// Streams newly appended lines starting from `state.byteOffset` in 64KB chunks.
    /// Advances `byteOffset` only past complete newline-terminated lines (or a trailing valid JSON line)
    /// so partially flushed JSON lines are cleanly picked up on the next poll.
    private func scanIncremental(
        url: URL,
        fileSize: UInt64,
        todayKey: String,
        fileMtimeIsToday: Bool,
        state: inout FileDailyState
    ) {
        guard fileSize > state.byteOffset,
              let handle = try? FileHandle(forReadingFrom: url) else {
            return
        }
        defer { try? handle.close() }

        do {
            try handle.seek(toOffset: state.byteOffset)
        } catch {
            return
        }

        var pending = Data()
        var consumedOffset = state.byteOffset
        let newlineByte: UInt8 = 0x0A

        while true {
            guard let chunk = try? handle.read(upToCount: Self.chunkReadBytes), !chunk.isEmpty else {
                break
            }
            pending.append(chunk)

            var searchStart = pending.startIndex
            while let nlIndex = pending[searchStart...].firstIndex(of: newlineByte) {
                let lineData = pending[searchStart..<nlIndex]
                let lineByteLength = UInt64(nlIndex - searchStart + 1)
                processLineData(Data(lineData), todayKey: todayKey, fileMtimeIsToday: fileMtimeIsToday, state: &state)
                consumedOffset += lineByteLength
                searchStart = nlIndex + 1
            }

            if searchStart > pending.startIndex {
                pending = Data(pending[searchStart...])
            }
        }

        // If EOF doesn't end with '\n' but the trailing bytes already form a complete JSON object, consume them.
        if !pending.isEmpty {
            if processLineData(pending, todayKey: todayKey, fileMtimeIsToday: fileMtimeIsToday, state: &state) {
                consumedOffset += UInt64(pending.count)
            }
        }

        state.byteOffset = consumedOffset
    }

    /// Parses one JSONL line, updates `state.tailType`, and accumulates today's deduplicated tokens.
    /// Returns `true` if the line was empty or parsed as valid JSON.
    @discardableResult
    private func processLineData(
        _ rawData: Data,
        todayKey: String,
        fileMtimeIsToday: Bool,
        state: inout FileDailyState
    ) -> Bool {
        guard let lineStr = String(data: rawData, encoding: .utf8) else {
            return false
        }
        let trimmed = lineStr.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return true }
        guard let cleanData = trimmed.data(using: .utf8),
              let obj = (try? JSONSerialization.jsonObject(with: cleanData)) as? [String: Any] else {
            return false
        }

        if let tail = extractTailType(from: obj) {
            state.tailType = tail
        }

        if let tokens = extractTokenCount(from: obj), tokens > 0 {
            if recordBelongsToToday(obj, todayKey: todayKey, fileMtimeIsToday: fileMtimeIsToday) {
                state.recordCounter += 1
                let key = extractRecordDedupKey(from: obj) ?? "__line_\(state.recordCounter)"
                let prev = state.dedupTokensById[key] ?? 0
                if tokens > prev {
                    state.dedupTokensById[key] = tokens
                    state.todayTokens += (tokens - prev)
                }
            }
        }

        return true
    }

    private func readTailOnly(at url: URL, fileSize: UInt64) -> TailType {
        guard let handle = try? FileHandle(forReadingFrom: url) else {
            return .none
        }
        defer { try? handle.close() }

        let sliced = fileSize > Self.tailReadBytes
        let offset = sliced ? (fileSize - Self.tailReadBytes) : 0
        do {
            try handle.seek(toOffset: offset)
        } catch {
            return .none
        }

        guard let data = try? handle.read(upToCount: Int(Self.tailReadBytes)),
              !data.isEmpty else {
            return .none
        }

        let text = String(decoding: data, as: UTF8.self)
        var lines = text.split(separator: "\n", omittingEmptySubsequences: true)
        if sliced && !lines.isEmpty {
            lines.removeFirst()
        }

        for rawLine in lines.reversed() {
            let trimmed = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty { continue }
            guard let lineData = trimmed.data(using: .utf8),
                  let obj = (try? JSONSerialization.jsonObject(with: lineData)) as? [String: Any] else {
                continue
            }
            if let tail = extractTailType(from: obj) {
                return tail
            }
        }
        return .none
    }

    private func extractTailType(from obj: [String: Any]) -> TailType? {
        guard let type = obj["type"] as? String else { return nil }
        if type == "function_call" || type == "function_call_result" {
            return .toolRunning
        }
        if type == "message" {
            let role = (obj["role"] as? String) ?? ""
            return (role == "user") ? .justSent : .msgDone
        }
        return nil
    }

    private func extractRecordDedupKey(from obj: [String: Any]) -> String? {
        if let msg = obj["message"] as? [String: Any],
           let id = msg["id"] as? String, !id.isEmpty {
            return "msg:\(id)"
        }
        if let reqId = obj["requestId"] as? String, !reqId.isEmpty {
            return "req:\(reqId)"
        }
        if let reqId = obj["request_id"] as? String, !reqId.isEmpty {
            return "req:\(reqId)"
        }
        if let id = obj["id"] as? String, !id.isEmpty {
            return "id:\(id)"
        }
        return nil
    }

    private func recordBelongsToToday(_ obj: [String: Any], todayKey: String, fileMtimeIsToday: Bool) -> Bool {
        let candidates: [Any?] = [
            obj["timestamp"],
            obj["created_at"],
            obj["createdAt"],
            obj["time"],
            obj["ts"],
            (obj["message"] as? [String: Any])?["timestamp"],
        ]

        for raw in candidates {
            guard let value = raw else { continue }
            if let date = parseRecordDate(value) {
                return Self.localDateString(for: date) == todayKey
            }
        }
        return fileMtimeIsToday
    }

    private func parseRecordDate(_ raw: Any) -> Date? {
        if let s = raw as? String {
            let trimmed = s.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty { return nil }
            if let d = isoFormatterWithFractional.date(from: trimmed) {
                return d
            }
            if let d = isoFormatterPlain.date(from: trimmed) {
                return d
            }
            if let numeric = Double(trimmed) {
                return dateFromEpoch(numeric)
            }
            return nil
        }
        if let n = raw as? NSNumber {
            return dateFromEpoch(n.doubleValue)
        }
        if let d = raw as? Double {
            return dateFromEpoch(d)
        }
        if let i = raw as? Int64 {
            return dateFromEpoch(Double(i))
        }
        return nil
    }

    private func dateFromEpoch(_ raw: Double) -> Date? {
        if raw > 1_000_000_000_000 {
            return Date(timeIntervalSince1970: raw / 1000.0)
        }
        if raw > 1_000_000_000 {
            return Date(timeIntervalSince1970: raw)
        }
        return nil
    }

    /// Extracts total tokens (input + output + cache_read + cache_creation / total_tokens)
    /// across standard WorkBuddy / OpenAI / Anthropic JSONL usage layouts.
    private func extractTokenCount(from record: [String: Any]) -> Int64? {
        let messageDict = record["message"] as? [String: Any]
        let providerDict = record["providerData"] as? [String: Any]
        let metaDict = record["_meta"] as? [String: Any]

        let containers: [[String: Any]] = [
            record["usage"] as? [String: Any],
            messageDict?["usage"] as? [String: Any],
            providerDict?["usage"] as? [String: Any],
            providerDict?["rawUsage"] as? [String: Any],
            metaDict?["usage"] as? [String: Any],
            record,
        ].compactMap { $0 }

        for dict in containers {
            if let total = int64Value(dict["total_tokens"]) ?? int64Value(dict["totalTokens"]), total > 0 {
                return total
            }
            let input = int64Value(dict["input_tokens"])
                ?? int64Value(dict["inputTokens"])
                ?? int64Value(dict["prompt_tokens"])
                ?? int64Value(dict["promptTokens"])
                ?? 0
            let output = int64Value(dict["output_tokens"])
                ?? int64Value(dict["outputTokens"])
                ?? int64Value(dict["completion_tokens"])
                ?? int64Value(dict["completionTokens"])
                ?? 0
            let cacheRead = int64Value(dict["cache_read_input_tokens"])
                ?? int64Value(dict["cacheReadInputTokens"])
                ?? int64Value(dict["cached_tokens"])
                ?? int64Value(dict["cachedTokens"])
                ?? 0
            let cacheCreate = int64Value(dict["cache_creation_input_tokens"])
                ?? int64Value(dict["cacheCreationInputTokens"])
                ?? 0
            let sum = input + output + cacheRead + cacheCreate
            if sum > 0 {
                return sum
            }
        }
        return nil
    }

    private func int64Value(_ raw: Any?) -> Int64? {
        if let n = raw as? Int64 { return n }
        if let n = raw as? Int { return Int64(n) }
        if let n = raw as? Double { return Int64(n) }
        if let n = raw as? NSNumber { return n.int64Value }
        return nil
    }

    static func localDateString(for date: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }
}
