import SwiftUI

/// A session that’s being written, and its own shape is what’s changed: press a step to pick it, pull its top for how hard and its edge for how long, and + adds one. In the largest words, and for whoever’s listening, it’s a list with plus and minus.
struct DeepWriteView: View {
  private let part: DeepWritePart
  private let id: String
  /// As they’ve just made it, until the web says the same.
  @State private var mine: [DeepWritePart.Item]?
  /// Which of them is picked: the same step can be there many times.
  @State private var picked: Int?
  @State private var held: Held?
  @State private var waits = 0
  @State private var wide: CGFloat = 358
  @State private var spot = SunSpot()
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var listens
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type

  /// What a finger has hold of, as it was when it took it.
  private struct Held: Equatable {
    var grip: HandSums.Grip
    var n: Int
    var was: DeepWritePart.Item
    var scale: Double
  }

  init(part: DeepWritePart, id: String) {
    self.part = part
    self.id = id
  }

  private static let tall: CGFloat = 250
  /// As tall as the hardest there is: over it there’s room for the picked one’s own handle.
  private static let most: CGFloat = 220
  private static let tail: CGFloat = 64

  private var items: [DeepWritePart.Item] { mine ?? part.items }
  private var at: Int? {
    if let picked, items.indices.contains(picked), part.on == nil || held != nil || items[picked].id == part.on || waits > 0 { return picked }
    return items.firstIndex { $0.id == part.on }
  }
  private var scale: Double { held?.scale ?? HandSums.scale(part, items, wide: Double(wide - Self.tail)) }

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      Text(part.says).font(.headline).foregroundStyle(Ink.main).contentTransition(still ? .identity : .numericText()).fixedSize(horizontal: false, vertical: true).padding(.horizontal, FitsRoom.side).accessibilityAddTraits(.isHeader)
      if items.isEmpty { nothing } else if type.isAccessibilitySize || listens || switched { list } else {
        picture
        if let at { words(items[at]) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .sensoryFeedback(.selection, trigger: at) { _, now in now != nil }
    .sensoryFeedback(.impact(weight: .light), trigger: items) { _, _ in held != nil }
    .onChange(of: part) { _, now in
      guard held == nil, let was = mine else { return }
      // (what comes back may be from before the last thing they did, and is let by)
      if now.items == was || now.items.map(\.id) != was.map(\.id) { withAnimation(still ? nil : Animation.small) { mine = nil } }
    }
    .onChange(of: shows) { _, _ in letGo(false) }
  }

  // MARK: - The picture

  private var picture: some View {
    let all = HandSums.blocks(part, items, scale: scale), now = at
    return ZStack(alignment: .bottomLeading) {
      Color.clear
      ForEach(Array(all.enumerated()), id: \.offset) { n, block in
        DeepWriteBlock(block: block, isOn: n == now, isSame: now.map { all[$0].id == block.id } == true, most: Self.most)
      }
      if let now, all.indices.contains(now) { handles(all[now]) }
      if let add = part.add { plus(add, x: CGFloat((all.last?.x ?? 0) + (all.last?.wide ?? 0))) }
    }
    .frame(height: Self.tall)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(120, $0) }
    .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
    .contentShape(Rectangle())
    .onTapGesture { place in if let n = HandSums.near(Double(place.x), all) { pick(n) } }
    .gesture(HandPull(wants: { from, isAcross in shows && takes(from, isAcross) != nil }, began: { from, isAcross in held = takes(from, isAcross) }, moved: { at, by in pulls(at, by) }, ended: { letGo($0) }))
    .accessibilityHidden(true)
  }
  private func handles(_ block: HandSums.Block) -> some View {
    let high = CGFloat(max(block.from, block.to)) * Self.most, x = CGFloat(block.x), broad = CGFloat(block.wide)
    return ZStack(alignment: .bottomLeading) {
      Capsule().fill(Ink.main).frame(width: 26, height: 5).offset(x: x + broad / 2 - 13, y: -high - 9)
      Capsule().fill(Ink.main).frame(width: 5, height: 26).offset(x: x + broad - 2, y: -max(6, CGFloat(block.to) * Self.most / 2 - 13))
    }
    .allowsHitTesting(false)
  }
  private func plus(_ add: Act, x: CGFloat) -> some View {
    Button { native.press(add) } label: { Glyph("plus", size: 18).foregroundStyle(Ink.main).frame(width: 46, height: 46).glass(23).contentShape(Circle()) }
      .buttonStyle(Pressing())
      .disabled(add.off == true)
      .opacity(held == nil ? 1 : 0)
      .offset(x: min(x + 12, wide - 46))
      .accessibilityLabel(add.label)
  }
  private func words(_ item: DeepWritePart.Item) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(item.name).font(.title2.weight(.bold)).foregroundStyle(Ink.main)
      Text("\(HandSums.lengthSaid(part, item)), \(HandSums.levelSaid(part, item))").font(.title3).monospacedDigit().foregroundStyle(Ink.soft).contentTransition(still ? .identity : .numericText())
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, FitsRoom.side)
  }
  private var nothing: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text(part.none).font(.title3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      if let add = part.add { ActsRow(acts: [add]).environment(\.actsAreFlat, true) }
    }
    .padding(.horizontal, FitsRoom.side)
  }

  // MARK: - The list

  private var list: some View {
    VStack(alignment: .leading, spacing: 22) {
      ForEach(HandSums.each(items), id: \.item.id) { one in
        VStack(alignment: .leading, spacing: 8) {
          Button { if let n = items.firstIndex(where: { $0.id == one.item.id }) { pick(n) } } label: {
            HStack(spacing: 10) {
              Text(one.times > 1 ? "\(one.item.name), \(one.times) times" : one.item.name).font(.headline).foregroundStyle(Ink.main).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
              if isOn(one.item) { Glyph("check", size: 15).foregroundStyle(Glow.words) }
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
          }
          .buttonStyle(Pressing())
          .accessibilityAddTraits(isOn(one.item) ? .isSelected : [])
          DeepWriteTurn(name: "How long", value: HandSums.lengthSaid(part, one.item), less: { longer(one.item, -1) }, more: { longer(one.item, 1) })
          DeepWriteTurn(name: "How hard", value: HandSums.levelSaid(part, one.item), less: { harder(one.item, -1) }, more: { harder(one.item, 1) })
        }
      }
      if let add = part.add { ActsRow(acts: [add]).environment(\.actsAreFlat, true) }
    }
    .padding(.horizontal, FitsRoom.side)
  }
  private func isOn(_ item: DeepWritePart.Item) -> Bool { at.map { items[$0].id == item.id } == true }
  private func longer(_ item: DeepWritePart.Item, _ by: Int) {
    var now = item
    now.length = min(part.lengths(item).count - 1, max(0, item.length + by))
    says(now, was: item)
  }
  private func harder(_ item: DeepWritePart.Item, _ by: Int) {
    var now = item
    let its = HandSums.level(part, item, steps: by)
    now.from = its.from
    now.to = its.to
    says(now, was: item)
  }

  // MARK: - A finger

  private func pick(_ n: Int) {
    guard items.indices.contains(n), n != at else { return }
    let isAnother = at.map { items[$0].id != items[n].id } ?? true
    withAnimation(still ? nil : Animation.small) { picked = n }
    if isAnother { tells("pick:\(items[n].id)") }
  }
  /// What it has hold of there. Nil: nothing, and it’s the page’s.
  private func takes(_ from: CGPoint, _ isAcross: Bool) -> Held? {
    let x = Double(from.x - spot.origin.x), up = Double(Self.tall - (from.y - spot.origin.y)), now = scale
    guard x >= 0, x <= Double(wide), up >= 0, up <= Double(Self.tall) else { return nil }
    let all = HandSums.blocks(part, items, scale: now)
    guard let near = HandSums.near(x, all) else { return nil }
    var grip = HandSums.grip(x, all, picked: at)
    // (over the top of it, and across from its top, it’s the page that’s scrolled or the next that’s picked)
    if grip == .edge, !isAcross { grip = .top }
    if grip == .top, isAcross { grip = .along }
    if grip == .top, let at, up > max(all[at].from, all[at].to) * Double(Self.most) + 40 { return nil }
    guard grip == .top || isAcross else { return nil }
    let n = grip == .along ? near : at ?? near
    return Held(grip: grip, n: n, was: items[n], scale: now)
  }
  private func pulls(_ point: CGPoint, _ by: CGSize) {
    guard let held, items.indices.contains(held.n) else { return }
    var now = held.was
    switch held.grip {
    case .along:
      let all = HandSums.blocks(part, items, scale: held.scale)
      if let n = HandSums.near(Double(point.x - spot.origin.x), all), n != at { withAnimation(still ? nil : Animation.small) { picked = n } }
      return
    case .edge: now.length = HandSums.length(part, held.was, by: Double(by.width), scale: held.scale, times: HandSums.times(items, upTo: held.n))
    case .top:
      let its = HandSums.level(part, held.was, by: Double(-by.height / Self.most))
      now.from = its.from
      now.to = its.to
    }
    let next = HandSums.put(now, in: items)
    if next != items { withAnimation(still ? nil : .interactiveSpring(response: 0.2, dampingFraction: 0.86)) { mine = next } }
  }
  private func letGo(_ isDone: Bool) {
    guard let was = held else { return }
    let now = at.flatMap { items.indices.contains($0) ? items[$0] : nil }
    withAnimation(still ? nil : Animation.small) {
      held = nil
      if !isDone { mine = nil }
    }
    guard isDone, let now else { return }
    if was.grip == .along {
      if now.id != part.on { tells("pick:\(now.id)") }
    } else if now != was.was { tells(HandSums.told(now)) }
  }
  private func says(_ now: DeepWritePart.Item, was: DeepWritePart.Item) {
    guard now != was else { return }
    withAnimation(still ? nil : Animation.small) { mine = HandSums.put(now, in: items) }
    tells(HandSums.told(now))
  }
  /// Told, and it’s as they’ve made it until the web has had long enough to say so.
  private func tells(_ value: String) {
    native.press(id, value: value)
    waits += 1
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      waits -= 1
      if waits == 0, held == nil, mine != nil { withAnimation(still ? nil : Animation.small) { mine = nil } }
    }
  }
}

/// A step: as wide as it’s long, and as high as it’s hard at either end.
private struct DeepWriteBlock: View {
  let block: HandSums.Block
  let isOn: Bool
  /// It’s the same step as the one that’s picked, another time round.
  let isSame: Bool
  let most: CGFloat
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let high = CGFloat(max(block.from, block.to)) * most
    DeepWriteShape(from: block.from, to: block.to)
      .fill(LensInk.of(block.ink, scheme, lit: isOn ? 1 : isSame ? 0.75 : 0.35))
      .frame(width: max(2, CGFloat(block.wide) - 2), height: max(6, high))
      .offset(x: CGFloat(block.x) + 1)
  }
}

private struct DeepWriteShape: Shape {
  var from: Double
  var to: Double
  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(from, to) }
    set { (from, to) = (newValue.first, newValue.second) }
  }

  func path(in rect: CGRect) -> Path {
    let most = max(0.001, max(from, to)), round = min(6, rect.width / 2, rect.height / 2)
    let left = rect.maxY - rect.height * CGFloat(from / most), right = rect.maxY - rect.height * CGFloat(to / most)
    let corners = [CGPoint(x: rect.minX, y: min(left, rect.maxY - 1)), CGPoint(x: rect.maxX, y: min(right, rect.maxY - 1)), CGPoint(x: rect.maxX, y: rect.maxY), CGPoint(x: rect.minX, y: rect.maxY)]
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: (corners[0].y + rect.maxY) / 2))
    for n in corners.indices { path.addArc(tangent1End: corners[n], tangent2End: corners[(n + 1) % corners.count], radius: round) }
    path.closeSubpath()
    return path
  }
}

/// Less and more of something, by button, or by a swipe up or down for whoever’s listening.
private struct DeepWriteTurn: View {
  let name: String
  let value: String
  let less: () -> Void
  let more: () -> Void

  var body: some View {
    HStack(spacing: 10) {
      VStack(alignment: .leading, spacing: 0) {
        Text(name).font(.subheadline).foregroundStyle(Ink.soft)
        Text(value).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
      }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      button("minus", less)
      button("plus", more)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(name)
    .accessibilityValue(value)
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: more()
      case .decrement: less()
      @unknown default: break
      }
    }
  }
  private func button(_ glyph: String, _ does: @escaping () -> Void) -> some View {
    Button(action: does) { Glyph(glyph, size: 18).foregroundStyle(Ink.main).frame(width: 48, height: 48).glass(24).contentShape(Circle()) }.buttonStyle(Pressing())
  }
}
