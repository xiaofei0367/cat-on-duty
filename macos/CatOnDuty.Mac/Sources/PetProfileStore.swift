import Foundation

struct PetProfileSummary {
    let petName: String
    let breed: String
    let weightKg: Double
    let growthEnabled: Bool
    let todayTokensBurned: Int64
    let totalTokensBurned: Int64

    var stage: Int {
        if weightKg < 4.0 { return 1 }
        if weightKg < 5.8 { return 2 }
        return 3
    }

    var stageTitle: String {
        switch stage {
        case 1: return "小奶猫"
        case 2: return "标准形态"
        default: return "糯米大猫球"
        }
    }

    var breedLabel: String {
        switch breed {
        case "tuxedo": return "奶牛猫"
        case "orange": return "大橘"
        case "calico": return "三花"
        default: return "经典剪影"
        }
    }

    static let `default` = PetProfileSummary(
        petName: "小煤球",
        breed: "classic",
        weightKg: 4.2,
        growthEnabled: true,
        todayTokensBurned: 0,
        totalTokensBurned: 0
    )

    func formatMenuHeader() -> String {
        String(format: "%@ · %.2f kg · Lv.%d %@", petName, weightKg, stage, stageTitle)
    }

    func formatTokenLine() -> String {
        "今日燃脂 \(Self.formatCompactTokens(todayTokensBurned)) · 累计 \(Self.formatCompactTokens(totalTokensBurned))"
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

/// Persists the frontend-authoritative v5.2 pet profile JSON atomically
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

        let rawBreed = dict["breed"] as? String ?? "classic"
        let validBreeds: Set<String> = ["classic", "tuxedo", "orange", "calico"]
        let breed = validBreeds.contains(rawBreed) ? rawBreed : "classic"

        let weight = parseDouble(dict["weightKg"]) ?? 4.2
        let clampedWeight = min(9.0, max(3.0, weight))

        let growthEnabled = (dict["growthEnabled"] as? Bool) ?? true
        let todayTokens = parseInt64(dict["todayTokensBurned"]) ?? 0
        let totalTokens = parseInt64(dict["totalTokensBurned"]) ?? 0

        return PetProfileSummary(
            petName: petName,
            breed: breed,
            weightKg: clampedWeight,
            growthEnabled: growthEnabled,
            todayTokensBurned: max(0, todayTokens),
            totalTokensBurned: max(0, totalTokens)
        )
    }

    private static func parseDouble(_ value: Any?) -> Double? {
        if let d = value as? Double { return d }
        if let i = value as? Int { return Double(i) }
        if let n = value as? NSNumber { return n.doubleValue }
        return nil
    }

    private static func parseInt64(_ value: Any?) -> Int64? {
        if let i = value as? Int64 { return i }
        if let i = value as? Int { return Int64(i) }
        if let d = value as? Double { return Int64(d) }
        if let n = value as? NSNumber { return n.int64Value }
        return nil
    }
}
