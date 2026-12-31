import SwiftUI

/// How a ride felt, as a bead on the scale, pressed once when it’s let go. Until it’s been said there’s only the outline of one, at the start.
struct FitsFelt: View {
  let part: FitsRide.Felt
  /// Where a finger has the bead, from the start of the way it goes: 0 to 1.
  @State private var held: Double?
  /// What was said, until the page has it.
  @State private var mine: String?
  /// So many steps by somebody who can’t slide: the last of them is what’s said.
  @State private var steps = 0
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.scenePhase) private var phase
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: FitsRide.Felt) { self.part = part }

  private static let bead = CGSize(width: 50, height: 36)

  /// Where each is along it: under its own colour.
  private func place(_ n: Int) -> Double {
    if part.items.count == FitsScale.felt.count { return FitsScale.felt[n] }
    return part.items.count > 1 ? Double(n) / Double(part.items.count - 1) : 0
  }
  private var said: Int? { part.items.firstIndex { $0.id == (mine ?? part.on) } }
  /// The one the bead’s at.
  private var on: Int? { held.map { at in part.items.indices.min { abs(place($0) - at) < abs(place($1) - at) } } ?? said }
  private var isOff: Bool { part.off != nil }

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    VStack(alignment: .leading, spacing: 5) {
      across {
        Text(part.title).foregroundStyle(Ink.main)
        if !type.isAccessibilitySize { Spacer(minLength: 0) }
        Text(on.map { part.items[$0].label } ?? (isOff ? "" : "Slide to say")).foregroundStyle(Ink.soft).contentTransition(still ? .identity : .opacity)
      }
      .font(.body.weight(.semibold))
      GeometryReader { room in track(room.size.width) }.frame(height: Look.tap)
      if let off = part.off { Text(off).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
    }
    .padding(.horizontal, FitsRoom.side)
    .sensoryFeedback(.selection, trigger: on) { _, now in held != nil && now != nil }
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      // (it’s what the page says, once it’s had time to)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.title)
    .accessibilityValue(on.map { part.items[$0].label } ?? "Not said yet")
    .accessibilityHint(part.off ?? "")
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: steps(1)
      case .decrement: steps(-1)
      @unknown default: break
      }
    }
  }

  private func track(_ wide: CGFloat) -> some View {
    let room = max(1, wide - Self.bead.width), at = held ?? on.map(place), x = Self.bead.width / 2 + room * CGFloat(at ?? 0), middle = Look.tap / 2
    return ZStack(alignment: .topLeading) {
      Capsule().fill(FitsInk.along(0, 1, scheme)).frame(height: 20).position(x: wide / 2, y: middle)
      Group {
        if at != nil { Color.clear.frame(width: Self.bead.width, height: Self.bead.height).lens(18, held: held != nil) } else if !isOff {
          Capsule().strokeBorder(Ink.main, lineWidth: 2).frame(width: Self.bead.width, height: Self.bead.height)
        }
      }
      .position(x: x, y: middle)
      .allowsHitTesting(false)
    }
    .opacity(isOff ? 0.45 : 1)
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { its in
      let to = Double((its.x - Self.bead.width / 2) / room)
      if let n = part.items.indices.min(by: { abs(place($0) - to) < abs(place($1) - to) }) { says(n) }
    }
    // (only across: a finger that begins on it and goes down scrolls the page, and never says how anything felt)
    .modifier(Slid(moved: { its in if let its { moves(Double((its - Self.bead.width / 2) / room)) } else { letGo() } }, taken: { rests() }))
    .fitsKeeps(part.id)
    .allowsHitTesting(!isOff)
  }

  private func moves(_ to: Double) { withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { held = RoomsSums.within(to) } }
  private func letGo() {
    let to = on, was = held
    rests()
    // (one that was taken from under them, by a call or by another app, says nothing)
    if let to, was != nil, phase == .active { says(to) }
  }
  private func rests() { withAnimation(still ? nil : Animation.small) { held = nil } }
  private func says(_ n: Int) {
    guard !isOff, part.items.indices.contains(n), n != said else { return }
    withAnimation(still ? nil : Animation.small) { mine = part.items[n].id }
    native.press(part.id, value: part.items[n].id)
  }
  /// (only what they stop at is pressed, and it is even where they’ve gone on to another page by then)
  private func steps(_ by: Int) {
    guard !isOff, !part.items.isEmpty else { return }
    let now = on.map { min(part.items.count - 1, max(0, $0 + by)) } ?? 0
    held = place(now)
    steps += 1
    let mark = steps
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 1_200_000_000)
      guard mark == steps, held != nil else { return }
      held = nil
      says(now)
    }
  }
}
