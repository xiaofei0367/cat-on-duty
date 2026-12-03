import Foundation

struct PetProfileSummary {
    static let stage2ThresholdTokens: Int64 = 20_000_000
    static let stage3ThresholdTokens: Int64 = 100_000_000

    let petName: String
    let breed: String
    let growthEnabled: Bool
    let manualStage: Int
    let todayTokens: Int64
    let totalTokensAllTime: Int64
    let todayDate: String

    var stage: Int {
        if !growthEnabled { return manualStage }
        if todayTokens < Self.stage2ThresholdTokens { return 1 }
        if todayTokens < Self.stage3ThresholdTokens { return 2 }
        return 3
    }

    var stageTitle: String {
        switch stage {
        case 1: return "小奶猫"
        case 2: return "标准成年猫"
        default: return "糯米大猫球"
        }
    }

    var breedLabel: String {
        switch breed {
        case "tuxedo": return "奶牛猫"
        case "calico": return "三花"
        default: return "经典剪影"
        }
    }

    static let `default` = PetProfileSummary(
        petName: "小煤球",
        breed: "classic",
        growthEnabled: true,
        manualStage: 2,
        todayTokens: 0,
        totalTokensAllTime: 0,
        todayDate: WorkBuddyMonitor.localDateString(for: Date())
    )

    func withTodayTokens(_ tokens: Int64, date: String) -> PetProfileSummary {
        PetProfileSummary(
            petName: petName,
            breed: breed,
            growthEnabled: growthEnabled,
            manualStage: manualStage,
            todayTokens: max(0, tokens),
            totalTokensAllTime: max(totalTokensAllTime, tokens),
            todayDate: date
        )
    }

    func formatMenuHeader() -> String {
        let modeSuffix = growthEnabled ? "" : "（手动档）"
        return "\(petName) · \(breedLabel) · Lv.\(stage) \(stageTitle)\(modeSuffix)"
    }

    func formatTokenLine() -> String {
        if !growthEnabled {
            return "手动固定 Lv.\(stage) \(stageTitle)（今日已用 \(Self.formatCompactTokens(todayTokens))）"
        }
        let targetHint: String
        if todayTokens < Self.stage2ThresholdTokens {
            targetHint = "距成年 20M"
        } else if todayTokens < Self.stage3ThresholdTokens {
            targetHint = "距大猫球 100M"
        } else {
            targetHint = "已满格"
        }
        return "今日投喂 \(Self.formatCompactTokens(todayTokens))（\(targetHint) · 00:00 重置）"
    }

    static func formatCompactTokens(_ tokens: Int64) -> String {
        let safe = max(0, tokens)
        if safe >= 1_000_000 {
            return String(format: "%.1fM", Double(safe) / 1_000_000.0)
        }
        if safe >= 1_000 {
            return String(format: "%.1fk", Double(safe) / 1_000.0)
        }
        return "\(safe)"
    }
}

/// Persists the frontend-authoritative v5.3.0 pet profile JSON atomically
/// to `~/Library/Application Support/CatOnDuty/pet-profile.json`.
final class PetProfileStore {
    private let fileURL: URL
    private(set) var summary: PetProfileSummary = .default

    init() {
        let appSupport = FileManager.default.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        ).first ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support")
        let dirURL = appSupport.appendingPathComponent("CatOnDuty", isDirectory: true)
        self.fileURL = dirURL.appendingPathComponent("pet-profile.json")
        loadSummaryFromDisk()
    }

    var profileFilePath: String {
        fileURL.path
    }

    /// Reads the stored pet profile JSON (if present and valid) and wraps it in a
    /// host-to-page `{ "type": "petProfile", "payload": ... }` JSON string.
    func buildHostPetProfileMessageJSON() -> String? {
        guard let data = try? Data(contentsOf: fileURL),
              let object = try? JSONSerialization.jsonObject(with: data, options: []),
              let dict = object as? [String: Any] else {
            return nil
        }

        summary = Self.parseSummary(from: dict)

        let envelope: [String: Any] = [
            "type": "petProfile",
            "payload": dict,
        ]
        guard let envelopeData = try? JSONSerialization.data(withJSONObject: envelope, options: []),
              let jsonString = String(data: envelopeData, encoding: .utf8) else {
            return nil
        }
        return jsonString
    }

    /// Atomically persists the latest pet profile object sent from the frontend engine.
    func save(payloadDict: [String: Any]) {
        summary = Self.parseSummary(from: payloadDict)

        do {
            let dirURL = fileURL.deletingLastPathComponent()
            try FileManager.default.createDirectory(at: dirURL, withIntermediateDirectories: true)
            let data = try JSONSerialization.data(withJSONObject: payloadDict, options: [.prettyPrinted, .sortedKeys])
            try data.write(to: fileURL, options: [.atomic])
        } catch {
            // Keep UI responsive even if disk write fails transiently.
        }
    }

    static func buildPetActionMessageJSON(action: String, value: Any? = nil) -> String? {
        var message: [String: Any] = [
            "type": "petAction",
            "action": action,
        ]
        if let value {
            message["value"] = value
        }
        guard let data = try? JSONSerialization.data(withJSONObject: message, options: []),
              let json = String(data: data, encoding: .utf8) else {
            return nil
        }
        return json
    }

    private func loadSummaryFromDisk() {
        guard let data = try? Data(contentsOf: fileURL),
              let object = try? JSONSerialization.jsonObject(with: data, options: []),
              let dict = object as? [String: Any] else {
            summary = .default
            return
        }
        summary = Self.parseSummary(from: dict)
    }

    private static func parseSummary(from dict: [String: Any]) -> PetProfileSummary {
        let rawName = (dict["petName"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let petName = rawName.isEmpty ? "小煤球" : String(rawName.prefix(12))

        // v5.3.0: orange temporarily retired; legacy 'orange' gracefully falls back to 'classic'
        let rawBreed = dict["breed"] as? String ?? "classic"
        let validBreeds: Set<String> = ["classic", "tuxedo", "calico"]
        let breed = validBreeds.contains(rawBreed) ? rawBreed : "classic"

        let growthEnabled = (dict["growthEnabled"] as? Bool) ?? true
        let rawManualStage = Int(parseInt64(dict["manualStage"]) ?? 2)
        let manualStage = (1...3).contains(rawManualStage) ? rawManualStage : 2
        let todayKey = WorkBuddyMonitor.localDateString(for: Date())
        let storedDate = (dict["todayDate"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? todayKey

        let rawToday = parseInt64(dict["todayTokens"]) ?? parseInt64(dict["todayTokensBurned"]) ?? 0
        let todayTokens = (storedDate == todayKey) ? max(0, rawToday) : 0
        let totalTokensAllTime = max(
            todayTokens,
            parseInt64(dict["totalTokensAllTime"]) ?? parseInt64(dict["totalTokensBurned"]) ?? 0
        )

        return PetProfileSummary(
            petName: petName,
            breed: breed,
            growthEnabled: growthEnabled,
            manualStage: manualStage,
            todayTokens: todayTokens,
            totalTokensAllTime: totalTokensAllTime,
            todayDate: todayKey
        )
    }

    private static func parseInt64(_ value: Any?) -> Int64? {
        if let i = value as? Int64 { return i }
        if let i = value as? Int { return Int64(i) }
        if let d = value as? Double { return Int64(d) }
        if let n = value as? NSNumber { return n.int64Value }
        return nil
    }
}
