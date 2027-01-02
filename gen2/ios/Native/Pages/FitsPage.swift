import SwiftUI

/// Fitness as an app at 12 has it: seven pages side by side, with a bar over them that has a small picture of each. (How they’re turned is Frame/SidePages.swift)
struct FitsPage: View {
  private let paper: Paper
  private let pages: [FitsId: FitsMore]

  init(_ paper: Paper) {
    self.paper = paper
    pages = paper.fits
  }

  /// (always all seven: one that couldn’t be read keeps its place)
  private var seats: [SideSeat] { FitsId.allCases.map { SideSeat(id: $0.rawValue, label: pages[$0]?.label ?? $0.rawValue.capitalized, says: pages[$0]?.says) } }

  var body: some View {
    let at = paper.at
    SidePages(paper, seats: seats, notes: paper.fitsNotes, leaves: { !$0.hasPrefix(at + "/") }) { hand in
      FitsLights(hand: hand)
    } mini: { id in
      let id = FitsId(rawValue: id) ?? .all
      FitsMini(id: id, page: pages[id]).equatable()
    } inside: { id, way in
      inside(FitsId(rawValue: id), way)
    }
  }

  @ViewBuilder private func inside(_ id: FitsId?, _ way: FitsWay) -> some View {
    switch id.flatMap({ pages[$0] }) {
    case .all(let p)?: FitsAllView(p, week: week, shape: shape) { way.turn(to: $0.rawValue) }
    case .ready(let p)?: FitsReadyView(p)
    case .week(let p)?: FitsWeekView(p)
    case .shape(let p)?: FitsShapeView(p)
    case .power(let p)?: FitsPowerView(p)
    case .race(let p)?: FitsRaceView(p)
    case .ride(let p)?: FitsRideView(p)
    // (one that couldn’t be read)
    case nil: PieceLost()
    }
  }
  private var week: FitsPiece<FitsWeek>? { if case .week(let p)? = pages[.week] { p } else { nil } }
  private var shape: FitsPiece<FitsShape>? { if case .shape(let p)? = pages[.shape] { p } else { nil } }
}

/// All’s two lights behind the words, faint and still. They go as it’s swiped away.
private struct FitsLights: View {
  let hand: FitsHand
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceTransparency) private var solid

  var body: some View {
    if contrast != .increased, !solid {
      let isDark = scheme == .dark
      Canvas { context, size in
        let all: [(ink: Color, clear: Double, x: Double, y: Double, wide: Double, tall: Double)] = [
          (isDark ? Glow.hex(0xff8460) : Glow.hex(0xffaa82), isDark ? 0.22 : 0.34, 0.78, 0.2, 345, 225), (isDark ? Glow.hex(0x4f83ff) : Glow.hex(0x78a0ff), isDark ? 0.17 : 0.26, 0, 0.34, 315, 270),
        ]
        for one in all {
          var its = context
          its.translateBy(x: size.width * CGFloat(one.x), y: size.height * CGFloat(one.y))
          its.scaleBy(x: 1, y: CGFloat(one.tall / one.wide))
          let round = CGFloat(one.wide)
          its.fill(
            Path(ellipseIn: CGRect(x: -round, y: -round, width: round * 2, height: round * 2)),
            with: .radialGradient(Gradient(colors: [one.ink.opacity(one.clear), one.ink.opacity(0)]), center: .zero, startRadius: 0, endRadius: round))
        }
      }
      .modifier(Going(hand: hand))
      .ignoresSafeArea()
      .allowsHitTesting(false)
      .accessibilityHidden(true)
    }
  }

  private struct Going: ViewModifier {
    let hand: FitsHand
    func body(content: Content) -> some View { content.opacity(max(0, 1 - abs(Double(hand.place) - hand.slid / max(1, hand.wide)))) }
  }
}
