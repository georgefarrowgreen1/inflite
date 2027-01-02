import SwiftUI

/// The top of a page of Astra’s: its world going down into the page, and the page’s own name large over the foot of it. It goes up with the page, under the clock and the corner’s buttons. Until the picture’s come, or where there’s none to have, the name’s near the top and the page is as any other.
struct WorldView: View {
  let part: WorldPart
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 50
  @ScaledMetric(relativeTo: .body) private var small: CGFloat = 17
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  /// Whether the page is laid out for its picture. Nil until it’s first drawn.
  @State private var stands: Bool?
  /// Since when they’ve been looking at it as it is.
  @State private var since = Date.now

  private var isLow: Bool { part.low == true || type.isAccessibilitySize || tall == .compact }
  private var room: Double { Double(min(Screen.window?.bounds.width ?? 390, Room.widest) - 2 * (Room.side + FitsRoom.side)) }

  /// The name on one line where a little smaller does it.
  private var large: CGFloat {
    let full = min(size, 76)
    if part.title.count > 18 { return full * 0.7 }
    return type.isAccessibilitySize ? full : full * CGFloat(WorldSums.scale(wide: FitsWords.wide(part.title, full, .bold), room: room))
  }
  /// How much taller the name and what’s under it are than a line of each.
  private func more(_ large: CGFloat) -> Double {
    let names = WorldSums.lines(part.title.split(separator: " ").map { FitsWords.wide(String($0), large, .bold) }, space: FitsWords.wide(" ", large, .bold), room: room)
    let texts = WorldSums.lines((part.text ?? "").split(separator: " ").map { FitsWords.wide(String($0), small, .regular) }, space: FitsWords.wide(" ", small, .regular), room: room)
    return Double(names - 1) * Double(large) * 1.2 + Double(texts - 1) * Double(small) * 1.3
  }
  private func top(_ hasPicture: Bool, _ large: CGFloat) -> Double {
    guard hasPicture else { return WorldSums.bare }
    let window = Screen.window
    return WorldSums.top(hasPicture: true, isLow: isLow, tall: Double(window?.bounds.height ?? 844), edge: Double(window?.safeAreaInsets.top ?? 47), more: more(large))
  }

  var body: some View {
    let image: UIImage? = solid ? nil : native.picture("astra:world")
    let hasPicture: Bool = image != nil && stands ?? true
    let large = large, top = top(hasPicture, large), isOver = WorldSums.isOver(hasPicture: hasPicture, isScrolled: stage.sheetUp)
    WorldWords(part: part, large: large)
      .padding(.top, CGFloat(top))
      .background(alignment: .top) {
        if hasPicture, let image { WorldPicture(image: image, top: top).padding(.horizontal, -Room.side).offset(y: -CGFloat(WorldSums.over)).transition(.opacity) }
      }
      .onChange(of: image != nil, initial: true) { _, now in comes(now) }
      // (something else is said, so all of it’s read afresh; or it’s come back to)
      .onChange(of: part.title) { _, _ in settles(image != nil, moves: true) }
      .onChange(of: shows) { _, now in if now { settles(image != nil, moves: false) } }
      // (white over the picture, and as the phone has it anywhere else: said again whenever it isn’t so)
      .onChange(of: shows && stage.world != isOver, initial: true) { _, isWrong in if isWrong { stage.world = isOver } }
      // (another page at the same address has the place of this one, and no picture)
      .onDisappear { if shows, stage.world { stage.world = false } }
  }

  /// It’s come since, or gone. All of the page goes down for it together, unless they’ve begun on what’s there: then it waits until there’s something else to read.
  private func comes(_ now: Bool) {
    guard stands != nil, now, shows else {
      stands = now
      return
    }
    let isTouched = !stage.isAtTop || stage.isTyping
    if WorldSums.comes(after: Date.now.timeIntervalSince(since), isTouched: isTouched) { withAnimation(still ? nil : Animation.page) { stands = true } }
  }
  private func settles(_ now: Bool, moves: Bool) {
    since = .now
    if stands != now { withAnimation(still || !moves ? nil : Animation.page) { stands = now } }
  }
}

/// The page’s name, what’s said of it, and how far on it is.
private struct WorldWords: View {
  let part: WorldPart
  let large: CGFloat

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.title)
        .font(.system(size: large, weight: .bold))
        .tracking(-1.6)
        .foregroundStyle(Ink.main)
        .minimumScaleFactor(0.6)
        .accessibilityAddTraits(.isHeader)
      if let text = part.text { Text(text).font(.body).foregroundStyle(Ink.soft) }
      if let going = part.going { WorldGoing(going: going).padding(.top, 10) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// Where nobody knows how far it is, it only says that it’s going on.
private struct WorldGoing: View {
  let going: WorldPart.Going
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    switch going {
    case .some(let part):
      GeometryReader { room in
        ZStack(alignment: .leading) {
          Capsule().fill(FitsInk.ghost)
          Capsule().fill(LensInk.of(0.9, scheme)).frame(width: max(8, room.size.width * CGFloat(part)))
        }
      }
      .frame(height: 8)
      .accessibilityElement()
      .accessibilityLabel("How much is here")
      .accessibilityValue("\(Int((part * 100).rounded()))%")
    case .unknown: ProgressView().accessibilityLabel("On its way")
    }
  }
}

/// Going down into whatever the page is, light or dark.
private struct WorldPicture: View {
  let image: UIImage
  let top: Double

  var body: some View {
    let fade = WorldSums.fade(top: top)
    Color.clear
      .frame(height: CGFloat(WorldSums.high(top: top)))
      .overlay { Image(uiImage: image).resizable().scaledToFill() }
      .clipped()
      .mask { LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: fade.from), .init(color: .clear, location: fade.to)], startPoint: .top, endPoint: .bottom) }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// A row each: what it is, and what’s true of it now.
struct JoinedRows: View {
  let part: JoinedPart

  var body: some View {
    VStack(spacing: 0) {
      ForEach(part.items) { row in
        JoinedRow(row: row)
        if row.id != part.items.last?.id { Rectangle().fill(Ink.line).frame(height: 0.5) }
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
}

/// Full and green once it’s joined, and only its edge until then.
private struct JoinedDot: View {
  let on: Bool
  /// Seen on the day’s page and the night’s. (It’s never only the colour: the words beside it say so too)
  private static let joined = Glow.hex(0x22b07d)

  var body: some View {
    ZStack { if on { Circle().fill(Self.joined) } else { Circle().strokeBorder(Ink.soft, lineWidth: 1.5) } }.frame(width: 10, height: 10)
  }
}

private struct JoinedRow: View {
  let row: JoinedPart.Row
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if let press = row.press {
      Button { native.go(nil, press) } label: { inside }
        .buttonStyle(Pressing())
        .disabled(row.off == true)
        .accessibilityLabel(row.said)
    } else { inside.accessibilityElement(children: .ignore).accessibilityLabel(row.said) }
  }

  private var inside: some View {
    let isBig = type.isAccessibilitySize, layout = isBig ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(spacing: 10))
    return layout {
      HStack(spacing: 10) {
        if let on = row.on { JoinedDot(on: on) }
        Text(row.title).font(.body.weight(.medium)).foregroundStyle(Ink.main)
      }
      if !isBig { Spacer(minLength: 8) }
      if let ink = AstraSums.ink(row.bike) { BikeView(ink: 0, turned: 0, own: Glow.hex(ink)).frame(width: 52, height: 32) }
      HStack(spacing: 8) {
        Text(row.end).font(.body).monospacedDigit().foregroundStyle(Ink.soft).multilineTextAlignment(isBig ? .leading : .trailing).lineLimit(isBig ? nil : 2)
        if row.press != nil { Glyph("next", size: 12).foregroundStyle(Ink.soft) }
      }
    }
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
    .contentShape(Rectangle())
  }
}
