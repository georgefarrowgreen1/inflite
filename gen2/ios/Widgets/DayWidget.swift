// Today: what’s next on the way the sun goes, and what’s worth knowing about it.
import SwiftUI
import WidgetKit

struct DayWidget: Widget {
  var body: some WidgetConfiguration {
    // (its name on people’s Home Screens already, so it stays)
    StaticConfiguration(kind: "day", provider: LakeProvider(wants: .day, what: .day)) { entry in
      LakeWidget(lake: entry.lake, part: .peaks, opens: entry.lake.day?.path ?? "/") { DayFaceView(lake: entry.lake, family: $0) }
    }
    .configurationDisplayName("Today")
    .description("What’s next, and the rest of your day.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    .contentMarginsDisabled()
    .hearsOfChanges()
  }
}

struct DayFaceView: View {
  let lake: Lake
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if let day = lake.day {
      switch family {
      case .accessoryInline: Label([day.time, day.title].compactMap { $0 }.joined(separator: " "), systemImage: day.symbol).privacySensitive()
      case .accessoryRectangular: locked(day)
      case .systemMedium: medium(day)
      case .systemLarge: large(day)
      default: small(day)
      }
    } else {
      LakeNote(words: lake.note ?? WidgetSays.away, family: family)
    }
  }

  // (with the largest words there’s no room for the way the sun goes)
  private var hasArc: Bool { !type.isAccessibilitySize }

  private func small(_ day: DayFace) -> some View {
    ZStack(alignment: .bottomLeading) {
      if hasArc { DayArc(day: day, base: 0.53, rise: 0.35, inset: 16, isSmall: true) }
      VStack(alignment: .leading, spacing: 2) {
        Text(day.small.hasPrefix("Tomorrow") ? day.long : day.title).font(Look.text(4).bold()).lineLimit(hasArc ? 1 : 3).minimumScaleFactor(0.75).privacySensitive()
        if !day.small.isEmpty { Text(lake.from ?? day.small).font(Look.text(2)).lineLimit(1).minimumScaleFactor(0.75).privacySensitive() }
      }
      .overLake(ink)
      .padding(.horizontal, Look.space4)
      .padding(.bottom, 14)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
    .accessibilityElement(children: .combine)
  }

  private func medium(_ day: DayFace) -> some View {
    ZStack(alignment: .bottomLeading) {
      if hasArc { DayArc(day: day, base: 0.61, rise: 0.44, inset: 20) }
      HStack(alignment: .lastTextBaseline, spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 1) {
          Text(day.title).font(Look.text(5).bold()).lineLimit(hasArc ? 1 : 2).minimumScaleFactor(0.7).privacySensitive()
          Text(lake.from ?? day.under).font(Look.text(2)).lineLimit(1).minimumScaleFactor(0.75).privacySensitive()
        }
        Spacer(minLength: 0)
        if let time = day.time { Text(time).font(Look.text(5).weight(.semibold)).monospacedDigit().lineLimit(1).fixedSize().privacySensitive() }
      }
      .overLake(ink)
      .padding(.horizontal, 18)
      .padding(.bottom, 14)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
    .accessibilityElement(children: .combine)
  }

  private func large(_ day: DayFace) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: 3) {
        Text(day.long).font(Look.text(6).bold()).lineLimit(hasArc ? 1 : 2).minimumScaleFactor(0.7).privacySensitive()
        Text(lake.from ?? lake.outlook ?? day.under).font(Look.text(3)).lineLimit(1).minimumScaleFactor(0.75).privacySensitive()
      }
      .overLake(ink)
      .padding(.horizontal, 18)
      .padding(.top, 18)
      .accessibilityElement(children: .combine)
      if hasArc { DayArc(day: day, base: 0.88, rise: 0.72, inset: 20) } else { Spacer(minLength: Look.space2) }
      ViewThatFits(in: .vertical) {
        rows(day.rows, 3)
        rows(day.rows, 2)
        rows(day.rows, 1)
      }
      .padding(Look.space3 - 2)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  @ViewBuilder private func rows(_ all: [DayPlan.Row], _ most: Int) -> some View {
    let shown = Array(all.prefix(most))
    if !shown.isEmpty {
      VStack(spacing: 0) {
        ForEach(shown) { row in
          Group {
            if let tick = row.tick {
              Toggle(isOn: false, intent: TickIntent(tick, done: true)) { words(row) }.toggleStyle(TickStyle())
            } else {
              Link(destination: AppLink.url(row.path)) {
                HStack(spacing: Look.space3) {
                  Image(systemName: row.symbol).font(Look.text(3)).frame(width: 24)
                  words(row)
                }
                .contentShape(Rectangle())
              }
            }
          }
          .frame(minHeight: 46)
          .foregroundStyle(OnSky.words)
          if row.id != shown.last?.id { LakeRule() }
        }
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 2)
      .background { LakeGlass(shape: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
    }
  }

  private func words(_ row: DayPlan.Row) -> some View {
    HStack(spacing: Look.space2) {
      Text(row.title).font(Look.text(3).weight(.semibold)).lineLimit(1).privacySensitive()
      Spacer(minLength: 0)
      if let time = row.time { Text(time).font(Look.text(3)).monospacedDigit().lineLimit(1).privacySensitive() }
    }
  }

  // MARK: The Lock Screen

  private func locked(_ day: DayFace) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Label(day.title, systemImage: day.symbol).font(Look.text(2).bold()).lineLimit(1).widgetAccentable()
      if let time = day.time { Text(time).font(Look.text(2)).monospacedDigit() }
      if let last = lake.from ?? (day.under.isEmpty ? nil : day.under) { Text(last).font(Look.text(2)).lineLimit(1) }
    }
    .privacySensitive()
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

struct LakeRule: View {
  var body: some View { Rectangle().fill(Color.white.opacity(0.18)).frame(height: 0.5) }
}

// MARK: The way the sun goes

/// From six in the morning to ten at night: what’s on it, how far the day’s gone, and the sun, or the moon.
struct DayArc: View {
  let day: DayFace
  /// where its ends are from the top, how far it rises, and how far in it starts
  let base: CGFloat
  let rise: CGFloat
  let inset: CGFloat
  var isSmall = false
  @Environment(\.lakeInk) private var ink

  var body: some View {
    GeometryReader { room in
      let size: CGSize = room.size
      let sun: CGPoint = point(day.sun, in: size)
      ZStack(alignment: .topLeading) {
        way(to: 1, in: size).stroke(Color.white.opacity(0.55), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [1, 6]))
        if !day.isNight { way(to: day.sun, in: size).stroke(ink == .full ? Color(red: 1, green: 0.89, blue: 0.69).opacity(0.85) : Color.white, style: StrokeStyle(lineWidth: 2, lineCap: .round)) }
        ForEach(day.beads) { bead in
          // (the small one has room for what’s next, and no more)
          if !isSmall || bead.along > day.sun { mark(bead.symbol).position(point(bead.along, in: size)) }
        }
        light.position(sun)
      }
    }
    .accessibilityHidden(true)
  }

  private func mark(_ symbol: String) -> some View {
    Image(systemName: symbol)
      .font(.system(size: 12, weight: .semibold))
      .foregroundStyle(OnSky.words)
      .frame(width: 28, height: 28)
      .background { LakeGlass(shape: Circle()) }
  }

  @ViewBuilder private var light: some View {
    if ink != .full {
      Circle().fill(Color.white).frame(width: 18, height: 18).widgetAccentable()
    } else {
      let rim = day.isNight ? Color(red: 0.725, green: 0.77, blue: 0.886) : Color(red: 1, green: 0.81, blue: 0.49)
      let glow = day.isNight ? Color(red: 0.78, green: 0.84, blue: 1) : Color(red: 1, green: 0.76, blue: 0.45)
      ZStack {
        Circle().fill(RadialGradient(colors: [glow.opacity(0.7), glow.opacity(0)], center: .center, startRadius: 6, endRadius: 30)).frame(width: 60, height: 60)
        Circle().fill(RadialGradient(colors: [.white, .white, rim], center: UnitPoint(x: 0.42, y: 0.38), startRadius: 2, endRadius: 15)).frame(width: 22, height: 22)
      }
    }
  }

  private func point(_ along: Double, in size: CGSize) -> CGPoint {
    CGPoint(x: inset + (size.width - inset * 2) * CGFloat(along), y: size.height * (base - rise * CGFloat(sin(Double.pi * along))))
  }
  private func way(to end: Double, in size: CGSize) -> Path {
    var path = Path()
    path.move(to: point(0, in: size))
    let steps = max(1, Int(end * 40))
    for i in 1...steps { path.addLine(to: point(end * Double(i) / Double(steps), in: size)) }
    return path
  }
}
