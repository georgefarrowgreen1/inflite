import SwiftUI

/// A week, a day to a row: each its own sky along its hours, with what’s on it set out where it comes, and its name and a line under that. Pressed, it opens.
struct WeekRows: View {
  let part: DaysPart
  @EnvironmentObject private var native: Native

  var body: some View {
    VStack(spacing: 9) {
      ForEach(Array(part.items.enumerated()), id: \.element.day) { at, day in
        Button { native.open(day.href) } label: { WeekRow(day: day, isOn: part.on == day.day, seed: at) }
          .buttonStyle(Pressing(small: 0.98))
          .grows(day.href, corner: 24)
      }
    }
  }
}

private struct WeekRow: View {
  let day: DaysPart.Day
  let isOn: Bool
  let seed: Int
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .subheadline) private var wide: CGFloat = 56

  /// “Mon 12”: its short name and its day of the month. One that’s today, or tomorrow, is said so.
  private var name: String {
    let n = Int(day.day.suffix(2)).map { " \($0)" } ?? ""
    let isNamed = ["Today", "Tomorrow", "Yesterday"].contains(day.name)
    return isNamed ? day.name : day.name.prefix(3) + n
  }

  var body: some View {
    VStack(spacing: 0) {
      DaySky(day: day, seed: seed).frame(height: 42)
      words
        .padding(.horizontal, Room.card)
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
    }
    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    .card(24)
    .overlay { if isOn { RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Glow.words, lineWidth: 2) } }
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(isOn && day.name != "Today" ? "\(day.name), today" : day.name)
    .accessibilityValue([day.says, day.high.map { "High \($0)" }].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
  }

  private var words: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    return across {
      Text(name).font(.subheadline.weight(.bold)).foregroundStyle(isOn ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.main)).fixedSize().frame(minWidth: wide, alignment: .leading)
      Text(day.says).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(type.isAccessibilitySize ? nil : 1).frame(maxWidth: .infinity, alignment: .leading)
    }
    .multilineTextAlignment(.leading)
  }
}

/// A day’s sky from five in the morning to midnight, by its own forecast, with the hills in front and its plans at their hours.
private struct DaySky: View {
  let day: DaysPart.Day
  let seed: Int

  private var stops: [Gradient.Stop] {
    (0...19).map { step in
      let hour = ArcSums.first + Double(step), c = ArcSums.colour(hour, day.skies ?? [], up: day.up, down: day.down)
      return Gradient.Stop(color: Color(red: c.0, green: c.1, blue: c.2), location: Double(step) / 19)
    }
  }

  var body: some View {
    GeometryReader { room in
      ZStack(alignment: .topLeading) {
        LinearGradient(stops: stops, startPoint: UnitPoint(x: 0, y: 0.4), endPoint: UnitPoint(x: 1, y: 0.6))
        LowHills(seed: Double(seed)).fill(Room.paper.opacity(0.55))
        plans(room.size.width)
      }
    }
    .accessibilityHidden(true)
  }

  private func plans(_ width: CGFloat) -> some View {
    let its = day.plans ?? [], arc = ArcSums(width: Double(max(1, width - 40)), height: 0), places = arc.beads(its.map(\.at), now: 0, apart: 29)
    return ForEach(places, id: \.at) { place in
      Image(systemName: Glyph.symbol(its[place.at].glyph))
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: 26, height: 26)
        .background { Circle().fill(Glow.hex(0x1e1836).opacity(0.72)) }
        .position(x: 20 + CGFloat(place.x), y: 21)
    }
  }
}

private struct LowHills: Shape {
  let seed: Double

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
    for step in 0...40 {
      let k = Double(step) / 40, up = 0.3 + 0.13 * sin(k * 6.1 + seed * 1.7) + 0.07 * sin(k * 13.7 + seed * 2.9)
      path.addLine(to: CGPoint(x: rect.minX + rect.width * CGFloat(k), y: rect.maxY - rect.height * CGFloat(up)))
    }
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}
