// What Siri says of their day. Worked out for a given time from what the widgets keep, with no Siri here, so it’s tested without a phone.
import Foundation

enum SiriWords {
  static let signIn = "Open InFlite and sign in first."
  static let nothing = "InFlite can’t be reached just now. Try again in a moment."

  /// “Three things left today. Dentist at 9:30, Long ride at 14:00, and Buy milk to do.”
  static func today(_ kept: Kept<DayAnswer>, at now: Date) -> String {
    guard let zone = WidgetAnswers.zone(kept.value), let day = kept.value.days.first(where: { $0.date == WidgetAnswers.date(now, zone) }) else { return nothing }
    let left = Self.left(of: day, at: now)
    if left.isEmpty {
      guard let next = first(kept, after: now, zone, where: { $0.slot != "to-do" }) else { return "Nothing else today." }
      return "Nothing else today. Next is \(next)."
    }
    let said = left.prefix(4).map { line($0, zone) }, more = left.count - said.count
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

  // MARK: How

  /// (mail’s never read out, nor money, which the day’s own rule leaves out)
  private static func left(of day: DayAnswer.Day, at now: Date) -> [DayAnswer.Line] {
    WidgetAnswers.left(of: day, at: now).filter { $0.type != "message" }
  }

  /// “Long ride, tomorrow at 9:00”: the first there is, today or in the days after it.
  private static func first(_ kept: Kept<DayAnswer>, after now: Date, _ zone: TimeZone, where wanted: (DayAnswer.Line) -> Bool) -> String? {
    let today = WidgetAnswers.date(now, zone), tomorrow = WidgetAnswers.date(WidgetAnswers.midnight(after: now, zone), zone)
    for day in kept.value.days.filter({ $0.date >= today }).sorted(by: { $0.date < $1.date }) {
      guard let found = left(of: day, at: now).first(where: wanted) else { continue }
      let on = day.date == today ? "today" : day.date == tomorrow ? "tomorrow" : "on \(WidgetAnswers.weekday(day.date))"
      return "\(found.title), \(on)\(time(found, zone))"
    }
    return nil
  }

  private static func time(_ line: DayAnswer.Line, _ zone: TimeZone) -> String {
    guard line.slot == "timed", let at = line.at else { return "" }
    return " at \(WidgetAnswers.clock(at, zone, "H:mm"))"
  }

  private static func line(_ line: DayAnswer.Line, _ zone: TimeZone) -> String {
    switch line.slot {
    case "timed": return line.title + time(line, zone)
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
