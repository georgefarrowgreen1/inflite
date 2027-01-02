import SwiftUI
import UIKit

/// The round buttons under Library’s title, which are the bar at the top once the page is read: the same six, moved. A finger can be drawn along the bar to run through them.
struct RoomBar: View {
  let items: [RoomJump.Item]
  let search: Act?
  /// How many of them have a room on the page.
  let count: Int
  let hand: RoomHand
  let page: String
  let go: (Int) -> Void
  @State private var under: Int?
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.accessibilityReduceMotion) private var still

  /// How wide each name is, in the bar’s own letters, with the space before it.
  private var names: [Double] {
    items.map { Double(($0.label as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: 16, weight: .semibold)]).width) + 10 }
  }

  /// Where everything is, just now.
  private struct Laid {
    let wide: Double
    let bar: Double
    let drawn: Double
    let shown: Double
    let top: CGFloat
    let place: Double
    let slots: [RoomsSums.Slot]
  }
  private func laid(_ all: CGFloat) -> Laid {
    let wide: Double = Double(all) - Double(Room.side) * 2, bar: Double = wide - (search == nil ? 0 : 60)
    let drawn: Double = RoomsSums.drawn(row: hand.row, offset: hand.at), place: Double = self.place
    return Laid(
      wide: wide, bar: bar, drawn: drawn, shown: RoomsSums.within((drawn - 0.5) / 0.5), top: CGFloat(RoomsSums.top(row: hand.row, offset: hand.at)), place: place,
      slots: RoomsSums.slots(wide: bar, names: names, place: place))
  }

  var body: some View {
    GeometryReader { room in
      let its: Laid = laid(room.size.width)
      ZStack(alignment: .topLeading) {
        six(its)
        if let search { find(search, x: its.wide - 50, shown: its.shown) }
      }
      .onChange(of: its.drawn > 0.5, initial: true) { _, now in stage.barred = now ? page : nil }
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .onDisappear { if stage.barred == page { stage.barred = nil } }
    .sensoryFeedback(.selection, trigger: under) { _, now in now != nil }
  }

  private func six(_ its: Laid) -> some View {
    ZStack(alignment: .topLeading) {
      back(its.slots, place: its.place, shown: its.shown, bar: its.bar)
      // (none, where it isn’t as wide as it takes to have a bar at all)
      if its.slots.count == items.count {
        ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
          RoomButton(item: item, spot: spot(i, its.slots[i], wide: its.wide, drawn: its.drawn), drawn: its.drawn, isOn: Int(its.place.rounded()) == i, isPressed: hand.pressed == item.id) { go(i) }
            .offset(x: Room.side, y: its.top)
        }
      }
    }
    .modifier(Slid { x in slide(x.map { $0 - Room.side }, bar: its.bar) })
    // (until they’re the bar they’re pressed on the page itself, which can then be scrolled by them as by anything else)
    .allowsHitTesting(its.drawn > 0.9)
    .accessibilityHidden(true, isEnabled: its.drawn <= 0.9)
  }

  private var place: Double {
    if let held = hand.held { return held }
    return hand.turn.map { RoomsSums.between(hand.read, $0.place, hand.part) } ?? hand.read
  }

  /// Between its place in the row and its place in the bar.
  private func spot(_ i: Int, _ slot: RoomsSums.Slot, wide: Double, drawn: Double) -> RoomButton.Spot {
    return RoomButton.Spot(
      x: RoomsSums.between(RoomsSums.step(wide, items.count) * Double(i), slot.x, drawn), wide: RoomsSums.between(RoomsSums.round, slot.wide, drawn),
      tall: RoomsSums.between(RoomsSums.round, RoomsSums.small, drawn), name: slot.share * RoomsSums.within((drawn - 0.6) / 0.4))
  }

  private func back(_ slots: [RoomsSums.Slot], place: Double, shown: Double, bar: Double) -> some View {
    let pill = RoomsSums.pill(slots, place: place)
    return ZStack(alignment: .topLeading) {
      Capsule().fill(Ink.fill).frame(width: CGFloat(pill.wide), height: CGFloat(RoomsSums.small)).offset(x: CGFloat(pill.x), y: 4)
    }
    .frame(width: CGFloat(max(1, bar)), height: CGFloat(RoomsSums.bar), alignment: .topLeading)
    .glass(25)
    .opacity(shown)
    .offset(x: Room.side, y: CGFloat(RoomsSums.barAt))
    .accessibilityHidden(true)
  }

  private func find(_ act: Act, x: Double, shown: Double) -> some View {
    Button { native.press(act) } label: {
      Glyph(act.glyph ?? "search", size: 21).foregroundStyle(Ink.main).frame(width: 50, height: 50).glass(25, live: true)
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(act.label)
    .opacity(shown)
    .allowsHitTesting(shown > 0.9)
    .accessibilityHidden(true, isEnabled: shown < 0.9)
    .offset(x: Room.side + CGFloat(x), y: CGFloat(RoomsSums.barAt))
  }

  /// A finger along the bar: the name’s under it, and the page goes to each as it’s come to.
  private func slide(_ x: CGFloat?, bar: Double) {
    guard let x, count > 0 else {
      withAnimation(still ? nil : Animation.small) { hand.held = nil }
      under = nil
      return
    }
    let step = bar / Double(items.count), at = min(Double(count - 1), max(0, Double(x) / step - 0.5))
    hand.held = at
    let now = Int(at.rounded())
    if under != now {
      under = now
      go(now)
    }
  }
}

/// Where the round buttons are on the page itself: what’s pressed there, and what’s read out. What’s seen is over it, in RoomBar.
struct RoomRow: View {
  let items: [RoomJump.Item]
  let hand: RoomHand
  let go: (Int) -> Void
  static let tall: CGFloat = 84

  var body: some View {
    GeometryReader { room in
      let step = CGFloat(RoomsSums.step(Double(room.size.width), items.count))
      ZStack(alignment: .topLeading) {
        ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
          Button { go(i) } label: { Color.clear.frame(width: CGFloat(RoomsSums.round) + 6, height: Self.tall - 4).contentShape(Rectangle()) }
            .buttonStyle(Told { isPressed in hand.pressed = isPressed ? item.id : nil })
            .offset(x: step * CGFloat(i) - 3)
            .accessibilityLabel(item.label)
            .accessibilityValue(item.fresh == true ? "Something new" : "")
            // (their names stay the size they are, as the menu’s do, and show large when they’re held)
            .accessibilityShowsLargeContentViewer { Label(item.label, systemImage: Glyph.symbol(item.glyph)) }
        }
      }
    }
    .frame(height: Self.tall)
  }

  private struct Told: ButtonStyle {
    let says: (Bool) -> Void
    func makeBody(configuration: Configuration) -> some View {
      configuration.label.onChange(of: configuration.isPressed) { _, now in says(now) }
    }
  }
}

/// One of them, anywhere between a circle with its name under it and a glyph in the bar with its name beside it.
private struct RoomButton: View {
  struct Spot: Equatable {
    var x: Double
    var wide: Double
    var tall: Double
    /// How much of the name beside it shows.
    var name: Double
  }
  let item: RoomJump.Item
  let spot: Spot
  let drawn: Double
  let isOn: Bool
  let isPressed: Bool
  let does: () -> Void
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var isNew: Bool { item.fresh == true }
  private var circle: Color { scheme == .dark ? Color.white.opacity(0.11) : Color.white }

  var body: some View {
    Button(action: does) {
      ZStack(alignment: .top) {
        HStack(spacing: 0) {
          Image(systemName: item.glyph == "money" ? "sterlingsign" : Glyph.symbol(item.glyph))
            .font(.system(size: CGFloat(RoomsSums.between(21, 18.5, drawn)), weight: .medium))
            .foregroundStyle(ink)
            .frame(maxWidth: .infinity)
            // (behind the glyph itself, which makes way for the name)
            .background {
              ZStack {
                Circle().fill(circle)
                if isNew { Circle().fill(RoomInk.go) }
              }
              .frame(width: CGFloat(spot.tall), height: CGFloat(spot.tall))
              .opacity(1 - drawn)
            }
          if spot.name > 0.01 {
            Text(item.label)
              .font(.system(size: 16, weight: .semibold))
              .foregroundStyle(Ink.main)
              .lineLimit(1)
              .fixedSize()
              .opacity(RoomsSums.within(spot.name * 2 - 1))
              .padding(.trailing, 13)
          }
        }
        .frame(width: CGFloat(spot.wide), height: CGFloat(spot.tall))
        .clipShape(Rectangle().inset(by: -8))
        .overlay(alignment: .topTrailing) {
          // (what was amber when it was a circle still says so in the bar)
          if isNew { Circle().fill(RoomInk.amber).frame(width: 7, height: 7).padding(7).opacity(RoomsSums.within((drawn - 0.7) / 0.3) * (1 - spot.name)) }
        }
        Text(item.label)
          .font(.system(size: 13, weight: .medium))
          .foregroundStyle(Ink.main)
          .lineLimit(1)
          .fixedSize()
          .offset(y: CGFloat(spot.tall) + 7)
          .opacity(RoomsSums.within(1 - drawn * 2.4))
      }
      .frame(width: CGFloat(spot.wide), height: CGFloat(spot.tall + (drawn < 0.5 ? 26 : 0)), alignment: .top)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.92))
    .scaleEffect(isPressed && !still ? 0.92 : 1)
    .animation(still ? nil : .spring(response: 0.35, dampingFraction: 0.55), value: isPressed)
    .offset(x: CGFloat(spot.x))
    .accessibilityLabel(item.label)
    .accessibilityValue(isNew ? "Something new" : "")
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .accessibilityShowsLargeContentViewer { Label(item.label, systemImage: Glyph.symbol(item.glyph)) }
  }

  private var ink: Color {
    let main = Ink.of(scheme)
    guard isNew else { return main }
    return drawn < 0.5 ? RoomInk.onAmber : main
  }
}

/// The few colours of Library: one to each sort of thing, and amber for what wants doing.
enum RoomInk {
  static let amber = Glow.hex(0xffab52)
  static let onAmber = Glow.hex(0x3a1d00)
  static let go = LinearGradient(colors: [Glow.hex(0xffd0a0), amber], startPoint: .top, endPoint: .bottom)
  /// (a ring on white wants to be darker to be seen)
  static let ring = two(0xffab52, 0xd9781a)
  static let money = two(0x3ecf9a, 0x12936a)
  static let note = two(0xffc64d, 0xc98a10)
  static let tick = two(0xff8f6b, 0xd9572b)
  static let trip = two(0xe07bd0, 0x9c3489)

  private static func two(_ dark: UInt32, _ light: UInt32) -> Color {
    let a = UIColor(Glow.hex(dark)), b = UIColor(Glow.hex(light))
    return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? a : b })
  }
}

extension Ink {
  /// The page’s own ink, as a colour that can be mixed with others.
  static func of(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color.white : Color(red: 0.063, green: 0.075, blue: 0.11) }
}
