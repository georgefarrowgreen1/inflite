import SwiftUI
import UIKit

/// The seven, always there, where the corner’s buttons are on another page. The one that’s open says its name. A finger can be drawn along it, and each page comes as it’s reached.
struct FitsBar: View {
  let pages: [FitsId: FitsMore]
  let hand: FitsHand
  let go: (FitsId) -> Void
  /// Which one a finger’s come to.
  @State private var under: Int?
  @Environment(\.accessibilityReduceMotion) private var still

  static let tall: CGFloat = 54
  private static let round: CGFloat = 46

  var body: some View {
    GeometryReader { room in
      let wide = Double(room.size.width), isNamed = hand.wide >= FitsSums.narrow
      ZStack(alignment: .topLeading) {
        FitsBarMoves(hand: hand) { place in FitsPill(place: place, wide: wide, isNamed: isNamed) }
        ForEach(FitsId.allCases, id: \.self) { id in
          one(id, isNamed: isNamed).modifier(FitsBarPlace(hand: hand, at: id.place, wide: wide, isNamed: isNamed))
        }
      }
      .modifier(Slid { x in slide(x.map { Double($0) }, wide: wide) })
    }
    .frame(height: Self.tall)
    .glass(27)
    .padding(.horizontal, 8)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .sensoryFeedback(.selection, trigger: under) { _, now in now != nil }
    .accessibilityElement(children: .contain)
  }

  private func one(_ id: FitsId, isNamed: Bool) -> some View {
    let isOn = hand.open == id, page = pages[id], name = page?.label ?? id.rawValue.capitalized
    return Button { go(id) } label: {
      HStack(spacing: 7) {
        FitsMini(id: id, page: page).equatable()
        if isNamed { FitsBarName(hand: hand, name: name, at: id.place) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.94))
    // (one that couldn’t be read has nothing to say but its name)
    .accessibilityLabel(page?.says ?? name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .accessibilityShowsLargeContentViewer {
      FitsMini(id: id, page: page).equatable()
      Text(name)
    }
  }

  /// The fill’s under the finger, and stays with the page it was lifted on.
  private func slide(_ x: Double?, wide: Double) {
    guard let x else {
      withAnimation(still ? nil : Animation.small) { hand.held = nil }
      under = nil
      return
    }
    let at = FitsSums.place(x, wide: wide), now = Int(at.rounded())
    hand.held = still ? Double(now) : at
    if under != now {
      under = now
      go(FitsId.at(now))
    }
  }

  /// How far along the seven they are: under a finger that’s on the bar, or wherever the pages are on their way to.
  @MainActor fileprivate static func place(_ hand: FitsHand) -> Double { hand.held ?? min(6, max(0, Double(hand.place) - hand.slid / max(1, hand.wide))) }

  /// What’s behind the one that’s open: a quiet fill in the dark, and white in the light, where grey on grey couldn’t be seen.
  private struct FitsPill: View {
    let place: Double
    let wide: Double
    let isNamed: Bool
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast

    var body: some View {
      let its = RoomsSums.pill(FitsSums.slots(wide: wide, names: FitsSums.names(wide: wide, isNamed: isNamed), place: place), place: place), isDark = scheme == .dark
      Capsule()
        .fill(isDark ? AnyShapeStyle(Ink.fill) : AnyShapeStyle(Color.white))
        .overlay { if contrast == .increased { Capsule().strokeBorder(Ink.main, lineWidth: 2) } }
        .shadow(color: isDark ? .clear : Color(red: 0.16, green: 0.16, blue: 0.31).opacity(0.13), radius: 4.5, y: 2)
        .frame(width: CGFloat(max(1, its.wide)), height: FitsBar.round)
        .offset(x: CGFloat(its.x), y: (FitsBar.tall - FitsBar.round) / 2)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }
}

/// Whatever’s drawn by how far along they are, and nothing round it.
private struct FitsBarMoves<Inside: View>: View {
  let hand: FitsHand
  @ViewBuilder let inside: (Double) -> Inside
  var body: some View { Along(place: FitsBar.place(hand), inside: inside) }

  private struct Along: View, Animatable {
    var place: Double
    let inside: (Double) -> Inside
    var animatableData: Double {
      get { place }
      set { place = newValue }
    }
    var body: some View { inside(place) }
  }
}

/// One of the seven in its place, which is wider the nearer it is to being the one that’s open. All of the bar’s height is pressed.
private struct FitsBarPlace: ViewModifier {
  let hand: FitsHand
  let at: Int
  let wide: Double
  let isNamed: Bool

  func body(content: Content) -> some View { content.modifier(Laid(place: FitsBar.place(hand), at: at, wide: wide, isNamed: isNamed)) }

  private struct Laid: ViewModifier, Animatable {
    var place: Double
    let at: Int
    let wide: Double
    let isNamed: Bool
    var animatableData: Double {
      get { place }
      set { place = newValue }
    }

    func body(content: Content) -> some View {
      let slots = FitsSums.slots(wide: wide, names: FitsSums.names(wide: wide, isNamed: isNamed), place: place)
      let slot = slots.indices.contains(at) ? slots[at] : RoomsSums.Slot(x: 0, wide: 1, share: 0)
      return content.frame(width: CGFloat(slot.wide), height: FitsBar.tall).offset(x: CGFloat(slot.x))
    }
  }
}

/// Its name, which has as much room as there is of it: none at all where another’s open.
private struct FitsBarName: View {
  let hand: FitsHand
  let name: String
  let at: Int
  @ScaledMetric(relativeTo: .subheadline) private var size: CGFloat = 15

  var body: some View {
    let long = (name as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: size, weight: .semibold)]).width.rounded(.up) + 1
    Text(name)
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .fixedSize()
      .modifier(Shown(share: RoomsSums.within(1 - abs(Double(at) - FitsBar.place(hand))), long: long))
  }

  private struct Shown: ViewModifier, Animatable {
    var share: Double
    let long: CGFloat
    var animatableData: Double {
      get { share }
      set { share = newValue }
    }
    func body(content: Content) -> some View {
      // (the 7 before it goes with it, so that a picture by itself is in the middle of its place)
      content
        .opacity(RoomsSums.within(share * 2 - 1))
        .frame(width: max(0, (long + 7) * CGFloat(share) - 7), alignment: .leading)
        .padding(.leading, CGFloat(share) * 7 - 7)
    }
  }
}
