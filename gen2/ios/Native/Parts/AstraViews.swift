import SwiftUI

/// The top of a page of Astra’s: its world going down into the page, and the page’s own name large over the foot of it. It goes up with the page, under the clock and the corner’s buttons. Until the picture’s come, or where there’s none to have, the name’s near the top and the page is as any other.
struct WorldView: View {
  let part: WorldPart
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  /// Whether the page is laid out for its picture. Nil until it’s first drawn.
  @State private var stands: Bool?

  private var isLow: Bool { part.low == true || type.isAccessibilitySize || tall == .compact }

  private func top(_ hasPicture: Bool) -> Double {
    let window = Screen.window
    return WorldSums.top(hasPicture: hasPicture, isLow: isLow, tall: Double(window?.bounds.height ?? 844), edge: Double(window?.safeAreaInsets.top ?? 47))
  }

  var body: some View {
    let image: UIImage? = solid ? nil : native.picture("astra:world")
    let hasPicture: Bool = image != nil && stands ?? true
    let top = top(hasPicture), isOver = WorldSums.isOver(hasPicture: hasPicture, isScrolled: stage.sheetUp)
    WorldWords(part: part)
      .padding(.top, CGFloat(top))
      .background(alignment: .top) {
        if hasPicture, let image { WorldPicture(image: image, top: top).padding(.horizontal, -Room.side).offset(y: -CGFloat(WorldSums.over)).transition(.opacity) }
      }
      .onChange(of: image != nil, initial: true) { _, now in
        // (come since, all of the page goes down for it together)
        if stands == nil { stands = now } else { withAnimation(still ? nil : Animation.page) { stands = now } }
      }
      .onChange(of: shows, initial: true) { _, now in if now { says(isOver) } }
      .onChange(of: isOver) { _, now in if shows { says(now) } }
      // (another page at the same address has the place of this one, and no picture)
      .onDisappear { if shows { says(false) } }
  }

  /// White over the picture, and as the phone has it anywhere else.
  private func says(_ isOver: Bool) { if stage.hero != isOver { stage.hero = isOver } }
}

/// The page’s name, what’s said of it, and how far on it is.
private struct WorldWords: View {
  let part: WorldPart
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 50

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.title)
        .font(.system(size: min(size, 76) * (part.title.count > 18 ? 0.7 : 1), weight: .bold))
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
