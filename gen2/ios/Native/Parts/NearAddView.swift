import SwiftUI

/// The day something’s being put in, an hour under an hour: what’s on already, and the new thing in it. It’s moved by its middle and made longer or shorter by either end, and each move is typed into the sheet’s own times.
struct NearAddView: View {
  let part: NearAddPart
  /// Where it’s been pulled to, until the sheet has said so.
  @State private var mine: (from: Double, to: Double)?
  /// Where it was as the finger went down.
  @State private var held: (from: Double, to: Double, pull: NearSums.Pull)?
  /// The first hour that’s shown. Nil: what’s being put in is in the middle.
  @State private var first: Double?
  @GestureState private var isDown = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let hour: CGFloat = 42, shown: Double = 7
  private var from: Double { mine?.from ?? part.from }
  private var to: Double { mine?.to ?? part.to }
  private var top: Double { first ?? NearSums.first(from, to, hours: Self.shown) }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 1) {
        Text(part.day).font(.title3.weight(.semibold)).foregroundStyle(Ink.main)
        Text("\(NearSums.clock(from)) to \(NearSums.clock(to))").font(.title3.weight(.semibold)).monospacedDigit().foregroundStyle(Glow.words).contentTransition(still ? .identity : .numericText())
      }
      .accessibilityElement(children: .combine)
      column
      if let free = part.free, mine == nil { Text(free).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .padding(.horizontal, FitsRoom.side)
    .onChange(of: part.from) { done() }
    .onChange(of: part.to) { done() }
    .onChange(of: isDown) { _, now in if !now { lost() } }
    .task(id: held == nil ? mine?.from ?? -1 : -2) {
      // (it couldn’t be put there, and the sheet never said so)
      guard held == nil, mine != nil else { return }
      try? await Task.sleep(nanoseconds: 2_500_000_000)
      if !Task.isCancelled { done() }
    }
  }

  private var column: some View {
    let tall: CGFloat = Self.hour * CGFloat(Self.shown), top = top
    return ZStack(alignment: .topLeading) {
      NearHourLines(first: top, shown: Self.shown, hour: Self.hour)
      GeometryReader { room in
        let wide: CGFloat = room.size.width - 50
        ForEach(part.there) { one in
          there(one).frame(width: wide, height: height(one.from, one.to)).offset(x: 50, y: y(one.from, top))
        }
        block(top).frame(width: wide * 0.82, height: height(from, to)).offset(x: 50 + wide * 0.18, y: y(from, top))
      }
    }
    .frame(height: tall)
    .clipped()
    .opacity(part.wait == true ? 0.75 : 1)
    .animation(still ? nil : Animation.page, value: first == nil)
    .animation(still ? nil : Animation.page, value: part.there)
    .sensoryFeedback(.selection, trigger: NearSums.clock(from) + NearSums.clock(to)) { _, _ in held != nil }
    .accessibilityElement(children: .contain)
  }

  private func y(_ at: Double, _ top: Double) -> CGFloat { CGFloat(at - top) * Self.hour }
  private func height(_ a: Double, _ b: Double) -> CGFloat { max(20, CGFloat(b - a) * Self.hour - 2) }

  private func there(_ one: NearAddPart.There) -> some View {
    let isShort = one.to - one.from < 0.75
    return Text(one.title)
      .font(.footnote.weight(.medium))
      .foregroundStyle(Ink.main)
      .lineLimit(isShort ? 1 : 2)
      .padding(.horizontal, 10)
      .padding(.vertical, isShort ? 2 : 7)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(Glow.hex(0x4a8fe8).opacity(0.2), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(one.title), \(one.time)")
  }

  private func block(_ top: Double) -> some View {
    let isShort = to - from < 0.75
    return Text(part.title)
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(Glow.onAccent)
      .lineLimit(isShort ? 1 : 3)
      .padding(.horizontal, 12)
      .padding(.vertical, isShort ? 2 : 10)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .background(Glow.go, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
      .shadow(color: .black.opacity(held == nil ? 0.08 : 0.22), radius: held == nil ? 4 : 12, y: held == nil ? 2 : 6)
      .contentShape(Rectangle())
      .highPriorityGesture(pulling(.all))
      .overlay(alignment: .top) { grip(.top) }
      .overlay(alignment: .bottom) { grip(.foot) }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(part.title)
      .accessibilityValue("\(NearSums.clock(from)) to \(NearSums.clock(to))")
      .accessibilityHint("Swipe up or down to move it by a quarter of an hour.")
      .accessibilityAdjustableAction { way in
        let next = NearSums.pulled(from, to, by: way == .increment ? 0.25 : -0.25, .all)
        mine = next
        tell(next, .all)
      }
      .accessibilityAction(named: "A quarter of an hour longer") { ends(0.25) }
      .accessibilityAction(named: "A quarter of an hour shorter") { ends(-0.25) }
      .accessibilityIdentifier("near-add-block")
  }
  private func ends(_ by: Double) {
    let next = NearSums.pulled(from, to, by: by, .foot)
    mine = next
    tell(next, .foot)
  }

  /// An end, 44 points for a finger and a small dot for an eye.
  private func grip(_ pull: NearSums.Pull) -> some View {
    Circle()
      .fill(Color.white)
      .overlay { Circle().strokeBorder(Glow.gold, lineWidth: 3) }
      .frame(width: 15, height: 15)
      .frame(width: 60, height: 44)
      .contentShape(Rectangle())
      .highPriorityGesture(pulling(pull))
      .offset(x: pull == .top ? -46 : 46, y: pull == .top ? -22 : 22)
      .accessibilityHidden(true)
  }

  private func pulling(_ pull: NearSums.Pull) -> some Gesture {
    DragGesture(minimumDistance: 4, coordinateSpace: .global)
      .updating($isDown) { _, down, _ in down = true }
      .onChanged { drag in
        if held == nil {
          first = top
          held = (from, to, pull)
        }
        guard let was = held, was.pull == pull else { return }
        let next = NearSums.pulled(was.from, was.to, by: Double(drag.translation.height / Self.hour), pull)
        withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.9)) {
          mine = next
          // (what’s pulled past the edge brings the day with it)
          let shows = first ?? 0
          if pull != .foot, next.from < shows { first = max(0, next.from.rounded(.down)) }
          if pull != .top, min(24, next.to) > shows + Self.shown { first = min(24 - Self.shown, min(24, next.to).rounded(.up) - Self.shown) }
        }
      }
      .onEnded { _ in
        held = nil
        if let mine { tell(mine, pull) }
        withAnimation(still ? nil : Animation.page) { first = nil }
      }
  }
  /// Moving when it starts carries its end along, so an end that stays where it was is said after.
  private func tell(_ next: (from: Double, to: Double), _ pull: NearSums.Pull) {
    if pull != .foot { native.press(part.press.from, value: NearSums.clock(next.from)) }
    if pull != .all { native.press(part.press.to, value: NearSums.clock(next.to)) }
  }
  /// It was taken from under the finger and not let go: it goes back to where it was.
  private func lost() {
    guard held != nil else { return }
    withAnimation(still ? nil : Animation.page) {
      held = nil
      mine = nil
      first = nil
    }
  }
  private func done() {
    guard held == nil else { return }
    mine = nil
  }
}

private struct NearHourLines: View {
  let first: Double
  let shown: Double
  let hour: CGFloat

  var body: some View {
    let from = Int(first.rounded(.down))
    ZStack(alignment: .topLeading) {
      Color.clear
      ForEach(from...(from + Int(shown)), id: \.self) { n in
        HStack(alignment: .top, spacing: 10) {
          Text(NearSums.clock(Double(n))).font(.caption).monospacedDigit().foregroundStyle(Ink.soft).frame(width: 40, alignment: .leading).offset(y: n == from ? 1 : -7).dynamicTypeSize(...DynamicTypeSize.large)
          Rectangle().fill(Ink.line).frame(height: 1)
        }
        .offset(y: CGFloat(Double(n) - first) * hour)
      }
    }
    .accessibilityHidden(true)
  }
}
