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
    var at: Date?
    let until: Date?
    let title: String
    var past: Bool?
    /// (from here on, whatever isn't said is left out, as it is by an answer kept from before it was asked for)
    var detail: String?
    /// a to-do's day, which is earlier than the day it's on when it's late
    var due: String?
    /// when to set off
    var leave: Date?
    var `where`: String?
    var with: [Person]?
    var session: Session?
    var actions: [Act]?
    /// a to-do that comes round again: moving its day would move every one after it
    var repeats: Bool?
  }
  struct Person: Codable, Equatable { let name: String }
  struct Sky: Codable, Equatable {
    struct All: Codable, Equatable {
      let sky: String
      let high: Double
      let low: Double
      var sunrise: Date?
      var sunset: Date?
    }
    let place: String
    let hours: [WeatherAnswer.Hour]
    var day: All?
    /// c or f: what they’ve chosen to read temperatures in, whatever the phone’s set to. The figures themselves are all in °C
    var temp: String?
  }
  struct Session: Codable, Equatable {
    let sport: String
    var indoor: Bool?
  }
  /// What can be done from the day itself. Only a to-do's tick is used, and only the version it's of.
  struct Act: Codable, Equatable {
    struct Body: Codable, Equatable {
      var version: Int?
      init(version: Int?) { self.version = version }
      init(from decoder: Decoder) throws {
        let box = try? decoder.container(keyedBy: CodingKeys.self)
        version = (try? box?.decodeIfPresent(Int.self, forKey: .version)) ?? nil
      }
    }
    let kind: String
    var body: Body?
  }
  struct Day: Codable, Equatable {
    let date: String
    let zone: String
    var moments: [Line]
    /// the weather that day at home, which comes with it
    var weather: Sky?
  }
  /// something InFlite couldn’t read just now, by what it calls it, so that its not being there isn’t taken to mean that it’s gone
  struct Missing: Codable, Equatable { let source: String }
  var days: [Day]
  var missing: [Missing]?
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
    /// how much rain, in millimetres
    var mm: Double?
  }
  struct Day: Codable, Equatable {
    let date: String
    let high: Double
    let low: Double
    var sky: String?
    var sunrise: Date?
    var sunset: Date?
  }
  let place: String
  let zone: String
  let say: String
  let now: Now
  let hours: [Hour]
  let days: [Day]
  let updated: Date
  /// c or f, as they’ve chosen in InFlite. Nil from an older InFlite, or in an answer kept from before
  var temp: String?
}

// MARK: Being told that the day has changed

/// What InFlite was last given to say so with, from iOS 26: where Apple takes word for this iPhone’s widgets, and the pass that gave it. A new pass
/// ends the old one, and what the old one gave goes with it, so then it’s given again. (Not a secret: Apple sends to it only for whoever holds the owner’s key.)
struct GlanceGiven: Codable, Equatable {
  let token: String
  let pass: String
  /// The last of the widgets has gone, and InFlite hasn’t been told that yet.
  var isOver: Bool?

  static let name = "widget-told"
  private static let path = "/v2/push/glance", often: TimeInterval = 86_400
  private struct Sent: Encodable {
    let token: String
    let sandbox: Bool
  }

  /// Whoever hears of it first gives it: the widgets, or the app as it opens. InFlite has it once with each pass, and again after a day, as Apple may have
  /// told it meanwhile that the last was no good. What didn’t go is given the next time the app opens.
  static func give(_ address: Data, sandbox: Bool = isSandbox, now: Date = Date(), api: Api = Api(), shelf: Shelf = Shelf(), vault: Vault = Keychain()) async {
    guard !address.isEmpty, let pass = vault.pass else { return }
    let new = GlanceGiven(token: address.map { String(format: "%02x", $0) }.joined(), pass: pass.id)
    if let had = shelf.read(name, as: GlanceGiven.self), had.account == pass.account, had.value == new, now.timeIntervalSince(had.at) < often { return }
    do { try await api.say("PUT", path, Sent(token: new.token, sandbox: sandbox)) } catch { return }
    shelf.keep(new, as: name, account: pass.account, vault: vault)
  }

  /// There are no widgets left to tell. What didn’t get there is owed, and goes the next time the app opens (`onlyOwed`).
  static func end(onlyOwed: Bool = false, sandbox: Bool = isSandbox, api: Api = Api(), shelf: Shelf = Shelf(), vault: Vault = Keychain()) async {
    guard let had = shelf.read(name, as: GlanceGiven.self), !onlyOwed || had.value.isOver == true else { return }
    var over = had.value
    over.isOver = true
    if over != had.value { shelf.keep(over, as: name, account: had.account, vault: vault) }
    do { try await api.say("DELETE", path, Sent(token: over.token, sandbox: sandbox)) } catch ApiFault.offline, ApiFault.later { return } catch {}
    // (unless one’s been added meanwhile, and given)
    if shelf.read(name, as: GlanceGiven.self)?.value == over { shelf.drop(name) }
  }

  /// How long a widget may show an answer without asking again.
  static func stays(shelf: Shelf, vault: Vault) -> TimeInterval {
    guard let pass = vault.pass, shelf.read(name, as: GlanceGiven.self)?.value.pass == pass.id else { return WidgetAnswers.stays }
    return WidgetAnswers.told
  }

  static var isSandbox: Bool { Settings.apnsHost.contains("sandbox") }
}

// MARK: What's shown

/// What’s falling, or what’s up there.
struct SkyDoing: Equatable {
  /// the contract’s word for it: sun, moon, part, cloud, rain, snow, storm or fog
  var kind: String
  /// how hard it’s falling, from nothing to one
  var much: Double
}

struct DayPlan: Equatable {
  struct Row: Equatable, Identifiable {
    let id: String
    let title: String
    /// "14:00", or nothing for the whole day
    let time: String?
    /// where a tap goes
    let path: String
    var symbol = "calendar"
    var starts: Date?
    var ends: Date?
    var leave: Date?
    var place: String?
    var detail: String?
    /// a to-do that can be ticked from here, as it's known: the thing itself and its version
    var tick: Ticking?
  }
  /// what's left of today, in the order it comes
  let rows: [Row]
  /// tomorrow's first, for when nothing is
  let tomorrow: Row?
  /// "From 9:40", once it's old
  let from: String?
}

struct Ticking: Equatable {
  let item: String
  let version: Int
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

/// The hours and days after this one, for a widget with the room.
struct SkySoon: Equatable {
  struct Hour: Equatable, Identifiable {
    let id: Date
    /// "14:00"
    let time: String
    let temp: String
    let label: String
    let symbol: String
  }
  struct Day: Equatable, Identifiable {
    let id: String
    /// "Tuesday"
    let name: String
    let symbol: String?
    let high: String
    let low: String
  }
  let hours: [Hour]
  let days: [Day]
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

  /// How long an answer does for: other widgets made again with it use it too, and that's all once InFlite says when the day has changed.
  /// It says so a minute after (WAIT in services/live/src/glance.ts), so this is less than that: an answer from before the change would be shown again otherwise.
  static let stays: TimeInterval = again - 60
  static let told: TimeInterval = 45

  /// What's kept, if there's no need to ask: another widget's answer from the last half hour, unless something was changed on this
  /// iPhone since. So however many widgets there are, InFlite's asked once.
  static func held<Value: Codable>(_ name: String, as type: Value.Type, shelf: Shelf, vault: Vault, now: Date = Date(), within: TimeInterval = stays) -> Kept<Value>? {
    guard let kept = shelf.read(name, as: type), kept.account == vault.pass?.account, fresh(kept.at, now: now, stirred: shelf.stirred, within: within) else { return nil }
    return kept
  }
  static func fresh(_ at: Date, now: Date, stirred: Date?, within: TimeInterval = stays) -> Bool {
    at <= now && now.timeIntervalSince(at) < within && (stirred.map { $0 < at } ?? true)
  }
  /// When to ask next: half an hour after it was last asked, so that every widget asks at the same time and the first asks for them all.
  static func next(_ asked: Date?, now: Date) -> Date { max(now.addingTimeInterval(300), min(asked ?? now, now).addingTimeInterval(again)) }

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

  /// (what they read temperatures in is InFlite’s to know, so it isn’t said here)
  static func weather(api: Api, shelf: Shelf, vault: Vault) async -> WidgetAnswer<WeatherAnswer> {
    await ask("/v2/weather", as: WeatherAnswer.self, name: weatherName, api: api, shelf: shelf, vault: vault)
  }

  /// A week, for what's to be done in it. `to` is the day after the last one wanted.
  static func days(from now: Date, zone: TimeZone) -> [String: String] {
    ["from": date(now, zone), "to": date((0..<7).reduce(now) { at, _ in midnight(after: at, zone) }, zone)]
  }

  // MARK: The day at a given time

  /// Nil when what's kept says nothing about that day.
  static func plan(_ kept: Kept<DayAnswer>, at now: Date) -> DayPlan? {
    guard let zone = Self.zone(kept.value), let today = kept.value.days.first(where: { $0.date == date(now, zone) }) else { return nil }
    let next = date(midnight(after: now, zone), zone)
    let first = kept.value.days.first { $0.date == next }.flatMap { left(of: $0, at: now).first { $0.slot != "to-do" } }
    return DayPlan(
      rows: left(of: today, at: now).map { row($0, zone, at: now) },
      tomorrow: first.map { row($0, zone, at: now) },
      from: age(kept.at, at: now, zone)
    )
  }

  /// Timed things first, then all day, then to-dos, without what's over. A to-do's only behind them once it's done, however late it is
  /// (as app/src/parts/days.ts has it): one whose time has gone is the first of the to-dos, so that it hides nothing that's still to come.
  static func left(of day: DayAnswer.Day, at now: Date) -> [DayAnswer.Line] {
    let going = day.moments.filter { isPlan($0) && $0.past != true && ($0.type == "task" || (over($0).map { $0 > now } ?? true)) }
    let timed = going.filter { $0.slot == "timed" }.sorted { ($0.at ?? .distantFuture) < ($1.at ?? .distantFuture) }
    let missed = timed.filter { isMissed($0, at: now) }, coming = timed.filter { !isMissed($0, at: now) }
    return coming + going.filter { $0.slot == "all-day" } + missed + going.filter { $0.slot != "timed" && $0.slot != "all-day" }
  }

  /// Whether it's something of theirs that's happening: not a time that's still being voted on, nor something that's only been suggested, nor a
  /// message (as app/src/parts/today.ts has it). And money's never on a screen that anyone might see, whatever the pass may read.
  static func isPlan(_ line: DayAnswer.Line) -> Bool {
    // (each part of a trip has a # in its id as well, and is a plan)
    line.type != "money" && line.type != "message" && !line.id.hasPrefix("pln_") && !(line.type == "event" && line.id.contains("#"))
  }

  /// A to-do that had a time, which has gone.
  static func isMissed(_ line: DayAnswer.Line, at now: Date) -> Bool {
    guard line.type == "task", line.slot == "timed", line.past != true, let at = line.at else { return false }
    return at <= now
  }

  /// When it's over, as the day itself has it: a thing with no end is over once it's begun.
  static func over(_ line: DayAnswer.Line) -> Date? {
    guard let at = line.at else { return line.until }
    guard let until = line.until, until > at else { return at }
    return until
  }

  /// A to-do whose time has gone has none to begin at any more, and says when it was for.
  static func row(_ line: DayAnswer.Line, _ zone: TimeZone, at now: Date) -> DayPlan.Row {
    let time = line.slot == "timed" ? line.at.map { clock($0, zone, "HH:mm") } : nil
    let gone = isMissed(line, at: now), timed = line.slot == "timed" && !gone
    return DayPlan.Row(
      id: line.id, title: line.title, time: time, path: path(line), symbol: WidgetWords.symbol(of: line),
      starts: timed ? line.at : nil, ends: timed ? line.until : nil, leave: line.leave, place: line.where, detail: gone ? time.map { "Was for \($0)" } : line.detail,
      tick: ticking(line))
  }

  /// One that's theirs to tick: InFlite says so with the line itself.
  static func ticking(_ line: DayAnswer.Line) -> Ticking? {
    guard line.type == "task", let item = line.item, let act = line.actions?.first(where: { $0.kind == "done" || $0.kind == "undo" }) else { return nil }
    return Ticking(item: item, version: act.body?.version ?? 1)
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

  /// When what's shown changes by itself: as each thing begins and ends, when it's time to set off, at midnight, and once it's old.
  static func turns(_ kept: Kept<DayAnswer>, after now: Date) -> [Date] {
    guard let zone = Self.zone(kept.value) else { return [now] }
    let night = midnight(after: now, zone), all = kept.value.days.flatMap(\.moments).filter { $0.past != true }
    let ends = all.compactMap(over), starts = all.compactMap { $0.slot == "timed" ? $0.at : nil }, leaves = all.compactMap(\.leave)
    return turns(ends + starts + leaves + [night, kept.at.addingTimeInterval(old)], after: now, before: midnight(after: night, zone))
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

  /// The hours to come and the days after today, as InFlite gave them.
  static func soon(_ kept: Kept<WeatherAnswer>, at now: Date, fahrenheit: Bool) -> SkySoon {
    let answer = kept.value
    guard let zone = TimeZone(identifier: answer.zone) else { return SkySoon(hours: [], days: []) }
    let today = date(now, zone)
    let hours: [SkySoon.Hour] = answer.hours.filter { $0.at > now }.prefix(6).map { hour in
      SkySoon.Hour(id: hour.at, time: clock(hour.at, zone, "HH:mm"), temp: degrees(hour.temp, fahrenheit: fahrenheit), label: hour.label, symbol: symbol(hour.sky))
    }
    let days: [SkySoon.Day] = answer.days.filter { $0.date > today }.prefix(4).map { day in
      SkySoon.Day(id: day.date, name: weekday(day.date), symbol: day.sky.map { symbol($0) }, high: degrees(day.high, fahrenheit: fahrenheit), low: degrees(day.low, fahrenheit: fahrenheit))
    }
    return SkySoon(hours: hours, days: days)
  }

  // MARK: The sky behind them

  /// The sky to draw at a given time, from the forecast that’s kept, if it’s theirs. By the clock and the time of year without one.
  static func sky(_ kept: Kept<WeatherAnswer>?, for account: String?, at now: Date) -> HourSky {
    guard let kept, kept.account == account, let zone = TimeZone(identifier: kept.value.zone) else { return HourSky.at(now) }
    let today = kept.value.days.first { $0.date == date(now, zone) }
    let hour = kept.value.hours.first { $0.at <= now && now < $0.at.addingTimeInterval(3600) }
    return HourSky.at(now, sunrise: today?.sunrise, sunset: today?.sunset, weather: hour?.sky, zone: zone)
  }

  /// What it’s doing outside at a given time, by the same hours as the words about it. Nil when that’s not known, or no longer.
  static func doing(_ kept: Kept<WeatherAnswer>?, for account: String?, at now: Date) -> SkyDoing? {
    guard let kept, kept.account == account else { return nil }
    if let hour = kept.value.hours.first(where: { $0.at <= now && now < $0.at.addingTimeInterval(3600) }) { return SkyDoing(kind: hour.sky, much: min(1, max(0.15, (hour.mm ?? 1) / 4))) }
    return now.timeIntervalSince(kept.value.updated) > 5400 ? nil : SkyDoing(kind: kept.value.now.sky, much: 0.4)
  }

  /// The same times, and those when the sky’s colours have changed enough to be drawn again, or it’s begun to rain or stopped.
  static func withSky(_ turns: [Date], _ kept: Kept<WeatherAnswer>?, for account: String?) -> [Date] {
    guard let first = turns.first else { return turns }
    let end = max(turns.last ?? first, first.addingTimeInterval(12 * 3600))
    // (and as each hour of the forecast begins, which is when the weather can change)
    let hours = (kept?.value.hours.map(\.at) ?? []).filter { $0 > first && $0 < end }
    let steps = Set(stride(from: first.timeIntervalSince1970, to: end.timeIntervalSince1970, by: 1200).map { Date(timeIntervalSince1970: $0) } + hours + turns).sorted()
    var was = sky(kept, for: account, at: first), before = doing(kept, for: account, at: first)?.kind
    var all = Set(turns)
    for at in steps {
      let now = sky(kept, for: account, at: at), kind = doing(kept, for: account, at: at)?.kind, isNew = now.differs(from: was) || kind != before
      if isNew { all.insert(at) }
      if isNew || turns.contains(at) { (was, before) = (now, kind) }
    }
    return all.sorted()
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

  /// "Tuesday", from "2026-12-22"
  static func weekday(_ date: String) -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.calendar = Calendar(identifier: .gregorian)
    format.timeZone = TimeZone(identifier: "UTC")
    format.dateFormat = "yyyy-MM-dd"
    guard let day = format.date(from: date) else { return date }
    format.dateFormat = "EEEE"
    return format.string(from: day)
  }

  static func date(_ at: Date, _ zone: TimeZone) -> String { clock(at, zone, "yyyy-MM-dd") }

  static func midnight(after now: Date, _ zone: TimeZone) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let start = calendar.startOfDay(for: now)
    return calendar.startOfDay(for: calendar.date(byAdding: .day, value: 1, to: start) ?? start.addingTimeInterval(86400))
  }

  static func clock(_ at: Date, _ zone: TimeZone, _ shape: String) -> String {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.calendar = Calendar(identifier: .gregorian)
    format.timeZone = zone
    format.dateFormat = shape
    return format.string(from: at)
  }
}
