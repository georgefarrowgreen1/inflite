import SwiftUI

/// All of a tile: how it’ll be through the day, with a finger along it, and on the days beside it.
struct DialSheet: View {
  let dial: Dial
  @State private var at: Int?
  @State private var tall: CGFloat = 0
  @Environment(\.dismiss) private var dismiss
  @Environment(\.dynamicTypeSize) private var type

  private var more: Dial.More { dial.more ?? Dial.More(value: dial.value ?? dial.title, says: dial.says) }
  private var hours: [Dial.More.Hour] { more.hours ?? [] }
  private var isBars: Bool { dial.id == "rain" }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 14) {
        HStack {
          Text(dial.title).font(.headline).accessibilityAddTraits(.isHeader)
          Spacer(minLength: 8)
          Button { dismiss() } label: { Image(systemName: "xmark").font(.body.weight(.semibold)).frame(width: 44, height: 44).background(Color.white.opacity(0.16), in: Circle()) }
            .buttonStyle(Pressing())
            .accessibilityLabel("Close")
        }
        said
        if hours.count > 1 { DialLine(hours: hours, marks: more.marks ?? [], isBars: isBars, at: $at) }
        Text(more.says).font(.body).opacity(0.94).fixedSize(horizontal: false, vertical: true)
        if let days = more.days { week(days) }
      }
      .padding(.horizontal, 20)
      .padding(.top, 16)
      .padding(.bottom, 26)
      .frame(maxWidth: Room.widest, alignment: .leading)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
    }
    .scrollBounceBehavior(.basedOnSize)
    .foregroundStyle(.white)
    .presentationDetents(type.isAccessibilitySize ? [.large] : tall > 0 ? [.height(tall)] : [.medium])
    .presentationDragIndicator(.hidden)
    .presentationCornerRadius(34)
    .presentationBackground { SkySheetBack() }
    .environment(\.colorScheme, .dark)
  }

  private var said: some View {
    let one = at.flatMap { hours.indices.contains($0) ? hours[$0] : nil }, bits = one?.value.split(separator: " ", maxSplits: 1).map(String.init)
    let value = bits?.first ?? more.value, unit = one.map { [bits?.dropFirst().first, "at \($0.time)"].compactMap { $0 }.joined(separator: " ") } ?? more.unit
    return ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 6) { figure(value); if let unit { Text(unit).font(.title3) } }
      VStack(alignment: .leading, spacing: 2) { figure(value); if let unit { Text(unit).font(.title3) } }
    }
    .accessibilityElement(children: .combine)
  }
  private func figure(_ value: String) -> some View {
    Text.close(value, by: -1).font(.system(.largeTitle, design: .default).weight(.semibold)).monospacedDigit().contentTransition(.numericText())
  }

  @ViewBuilder private func week(_ days: [Dial.More.Day]) -> some View {
    if type.isAccessibilitySize {
      VStack(spacing: 10) { ForEach(Array(days.enumerated()), id: \.offset) { _, day in HStack { Text(day.short); Spacer(); Text(day.value).fontWeight(.semibold) }.accessibilityElement(children: .combine) } }
    } else {
      HStack(spacing: 0) {
        ForEach(Array(days.enumerated()), id: \.offset) { _, day in
          VStack(spacing: 5) {
            Text(day.short).font(.footnote).opacity(0.88)
            if let turn = day.turn { Image(systemName: "arrow.up").font(.body.weight(.bold)).foregroundStyle(Glow.accent).rotationEffect(.degrees(turn)).frame(height: 22).accessibilityHidden(true) }
            Text(day.value).font(.callout.weight(.semibold)).monospacedDigit()
          }
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .frame(maxWidth: .infinity)
          .accessibilityElement(children: .combine)
        }
      }
      .padding(.vertical, 12)
      .background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
  }
}

private struct SkySheetBack: View {
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  var body: some View {
    ZStack {
      if solid || contrast == .increased { Look.surface } else {
        Rectangle().fill(.ultraThinMaterial)
        LinearGradient(colors: [Glow.hex(0x2a3f63).opacity(0.72), Glow.hex(0x1b2946).opacity(0.86)], startPoint: .top, endPoint: .bottom)
      }
    }
    .environment(\.colorScheme, .dark)
  }
}

/// A day of it by the hour.
private struct DialLine: View {
  let hours: [Dial.More.Hour]
  let marks: [Dial.More.Mark]
  let isBars: Bool
  @Binding var at: Int?
  @State private var wide: CGFloat = 330
  @State private var isHeld = false

  private static let tall: CGFloat = 132, side: CGFloat = 30
  private var far: CGFloat { max(1, wide - Self.side - 12) }
  private func x(_ n: Int) -> CGFloat { 6 + far * CGFloat(n) / CGFloat(max(1, hours.count - 1)) }

  var body: some View {
    let xs = hours.indices.map { x($0) }, line = Heights(all: hours.map(\.part))
    VStack(spacing: 4) {
      ZStack(alignment: .topLeading) {
        ForEach(marks, id: \.label) { mark in
          let y = Self.tall * (1 - CGFloat(mark.part))
          Rectangle().fill(Color.white.opacity(0.16)).frame(width: far + 12, height: 0.7).offset(y: y)
          Text(mark.label).font(.caption2).monospacedDigit().opacity(0.8).offset(x: far + 18, y: y - 7)
        }
        ZStack {
          if isBars { RibbonBars(heights: line, xs: xs, wide: 8).fill(SkyInk.rain) } else {
            RibbonLine(heights: line, xs: xs, isShade: true).fill(LinearGradient(colors: [SkyInk.rain.opacity(0.35), SkyInk.rain.opacity(0)], startPoint: .top, endPoint: .bottom))
            if hours.allSatisfy({ $0.more != nil }) { RibbonLine(heights: Heights(all: hours.map { $0.more ?? 0 }), xs: xs).stroke(Color.white.opacity(0.8), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [1, 6])) }
            RibbonLine(heights: line, xs: xs).stroke(SkyInk.rain, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
          }
        }
        .frame(height: Self.tall)
        if let at, hours.indices.contains(at) {
          Rectangle().fill(Color.white.opacity(0.75)).frame(width: 1.5, height: Self.tall).offset(x: x(at) - 0.75)
          Circle().fill(Color.white).frame(width: 17, height: 17).scaleEffect(isHeld ? 1.25 : 1).offset(x: x(at) - 8.5, y: Self.tall * (1 - CGFloat(hours[at].part)) - 8.5)
        }
      }
      .frame(height: Self.tall)
      ZStack(alignment: .topLeading) {
        Color.clear.frame(height: 16)
        ForEach(Array(hours.enumerated()), id: \.offset) { n, hour in
          if hour.time.hasSuffix("00"), let clock = Int(hour.time.prefix(2)), clock % 6 == 0 { Text(hour.time).font(.caption2).monospacedDigit().opacity(0.85).fixedSize().offset(x: max(0, x(n) - (n == 0 ? 6 : 14))) }
        }
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .contentShape(Rectangle())
    .onTapGesture { spot in go(spot.x) }
    .modifier(Slid { x in
      if let x {
        if !isHeld { isHeld = true }
        go(x)
      } else { isHeld = false }
    })
    .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Through the day")
    .accessibilityValue(told)
    .accessibilityAdjustableAction { way in at = min(hours.count - 1, max(0, (at ?? 0) + (way == .increment ? 1 : -1))) }
  }
  private var told: String {
    guard let at, hours.indices.contains(at) else { return hours.first.map { "\($0.time): \($0.value)" } ?? "" }
    return "\(hours[at].time): \(hours[at].value)"
  }
  private func go(_ to: CGFloat) {
    let n = min(hours.count - 1, max(0, Int(((to - 6) / far * CGFloat(max(1, hours.count - 1))).rounded())))
    if at != n { at = n }
  }
}
