import SwiftUI

/// What a session or an activity is made of, side by side. A finger along it says what each one is.
struct BlocksPartView: View {
  private let part: BlocksPart
  @State private var picked: Int?
  @State private var wide: CGFloat = 1
  /// Where the finger went down, which the pull’s counted from.
  @State private var began: CGFloat?

  init(_ part: BlocksPart) { self.part = part }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text(words)
        .font(.body.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .contentTransition(.opacity)
        .animation(.easeOut(duration: 0.15), value: picked)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      BlocksBars(items: part.items, picked: picked)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
        .contentShape(Rectangle())
        .gesture(SidePull(right: true, left: true, moved: { pull($0) }, ended: { _ in began = nil }))
        .onTapGesture { place in
          let at = BlocksBars.at(part.items, Double(place.x / wide))
          picked = picked == at ? nil : at
        }
    }
    .padding(Room.card)
    .card()
    .sensoryFeedback(.selection, trigger: picked)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(picked == nil ? "" : words)
    .accessibilityAdjustableAction { way in
      guard !part.items.isEmpty else { return }
      switch way {
      case .increment: picked = min(part.items.count - 1, (picked ?? -1) + 1)
      case .decrement: picked = max(0, (picked ?? 1) - 1)
      @unknown default: break
      }
    }
  }

  private var words: String {
    guard let picked, part.items.indices.contains(picked) else { return part.says }
    return part.items[picked].label
  }

  /// (from the one that’s picked, or the middle)
  private func pull(_ x: CGFloat) {
    if began == nil { began = wide * CGFloat(BlocksBars.middle(part.items, picked)) }
    if let began { picked = BlocksBars.at(part.items, Double((began + x) / wide)) }
  }
}

/// The blocks themselves: how long each is across, how hard is how high, and its colour is its zone’s. They grow up one after the other.
struct BlocksBars: View {
  let items: [BlocksPart.Block]
  var tall: CGFloat = 92
  var picked: Int?
  @State private var grown = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static func all(_ items: [BlocksPart.Block]) -> Double { max(0.001, items.reduce(0) { $0 + max(0, $1.wide) }) }
  /// Which one is so far along, 0 to 1.
  static func at(_ items: [BlocksPart.Block], _ part: Double) -> Int? {
    var left = min(0.9999, max(0, part)) * all(items)
    for (n, item) in items.enumerated() {
      left -= max(0, item.wide)
      if left < 0 { return n }
    }
    return items.isEmpty ? nil : items.count - 1
  }
  static func middle(_ items: [BlocksPart.Block], _ at: Int?) -> Double {
    guard let at, items.indices.contains(at) else { return 0.5 }
    return (items.prefix(at).reduce(0) { $0 + max(0, $1.wide) } + max(0, items[at].wide) / 2) / all(items)
  }

  var body: some View {
    GeometryReader { room in
      let gap = min(3, room.size.width * 0.2 / CGFloat(max(1, items.count))), free = room.size.width - gap * CGFloat(max(0, items.count - 1)), all = Self.all(items)
      HStack(alignment: .bottom, spacing: gap) {
        ForEach(Array(items.enumerated()), id: \.offset) { n, item in
          block(item, n).frame(width: max(1, free * CGFloat(max(0, item.wide) / all)))
        }
      }
      .frame(width: room.size.width, height: room.size.height, alignment: .bottomLeading)
    }
    .frame(height: tall)
    .firstSeen { grown = true }
    .accessibilityHidden(true)
  }

  private func block(_ item: BlocksPart.Block, _ n: Int) -> some View {
    let high = max(10, tall * CGFloat(min(1, max(0, item.high)))), up = grown || still
    // (however many there are, the last is up within half a second)
    let wait = min(0.045, 0.4 / Double(max(1, items.count))) * Double(n)
    return UnevenRoundedRectangle(topLeadingRadius: 7, bottomLeadingRadius: 4, bottomTrailingRadius: 4, topTrailingRadius: 7, style: .continuous)
      .fill(LinearGradient(colors: [Glow.zone(item.zone), Glow.zone(item.zone).opacity(0.72)], startPoint: .top, endPoint: .bottom))
      .opacity(picked == nil || picked == n ? 1 : 0.4)
      .frame(height: up ? high : 6)
      .animation(still ? nil : .spring(response: 0.5, dampingFraction: 0.7).delay(wait), value: grown)
      .animation(.easeOut(duration: 0.15), value: picked)
  }
}
