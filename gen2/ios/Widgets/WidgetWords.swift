// What the widgets say and draw at any one moment, from what’s kept: the plan that’s next and what’s worth knowing about it, whether
// it’ll be dry, what’s left to do, and the week’s training. Pure, like WidgetAnswers, and tested with it.
import Foundation

/// The day as a picture has it: what’s next, and everything along the way the sun goes.
struct DayFace: Equatable {
  struct Bead: Equatable, Identifiable {
    let id: String
    /// how far along the day it is, from nothing to one
    let along: Double
    let symbol: String
  }
  let title: String
  /// the same for the large one, with its hour when that’s a word
  let long: String
  /// what’s worth knowing, and the same with its time for the small one
  let under: String
  let small: String
  let time: String?
  let symbol: String
  let isNight: Bool
  /// where the sun is, or the moon
  let sun: Double
  let beads: [Bead]
  /// what’s left, and tomorrow’s first once nothing is
  let rows: [DayPlan.Row]
  let path: String
}

struct Todo: Equatable, Identifiable {
  let id: String
  let title: String
  /// "Today", "14:30", "Friday"
  let when: String
  let done: Bool
  /// InFlite didn’t take the tick
  var missed: Bool { when == Self.notSent }
  static let notSent = "Didn’t go"
  /// nil when it can’t be ticked from here
  let tick: Ticking?
  let path: String
}

/// One tick on a widget, until InFlite’s own answer has it.
struct Ticked: Codable, Equatable {
  let item: String
  let done: Bool
  let at: Date
  /// false: InFlite didn’t take it
  let went: Bool
  static let name = "widget-ticks"
}

struct RainFace: Equatable {
  let title: String
  let under: String
  /// from nothing to one, now and each hour after
  let amounts: [Double]
  /// "Now", "18", "19"…
  let hours: [String]
}

struct TrainFace: Equatable {
  enum Bar: Equatable { case done(Double), today(Double), ahead(Double), rest }
  let bars: [Bar]
  let done: Int
  let of: Int
  let title: String
  let under: String
  let sport: String
  let shape: [Double]
  /// where it begins, only on its day
  let start: String?
  let page: String
}

/// Everything a widget may draw at one moment. Each draws its own part.
struct Lake: Equatable {
  var day: DayFace?
  var todos: [Todo] = []
  /// still to do today
  var left = 0
  var weather: SkyPlan?
  var outlook: String?
  var rain: RainFace?
  var soon = SkySoon(hours: [], days: [])
  var train: TrainFace?
  var sky: HourSky
  var doing: SkyDoing?
  /// "From 9:40"
  var from: String?
  /// why there’s nothing to show
  var note: String?
}

/// What’s kept, for whoever’s signed in.
struct LakeHeld {
  var account: String?
  var day: Kept<DayAnswer>?
  var weather: Kept<WeatherAnswer>?
  var training: Kept<TrainingGiven>?
  var ticks: [Ticked] = []
  /// as the phone’s set, for a forecast that doesn’t say what they read it in
  var fahrenheit = false
  /// what to say with nothing to show
  var note: String?

  /// The newest there is of the forecast itself and the one that came with the day.
  private var sky: Kept<WeatherAnswer>? {
    [weather, day.flatMap(WidgetWords.weather)].compactMap { $0 }.filter { $0.account == account }.max { $0.at < $1.at }
  }

  func at(_ now: Date) -> Lake {
    let theirs = sky, fahrenheit = theirs?.value.temp.map { $0 == "f" } ?? self.fahrenheit
    var lake = Lake(sky: WidgetAnswers.sky(theirs, for: account, at: now), doing: WidgetAnswers.doing(theirs, for: account, at: now), note: note)
    if let theirs {
      lake.weather = WidgetAnswers.plan(theirs, at: now, fahrenheit: fahrenheit)
      lake.soon = WidgetAnswers.soon(theirs, at: now, fahrenheit: fahrenheit)
      if lake.weather != nil {
        lake.outlook = WidgetWords.outlook(theirs.value, at: now)
        lake.rain = WidgetWords.rain(theirs.value, at: now)
      }
    }
    if let day, day.account == account {
      let shown = WidgetWords.ticked(day, ticks)
      lake.day = WidgetWords.face(shown, theirs, at: now)
      lake.todos = WidgetWords.todos(shown, ticks, at: now)
      lake.left = WidgetWords.left(shown, at: now)
      if lake.day != nil { lake.from = WidgetAnswers.plan(shown, at: now)?.from }
    }
    if let training, training.account == account { lake.train = WidgetWords.train(training.value, at: now, zone: day.flatMap { WidgetAnswers.zone($0.value) } ?? .current) }
    return lake
  }

  /// Now, and each time something that’s drawn changes: a plan beginning or ending, the hour, sunrise and sunset, a tick that’s been
  /// seen, and the light. As many as a widget can carry.
  func turns(after now: Date) -> [Date] {
    var all: [Date] = [now]
    if let day { all += WidgetAnswers.turns(day, after: now) + WidgetWords.goings(day.value).map { $0.addingTimeInterval(-WidgetWords.soon) } }
    let theirs = sky
    if let theirs {
      all += WidgetAnswers.turns(theirs, after: now)
      all += theirs.value.days.flatMap { [$0.sunrise, $0.sunset].compactMap { $0 } }
    }
    all += ticks.map { $0.at.addingTimeInterval($0.went ? WidgetWords.stays : 60) }
    let end = now.addingTimeInterval(24 * 3600)
    return Array(WidgetAnswers.withSky(Set(all).filter { $0 >= now && $0 <= end }.sorted(), theirs, for: account).prefix(48))
  }
}

// MARK: Which to bring up

/// Which widget it is, as each has its own reason to come to the top of a stack.
enum LakeFor { case day, todos, weather, training, ask }

extension LakeHeld {
  /// How much it matters that this one’s seen at a moment, from nothing to a hundred. iOS weighs each only against its own other moments, so
  /// what counts is which of them stand out: the hour before they’ve to go, rain on its way, and a day with training still to do.
  func weight(of what: LakeFor, _ lake: Lake, at now: Date) -> Double {
    switch what {
    case .day:
      guard let day, lake.day != nil, let zone = WidgetAnswers.zone(day.value) else { return 0 }
      let today = WidgetWords.ticked(day, ticks).value.days.first { $0.date == WidgetAnswers.date(now, zone) }, left = today.map { WidgetAnswers.left(of: $0, at: now) } ?? []
      guard let next = left.first(where: { $0.slot == "timed" && !WidgetAnswers.isMissed($0, at: now) }) else { return left.isEmpty ? 5 : 20 }
      if left.contains(where: { line in WidgetWords.going(line).map { $0 > now && $0.timeIntervalSince(now) <= WidgetWords.soon } ?? false }) { return 100 }
      guard let starts = next.at else { return 20 }
      // (on now, or they should be on their way to it)
      return starts <= now ? 40 : (next.leave.map { $0 <= now } ?? false) ? 90 : 20
    case .todos:
      guard lake.day != nil, lake.left > 0 else { return 0 }
      if lake.todos.contains(where: { $0.when == "Tonight" }) { return 60 }
      return lake.todos.contains { $0.when == "Late" } ? 40 : 20
    case .weather:
      guard lake.weather != nil else { return 0 }
      guard lake.rain != nil else { return 10 }
      return ["rain", "snow", "storm"].contains(lake.doing?.kind ?? "") ? 60 : 100
    case .training:
      guard let train = lake.train else { return 0 }
      return train.start != nil ? 80 : 10
    case .ask: return 0
    }
  }
}

enum WidgetWords {
  /// How long something that’s been ticked is still there, crossed off.
  static let stays: TimeInterval = 15 * 60
  /// How long before they’ve to go somewhere it’s the thing to be told of.
  static let soon: TimeInterval = 3600

  /// When they’ve to go for something with a time: when to set off, if that’s known, and when it starts if not.
  static func going(_ line: DayAnswer.Line) -> Date? {
    guard line.slot == "timed", line.past != true, WidgetAnswers.isPlan(line), let at = line.at else { return nil }
    return line.leave.map { min($0, at) } ?? at
  }
  static func goings(_ answer: DayAnswer) -> [Date] { answer.days.flatMap(\.moments).compactMap(going) }

  // MARK: Hours

  private static let names = ["midnight", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "noon"]
  private static func parts(_ at: Date, _ zone: TimeZone) -> (hour: Int, minute: Int) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    return (calendar.component(.hour, from: at), calendar.component(.minute, from: at))
  }
  /// "nine", for nine in the morning and at night: what’s said beside it always says which.
  static func hour(_ at: Date, _ zone: TimeZone) -> String {
    let h = parts(at, zone).hour
    return h <= 12 ? names[h] : names[h - 12]
  }

  /// "Leave at ten to", when the hour it’s to is the one it starts in. The clock otherwise.
  static func leave(_ leave: Date, for starts: Date, _ zone: TimeZone) -> String {
    let l = parts(leave, zone), s = parts(starts, zone), soon = starts.timeIntervalSince(leave)
    let to = [35: "twenty-five to", 40: "twenty to", 45: "quarter to", 50: "ten to", 55: "five to"][l.minute]
    if let to, s.minute == 0, soon > 0, soon < 1800 { return "Leave at \(to)" }
    return "Leave at " + WidgetAnswers.clock(leave, zone, "HH:mm")
  }

  // MARK: The day

  /// How far along the day’s arc: from six in the morning to ten at night.
  static func along(_ at: Date, _ zone: TimeZone) -> Double {
    let p = parts(at, zone)
    return min(1, max(0, (Double(p.hour) + Double(p.minute) / 60 - 6) / 16))
  }

  static func symbol(of line: DayAnswer.Line) -> String {
    if let session = line.session { return symbol(sport: session.sport) }
    let words = Set(line.title.lowercased().components(separatedBy: CharacterSet.letters.inverted))
    if !words.isDisjoint(with: ["dinner", "lunch", "breakfast", "brunch", "supper", "restaurant"]) { return "fork.knife" }
    if !words.isDisjoint(with: ["call", "phone", "ring"]) { return "phone" }
    switch line.type {
    case "activity": return "bicycle"
    case "task": return "checkmark"
    case "trip": return "suitcase"
    case "person": return "gift"
    default: return line.with?.isEmpty == false ? "person.2" : "calendar"
    }
  }
  static func symbol(sport: String) -> String {
    switch sport {
    case "ride": return "bicycle"
    case "run": return "figure.run"
    case "swim": return "figure.pool.swim"
    case "walk", "hike": return "figure.walk"
    case "strength": return "dumbbell"
    default: return "heart"
    }
  }

  /// Nil when what’s kept says nothing about that day.
  static func face(_ kept: Kept<DayAnswer>, _ weather: Kept<WeatherAnswer>?, at now: Date) -> DayFace? {
    guard let zone = WidgetAnswers.zone(kept.value), let plan = WidgetAnswers.plan(kept, at: now) else { return nil }
    let sky = WidgetAnswers.sky(weather, for: weather?.account, at: now), evening = parts(now, zone).hour >= 18
    let today = kept.value.days.first { $0.date == WidgetAnswers.date(now, zone) }?.moments ?? []
    let timed = today.filter { $0.slot == "timed" && $0.at != nil && $0.detail != "Done" && WidgetAnswers.isPlan($0) }.sorted { $0.at! < $1.at! }
    // (two at once would sit on top of each other)
    var beads: [DayFace.Bead] = []
    for line in timed {
      let along = Self.along(line.at!, zone)
      if beads.count < 5, along > 0, along < 1, along - (beads.last?.along ?? -1) > 0.1 { beads.append(DayFace.Bead(id: line.id, along: along, symbol: symbol(of: line))) }
    }
    let isNight = sky.stars >= 0.5
    func face(_ title: String, _ long: String, _ under: String, _ small: String, _ time: String?, _ symbol: String, _ rows: [DayPlan.Row], _ path: String) -> DayFace {
      DayFace(
        title: title, long: long, under: under, small: small, time: time, symbol: symbol, isNight: isNight,
        sun: isNight ? (parts(now, zone).hour < 12 ? 0.18 : 0.83) : along(now, zone), beads: beads, rows: rows, path: path)
    }
    // (in the evening tomorrow’s first is worth more than what could be done any time today)
    if let next = plan.tomorrow, plan.rows.isEmpty || evening && plan.rows.first?.starts == nil {
      return face("\(next.title) tomorrow", next.title, plan.rows.isEmpty ? "Nothing before it" : "\(plan.rows.count) still to do today", next.time.map { "Tomorrow, \($0)" } ?? "Tomorrow", next.time, next.symbol, plan.rows.isEmpty ? [next] : plan.rows, next.path)
    }
    guard let row = plan.rows.first else { return face("Nothing else today", "Nothing else today", "", "", nil, "checkmark", [], "/") }
    guard let starts = row.starts else {
      let says = row.detail ?? (row.tick != nil ? "To do today" : "All day")
      return face(row.title, row.title, says, says, nil, row.symbol, plan.rows, row.path)
    }
    let p = parts(starts, zone), whole = p.minute == 0 && row.title.count <= 20
    let place = row.place.flatMap { $0.count <= 16 && !row.title.localizedCaseInsensitiveContains($0) ? $0 : nil }
    return face(
      row.title, whole ? "\(row.title) at \(hour(starts, zone))" : row.title, under(row, today, weather, at: now, zone),
      starts <= now ? row.ends.map { "Until \(WidgetAnswers.clock($0, zone, "HH:mm"))" } ?? "Now" : [row.time, place.map { "at \($0)" }].compactMap { $0 }.joined(separator: " "),
      row.time, row.symbol, plan.rows, row.path)
  }

  /// The one thing worth knowing about what’s next: that it’s on, when to set off, that it’ll be wet, that nothing’s before it, or where it is.
  private static func under(_ row: DayPlan.Row, _ today: [DayAnswer.Line], _ weather: Kept<WeatherAnswer>?, at now: Date, _ zone: TimeZone) -> String {
    guard let starts = row.starts else { return row.detail ?? "" }
    if starts <= now { return row.ends.map { "Until \(WidgetAnswers.clock($0, zone, "HH:mm"))" } ?? "Now" }
    if let leave = row.leave, leave > now, leave < starts { return Self.leave(leave, for: starts, zone) }
    if let hour = weather?.value.hours.first(where: { $0.at <= starts && starts < $0.at.addingTimeInterval(3600) }), isWet(hour), row.symbol != "phone" { return hour.sky == "snow" ? "Wrap up" : "Take a coat" }
    if starts.timeIntervalSince(now) > 3600 { return "Free until then" }
    return row.place ?? row.detail ?? "Soon"
  }

  // MARK: What’s to be done

  /// What’s kept, with what’s been ticked here since. (One that comes round again is on its days ahead as well, and those are still to do)
  static func ticked(_ kept: Kept<DayAnswer>, _ ticks: [Ticked]) -> Kept<DayAnswer> {
    let since = ticks.filter { $0.went && $0.at >= kept.at }
    guard !since.isEmpty else { return kept }
    var answer = kept.value
    for d in answer.days.indices {
      for m in answer.days[d].moments.indices {
        let line = answer.days[d].moments[m]
        guard line.type == "task", line.id == line.item, let tick = since.last(where: { $0.item == line.item }) else { continue }
        answer.days[d].moments[m].past = tick.done
        answer.days[d].moments[m].detail = tick.done ? "Done" : nil
        if tick.done { answer.days[d].moments[m].at = tick.at }
      }
    }
    return Kept(value: answer, at: kept.at, account: kept.account)
  }

  /// Today’s, and the days after. One that’s just been done is first, until it’s been seen for a while.
  static func todos(_ kept: Kept<DayAnswer>, _ ticks: [Ticked], at now: Date) -> [Todo] {
    guard let zone = WidgetAnswers.zone(kept.value) else { return [] }
    let today = WidgetAnswers.date(now, zone), tomorrow = WidgetAnswers.date(WidgetAnswers.midnight(after: now, zone), zone), late = parts(now, zone).hour >= 18
    let missed = Set(ticks.filter { !$0.went && $0.at <= now && now.timeIntervalSince($0.at) < 60 }.map(\.item))
    var seen = Set<String>(), done: [Todo] = [], left: [Todo] = []
    for day in kept.value.days where day.date >= today {
      for line in day.moments where line.type == "task" {
        guard let item = line.item, !seen.contains(item) else { continue }
        if line.past == true {
          guard day.date == today, let at = line.at, at <= now, now.timeIntervalSince(at) < stays else { continue }
          seen.insert(item)
          done.append(Todo(id: line.id, title: line.title, when: "Done", done: true, tick: WidgetAnswers.ticking(line), path: WidgetAnswers.path(line)))
          continue
        }
        seen.insert(item)
        let when: String
        if missed.contains(item) { when = Todo.notSent }
        else if day.date != today { when = day.date == tomorrow ? "Tomorrow" : WidgetAnswers.weekday(day.date) }
        else if let due = line.due, due < today { when = "Late" }
        else if line.slot == "timed", let at = line.at { when = WidgetAnswers.clock(at, zone, "HH:mm") }
        else { when = late ? "Tonight" : "Today" }
        left.append(Todo(id: line.id, title: line.title, when: when, done: false, tick: WidgetAnswers.ticking(line), path: WidgetAnswers.path(line)))
      }
    }
    return done + left
  }

  static func left(_ kept: Kept<DayAnswer>, at now: Date) -> Int {
    guard let zone = WidgetAnswers.zone(kept.value) else { return 0 }
    return kept.value.days.first { $0.date == WidgetAnswers.date(now, zone) }?.moments.filter { $0.type == "task" && $0.past != true }.count ?? 0
  }

  // MARK: The weather

  /// The day’s own, as a forecast.
  static func weather(of kept: Kept<DayAnswer>) -> Kept<WeatherAnswer>? {
    let days = kept.value.days.filter { $0.weather != nil }
    guard let first = days.first, let sky = first.weather else { return nil }
    var seen = Set<Date>()
    let hours = days.flatMap { $0.weather?.hours ?? [] }.filter { seen.insert($0.at).inserted }.sorted { $0.at < $1.at }
    guard let now = hours.last(where: { $0.at <= kept.at }) ?? hours.first else { return nil }
    let whole = days.compactMap { d in d.weather?.day.map { WeatherAnswer.Day(date: d.date, high: $0.high, low: $0.low, sky: $0.sky, sunrise: $0.sunrise, sunset: $0.sunset) } }
    let value = WeatherAnswer(place: sky.place, zone: first.zone, say: "", now: WeatherAnswer.Now(temp: now.temp, sky: now.sky, label: now.label), hours: hours, days: whole, updated: kept.at, temp: sky.temp)
    return Kept(value: value, at: kept.at, account: kept.account)
  }

  static func isWet(_ hour: WeatherAnswer.Hour) -> Bool { ["rain", "snow", "storm"].contains(hour.sky) }
  private static func falls(_ sky: String) -> String { sky == "snow" ? "snow" : sky == "storm" ? "storms" : "rain" }

  /// "Dry until five, then rain". By day it’s about the hours until ten, and by night until eight. Nil once there are no hours left.
  static func outlook(_ answer: WeatherAnswer, at now: Date) -> String? {
    guard let zone = TimeZone(identifier: answer.zone) else { return nil }
    let h = parts(now, zone).hour, isNight = h >= 20 || h < 5
    let hours = answer.hours.filter { $0.at > now.addingTimeInterval(-3600) }.prefix(14).prefix { hour in
      let k = parts(hour.at, zone).hour
      return isNight ? k >= 20 || k < 8 : k >= 5 && k < 22
    }
    guard let first = hours.first, hours.count > 1 else { return nil }
    let all = isNight ? "all night" : "all day"
    if isWet(first) {
      let what = falls(first.sky).capitalized
      return hours.first { !isWet($0) }.map { "\(what) until \(hour($0.at, zone))" } ?? "\(what) \(all)"
    }
    if let wet = hours.first(where: isWet) { return "Dry until \(hour(wet.at, zone)), then \(falls(wet.sky))" }
    if first.sky == "fog", let clear = hours.first(where: { $0.sky != "fog" }) { return "Mist until \(hour(clear.at, zone))" + (["sun", "part"].contains(clear.sky) ? ", then sun" : "") }
    return hours.allSatisfy({ ["sun", "moon"].contains($0.sky) }) && isNight ? "Clear all night" : "Dry \(all)"
  }

  /// Rain that’s falling, or will be within two hours, and how hard over the next four. Nil without how much it’ll be.
  static func rain(_ answer: WeatherAnswer, at now: Date) -> RainFace? {
    guard let zone = TimeZone(identifier: answer.zone) else { return nil }
    let hours = Array(answer.hours.filter { $0.at > now.addingTimeInterval(-3600) }.prefix(5)), amounts = hours.compactMap(\.mm)
    guard hours.count == 5, amounts.count == 5, let first = hours.first, let most = amounts.max(), most > 0, hours.prefix(3).contains(where: isWet) else { return nil }
    let title: String
    if isWet(first) { title = outlook(answer, at: now) ?? "Rain" } else { title = "\(falls(hours.first(where: isWet)!.sky).capitalized) from \(hour(hours.first(where: isWet)!.at, zone))" }
    let peak = amounts.firstIndex(of: most) ?? 0, snow = hours[peak].sky == "snow"
    let heaviest = peak == 0 ? "Heaviest now." : "Heaviest at \(hour(hours[peak].at, zone))."
    return RainFace(
      title: title, under: "\(heaviest) \(snow ? "Wrap up." : "Take a coat.")", amounts: amounts.map { min(1, $0 / max(most, 1)) },
      hours: ["Now"] + hours.dropFirst().map { WidgetAnswers.clock($0.at, zone, "HH") })
  }

  // MARK: Training

  /// Nil when nothing’s known of this week.
  static func train(_ given: TrainingGiven, at now: Date, zone: TimeZone) -> TrainFace? {
    let today = WidgetAnswers.date(now, zone)
    guard let at = given.days.firstIndex(where: { $0.date == today }) else { return nil }
    let from = at - at % 7, week = Array(given.days[from..<min(given.days.count, from + 7)]), most = Double(max(60, week.map(\.minutes).max() ?? 60))
    let bars = week.map { day -> TrainFace.Bar in
      let tall = max(0.18, Double(day.minutes) / most)
      if day.done > 0 { return .done(tall) }
      guard day.planned > 0 else { return .rest }
      return day.date == today ? .today(tall) : day.date > today ? .ahead(tall) : .rest
    }
    let done = week.map(\.done).reduce(0, +), of = max(done, week.map(\.planned).reduce(0, +))
    guard let next = given.next.first(where: { $0.date >= today }) else {
      return TrainFace(bars: bars, done: done, of: of, title: "Nothing planned", under: of > 0 ? "\(done) of \(of) done" : "", sport: "ride", shape: [], start: nil, page: "/fitness")
    }
    let tomorrow = WidgetAnswers.date(WidgetAnswers.midnight(after: now, zone), zone), isToday = next.date == today
    let under = isToday ? next.detail : [next.date == tomorrow ? "Tomorrow" : WidgetAnswers.weekday(next.date), next.detail.components(separatedBy: ", ").last ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    return TrainFace(bars: bars, done: done, of: of, title: next.title, under: under, sport: next.sport, shape: next.shape, start: isToday ? next.start : nil, page: next.page)
  }
}
