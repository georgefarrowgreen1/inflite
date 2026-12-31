// What Siri says of their day. Worked out for a given time from what the widgets keep, with no Siri here, so it’s tested without a phone.
import Foundation

enum SiriWords {
  static let signIn = "Open InFlite and sign in first."
  static let nothing = "InFlite can’t be reached just now. Try again in a moment."

  /// “Three things left today. Dentist at 9:30, Long ride at 14:00, and Buy milk to do.”
  static func today(_ kept: Kept<DayAnswer>, at now: Date) -> String {
    guard let zone = WidgetAnswers.zone(kept.value), let day = kept.value.days.first(where: { $0.date == WidgetAnswers.date(now, zone) }) else { return nothing }
    let left = WidgetAnswers.left(of: day, at: now)
    if left.isEmpty {
      guard let next = first(kept, after: now, zone, where: { $0.slot != "to-do" }) else { return "Nothing else today." }
      return "Nothing else today. Next is \(next)."
    }
    let said = left.prefix(4).map { line($0, zone, at: now) }, more = left.count - said.count
    let count = left.count == 1 ? "One thing left today" : "\(number(left.count)) things left today"
    return "\(count). \(list(said + (more > 0 ? ["\(number(more).lowercased()) more"] : [])))."
  }

  /// “Your next ride is Long ride, tomorrow at 9:00.” One that’s begun is still the next until it’s over.
  static func ride(_ kept: Kept<DayAnswer>, at now: Date) -> String {
    guard let zone = WidgetAnswers.zone(kept.value) else { return nothing }
    guard let next = first(kept, after: now, zone, where: isRide) else { return "No rides planned this week." }
    return "Your next ride is \(next)."
  }

  static func isRide(_ line: DayAnswer.Line) -> Bool {
    if let session = line.session { return session.sport == "ride" }
    return line.type == "event" && line.title.range(of: "\\b(ride|riding|cycling|cycle|bike)\\b", options: [.regularExpression, .caseInsensitive]) != nil
  }

  static func added(_ title: String) -> String { "Added \(title) to your to-dos." }
  /// InFlite may have it or may not. Said again within ten minutes it goes under the same key (`SiriTry`), so there’s only ever the one.
  static let maybeAdded = "I couldn’t tell whether that was added. Say it again and it won’t be added twice."
  static func notAdded(_ why: String) -> String { why.isEmpty ? "That wasn’t added." : "That wasn’t added. \(why)" }

  // MARK: How

  /// “Long ride, tomorrow at 9:00”: the first there is, today or in the days after it.
  private static func first(_ kept: Kept<DayAnswer>, after now: Date, _ zone: TimeZone, where wanted: (DayAnswer.Line) -> Bool) -> String? {
    let today = WidgetAnswers.date(now, zone), tomorrow = WidgetAnswers.date(WidgetAnswers.midnight(after: now, zone), zone)
    for day in kept.value.days.filter({ $0.date >= today }).sorted(by: { $0.date < $1.date }) {
      guard let found = WidgetAnswers.left(of: day, at: now).first(where: wanted) else { continue }
      let on = day.date == today ? "today" : day.date == tomorrow ? "tomorrow" : "on \(WidgetAnswers.weekday(day.date))"
      return "\(found.title), \(on)\(time(found, zone))"
    }
    return nil
  }

  private static func time(_ line: DayAnswer.Line, _ zone: TimeZone) -> String {
    guard line.slot == "timed", let at = line.at else { return "" }
    return " at \(WidgetAnswers.clock(at, zone, "H:mm"))"
  }

  private static func line(_ line: DayAnswer.Line, _ zone: TimeZone, at now: Date) -> String {
    switch line.slot {
    // (a to-do whose time has gone is only still to do)
    case "timed" where !WidgetAnswers.isMissed(line, at: now): return line.title + time(line, zone)
    case "all-day": return "\(line.title) all day"
    default: return "\(line.title) to do"
    }
  }

  private static func list(_ all: [String]) -> String {
    guard all.count > 1, let last = all.last else { return all.first ?? "" }
    return "\(all.dropLast().joined(separator: ", ")) and \(last)"
  }

  private static func number(_ n: Int) -> String {
    let words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]
    return words.indices.contains(n) ? words[n] : String(n)
  }
}

/// What Siri says of a ride once it’s been asked to pause it or carry on: never how far it is, as anyone may be asking.
enum RideSaid: String {
  case paused = "Paused."
  case going = "Going again."
  case nothing = "There’s no ride on."
  /// iOS won’t let it hear where it is until it’s opened: the phone stopped the app, or it’s been paused for hours
  case open = "Open InFlite to carry on."

  init(_ state: RideRecord.State?, isCut: Bool, hears: Bool) {
    switch state {
    case .on: self = .going
    case .paused: self = isCut || !hears ? .open : .paused
    case .finished, nil: self = .nothing
    }
  }
}

/// A to-do Siri sent that InFlite never answered for, so that saying it again is the same one and not another. What it was isn’t kept, only
/// what it comes to (`mark`). It’s with what the widgets keep, so it goes as they sign out and is in no backup.
struct SiriTry: Codable, Equatable {
  let account: String
  let key: String
  let mark: String
  let at: Date
  static let lasts: TimeInterval = 600

  private static let name = "siri-tried"

  /// The last one, if it’s still any use. One that isn’t goes.
  static func last(on shelf: Shelf, now: Date) -> SiriTry? {
    guard let had = shelf.read(name, as: SiriTry.self)?.value else { return nil }
    if now.timeIntervalSince(had.at) < lasts { return had }
    drop(from: shelf)
    return nil
  }
  func keep(on shelf: Shelf, vault: Vault) { shelf.keep(self, as: Self.name, account: account, vault: vault) }
  static func drop(from shelf: Shelf) { shelf.drop(name) }

  /// The key to send a to-do under: the one it was last tried with, if it’s the same one by the same person a moment ago.
  static func key(_ title: String, for account: String, after last: SiriTry?, now: Date, mark: (String) -> String) -> String {
    let fresh = "siri-\(UUID().uuidString)"
    guard let last, last.account == account, now >= last.at, now.timeIntervalSince(last.at) < lasts, last.mark == mark(last.key + title) else { return fresh }
    return last.key
  }
}
