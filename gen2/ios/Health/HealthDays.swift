// What Apple Health gave, as days ready to send, and which of them InFlite hasn't had yet. No HealthKit here, so all of
// it is tested without a phone. The shape is the one connectors/apple-health.ts reads.
import CryptoKit
import Foundation

struct HealthWorkout: Encodable, Equatable {
  struct Distance: Encodable, Equatable { let qty: Double; let units: String }
  let name: String
  let start: String
  let end: String
  let distance: Distance?
  let heart: Double?
}

struct HealthDay: Encodable, Equatable {
  let day: String
  let sleep: String?
  let rhr: Double?
  let hrv: Double?
  let workouts: [HealthWorkout]
  var isEmpty: Bool { sleep == nil && rhr == nil && hrv == nil && workouts.isEmpty }
}

/// What was read, before it's sorted into days.
struct HealthFound {
  struct Reading { let at: Date; let value: Double }
  struct Session { let at: Date; let workout: HealthWorkout }
  /// only the stages that are asleep
  var asleep: [DateInterval] = []
  var resting: [Reading] = []
  var variability: [Reading] = []
  var workouts: [Session] = []
}

enum HealthDays {
  /// Days sent when it's turned on, and days looked at again each time after.
  static let first = 30
  static let again = 3

  /// Whatever calendar the phone shows, days are written the usual way.
  static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone.current
    return calendar
  }

  // MARK: Days and times

  static func day(of date: Date, calendar: Calendar) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  /// The day a night belongs to: the one it ends on, from noon to noon.
  static func night(endingAt end: Date, calendar: Calendar) -> String {
    guard let noon = calendar.date(bySettingHour: 12, minute: 0, second: 0, of: end), end > noon,
          let next = calendar.date(byAdding: .day, value: 1, to: noon) else { return day(of: end, calendar: calendar) }
    return day(of: next, calendar: calendar)
  }

  /// In UTC and to the second, so a workout sent again is written the same way.
  static func instant(_ date: Date) -> String {
    let format = ISO8601DateFormatter()
    format.formatOptions = [.withInternetDateTime]
    return format.string(from: Date(timeIntervalSince1970: date.timeIntervalSince1970.rounded(.down)))
  }

  // MARK: Sums

  /// Stretches that touch or overlap, as one: a watch and a phone may both have noticed the same sleep.
  static func merged(_ parts: [DateInterval]) -> [DateInterval] {
    var out: [DateInterval] = []
    for part in parts.sorted(by: { $0.start < $1.start }) {
      if let last = out.last, part.start <= last.end {
        out[out.count - 1] = DateInterval(start: last.start, end: max(last.end, part.end))
      } else {
        out.append(part)
      }
    }
    return out
  }

  static func asleep(_ parts: [DateInterval]) -> TimeInterval {
    merged(parts).reduce(0) { $0 + $1.duration }
  }

  /// Time asleep for each day. Being awake for up to an hour is still the same night, so that one isn't cut in two at noon.
  static func nights(_ parts: [DateInterval], calendar: Calendar) -> [String: TimeInterval] {
    var sleeps: [[DateInterval]] = []
    for part in merged(parts) {
      if let last = sleeps.last?.last, part.start.timeIntervalSince(last.end) <= 3600 {
        sleeps[sleeps.count - 1].append(part)
      } else {
        sleeps.append([part])
      }
    }
    var out: [String: TimeInterval] = [:]
    for sleep in sleeps {
      guard let end = sleep.last?.end else { continue }
      out[night(endingAt: end, calendar: calendar), default: 0] += asleep(sleep)
    }
    return out
  }

  /// The average, to a whole number, of the readings a person could have.
  static func mean(_ values: [Double], within range: ClosedRange<Double>) -> Double? {
    let good = values.filter { range.contains($0) }
    return good.isEmpty ? nil : (good.reduce(0, +) / Double(good.count)).rounded()
  }

  /// "Outdoor Cycling". `sport` holds the word the connection knows it by.
  static func name(_ sport: String, indoor: Bool?) -> String {
    guard let indoor else { return sport }
    return (indoor ? "Indoor " : "Outdoor ") + sport
  }

  // MARK: Days to send

  /// Every day from `first` to `last` with something in it.
  static func days(_ found: HealthFound, from first: Date, to last: Date, calendar: Calendar) -> [HealthDay] {
    let nights = Self.nights(found.asleep, calendar: calendar)
    var out: [HealthDay] = [], at = calendar.startOfDay(for: first)
    while at <= last {
      let day = Self.day(of: at, calendar: calendar), slept = nights[day] ?? 0
      let one = HealthDay(
        day: day,
        sleep: slept >= 600 && slept <= 86400 ? "\(Int(slept.rounded())) s" : nil,
        rhr: mean(found.resting.filter { Self.day(of: $0.at, calendar: calendar) == day }.map(\.value), within: 25...130),
        hrv: mean(found.variability.filter { night(endingAt: $0.at, calendar: calendar) == day }.map(\.value), within: 5...300),
        workouts: found.workouts.filter { Self.day(of: $0.at, calendar: calendar) == day }.sorted { $0.at < $1.at }.map(\.workout)
      )
      if !one.isEmpty { out.append(one) }
      guard let next = calendar.date(byAdding: .day, value: 1, to: at) else { break }
      at = calendar.startOfDay(for: next)
    }
    return out
  }
}

/// What's been sent already, so that only what's new goes. It holds a mark for each day, which says whether the day has
/// changed and, without the connection's key, nothing about what was in it.
struct HealthSent: Codable, Equatable {
  /// When everything there was had last gone.
  var through: Date?
  var marks: [String: String] = [:]

  static func mark(_ day: HealthDay, key: String) -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    guard let bytes = try? encoder.encode(day) else { return "" }
    return Data(HMAC<SHA256>.authenticationCode(for: bytes, using: SymmetricKey(data: Data(key.utf8)))).base64EncodedString()
  }

  /// How many days to look at: a month the first time, then the last three, and any that were missed.
  func span(now: Date, calendar: Calendar) -> Int {
    guard let through else { return HealthDays.first }
    let missed = calendar.dateComponents([.day], from: calendar.startOfDay(for: through), to: calendar.startOfDay(for: now)).day ?? 0
    return min(HealthDays.first, HealthDays.again + max(0, missed))
  }

  func new(_ days: [HealthDay], key: String) -> [HealthDay] {
    days.filter { marks[$0.day] != Self.mark($0, key: key) }
  }

  mutating func keep(_ day: HealthDay, key: String) {
    marks[day.day] = Self.mark(day, key: key)
  }

  /// Days too old to be looked at again are forgotten.
  mutating func forget(before day: String) {
    marks = marks.filter { $0.key >= day }
  }
}
