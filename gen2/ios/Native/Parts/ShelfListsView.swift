import SwiftUI

/// One list as a ring with a piece for each thing on it, what’s left to tick, and the other lists, any of which can be put in the ring.
struct ShelfListsView: View {
  private let page: ShelfPiece<ShelfLists>
  /// The one that’s large, once they’ve chosen. Nil: the first.
  @State private var big: String?
  /// What’s been ticked here and the page hasn’t said yet: the ring and the words count it at once.
  @State private var mine: [String: ShelfRings.Press] = [:]
  /// The ring’s on the screen, or most of it.
  @State private var isSeen = true
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: ShelfPiece<ShelfLists>) {
    self.page = page
  }

  var body: some View {
    ShelfLaid(page, hasRows: page.got.map { $0.lists.count > 1 || !$0.lists[0].items.isEmpty || $0.lists[0].more != nil } ?? false) {
      ShelfRing(of: 0, done: 0, left: nil, says: "")
    } inside: { got in
      let its = got.lists.first { $0.id == big } ?? got.lists[0], done = ShelfRings.done(its, mine), says = ShelfRings.says(its, done: done), bar = hand?.barFoot ?? 0
      ZStack {
        // (another one’s ring is another’s: it doesn’t run on from this)
        ShelfRing(of: its.of, done: done, left: its.of > 0 ? nil : its.left, says: ShelfRings.aloud(its, done: done)).id(its.id).transition(.opacity)
      }
      .onGeometryChange(for: Bool.self) { Double($0.frame(in: .global).maxY) > bar + 90 } action: { isSeen = $0 }
      name(its, says: says).padding(.top, 14)
      // (one that’s all done may have none of its own to show, and then the other lists are straight under it)
      if !its.items.isEmpty || its.more != nil { items(its).padding(.top, 8) }
      rows(got.lists.filter { $0.id != its.id }, isUnder: !its.items.isEmpty || its.more != nil).padding(.top, 14)
        .onChange(of: got.lists) { _, now in
          let left = ShelfRings.waits(mine, in: now, now: Date())
          if left != mine { mine = left }
        }
    }
    .shelfDraws(.lists)
  }

  /// Its name opens it.
  private func name(_ its: ShelfLists.One, says: String?) -> some View {
    // (as it was kept it’s only its name that’s here. The line under it is there too, so that nothing moves as it comes)
    Button { native.open(its.href) } label: { ShelfListName(title: its.title, isSealed: its.sealed == true, says: says ?? " ") }
      .buttonStyle(Pressing(small: 0.99))
      .grows(its.href, corner: 16)
      .accessibilityElement(children: .ignore)
      // (“Sealed list”, which can’t be read here, says it already)
      .accessibilityLabel(its.sealed == true && its.of > 0 ? "\(its.title), sealed" : its.title)
      .accessibilityHint("Opens it")
      .accessibilityAddTraits([.isHeader, .isButton])
  }

  private func items(_ its: ShelfLists.One) -> some View {
    VStack(spacing: 0) {
      ForEach(its.items) { item in
        let isOn = mine[item.id]?.on ?? item.on
        ShelfTick(item: item, isOn: isOn) { tick(item, to: !isOn) }
      }
      if let more = its.more { ShelfMoreItems(text: more, says: "\(its.title), \(more)") { native.open(its.href) } }
    }
  }
  private func tick(_ item: ShelfLists.Item, to on: Bool) {
    withAnimation(still ? nil : .spring(response: 0.34, dampingFraction: 0.58)) { mine[item.id] = ShelfRings.Press(on: on, at: Date()) }
    native.press(item.id, value: on ? "on" : "off")
  }

  private func rows(_ lists: [ShelfLists.One], isUnder: Bool) -> some View {
    VStack(spacing: 0) {
      ForEach(Array(lists.enumerated()), id: \.element.id) { n, its in
        let done = ShelfRings.done(its, mine), says = ShelfRings.says(its, done: done), left = ShelfRings.left(its, done: done)
        if n > 0 || isUnder { ShelfRule() }
        ShelfRow(its.title, text: says, isSealed: its.sealed == true, says: [its.title, says, its.of > 0 && done < its.of ? left : nil].compactMap { $0 }.joined(separator: ", "), does: { brings(its.id) }) { ShelfArc(done: done, of: its.of) } end: { if let left { ShelfEnd(text: left) } }
          .accessibilityHint("Puts it in the ring")
          .accessibilityAction(named: "Open") { native.open(its.href) }
      }
    }
  }
  /// Up into the ring. Where that’s been read past they’re taken back to it, or nothing would seem to happen.
  private func brings(_ id: String) {
    withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { big = id }
    if !isSeen { stage.toTop += 1 }
  }
}

// MARK: - The ring

/// A piece for each thing on it, clockwise from the top, and lit as it’s ticked; in the middle, how many are left. Once they’re all done it’s closed, and a tick’s drawn in it. More than can be counted, and it’s one ring that
/// fills. Nothing on it, or nothing that can be read here: the whole of it faint.
private struct ShelfRing: View {
  let of: Int
  let done: Int
  /// Said in it in place of a figure.
  let left: String?
  let says: String
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.colorScheme) private var scheme
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.accessibilityReduceMotion) private var still

  private var isDone: Bool { of > 0 && done >= of }

  var body: some View {
    let tall = CGFloat(FitsSums.tall(224, room: hand?.tall ?? 700, isLow: high == .compact, least: 150)), scale = tall / 224
    ZStack {
      ShelfRingPieces(of: of, scheme: scheme, scale: Double(scale), lit: isDrawn ? Double(done) : 0)
        .animation(still ? nil : .easeOut(duration: 0.28), value: done)
      ShelfRingTick()
        .trim(from: 0, to: isDone && isDrawn ? 1 : 0)
        .stroke(Ink.main, style: StrokeStyle(lineWidth: 12 * scale, lineCap: .round, lineJoin: .round))
        .frame(width: 224 * scale, height: tall)
        // (the ring closes first)
        .animation(still ? nil : isDone ? .easeOut(duration: 0.32).delay(0.26) : .easeOut(duration: 0.12), value: isDone)
      words(scale)
    }
    .frame(maxWidth: .infinity)
    .frame(height: tall)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isImage)
  }

  /// (it has only the room there is in the ring: “6 left” is under it as well, as large as they like, in “8 of 14 done”)
  @ViewBuilder private func words(_ scale: CGFloat) -> some View {
    if of > 0 {
      VStack(spacing: -8 * scale) {
        Text("\(of - done)")
          .font(.system(size: 80 * scale, weight: .bold))
          .tracking(-3)
          .monospacedDigit()
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .numericText(value: Double(of - done)))
          .padding(.trailing, 3)
        Text("left").font(.system(size: 17 * max(0.8, scale), weight: .semibold)).foregroundStyle(Ink.soft)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .frame(maxWidth: 146 * scale)
      .offset(y: -7 * scale)
      .opacity(isDone ? 0 : 1)
      .animation(still ? nil : Animation.small, value: done)
    } else if let left {
      Text(left).font(.system(size: 28 * scale, weight: .bold)).tracking(-0.6).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.5).frame(maxWidth: 146 * scale)
    }
  }
}

private struct ShelfRingPieces: View, Animatable {
  let of: Int
  let scheme: ColorScheme
  let scale: Double
  /// How many are lit, and how much of the next.
  var lit: Double
  var animatableData: Double {
    get { lit }
    set { lit = newValue }
  }

  var body: some View {
    let its = self, side = CGFloat(224 * scale)
    Canvas { context, size in
      let centre = CGPoint(x: size.width / 2, y: size.height / 2)
      if its.of > ShelfLines.pieces {
        ShelfArc.draw(&context, RoomsSums.within(its.lit / Double(its.of)), centre: centre, round: CGFloat(95 * its.scale), thick: CGFloat(31 * its.scale), scheme: its.scheme)
      } else if its.of > 0 {
        its.pieces(context, centre)
      } else {
        var ring = Path()
        ring.addArc(center: centre, radius: CGFloat(95 * its.scale), startAngle: .degrees(0), endAngle: .degrees(360), clockwise: false)
        context.stroke(ring, with: .color(ShelfInk.base.opacity(ShelfInk.dim)), lineWidth: CGFloat(31 * its.scale))
      }
    }
    .frame(width: side, height: side)
  }

  private func pieces(_ context: GraphicsContext, _ centre: CGPoint) {
    for n in 0..<of {
      let on = RoomsSums.within(lit - Double(n)), its = path(n, centre)
      if on < 1 { draw(its, ShelfInk.base, ShelfInk.dim * (1 - on), context) }
      if on > 0 { draw(its, FitsInk.of(ShelfLines.hue(n, of: of), scheme), on, context) }
    }
  }
  /// (its fill and the line round it are one on the other, so they’re made faint together)
  private func draw(_ path: Path, _ ink: Color, _ clear: Double, _ context: GraphicsContext) {
    var paint = context
    paint.opacity = clear
    paint.drawLayer { layer in
      layer.fill(path, with: .color(ink))
      layer.stroke(path, with: .color(ink), style: StrokeStyle(lineWidth: CGFloat(8 * scale), lineCap: .round, lineJoin: .round))
    }
  }
  private func path(_ n: Int, _ centre: CGPoint) -> Path {
    let its = ShelfRings.piece(n, of: of, round: 95 * scale, thick: 31 * scale, gap: 5 * scale, soft: 4 * scale)
    var path = Path()
    path.addArc(center: centre, radius: CGFloat(its.far), startAngle: .degrees(its.outer.from - 90), endAngle: .degrees(its.outer.to - 90), clockwise: false)
    path.addArc(center: centre, radius: CGFloat(its.near), startAngle: .degrees(its.inner.to - 90), endAngle: .degrees(its.inner.from - 90), clockwise: true)
    path.closeSubpath()
    return path
  }
}

/// The tick in the middle of it.
private struct ShelfRingTick: Shape {
  func path(in rect: CGRect) -> Path {
    let scale = rect.height / 224
    var path = Path()
    path.move(to: CGPoint(x: rect.midX - 30 * scale, y: rect.midY + 2 * scale))
    path.addLine(to: CGPoint(x: rect.midX - 9 * scale, y: rect.midY + 23 * scale))
    path.addLine(to: CGPoint(x: rect.midX + 31 * scale, y: rect.midY - 22 * scale))
    return path
  }
}

// MARK: - Its words, and what’s on it

private struct ShelfListName: View {
  let title: String
  let isSealed: Bool
  let says: String
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 28
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      HStack(spacing: 8) {
        Text(title).font(.system(size: size, weight: .bold)).tracking(-0.6).foregroundStyle(Ink.main).contentTransition(still ? .identity : .opacity)
        if isSealed { Glyph("lock", size: 22).foregroundStyle(Ink.soft) }
      }
      Text(says).font(.body).monospacedDigit().foregroundStyle(Ink.soft).contentTransition(still ? .identity : .opacity)
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .contentShape(Rectangle())
  }
}

/// One thing on it. All of the line’s pressed, and not only its ring. One that’s only to be looked at isn’t a button.
private struct ShelfTick: View {
  let item: ShelfLists.Item
  let isOn: Bool
  let does: () -> Void
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    if item.off == true {
      line.accessibilityElement(children: .ignore).accessibilityLabel(item.text).accessibilityValue(isOn ? "Done" : "Not done")
    } else {
      Button(action: does) { line }
        .buttonStyle(.plain)
        .sensoryFeedback(.success, trigger: isOn) { _, now in now }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(item.text)
        .accessibilityValue(isOn ? "Done" : "Not done")
        .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    }
  }

  private var line: some View {
    HStack(spacing: 14) {
      ring
      Text(item.text).font(.body).strikethrough(isOn, color: Color.secondary).foregroundStyle(isOn ? Ink.soft : Ink.main).multilineTextAlignment(.leading)
      Spacer(minLength: 0)
    }
    .padding(.horizontal, FitsRoom.side)
    .padding(.vertical, 6)
    .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)
    .contentShape(Rectangle())
  }
  private var ring: some View {
    let ink = FitsInk.of(0.84, scheme)
    return ZStack {
      Circle().strokeBorder(ink, lineWidth: 2.2).opacity(isOn ? 0 : 1)
      Circle().fill(ink).scaleEffect(isOn ? 1 : 0.2).opacity(isOn ? 1 : 0)
      Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(scheme == .dark ? Glow.hex(0x2a0f05) : Color.white).scaleEffect(isOn ? 1 : 0.2).opacity(isOn ? 1 : 0)
    }
    .frame(width: 26, height: 26)
  }
}

/// “and 9 more”, under the words of the others: it opens the list.
private struct ShelfMoreItems: View {
  let text: String
  let says: String
  let does: () -> Void

  var body: some View {
    Button(action: does) {
      HStack(spacing: 14) {
        Color.clear.frame(width: 26, height: 26)
        Text(text).font(.body).foregroundStyle(Ink.soft).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        ShelfArrow()
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 6)
      .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isButton)
  }
}
