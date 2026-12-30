import SwiftUI

/// A course’s hills across the page, filled down into the night. With none known there’s only a low rise.
struct StudioHills: View {
  let heights: [Double]?
  /// What its heights are in.
  let high: String?
  let line: Color
  let fill: Color
  var wide: CGFloat = 3.5

  static let low: [Double] = (0..<40).map { i in 0.12 + 0.08 * sin(Double(i) / 39 * 5.4 + 0.6) }
  /// What fills it at least: a thousand feet or so, whichever they’re told in.
  static func shape(_ heights: [Double]?, _ high: String?) -> [Double] { StudioSums.shape(heights, most: high == "ft" ? 1000 : 300) ?? low }

  var body: some View {
    let shape = Self.shape(heights, high)
    ZStack {
      RaceRidge(heights: shape, isClosed: true).fill(LinearGradient(colors: [fill, fill.opacity(0)], startPoint: .top, endPoint: .bottom))
      RaceRidge(heights: shape, isClosed: false).stroke(line, style: StrokeStyle(lineWidth: wide, lineCap: .round, lineJoin: .round))
    }
    .accessibilityHidden(true)
  }
}

/// What’s next, or this one: how long there is, over the hills it’s on, with whoever’s in it. A finger along the hills says how high they are there.
struct StudioNext: View {
  let part: EventBit
  @State private var held: Double?
  @State private var room: CGSize = CGSize(width: 390, height: 190)
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var shape: [Double] { StudioHills.shape(part.heights, part.high) }
  private var canHold: Bool { (part.heights?.count ?? 0) > 1 }

  var body: some View {
    VStack(spacing: 0) {
      Text(part.lead).font(.headline.weight(.medium)).foregroundStyle(Color.white.opacity(0.8)).multilineTextAlignment(.center).padding(.top, 4)
      StudioClock(part: part, over: said)
      hills
      name
      if let acts = part.acts, !acts.isEmpty { StudioActs(acts: acts).padding(.top, 18) }
    }
    .frame(maxWidth: .infinity)
    .padding(.bottom, 10)
  }

  /// What’s under their finger, in place of the clock.
  private var said: StudioSums.Until? {
    guard let held, let heights = part.heights else { return nil }
    return StudioSums.Until(big: String(StudioSums.height(heights, at: held)), unit: part.high == "ft" ? "feet up" : "metres up")
  }

  private var hills: some View {
    StudioHills(heights: part.heights, high: part.high, line: Glow.accent, fill: StudioInk.ridge)
      .frame(height: 190)
      .overlay { faces }
      .overlay { if let held { mark(held) } }
      .onGeometryChange(for: CGSize.self) { $0.size } action: { room = $0 }
      .contentShape(Rectangle())
      .modifier(Slid { x in hold(x) })
      .padding(.horizontal, -Room.side)
      .sensoryFeedback(.selection, trigger: held.map { Int($0 * 24) }) { _, now in now != nil }
  }
  private func hold(_ x: CGFloat?) {
    guard canHold, let x else {
      withAnimation(still ? nil : Animation.small) { held = nil }
      return
    }
    held = min(1, max(0, Double(x / max(1, room.width))))
  }

  /// They’re together at the middle of it, which says nothing of where they’ll be.
  private var faces: some View {
    let count = part.faces.count
    return ForEach(Array(part.faces.enumerated()), id: \.element.id) { n, face in
      let away = (Double(n) - Double(count - 1) / 2) * 0.078
      FaceView(face, size: 40)
        .padding(2.5)
        .background(StudioInk.night, in: Circle())
        .position(RaceRidge.place(shape, 0.5 + away, in: room))
        .zIndex(Double(count - n))
    }
    .opacity(held == nil ? 1 : 0.35)
    .accessibilityHidden(true)
  }
  private func mark(_ at: Double) -> some View {
    Circle().fill(Color.white).frame(width: 16, height: 16).shadow(color: Color.black.opacity(0.4), radius: 4, y: 1).position(RaceRidge.place(shape, at, in: room)).accessibilityHidden(true)
  }

  @ViewBuilder private var name: some View {
    let words = VStack(spacing: 5) {
      Text(part.name).font(.title.weight(.bold)).tracking(-0.6).foregroundStyle(Color.white)
      Text(part.when).font(.callout).foregroundStyle(Color.white.opacity(0.8))
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityAddTraits(.isHeader)
    if let href = part.href {
      Button { native.open(href) } label: { words }.buttonStyle(Pressing()).grows(href, corner: 26)
    } else { words }
  }
}

/// How long there is until it, as large as there’s room for. It ticks each minute.
private struct StudioClock: View {
  let part: EventBit
  /// Something else that’s said in its place for now.
  let over: StudioSums.Until?
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let starts = part.starts / 1000
    if shows, part.big == nil {
      let from = StudioSums.beat(starts, now: Date().timeIntervalSince1970)
      TimelineView(.periodic(from: Date(timeIntervalSince1970: from), by: 60)) { time in words(StudioSums.until(starts, now: max(time.date.timeIntervalSince1970, Date().timeIntervalSince1970))) }
    } else {
      words(part.big.map { StudioSums.Until(big: $0, unit: part.unit) } ?? StudioSums.until(starts, now: Date().timeIntervalSince1970))
    }
  }

  private func words(_ until: StudioSums.Until) -> some View {
    let it = over ?? until
    return VStack(spacing: -6) {
      Text(it.big)
        .font(.system(size: 104, weight: .bold))
        .tracking(-4)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .contentTransition(still || over != nil ? .identity : .numericText(countsDown: true))
        .animation(still || over != nil ? nil : Animation.small, value: it.big)
      Text(it.unit ?? " ").font(.title3.weight(.medium)).opacity(0.85)
    }
    .foregroundStyle(Color.white)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([until.big, until.unit].compactMap { $0 }.joined(separator: " "))
  }
}
