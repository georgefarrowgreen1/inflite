// Next up: what's left of today, and tomorrow's first once nothing is.
import SwiftUI
import WidgetKit

struct DayEntry: TimelineEntry {
  enum Shown { case plan(DayPlan), note(String) }
  let date: Date
  let shown: Shown
}

struct DayProvider: TimelineProvider {
  /// Made up, for choosing a widget and while the first answer is on its way.
  static let example = DayPlan(
    rows: [
      DayPlan.Row(id: "1", title: "Coffee with Ada", time: "10:30", path: "/"),
      DayPlan.Row(id: "2", title: "Dentist", time: "14:00", path: "/"),
      DayPlan.Row(id: "3", title: "Buy bread", time: nil, path: "/"),
    ],
    tomorrow: nil, from: nil)

  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date(), shown: .plan(Self.example)) }

  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    if context.isPreview { return completion(placeholder(in: context)) }
    // (wanted at once, so it's from what's kept)
    let now = Date(), kept = Shelf().read(WidgetAnswers.dayName, as: DayAnswer.self)
    completion(DayEntry(date: now, shown: kept.flatMap { WidgetAnswers.plan($0, at: now) }.map(DayEntry.Shown.plan) ?? .note(WidgetSays.setUp)))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    Task {
      let answer = await WidgetAnswers.day(api: Api(), shelf: Shelf(), vault: Keychain()), now = Date()
      let entries: [DayEntry]
      switch answer {
      case .noPass: entries = [DayEntry(date: now, shown: .note(WidgetSays.setUp))]
      case .refused, .nothing: entries = [DayEntry(date: now, shown: .note(WidgetSays.away))]
      case .kept(let kept): entries = WidgetAnswers.turns(kept, after: now).map { at in DayEntry(date: at, shown: WidgetAnswers.plan(kept, at: at).map(DayEntry.Shown.plan) ?? .note(WidgetSays.away)) }
      }
      completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(WidgetAnswers.again))))
    }
  }
}

struct DayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "day", provider: DayProvider()) { DayWidgetView(entry: $0) }
      .configurationDisplayName("Next up")
      .description("What’s next in your day.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

struct DayWidgetView: View {
  let entry: DayEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    content
      .containerBackground(for: .widget) { Look.surface }
      .widgetURL(AppLink.url(opens))
  }

  /// One tap for the whole widget. A medium one has a link for each line as well.
  private var opens: String {
    guard case .plan(let plan) = entry.shown, family != .systemMedium else { return "/" }
    return plan.rows.first?.path ?? plan.tomorrow?.path ?? "/"
  }

  @ViewBuilder private var content: some View {
    switch (entry.shown, family) {
    case (.note(let words), .accessoryInline): Text(words)
    case (.note(let words), .accessoryRectangular): Text(words).font(Look.text(1)).frame(maxWidth: .infinity, alignment: .leading)
    case (.note(let words), _): home { WidgetNote(words: words) }
    case (.plan(let plan), .accessoryInline): inline(plan)
    case (.plan(let plan), .accessoryRectangular): locked(plan)
    case (.plan(let plan), .systemMedium) where !plan.rows.isEmpty: list(plan)
    case (.plan(let plan), _): home { lines(plan) }
    }
  }

  // MARK: The Home Screen

  private func home<Inside: View>(@ViewBuilder _ inside: () -> Inside) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text("Next up").font(Look.text(1).bold()).foregroundStyle(Look.link).accessibilityAddTraits(.isHeader)
      inside()
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  @ViewBuilder private func lines(_ plan: DayPlan) -> some View {
    if plan.rows.isEmpty {
      Text("Nothing else today").font(Look.text(3)).foregroundStyle(Look.ink)
      if let next = plan.tomorrow {
        VStack(alignment: .leading, spacing: 0) {
          WidgetNote(words: next.time.map { "Tomorrow, \($0)" } ?? "Tomorrow")
          Text(next.title).font(Look.text(3)).foregroundStyle(Look.ink).lineLimit(2).privacySensitive()
        }
        .accessibilityElement(children: .combine)
      }
    } else if let row = plan.rows.first {
      VStack(alignment: .leading, spacing: 0) {
        Text(row.time ?? "Today").font(Look.text(5).bold()).foregroundStyle(Look.ink).monospacedDigit()
        Text(row.title).font(Look.text(3)).foregroundStyle(Look.ink).lineLimit(3).privacySensitive()
      }
      .accessibilityElement(children: .combine)
    }
    if let from = plan.from { WidgetNote(words: from) }
  }

  /// Three lines and no heading, so that each is as tall as it can be to tap.
  private func list(_ plan: DayPlan) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(plan.rows.prefix(3)) { row in
        Link(destination: AppLink.url(row.path)) {
          HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
            Text(row.time ?? "Today").font(Look.text(2)).foregroundStyle(Look.mut).monospacedDigit()
            Text(row.title).font(Look.text(3)).foregroundStyle(Look.ink).lineLimit(1).privacySensitive()
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
          .contentShape(Rectangle())
          .accessibilityElement(children: .combine)
        }
      }
      if let from = plan.from { WidgetNote(words: from) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  // MARK: The Lock Screen

  private func locked(_ plan: DayPlan) -> some View {
    let row = plan.rows.first
    return VStack(alignment: .leading, spacing: 0) {
      Text(row.map { $0.time ?? "Today" } ?? "Nothing else today").font(Look.text(2).bold()).widgetAccentable()
      if let row { Text(row.title).font(Look.text(2)).lineLimit(plan.from == nil ? 2 : 1).privacySensitive() }
      else if let next = plan.tomorrow { Text("Tomorrow: \(next.title)").font(Look.text(2)).lineLimit(2).privacySensitive() }
      if let from = plan.from { Text(from).font(Look.text(1)) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private func inline(_ plan: DayPlan) -> some View {
    if let row = plan.rows.first { Text([row.time, row.title].compactMap { $0 }.joined(separator: " ")).privacySensitive() } else { Text("Nothing else today") }
  }
}
