import SwiftUI
import UIKit

/// How tall it is.
enum FitsBarRoom {
  static let tall: CGFloat = 54
  /// What’s behind the one that’s open.
  static let round: CGFloat = 46
}

/// The bar over pages that stand side by side, five to seven of them: Fitness’s, and Library’s. Always there, where the corner’s buttons are on another page.
/// The one that’s open says its name. A finger can be drawn along it, and each page comes as it’s reached.
struct FitsBar<Mini: View>: View {
  let seats: [SideSeat]
  let hand: FitsHand
  let go: (String) -> Void
  /// The small picture of each, by its name.
  let mini: (String) -> Mini
  /// Which one a finger’s come to.
  @State private var under: Int?
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      let wide = Double(room.size.width), isNamed = hand.wide >= FitsSums.narrow
      ZStack(alignment: .topLeading) {
        FitsBarMoves(hand: hand) { place in FitsPill(place: place, count: seats.count, wide: wide, isNamed: isNamed) }
        ForEach(Array(seats.enumerated()), id: \.element.id) { at, seat in
          one(seat, at: at, isNamed: isNamed).modifier(FitsBarPlace(hand: hand, at: at, wide: wide, isNamed: isNamed))
        }
      }
      .modifier(Slid { x in slide(x.map { Double($0) }, wide: wide) })
    }
    .frame(height: FitsBarRoom.tall)
    .glass(27)
    .padding(.horizontal, 8)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .sensoryFeedback(.selection, trigger: under) { _, now in now != nil }
    .accessibilityElement(children: .contain)
  }

  private func one(_ seat: SideSeat, at: Int, isNamed: Bool) -> some View {
    Button { go(seat.id) } label: {
      HStack(spacing: seat.gap) {
        mini(seat.id)
        if isNamed { FitsBarName(hand: hand, name: seat.label, at: at, gap: seat.gap) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.94))
    // (one that couldn’t be read has nothing to say but its name)
    .accessibilityLabel(seat.says ?? seat.label)
    .accessibilityAddTraits(hand.open == seat.id ? .isSelected : [])
    .accessibilityShowsLargeContentViewer {
      mini(seat.id)
      Text(seat.label)
    }
  }

  /// The fill’s under the finger, and stays with the page it was lifted on.
  private func slide(_ x: Double?, wide: Double) {
    guard let x else {
      withAnimation(still ? nil : Animation.small) { hand.held = nil }
      under = nil
      return
    }
    let at = FitsSums.place(x, wide: wide, count: hand.count), now = Int(at.rounded())
    hand.held = still ? Double(now) : at
    if under != now, hand.ids.indices.contains(now) {
      under = now
      go(hand.ids[now])
    }
  }
}

/// What’s behind the one that’s open: a quiet fill in the dark, and white in the light, where grey on grey couldn’t be seen.
private struct FitsPill: View {
  let place: Double
  let count: Int
  let wide: Double
  let isNamed: Bool
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let its = RoomsSums.pill(FitsSums.slots(wide: wide, names: FitsSums.names(wide: wide, isNamed: isNamed, count: count), place: place), place: place), isDark = scheme == .dark
    Capsule()
      .fill(isDark ? AnyShapeStyle(Ink.fill) : AnyShapeStyle(Color.white))
      .overlay { if contrast == .increased { Capsule().strokeBorder(Ink.main, lineWidth: 2) } }
      .shadow(color: isDark ? .clear : Color(red: 0.16, green: 0.16, blue: 0.31).opacity(0.13), radius: 4.5, y: 2)
      .frame(width: CGFloat(max(1, its.wide)), height: FitsBarRoom.round)
      .offset(x: CGFloat(its.x), y: (FitsBarRoom.tall - FitsBarRoom.round) / 2)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// Whatever’s drawn by how far along they are, and nothing round it.
private struct FitsBarMoves<Inside: View>: View {
  let hand: FitsHand
  @ViewBuilder let inside: (Double) -> Inside
  var body: some View { Along(place: hand.along, inside: inside) }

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

/// One of them in its place, which is wider the nearer it is to being the one that’s open. All of the bar’s height is pressed.
private struct FitsBarPlace: ViewModifier {
  let hand: FitsHand
  let at: Int
  let wide: Double
  let isNamed: Bool

  func body(content: Content) -> some View { content.modifier(Laid(place: hand.along, at: at, count: hand.count, wide: wide, isNamed: isNamed)) }

  private struct Laid: ViewModifier, Animatable {
    var place: Double
    let at: Int
    let count: Int
    let wide: Double
    let isNamed: Bool
    var animatableData: Double {
      get { place }
      set { place = newValue }
    }

    func body(content: Content) -> some View {
      let slots = FitsSums.slots(wide: wide, names: FitsSums.names(wide: wide, isNamed: isNamed, count: count), place: place)
      let slot = slots.indices.contains(at) ? slots[at] : RoomsSums.Slot(x: 0, wide: 1, share: 0)
      return content.frame(width: CGFloat(slot.wide), height: FitsBarRoom.tall).offset(x: CGFloat(slot.x))
    }
  }
}

/// Its name, which has as much room as there is of it: none at all where another’s open.
private struct FitsBarName: View {
  let hand: FitsHand
  let name: String
  let at: Int
  let gap: CGFloat
  @ScaledMetric(relativeTo: .subheadline) private var size: CGFloat = 15

  var body: some View {
    let long = (name as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: size, weight: .semibold)]).width.rounded(.up) + 1
    Text(name)
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .fixedSize()
      .modifier(Shown(share: RoomsSums.within(1 - abs(Double(at) - hand.along)), long: long, gap: gap))
  }

  private struct Shown: ViewModifier, Animatable {
    var share: Double
    let long: CGFloat
    let gap: CGFloat
    var animatableData: Double {
      get { share }
      set { share = newValue }
    }
    func body(content: Content) -> some View {
      // (the gap before it goes with it, so that a picture by itself is in the middle of its place)
      content
        .opacity(RoomsSums.within(share * 2 - 1))
        .frame(width: max(0, (long + gap) * CGFloat(share) - gap), alignment: .leading)
        .padding(.leading, CGFloat(share) * gap - gap)
    }
  }
}
