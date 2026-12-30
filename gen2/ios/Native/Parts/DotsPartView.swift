import SwiftUI

/// Two weeks of something, a dot to a day, over what’s usual for them. A finger along them says each day.
struct DotsPartView: View {
  private let part: DotsPart
  @State private var picked: Int?
  @State private var began: Int?
  @State private var wide: CGFloat = 1
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: DotsPart) { self.part = part }

  private var one: DotsPart.Dot? { picked.flatMap { part.items.indices.contains($0) ? part.items[$0] : nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let href = part.href {
        Button { native.open(href) } label: { head }.buttonStyle(Pressing(small: 0.98)).grows()
      } else { head }
      DotsChart(part: part, picked: picked)
        .frame(height: 120)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
        .contentShape(Rectangle())
        .gesture(SidePull(right: true, left: true, moved: { pull($0) }, ended: { _ in began = nil }))
        .onTapGesture { place in
          let at = nearest(Int(place.x / wide * CGFloat(part.items.count)))
          picked = picked == at ? nil : at
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(part.says)
        .accessibilityValue(one.map { "\($0.label), \($0.value)" } ?? "")
        .accessibilityAdjustableAction { way in
          switch way {
          case .increment: step(1)
          case .decrement: step(-1)
          @unknown default: break
          }
        }
    }
    .padding(Room.card)
    .card()
    .sensoryFeedback(.selection, trigger: picked)
  }

  private var head: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Text(one?.label ?? part.title).font(.body.weight(.semibold)).frame(maxWidth: .infinity, alignment: .leading)
        if let value = one?.value ?? part.value {
          Text(value)
            .font(.title2.weight(.bold))
            .monospacedDigit()
            .contentTransition(still ? .identity : .numericText())
        }
        if part.href != nil { Glyph("next", size: 14).foregroundStyle(Ink.soft) }
      }
      .foregroundStyle(Ink.main)
      if let detail = part.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .animation(still ? nil : Animation.small, value: picked)
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }

  /// The one nearest that has something to say.
  private func nearest(_ n: Int) -> Int? {
    let last = part.items.count - 1, to = min(last, max(0, n))
    return part.items.indices.filter { part.items[$0].part != nil }.min { abs($0 - to) < abs($1 - to) }
  }
  private func pull(_ x: CGFloat) {
    if began == nil { began = picked ?? part.items.count - 1 }
    if let began { picked = nearest(began + Int((x / wide * CGFloat(part.items.count)).rounded())) }
  }
  private func step(_ by: Int) {
    let all = part.items.indices.filter { part.items[$0].part != nil }
    guard let last = all.last else { return }
    guard let picked else { return self.picked = last }
    self.picked = (by > 0 ? all.first { $0 > picked } : all.last { $0 < picked }) ?? picked
  }
}

private struct DotsChart: View {
  let part: DotsPart
  let picked: Int?
  @State private var grown = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static func y(_ part: Double, _ tall: CGFloat) -> CGFloat { 10 + (tall - 20) * CGFloat(1 - min(1, max(0, part))) }

  var body: some View {
    GeometryReader { room in
      ZStack(alignment: .topLeading) {
        if let low = part.low, let high = part.high, high > low { usual(low, high, room.size) }
        ForEach(Array(part.items.enumerated()), id: \.offset) { n, item in
          if let at = item.part {
            dot(item, n).position(x: room.size.width * (CGFloat(n) + 0.5) / CGFloat(max(1, part.items.count)), y: Self.y(at, room.size.height))
          }
        }
      }
    }
    .firstSeen { grown = true }
  }

  /// What’s usual for them, behind.
  private func usual(_ low: Double, _ high: Double, _ size: CGSize) -> some View {
    let top = Self.y(high, size.height) - 8, foot = Self.y(low, size.height) + 8
    return RoundedRectangle(cornerRadius: 12, style: .continuous)
      .fill(Ink.fill)
      .frame(width: size.width, height: max(16, foot - top))
      .offset(y: top)
  }

  private func dot(_ item: DotsPart.Dot, _ n: Int) -> some View {
    let isOn = item.on == true, up = grown || still
    let fill = isOn ? AnyShapeStyle(LinearGradient(colors: [Glow.hex(0xf58aa8), Glow.hex(0xd6456f)], startPoint: .top, endPoint: .bottom)) : AnyShapeStyle(Ink.soft.opacity(0.62))
    return Circle()
      .fill(fill)
      .frame(width: 12, height: 12)
      .overlay { if picked == n { Circle().strokeBorder(Ink.main, lineWidth: 2.5).frame(width: 22, height: 22) } }
      .scaleEffect(up ? picked == n ? 1.15 : 1 : 0.01)
      .animation(still ? nil : .spring(response: 0.36, dampingFraction: 0.6).delay(Double(n) * 0.02), value: grown)
      .animation(still ? nil : Animation.small, value: picked)
  }
}
