// What the widgets ask InFlite for, and what to show of it at any moment. A widget is drawn ahead of time, so everything
// here is worked out for a given time and never for "now". No widget code here, so it's tested without a phone.
import Foundation

// MARK: What InFlite answers (GET /v2/day and GET /v2/weather), and only what's shown of it

struct DayAnswer: Codable, Equatable {
  struct Line: Codable, Equatable {
    let id: String
    let item: String?
    let type: String
    /// timed, all-day or to-do
    let slot: String
    let at: Date?
    let until: Date?
    let title: String
    let past: Bool?
  }
  struct Day: Codable, Equatable {
    let date: String
    let zone: String
    let moments: [Line]
  }
  let days: [Day]
}

struct WeatherAnswer: Codable, Equatable {
  struct Now: Codable, Equatable {
    let temp: Double
    let sky: String
    let label: String
  }
  struct Hour: Codable, Equatable {
    let at: Date
    let temp: Double
    let sky: String
    let label: String
  }
  struct Day: Codable, Equatable {
    let date: String
    let high: Double
    let low: Double
  }
  let place: String
  let zone: String
  let say: String
  let now: Now
  let hours: [Hour]
  let days: [Day]
  let updated: Date
}

// MARK: What's shown

struct DayPlan: Equatable {
  struct Row: Equatable, Identifiable {
    let id: String
    let title: String
    /// "14:00", or nothing for the whole day
    let time: String?
    /// where a tap goes
    let path: String
  }
  /// what's left of today, in the order it comes
  let rows: [Row]
  /// tomorrow's first, for when nothing is
  let tomorrow: Row?
  /// "From 9:40", once it's old
  let from: String?
}

struct SkyPlan: Equatable {
  let temp: String
  /// what it's like, in a word or two
  let label: String
  let symbol: String
  let high: String?
  let low: String?
  /// only while it's still about the hours to come
  let say: String?
  let place: String
  let from: String?
}

// MARK: Asking

/// How asking went.
enum WidgetAnswer<Value: Codable> {
  case noPass
  /// just now, or the last there was
  case kept(Kept<Value>)
  /// InFlite said no: 422 is weather without a place
  case refused(Int)
  case nothing
}

enum WidgetAnswers {
  static let dayName = "widget-day"
  static let weatherName = "widget-weather"
  /// When what's shown says how old it is, and how soon to ask again.
  static let old: TimeInterval = 3 * 3600
  static let again: TimeInterval = 1800

  static func ask<Value: Codable>(_ path: String, _ query: [String: String] = [:], as type: Value.Type, name: String, api: Api, shelf: Shelf, vault: Vault) async -> WidgetAnswer<Value> {
    guard let account = vault.pass?.account else { return .noPass }
    do {
      let value = try await api.get(path, query, as: type)
      shelf.keep(value, as: name, account: account, vault: vault)
      return .kept(Kept(value: value, at: Date(), account: account))
    } catch ApiFault.noPass {
      return .noPass
    } catch ApiFault.signedOut {
      return .noPass
    } catch ApiFault.refused(status: let status, code: _, message: _) where status == 422 {
      return .refused(status)
    } catch {
      guard let kept = shelf.read(name, as: type), kept.account == account else { return .nothing }
      return .kept(kept)
    }
  }

  /// Today and tomorrow, wherever InFlite says the person is. A phone that's somewhere else may be a day out, so then it asks once more.
  static func day(api: Api, shelf: Shelf, vault: Vault, now: Date = Date()) async -> WidgetAnswer<DayAnswer> {
    let known = shelf.read(dayName, as: DayAnswer.self).flatMap { $0.value.days.first?.zone }.flatMap { TimeZone(identifier: $0) } ?? .current
    let first = await ask("/v2/day", days(from: now, zone: known), as: DayAnswer.self, name: dayName, api: api, shelf: shelf, vault: vault)
    guard case .kept(let kept) = first, now.timeIntervalSince(kept.at) < 60, let said = Self.zone(kept.value), date(now, said) != date(now, known) else { return first }
    return await ask("/v2/day", days(from: now, zone: said), as: DayAnswer.self, name: dayName, api: api, shelf: shelf, vault: vault)
  }

  static func weather(fahrenheit: Bool, api: Api, shelf: Shelf, vault: Vault) async -> WidgetAnswer<WeatherAnswer> {
    await ask("/v2/weather", ["temp": fahrenheit ? "f" : "c"], as: WeatherAnswer.self, name: weatherName, api: api, shelf: shelf, vault: vault)
  }

  /// `to` is the day after the last one wanted.
  static func days(from now: Date, zone: TimeZone) -> [String: String] {
    ["from": date(now, zone), "to": date(midnight(after: midnight(after: now, zone), zone), zone)]
  }

  // MARK: The day at a given time

  /// Nil when what's kept says nothing about that day.
  static func plan(_ kept: Kept<DayAnswer>, at now: Date) -> DayPlan? {
    guard let zone = Self.zone(kept.value), let today = kept.value.days.first(where: { $0.date == date(now, zone) }) else { return nil }
    let next = date(midnight(after: now, zone), zone)
    let first = kept.value.days.first { $0.date == next }.flatMap { left(of: $0, at: now).first { $0.slot != "to-do" } }
    return DayPlan(
      rows: left(of: today, at: now).map { row($0, zone) },
      tomorrow: first.map { row($0, zone) },
      from: age(kept.at, at: now, zone)
    )
  }

  /// Timed things first, then all day, then to-dos, without what's over.
  private static func left(of day: DayAnswer.Day, at now: Date) -> [DayAnswer.Line] {
    let going = day.moments.filter { $0.past != true && (over($0).map { $0 > now } ?? true) }
    let timed = going.filter { $0.slot == "timed" }.sorted { ($0.at ?? .distantFuture) < ($1.at ?? .distantFuture) }
    return timed + going.filter { $0.slot == "all-day" } + going.filter { $0.slot != "timed" && $0.slot != "all-day" }
  }

  /// When it's over, as the day itself has it: a thing with no end is over once it's begun.
  private static func over(_ line: DayAnswer.Line) -> Date? {
    guard let at = line.at else { return line.until }
    guard let until = line.until, until > at else { return at }
    return until
  }

  private static func row(_ line: DayAnswer.Line, _ zone: TimeZone) -> DayPlan.Row {
    DayPlan.Row(id: line.id, title: line.title, time: line.slot == "timed" ? line.at.map { clock($0, zone, "HH:mm") } : nil, path: path(line))
  }

  /// Where the app opens it, as app/src/parts/kinds.ts has it.
  static func path(_ line: DayAnswer.Line) -> String {
    if line.id.hasPrefix("pln_") { return "/ask/plan/\(line.id)" }
    guard let item = line.item else { return "/" }
    switch line.type {
    case "person": return "/people/\(item)"
    case "trip": return "/trip/\(item)"
    case "event":
      // (one time of something that repeats)
      let parts = line.id.components(separatedBy: "@")
      return parts.count == 2 && parts[1].range(of: "^\\d{4}-\\d{2}-\\d{2}$", options: .regularExpression) != nil ? "/item/\(item)?on=\(parts[1])" : "/item/\(item)"
    default: return "/item/\(item)"
    }
  }

  /// When what's shown changes by itself: as each thing ends, at midnight, and once it's old.
  static func turns(_ kept: Kept<DayAnswer>, after now: Date) -> [Date] {
    guard let zone = Self.zone(kept.value) else { return [now] }
    let night = midnight(after: now, zone), ends = kept.value.days.flatMap(\.moments).compactMap(over)
    return turns(ends + [night, kept.at.addingTimeInterval(old)], after: now, before: midnight(after: night, zone))
  }

  // MARK: The weather at a given time

  /// Nil when the forecast has run out. As app/src/parts/sky.ts has it: once the clock is in a later hour than the forecast was
  /// made in, that hour's own figures are shown, and the sentence, which was about the hours before, isn't.
  static func plan(_ kept: Kept<WeatherAnswer>, at now: Date, fahrenheit: Bool) -> SkyPlan? {
    let answer = kept.value
    guard let zone = TimeZone(identifier: answer.zone) else { return nil }
    let hour = answer.hours.first { $0.at <= now && now < $0.at.addingTimeInterval(3600) }
    let stale = now.timeIntervalSince(answer.updated) > 5400
    guard hour != nil || !stale else { return nil }
    let later = hour.flatMap { $0.at > answer.updated ? $0 : nil }
    let today = answer.days.first { $0.date == date(now, zone) }
    let isFirst = hour == nil || hour == answer.hours.first
    return SkyPlan(
      temp: degrees(later?.temp ?? answer.now.temp, fahrenheit: fahrenheit),
      label: later?.label ?? answer.now.label,
      symbol: symbol(later?.sky ?? answer.now.sky),
      high: today.map { degrees($0.high, fahrenheit: fahrenheit) },
      low: today.map { degrees($0.low, fahrenheit: fahrenheit) },
      say: isFirst && !stale && !answer.say.isEmpty ? answer.say : nil,
      place: answer.place,
      from: age(kept.at, at: now, zone)
    )
  }

  /// As each of the next twelve hours begins, and once it's old.
  static func turns(_ kept: Kept<WeatherAnswer>, after now: Date) -> [Date] {
    let end = now.addingTimeInterval(12 * 3600)
    return turns(kept.value.hours.map(\.at) + [kept.at.addingTimeInterval(old)], after: now, before: end)
  }

  /// One for each `sky` in the contract.
  static func symbol(_ sky: String) -> String {
    switch sky {
    case "sun": return "sun.max.fill"
    case "moon": return "moon.stars.fill"
    case "part": return "cloud.sun.fill"
    case "rain": return "cloud.rain.fill"
    case "snow": return "cloud.snow.fill"
    case "storm": return "cloud.bolt.rain.fill"
    case "fog": return "cloud.fog.fill"
    default: return "cloud.fill"
    }
  }

  /// "8°", "−3°"
  static func degrees(_ celsius: Double, fahrenheit: Bool) -> String {
    let n = Int((fahrenheit ? celsius * 1.8 + 32 : celsius).rounded())
    return "\(n < 0 ? "−" : "")\(abs(n))°"
  }

  // MARK: Times

  /// Now, and each of these that's still to come, in order. Enough of them, and never too many for a widget.
  private static func turns(_ all: [Date], after now: Date, before end: Date) -> [Date] {
    [now] + Set(all).filter { $0 > now && $0 <= end }.sorted().prefix(40)
  }

  /// "From 9:40" today, "From Monday" before that. Nothing while it's still fresh.
  static func age(_ at: Date, at now: Date, _ zone: TimeZone) -> String? {
    guard now.timeIntervalSince(at) >= old else { return nil }
    return "From " + clock(at, zone, date(at, zone) == date(now, zone) ? "H:mm" : "EEEE")
  }

  static func zone(_ answer: DayAnswer) -> TimeZone? { answer.days.first.flatMap { TimeZone(identifier: $0.zone) } }

  static func date(_ at: Date, _ zone: TimeZone) -> String { clock(at, zone, "yyyy-MM-dd") }

  private static func midnight(after now: Date, _ zone: TimeZone) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let start = calendar.startOfDay(for: now)
    return calendar.startOfDay(for: calendar.date(byAdding: .day, value: 1, to: start) ?? start.addingTimeInterval(86400))
  }

  private static func clock(_ at: Date, _ zone: TimeZone, _ shape: String) -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.calendar = Calendar(identifier: .gregorian)
    format.timeZone = zone
    format.dateFormat = shape
    return format.string(from: at)
  }
}
