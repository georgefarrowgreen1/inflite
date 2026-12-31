import Foundation

/// Which notices have been seen to on another of somebody’s devices, or aren’t true any more. Only sums: `AppNotices` finds what’s there, and
/// takes away what this says.
enum NoticesRead {
  /// Whether it does this, which is what the page is told as `can.reads`.
  static let can = true

  /// One that’s in Notification Centre: iOS’s name for it, what it’s about, and when it came.
  struct Told {
    let id: String
    let kind: NoticeKind
    let at: Date
  }

  /// Those to take away, by iOS’s names for them: from `chats`, which had been read `by` then. What came since stays, as nobody had seen it, and
  /// so does what’s from any other chat: somebody’s mark comes with nothing new to read, so having nothing waiting doesn’t mean it’s been seen.
  static func over(_ here: [Told], in chats: [String], by at: Date) -> [String] {
    let read = Set(chats)
    return here.filter { one in
      guard case .chat(let chat) = one.kind else { return false }
      return read.contains(chat) && one.at < at
    }.map(\.id)
  }

  /// One about something in their day: so many minutes before it, as they asked, or when to set off.
  struct Plan {
    let id: String
    let item: String
    /// Nil when it’s when to set off
    let before: Int?
    let title: String
    let body: String?
    let at: Date

    /// Nil when that isn’t what it’s about, by its tag, as services/core/src/views/alerts.ts writes it.
    init?(id: String, tag: String?, title: String, body: String?, at: Date) {
      let parts = (tag ?? "").components(separatedBy: ":")
      guard parts.count == 2, parts[0].hasPrefix("itm_"), parts[1] == "leave" || parts[1].range(of: "\\A[0-9]{1,6}\\z", options: .regularExpression) != nil else { return nil }
      self.id = id
      item = parts[0]
      before = Int(parts[1])
      self.title = title
      self.body = body
      self.at = at
    }

    /// Whether the plan’s gone, moved or past, by the day as InFlite has it. It stays if that can’t be told: once too often is better than not at all.
    func isOver(_ day: Kept<DayAnswer>, at now: Date) -> Bool {
      guard day.at > at, let zone = WidgetAnswers.zone(day.value), let last = day.value.days.last?.date, let missing = day.value.missing else { return false }
      // (one that’s after all the days there are, or whose calendar couldn’t be read, may well still be there. It’s never more than twelve hours from when to set off)
      guard WidgetAnswers.date(at.addingTimeInterval(before.map { Double($0) * 60 } ?? 12 * 3600), zone) <= last, missing.allSatisfy({ Self.elsewhere.contains($0.source) }) else { return false }
      return !day.value.days.contains { on in on.moments.contains { isIts($0) && isTrue(of: $0, on: on.date, zone, at: now) } }
    }

    /// What a plan is never in.
    private static let elsewhere: Set<String> = ["weather", "plans", "money", "messages", "trips", "people", "polls", "tasks"]

    /// The same thing from two calendars is one line in the day, and it may not be the one that’s spoken of here, so it’s known by its name as well.
    private func isIts(_ line: DayAnswer.Line) -> Bool {
      guard line.type == "event", WidgetAnswers.isPlan(line) else { return false }
      let name = line.title.trimmingCharacters(in: .whitespaces).lowercased(), said = title.trimmingCharacters(in: .whitespaces).lowercased()
      return line.item == item || (!name.isEmpty && (before == nil ? said.hasSuffix(name) : said == name))
    }

    /// Whether this one’s still to come, or going on, when the notice says it is.
    private func isTrue(of line: DayAnswer.Line, on date: String, _ zone: TimeZone, at now: Date) -> Bool {
      if line.past == true { return false }
      if let over = WidgetAnswers.over(line), over <= now { return false }
      if let starts = line.at, let body {
        let times = Self.times(in: body)
        if !times.isEmpty, !times.contains(WidgetAnswers.clock(starts, zone, "HH:mm")) { return false }
      }
      guard let due = due(line, on: date, zone) else { return true }
      // (said two minutes or more before it would be now: it’s later than it was. More than a day after: that was another of them, or it’s sooner. Between
      // those it may only have been brought late, as to a phone that was off)
      return due <= at.addingTimeInterval(120) && due >= at.addingTimeInterval(-26 * 3600)
    }

    /// When it would be said, as the plan now is. A whole day counts back from nine that morning.
    private func due(_ line: DayAnswer.Line, on date: String, _ zone: TimeZone) -> Date? {
      guard let before else { return line.leave }
      return (line.at ?? Self.nine(on: date, zone))?.addingTimeInterval(Double(before) * -60)
    }

    private static func nine(on date: String, _ zone: TimeZone) -> Date? {
      let format = DateFormatter()
      format.locale = Locale(identifier: "en_US_POSIX")
      format.calendar = Calendar(identifier: .gregorian)
      format.timeZone = zone
      format.dateFormat = "yyyy-MM-dd HH:mm"
      return format.date(from: "\(date) 09:00")
    }

    /// “14:00”, wherever there’s a time in it.
    private static func times(in body: String) -> [String] {
      guard let time = try? NSRegularExpression(pattern: "\\b[0-2][0-9]:[0-5][0-9]\\b") else { return [] }
      return time.matches(in: body, range: NSRange(body.startIndex..., in: body)).compactMap { Range($0.range, in: body).map { String(body[$0]) } }
    }
  }
}
