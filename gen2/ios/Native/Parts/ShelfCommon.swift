import SwiftUI

/// Library’s own colours beside Fitness’s scale (`FitsInk`). People and pictures keep the colours they are.
enum ShelfInk {
  /// What’s left of what was spent, once the three largest have their colours: orange only ever means that something’s due.
  static let grey = two(0xa6a8b6, 0x767988)
  /// What there still is to do, on a ring: it’s drawn faint, at `faint` where it’s small and `dim` where it’s large.
  static let base = two(0x50506e, 0xffffff)
  static let faint = 0.22, dim = 0.15
  /// A file that’s no picture is a white sheet, whichever the phone is.
  static let sheet = two(0xffffff, 0xe6e7ee)
  /// One that’s only known by its name as yet, and may be a picture: in the dark it isn’t white, as that would flash as the picture came.
  static let bare = two(0xffffff, 0x2a2a31)
  static let onSheet = Glow.hex(0x17171d), softOnSheet = Glow.hex(0x6d6d78)

  /// A sort of spending or of file, and grey for what’s in none.
  static func sort(_ ink: Double?) -> Color { ink.map { sorts[ShelfHue.at($0)] } ?? grey }
  private static let sorts: [Color] = zip(ShelfHue.light, ShelfHue.dark).map { two($0, $1) }

  private static func two(_ light: UInt32, _ dark: UInt32) -> Color {
    let a = UIColor(Glow.hex(light)), b = UIColor(Glow.hex(dark))
    return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? b : a })
  }
}

extension AnyTransition {
  /// One thing in another’s place, lower on a page: what was there goes at once, so that the two are never one over the other.
  static let inPlace = AnyTransition.asymmetric(insertion: .opacity, removal: .identity)
}

// MARK: - A page

/// A page as all seven are laid: what’s to be said on it alone, then what’s drawn (with its own rows), or its picture in grey and why there’s nothing, or that grey picture alone while it isn’t known; and at its foot
/// the rows that open all of it. What’s inside says how far apart its own things are.
struct ShelfLaid<Got: FitsGot, Ghost: View, Inside: View>: View {
  private let page: ShelfPiece<Got>
  private let hasRows: Bool
  private let ghost: () -> Ghost
  private let inside: (Got) -> Inside
  @Environment(FitsHand.self) private var hand: FitsHand?

  /// `ghost`: its picture in `FitsInk.ghost`, as large as the real one. `hasRows`: what’s drawn ends in rows of its own. Without, there’s no line over the first at its foot.
  init(_ page: ShelfPiece<Got>, hasRows: Bool = true, @ViewBuilder ghost: @escaping () -> Ghost, @ViewBuilder inside: @escaping (Got) -> Inside) {
    self.page = page
    self.hasRows = hasRows
    self.ghost = ghost
    self.inside = inside
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      // (the bar has no room for the name of the one that’s open on the narrowest phones)
      if let hand, hand.wide < 360 { Text(page.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side).padding(.bottom, 8) }
      if !page.now.isEmpty { FitsUnder(page.now).padding(.bottom, 18) }
      switch page.state {
      case .got(let got): inside(got)
      case .none(let none):
        ghost().accessibilityHidden(true)
        FitsSay(title: none.title, text: none.text).padding(.top, 16)
        if let acts = none.acts, !acts.isEmpty { ShelfActs(acts: acts).padding(.top, 18) }
        if !page.doors.isEmpty { Color.clear.frame(height: 16).accessibilityHidden(true) }
      case .waits:
        ghost().accessibilityElement(children: .ignore).accessibilityLabel("Not here yet")
        Color.clear.frame(height: 16).accessibilityHidden(true)
      }
      ShelfDoors(doors: page.doors, isFirst: !(page.isGot && hasRows))
    }
    .environment(\.actsAreFlat, true)
  }
}

/// One or two things to press, 50 tall and as wide as the words over them, the first of them gold.
struct ShelfActs: View {
  let acts: [Act]
  var body: some View { ActsRow(acts: acts).environment(\.actsAreFlat, true).padding(.horizontal, FitsRoom.side) }
}

/// The large figure, and what’s beside it. It rolls from what it was.
struct ShelfBig: View {
  let value: String
  var unit: String?
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 78
  @ScaledMetric(relativeTo: .title3) private var small: CGFloat = 19
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 9)), large = min(size, 104)
    across {
      Text(value)
        .font(.system(size: large, weight: .bold))
        .tracking(-3)
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: value)
        .padding(.leading, -3)
      if let unit { Text(unit).font(.system(size: small, weight: .semibold)).foregroundStyle(Ink.soft) }
    }
    .lineLimit(type.isAccessibilitySize ? 2 : 1)
    .minimumScaleFactor(0.5)
    // (a line of the phone’s own letters is 1.19 times as tall as they are, half of what’s over above them and half below. Figures have nothing in either, so it’s as tall as it’s drawn: 76 for 78)
    .padding(.vertical, type.isAccessibilitySize ? 0 : -large * 0.108)
    .frame(maxWidth: .infinity, minHeight: 76, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

/// The name of something that opens another of the seven, 20 bold, with a figure or a word at its end.
struct ShelfHead<End: View>: View {
  private let title: String
  private let says: String
  private let does: () -> Void
  private let end: End
  @Environment(\.dynamicTypeSize) private var type

  /// `says`: all of it, for whoever’s listening.
  init(_ title: String, says: String, does: @escaping () -> Void, @ViewBuilder end: () -> End) {
    self.title = title
    self.says = says
    self.does = does
    self.end = end()
  }

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    Button(action: does) {
      across {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          Text(title).font(.title3.weight(.bold)).tracking(-0.5).foregroundStyle(Ink.main)
          Image(systemName: "chevron.right").font(.footnote.weight(.bold)).foregroundStyle(Ink.soft)
        }
        if !type.isAccessibilitySize { Spacer(minLength: 0) }
        end
      }
      .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits([.isHeader, .isButton])
  }
}

// MARK: - Rows

/// The hairline between two rows, from the words’ left side to their right.
struct ShelfRule: View {
  var body: some View { Rectangle().fill(Ink.line).frame(height: 0.7).padding(.horizontal, FitsRoom.side).accessibilityHidden(true) }
}

/// One row: a picture in the middle of 44, then its name and a line under it, and something at the end. All of it’s pressed, and it’s 62 tall at least. With no picture (`EmptyView`) its words begin at the margin; with
/// one they begin 58 in. In the largest words the picture goes, and the end’s under them.
struct ShelfRow<Lead: View, End: View>: View {
  private let title: String
  private let text: String?
  private let isBold: Bool
  private let isSealed: Bool
  private let says: String
  private let tall: CGFloat
  private let does: () -> Void
  private let lead: Lead
  private let end: End
  @Environment(\.dynamicTypeSize) private var type

  /// `says`: all of it, for whoever’s listening; what’s at the end isn’t said by itself. `isBold`: a letter that’s been read isn’t.
  init(_ title: String, text: String? = nil, isBold: Bool = true, isSealed: Bool = false, says: String, tall: CGFloat = 62, does: @escaping () -> Void, @ViewBuilder lead: () -> Lead, @ViewBuilder end: () -> End) {
    self.title = title
    self.text = text
    self.isBold = isBold
    self.isSealed = isSealed
    self.says = says
    self.tall = tall
    self.does = does
    self.lead = lead()
    self.end = end()
  }

  private var isLarge: Bool { type.isAccessibilitySize }

  var body: some View {
    Button(action: does) {
      HStack(spacing: 14) {
        if Lead.self != EmptyView.self, !isLarge { lead.frame(width: 44, height: 44).accessibilityHidden(true) }
        // (an arrow isn’t words: it stays at the end of its row, whatever the size)
        let isArrow = End.self == ShelfArrow.self || End.self == ShelfArrow?.self
        let across = isLarge && !isArrow ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) : AnyLayout(HStackLayout(spacing: 10))
        across {
          words.frame(maxWidth: .infinity, alignment: .leading)
          end
        }
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: tall, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isButton)
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 6) {
        Text(title).font(.body.weight(isBold ? .semibold : .regular)).tracking(-0.3).foregroundStyle(Ink.main)
        if isSealed { Glyph("lock", size: 16).foregroundStyle(Ink.soft) }
      }
      if let text, !text.isEmpty { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .lineLimit(isLarge ? 4 : 1)
    .multilineTextAlignment(.leading)
  }
}

/// A word at the end of a row: when it came, or how many are left.
struct ShelfEnd: View {
  let text: String
  var body: some View { Text(text).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).lineLimit(1).fixedSize() }
}
/// A figure at the end of a row, 22 bold, and what it’s of. (An amount’s 17 there: `ShelfCash`)
struct ShelfFig: View {
  let value: String
  var unit: String?
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 22

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 5) {
      Text(value).font(.system(size: size, weight: .bold)).tracking(-0.6).monospacedDigit().foregroundStyle(Ink.main)
      if let unit { Text(unit).font(.callout.weight(.medium)).foregroundStyle(Ink.soft) }
    }
    .lineLimit(1)
    .fixedSize()
  }
}
/// An amount at the end of a row.
struct ShelfCash: View {
  let text: String
  var body: some View { Text(text).font(.body.weight(.bold)).tracking(-0.2).monospacedDigit().foregroundStyle(Ink.main).lineLimit(1).fixedSize() }
}
/// It opens something.
struct ShelfArrow: View {
  var body: some View { Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(Ink.soft).accessibilityHidden(true) }
}

/// The rows at a page’s foot. `isFirst`: there are no rows over them, so there’s no line over the first.
struct ShelfDoors: View {
  let doors: [ShelfDoor]
  var isFirst = false
  @Environment(Native.self) private var native

  var body: some View {
    VStack(spacing: 0) {
      ForEach(doors) { door in
        if !isFirst || door.id != doors.first?.id { ShelfRule() }
        ShelfRow(door.title, text: door.text, says: [door.title, door.text].compactMap { $0 }.joined(separator: ", "), does: { native.open(door.href) }) {
          EmptyView()
        } end: {
          ShelfArrow()
        }
      }
    }
  }
}

// MARK: - A strip

/// One strip, as long as each was, and what each came to under it: where money went, or what files there are. Where they can be gone into (`pressed`) each name’s a button, as is its piece of the strip, and the one that’s
/// open is taller, with the rest pale.
struct ShelfStrip: View {
  struct Part: Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    /// How much of it all, 0 to 1.
    var part: Double
    /// Its colour, 0 to 0.7, and nil is grey.
    var ink: Double?
    /// What’s said of it after its name and figure, for whoever’s listening.
    var says: String?

    var spoken: String { [label, value, says].compactMap { $0 }.joined(separator: ", ") }
  }
  let all: [Part]
  var chosen: String?
  var pressed: ((String) -> Void)?
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 14
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  /// The colours of a strip that says none of its own: the largest three have one each, and what’s left of it is grey.
  static func rank(_ n: Int, id: String) -> Double? {
    let inks = [0.04, 0.33, 0.58]
    return id == "other" || n >= inks.count ? nil : inks[n]
  }
  private func ink(_ one: Part) -> Color { ShelfInk.sort(one.ink) }
  private func isPale(_ one: Part) -> Bool { chosen != nil && chosen != one.id }

  var body: some View {
    VStack(alignment: .leading, spacing: 9) {
      GeometryReader { room in strip(Double(room.size.width)) }
        .frame(height: 14)
        .accessibilityHidden(true)
      // (in a row, or two to a line, or each on its own)
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 0) {
          ForEach(all) { one in
            if one.id != all.first?.id { Spacer(minLength: 12) }
            name(one)
          }
        }
        Grid(alignment: .topLeading, horizontalSpacing: 24, verticalSpacing: 12) {
          ForEach(Array(stride(from: 0, to: all.count, by: 2)), id: \.self) { n in
            GridRow {
              name(all[n])
              if n + 1 < all.count { name(all[n + 1]) }
            }
          }
        }
        // (it’s this one where nothing fits, so in the largest words a long name takes two lines)
        VStack(alignment: .leading, spacing: 12) { ForEach(all) { name($0, isAlone: true) } }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .animation(still ? nil : Animation.small, value: chosen)
  }

  private func strip(_ wide: Double) -> some View {
    let parts = all.map(\.part), widths = ShelfSpots.parts(parts, wide: wide)
    return HStack(spacing: 4) {
      ForEach(all.indices, id: \.self) { n in
        RoundedRectangle(cornerRadius: 5, style: .continuous)
          .fill(ink(all[n]))
          .opacity(isPale(all[n]) ? 0.32 : 1)
          .frame(width: CGFloat(widths[n]), height: chosen == all[n].id ? 20 : 14)
      }
    }
    .frame(width: CGFloat(wide), height: 14, alignment: .leading)
    // (a little of what’s over and under it is pressed as well: it’s only 14 tall)
    .contentShape(Rectangle().inset(by: -8))
    .onTapGesture(coordinateSpace: .local) { spot in
      guard let pressed, let n = ShelfSpots.part(Double(spot.x), parts: parts, wide: wide) else { return }
      pressed(all[n].id)
    }
    .allowsHitTesting(pressed != nil)
  }

  @ViewBuilder private func name(_ one: Part, isAlone: Bool = false) -> some View {
    if let pressed {
      Button { pressed(one.id) } label: { words(one, isAlone: isAlone).frame(minHeight: Look.tap, alignment: .topLeading).contentShape(Rectangle()) }
        .buttonStyle(Pressing(small: 0.96))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(one.spoken)
        .accessibilityAddTraits(chosen == one.id ? [.isButton, .isSelected] : .isButton)
    } else {
      words(one, isAlone: isAlone).accessibilityElement(children: .ignore).accessibilityLabel(one.spoken)
    }
  }
  private func words(_ one: Part, isAlone: Bool) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(one.value).font(.body.weight(.bold)).tracking(-0.3).monospacedDigit().foregroundStyle(Ink.main)
      HStack(spacing: 6) {
        Circle().fill(ink(one)).frame(width: 9, height: 9)
        Text(one.label).font(.system(size: small)).foregroundStyle(Ink.soft)
      }
    }
    .lineLimit(isAlone ? 3 : 1)
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: !isAlone, vertical: true)
  }
}

// MARK: - Small pictures that are on more than one page

/// How much of something’s done: one grey ring, and one arc over it, pink to orange and round at both ends. Under 48 it’s always this, and never in pieces, which is how the phone says “please wait”. In the bar it’s 13 and
/// 6.8, drawn smaller; in a row 15.5 and 6.4.
struct ShelfArc: View {
  let done: Int
  let of: Int
  var round: CGFloat = 15.5
  var thick: CGFloat = 6.4
  /// How much smaller than it’s set out it’s drawn.
  var scale: CGFloat = 1
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let part = of > 0 ? RoomsSums.within(Double(done) / Double(of)) : 0, scheme = scheme, round = round * scale, thick = thick * scale, side = (round * 2) + thick
    Canvas { context, size in
      Self.draw(&context, part, centre: CGPoint(x: size.width / 2, y: size.height / 2), round: round, thick: thick, scheme: scheme)
    }
    .frame(width: side, height: side)
    .accessibilityHidden(true)
  }

  /// (the bar’s small picture draws it in its own canvas)
  static func draw(_ paint: inout GraphicsContext, _ part: Double, centre: CGPoint, round: CGFloat, thick: CGFloat, scheme: ColorScheme) {
    var ring = Path()
    ring.addArc(center: centre, radius: round, startAngle: .degrees(0), endAngle: .degrees(360), clockwise: false)
    paint.stroke(ring, with: .color(ShelfInk.base.opacity(ShelfInk.faint)), lineWidth: thick)
    guard part > 0 else { return }
    let steps = max(2, Int((part * 40).rounded())), whole = part * 360
    func spot(_ angle: Double) -> CGPoint {
      let turn = (angle - 90) * Double.pi / 180
      return CGPoint(x: centre.x + round * CGFloat(cos(turn)), y: centre.y + round * CGFloat(sin(turn)))
    }
    func end(_ angle: Double, _ hue: Double) {
      let at = spot(angle), half = thick / 2
      paint.fill(Path(ellipseIn: CGRect(x: at.x - half, y: at.y - half, width: thick, height: thick)), with: .color(FitsInk.of(hue, scheme)))
    }
    for n in 0..<steps {
      // (each goes a little under the next, so that no line shows between them)
      let from = Double(n) / Double(steps) * whole, to = min(whole, (Double(n) + 1.15) / Double(steps) * whole), hue = 0.6 + Double(n) / Double(steps) * part * 0.4
      var piece = Path()
      piece.addArc(center: centre, radius: round, startAngle: .degrees(from - 90), endAngle: .degrees(to - 90), clockwise: false)
      paint.stroke(piece, with: .color(FitsInk.of(hue, scheme)), lineWidth: thick)
    }
    if part < 1 {
      end(0, 0.6)
      end(whole, 0.6 + part * 0.4)
    }
  }
}

/// Something that’s due, or that runs out: an orange ring.
struct ShelfHoop: View {
  var body: some View { Circle().strokeBorder(RoomInk.ring, lineWidth: 4.2).frame(width: 21, height: 21).accessibilityHidden(true) }
}

/// A file as it looks: its picture, with the sky and what’s under it both showing, or a white sheet with its own name and what’s known of it. Nothing’s drawn to look like writing. It fills what it’s given.
struct ShelfCover: View {
  let item: ShelfFiles.Item
  /// Where its words begin, clear of whatever’s in front of it.
  var pad: CGFloat = 14
  @Environment(Native.self) private var native
  @ScaledMetric(relativeTo: .subheadline) private var name: CGFloat = 15
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 13

  var body: some View {
    // (its picture’s laid over what it’s given, as it’d be as large as it likes otherwise)
    (isBare ? ShelfInk.bare : ShelfInk.sheet)
      .overlay {
        if let pic = item.pic, let image = native.picture(pic) {
          Image(uiImage: image).resizable().scaledToFill()
        } else if item.sort == .picture {
          // (it’s on its way)
          Rectangle().fill(FitsInk.ghost)
        }
      }
      .overlay(alignment: .topLeading) { if item.sort != .picture { words } }
      .clipped()
      .accessibilityHidden(true)
  }

  private var isBare: Bool { item.sort == .other && item.is == nil && item.pic == nil }

  private var words: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(item.title).font(.system(size: min(name, 22), weight: .bold)).tracking(-0.25).foregroundStyle(isBare ? AnyShapeStyle(Ink.main) : AnyShapeStyle(ShelfInk.onSheet)).lineLimit(4)
      if let its = item.is { Text(its).font(.system(size: min(small, 19))).foregroundStyle(ShelfInk.softOnSheet).lineLimit(2) }
    }
    .multilineTextAlignment(.leading)
    .minimumScaleFactor(0.8)
    .padding(.top, 14)
    .padding(.leading, pad)
    .padding(.trailing, 10)
  }
}
