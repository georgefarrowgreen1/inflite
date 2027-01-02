import SwiftUI

/// Things in the order somebody wants them. One’s picked up by its grip and put down where it’s wanted, and a switch turns it off.
struct NearOrderView: View {
  let part: NearOrderPart
  /// The order it was put in here, until the page has said so.
  @State private var mine: [String]?
  @State private var held: String?
  @State private var pulled: CGFloat = 0
  @State private var talls: [String: Double] = [:]
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var items: [NearOrderPart.Item] {
    guard let mine else { return part.items }
    let by = Dictionary(part.items.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    return mine.compactMap { by[$0] }
  }
  private func lands(_ items: [NearOrderPart.Item]) -> (from: Int, to: Int)? {
    guard let held, let from = items.firstIndex(where: { $0.id == held }) else { return nil }
    return (from, NearSums.lands(from, by: Double(pulled), talls: items.map { talls[$0.id] ?? 60 }))
  }

  var body: some View {
    let items = items, goes = lands(items)
    VStack(spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.element.id) { n, item in
        NearOrderRow(item: item, isHeld: held == item.id, hasLine: n > 0, pulls: { by in pulls(item.id, by) }, drops: { drops() }, lost: { lost(item.id) }, steps: { by in puts(n, n + by) })
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { talls[item.id] = Double($0) }
          .offset(y: offset(n, item, goes))
          .zIndex(held == item.id ? 1 : 0)
          .animation(still || held == item.id ? nil : Animation.small, value: goes?.to)
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .sensoryFeedback(.selection, trigger: goes?.to) { was, now in was != nil && now != nil }
    .sensoryFeedback(.impact(weight: .light), trigger: held) { _, now in now != nil }
    .onChange(of: part.items.map(\.id)) { if held == nil { mine = nil } }
    .task(id: mine) {
      // (it couldn’t be put there, and the page never said so)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      if !Task.isCancelled { withAnimation(still ? nil : Animation.page) { mine = nil } }
    }
  }

  private func offset(_ n: Int, _ item: NearOrderPart.Item, _ goes: (from: Int, to: Int)?) -> CGFloat {
    guard let goes else { return 0 }
    if n == goes.from { return pulled }
    let tall = CGFloat(talls[held ?? ""] ?? 60)
    if n > goes.from, n <= goes.to { return -tall }
    if n < goes.from, n >= goes.to { return tall }
    return 0
  }
  private func pulls(_ id: String, _ by: CGFloat) {
    if held == nil { held = id }
    guard held == id else { return }
    pulled = by
  }
  private func drops() {
    let goes = lands(items)
    withAnimation(still ? nil : Animation.small) {
      if let goes { puts(goes.from, goes.to) }
      held = nil
      pulled = 0
    }
  }
  /// It was taken from under the finger, by the page or a call, and not put down: it goes back.
  private func lost(_ id: String) {
    guard held == id else { return }
    withAnimation(still ? nil : Animation.small) {
      held = nil
      pulled = 0
    }
  }
  /// Told by its place among those that have one.
  private func puts(_ from: Int, _ to: Int) {
    let all = items
    guard from != to, all.indices.contains(from), all.indices.contains(to) else { return }
    let now = NearSums.moved(all, from: from, to: to), id = all[from].id
    mine = now.map(\.id)
    guard let at = now.filter({ $0.still != true }).firstIndex(where: { $0.id == id }) else { return }
    native.press(part.press, value: "\(id):\(at)")
  }
}

private struct NearOrderRow: View {
  let item: NearOrderPart.Item
  let isHeld: Bool
  let hasLine: Bool
  let pulls: (CGFloat) -> Void
  let drops: () -> Void
  let lost: () -> Void
  let steps: (Int) -> Void
  /// Which way it was turned, until the page has said so.
  @State private var mine: Bool?
  @GestureState private var isDown = false
  @Environment(Native.self) private var native

  private var isOn: Bool { mine ?? item.turn?.on ?? true }

  var body: some View {
    HStack(spacing: 12) {
      grip
      VStack(alignment: .leading, spacing: 0) {
        switched
        // (by itself and not in the switch’s own words, so that it can be got to with VoiceOver)
        if let act = item.act { Button(act.label) { native.press(act) }.font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minHeight: 44).buttonStyle(Pressing()) }
      }
    }
    .padding(.vertical, 10)
    .frame(minHeight: 60)
    .background { if isHeld { RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Room.sheet).shadow(color: .black.opacity(0.2), radius: 14, y: 6).padding(.horizontal, -10) } }
    .overlay(alignment: .top) { if hasLine, !isHeld { Rectangle().fill(Ink.line).frame(height: 1).padding(.leading, 40) } }
    .accessibilityAction(named: "Move up") { if item.still != true { steps(-1) } }
    .accessibilityAction(named: "Move down") { if item.still != true { steps(1) } }
  }

  @ViewBuilder private var switched: some View {
    if let turn = item.turn {
      Toggle(isOn: Binding(get: { isOn }, set: { on in
        mine = on
        native.press(turn.id)
      })) { words }
        .tint(Glow.turned)
        .disabled(turn.off == true)
        .onChange(of: turn.on) { mine = nil }
        .task(id: mine) {
          guard mine != nil else { return }
          try? await Task.sleep(nanoseconds: 5_000_000_000)
          if !Task.isCancelled { mine = nil }
        }
    } else {
      words.accessibilityElement(children: .combine)
    }
  }
  private var words: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(item.title).font(.body.weight(.medium)).foregroundStyle(Ink.main)
      if let detail = item.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .opacity(isOn ? 1 : 0.55)
  }

  @ViewBuilder private var grip: some View {
    if item.still == true {
      Color.clear.frame(width: 28, height: 44)
    } else {
      Glyph("grip", size: 20)
        .foregroundStyle(Ink.soft)
        .frame(width: 28, height: 44)
        .contentShape(Rectangle().inset(by: -8))
        .highPriorityGesture(
          DragGesture(minimumDistance: 1, coordinateSpace: .global)
            .updating($isDown) { _, down, _ in down = true }
            .onChanged { pulls($0.translation.height) }
            .onEnded { _ in drops() }
        )
        .onChange(of: isDown) { _, now in if !now { lost() } }
        .accessibilityHidden(true)
        .accessibilityIdentifier("near-grip-\(item.id)")
    }
  }
}
