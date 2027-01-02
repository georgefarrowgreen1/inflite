import SwiftUI

/// The newest files as they look, one behind another, to be gone through with a finger; then what runs out, and the folders.
struct ShelfFilesView: View {
  private let page: ShelfPiece<ShelfFiles>
  /// Which of them is in front, and so named.
  @State private var front = 0
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  init(_ page: ShelfPiece<ShelfFiles>) {
    self.page = page
  }

  var body: some View {
    ShelfLaid(page, hasRows: page.got.map { !$0.ends.isEmpty || !$0.folders.isEmpty } ?? false) {
      ShelfPileGhost()
    } inside: { got in
      let its = got.items[min(front, got.items.count - 1)]
      Group { if type.isAccessibilitySize { ShelfOneCover(items: got.items, front: $front) } else { ShelfPile(items: got.items, front: $front) } }
        // (another came, or one went: they stay on the one they’re on, but the newest is always the first)
        .onChange(of: got.items.map(\.id)) { was, now in
          let to = front > 0 && was.indices.contains(front) ? now.firstIndex(of: was[front]) ?? min(front, now.count - 1) : 0
          if to != front { front = to }
        }
      // (as it was kept, when may not be here yet. Its line is, so that nothing under it moves)
      FitsSay(title: its.title, text: its.when ?? " ").lineLimit(type.isAccessibilitySize ? 5 : 2).padding(.top, 16)
      if let act = got.act { ShelfActs(acts: [act]).padding(.top, 18) }
      if let space = got.space { ShelfRoomTaken(space: space).padding(.top, 24) }
      rows(got).padding(.top, got.space == nil ? 12 : 18)
    }
    .shelfDraws(.files)
  }

  private func rows(_ got: ShelfFiles) -> some View {
    VStack(spacing: 0) {
      ForEach(Array(got.ends.enumerated()), id: \.element.id) { n, its in
        if n > 0 { ShelfRule() }
        ShelfRow(its.title, text: its.says, says: "\(its.title), \(its.says)", does: { native.open(its.href) }) { ShelfHoop() } end: { EmptyView() }
          .grows(its.href, corner: 16)
      }
      ForEach(Array(got.folders.enumerated()), id: \.element.id) { n, its in
        if n > 0 || !got.ends.isEmpty { ShelfRule() }
        ShelfRow(its.title, text: its.says, says: "\(its.title), folder, \(its.says)", does: { native.open(its.href) }) { ShelfFolder(two: its.two) } end: { ShelfArrow() }
          .grows(its.href, corner: 16)
      }
    }
  }
}

/// How many there are and how much room they take, and what sort of files that is. Nothing to press.
private struct ShelfRoomTaken: View {
  let space: ShelfSpace
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
    VStack(alignment: .leading, spacing: 14) {
      across {
        ShelfFig(value: space.value)
        Text(space.says).font(.body).monospacedDigit().foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .combine)
      if let sorts = space.sorts { ShelfStrip(all: sorts.map { ShelfStrip.Part(id: $0.id, label: $0.label, value: $0.value, part: $0.part, ink: $0.ink) }) }
    }
  }
}

// MARK: - Going through them

/// How tall it is: 262, less where the phone’s narrow or lying down.
@MainActor private func pileTall(_ hand: FitsHand?, isLow: Bool) -> CGFloat {
  let wide = min(Double(Room.widest), hand?.wide ?? 390) - Double(Room.side + FitsRoom.side) * 2
  return CGFloat(min(FitsSums.tall(262, room: hand?.tall ?? 700, isLow: isLow, least: 150), 262 * max(0.3, wide / 342)))
}

/// Up to three of them, the newest at the left. A finger goes through them, one to every 120 points; a tap on the one in front opens it, and on one behind brings it to the front.
private struct ShelfPile: View {
  let items: [ShelfFiles.Item]
  @Binding var front: Int
  /// How far through them they are: 0 is the newest, and anywhere between two while there’s a finger on it.
  @State private var at = 0.0
  @State private var mind = ShelfPileMind()
  @Environment(Native.self) private var native
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.accessibilityReduceMotion) private var still

  private var last: Int { items.count - 1 }
  private var its: ShelfFiles.Item { items[min(front, last)] }

  var body: some View {
    let tall = pileTall(hand, isLow: high == .compact)
    GeometryReader { room in
      ShelfPiled(items: items, front: front, wide: Double(room.size.width), tall: Double(tall), mind: mind, pressed: { pressed($0) }, at: at, apart: isDrawn ? 1 : 0)
    }
    .frame(height: tall)
    .padding(.horizontal, FitsRoom.side)
    .contentShape(Rectangle())
    .gesture(PagePull(begins: { _ in items.count > 1 }, moved: { pulled(Double($0)) }, ended: { letGo(Double($0)) }))
    .modifier(ShelfPileKeeps(isOn: items.count > 1))
    .sensoryFeedback(.selection, trigger: front)
    .onChange(of: front) { _, now in if mind.base == nil, at != Double(now) { settles(now) } }
    .onAppear { at = FitsHand.isHeldForItsPicture && items.count > 1 ? 0.45 : Double(min(front, last)) }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(coverSays(its, items.count > 1 ? (front, items.count) : nil))
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(its.href) }
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: if front < last { front += 1 }
      case .decrement: if front > 0 { front -= 1 }
      @unknown default: break
      }
    }
  }

  private func pulled(_ x: Double) {
    // (taken hold of wherever they are, on their way or not)
    let from = mind.base ?? mind.shown
    mind.base = from
    let to = ShelfRings.through(x, from: from, count: items.count)
    at = to
    fronts(ShelfRings.rests(to, count: items.count))
  }
  /// (`x` has as much more in it as it was thrown, or is 0 where the finger was taken away)
  private func letGo(_ x: Double) {
    let to = ShelfRings.rests(ShelfRings.through(x, from: mind.base ?? mind.shown, count: items.count), count: items.count)
    mind.base = nil
    settles(to)
    fronts(to)
  }
  private func settles(_ to: Int) { withAnimation(still ? nil : .spring(response: 0.4, dampingFraction: 0.86)) { at = Double(to) } }
  private func fronts(_ to: Int) { if front != to { withAnimation(still ? nil : Animation.small) { front = to } } }

  private func pressed(_ n: Int) {
    guard n != front else {
      native.open(items[n].href)
      return
    }
    fronts(n)
    // (nothing’s opened by that one, so the next page that is doesn’t open out of it)
    Task { @MainActor in Stage.shared.from = nil }
  }
}

/// Where they are just now, on their way to one or not. (Not watched: it changes at every step)
@MainActor private final class ShelfPileMind {
  var shown = 0.0
  /// Where they were as a finger took hold of them.
  var base: Double?
}

/// One’s slid only where there’s another to slide to: with a single file a swipe on it is the page’s.
private struct ShelfPileKeeps: ViewModifier {
  let isOn: Bool
  @ViewBuilder func body(content: Content) -> some View { if isOn { content.fitsKeeps("covers") } else { content } }
}

/// The covers where they stand, drawn from the back. (By itself, as every step of the way is worked out: from the third to the first they go by the second, and not straight there)
private struct ShelfPiled: View, Animatable {
  let items: [ShelfFiles.Item]
  let front: Int
  let wide: Double
  let tall: Double
  let mind: ShelfPileMind
  let pressed: (Int) -> Void
  var at: Double
  /// 0: they’re all behind the first.
  var apart: Double
  var animatableData: AnimatablePair<Double, Double> {
    get { AnimatablePair(at, apart) }
    set {
      at = newValue.first
      apart = newValue.second
    }
  }

  private struct One: Identifiable {
    let n: Int
    let item: ShelfFiles.Item
    let behind: Double
    var id: String { item.id }
  }
  private var seen: [One] {
    let all = items.enumerated().map { One(n: $0.offset, item: $0.element, behind: Double($0.offset) - at) }
    return all.filter { ShelfRings.clear($0.behind) > 0 }.reversed()
  }

  var body: some View {
    mind.shown = at
    return ZStack(alignment: .topLeading) {
      ForEach(seen) { its in one(its).transition(.identity) }
    }
    .frame(width: CGFloat(wide), height: CGFloat(tall), alignment: .topLeading)
  }

  private func one(_ its: One) -> some View {
    let place = ShelfRings.place(its.behind, wide: wide, tall: tall, apart: apart), round = CGFloat(place.round), shape = RoundedRectangle(cornerRadius: round, style: .continuous)
    return Button { pressed(its.n) } label: {
      ShelfCover(item: its.item, pad: CGFloat(ShelfRings.pad(its.behind, wide: wide, tall: tall)))
        .frame(width: CGFloat(place.wide), height: CGFloat(place.tall))
        .clipShape(shape)
        // (a little of the page round it, so that it stands clear of what’s behind)
        .background { if its.n < items.count - 1 { RoundedRectangle(cornerRadius: round + 5, style: .continuous).fill(Room.ground).padding(-5) } }
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(its.n == front ? its.item.href : nil, corner: 22)
    .opacity(ShelfRings.clear(its.behind))
    .offset(x: CGFloat(place.x), y: CGFloat(place.y))
  }
}

/// In the largest words: one at a time, with two buttons that go through them. A swipe on it is the page’s.
private struct ShelfOneCover: View {
  let items: [ShelfFiles.Item]
  @Binding var front: Int
  @Environment(Native.self) private var native

  var body: some View {
    let n = min(front, items.count - 1), its = items[n], shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    VStack(alignment: .leading, spacing: 14) {
      Button { native.open(its.href) } label: { ShelfCover(item: its).frame(width: 194, height: 262).clipShape(shape).contentShape(shape) }
        .buttonStyle(Pressing(small: 0.985))
        .grows(its.href, corner: 22)
        .id(its.id)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(coverSays(its, items.count > 1 ? (n, items.count) : nil))
        .accessibilityAddTraits(.isButton)
      if items.count > 1 {
        HStack(spacing: 9) {
          turns("Before", to: n - 1)
          turns("Next", to: n + 1)
        }
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func turns(_ name: String, to: Int) -> some View {
    let can = items.indices.contains(to)
    return Button { front = to } label: {
      Text(name)
        .font(.body.weight(.semibold))
        .foregroundStyle(Ink.main)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, minHeight: Look.tap)
        .background(Ink.fill, in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(!can)
    .opacity(can ? 1 : 0.4)
  }
}

/// “Whitby tickets, 16 December, PDF, 240 KB, 3 of 10”. A picture’s only its name and when, as that’s all there is to see.
private func coverSays(_ its: ShelfFiles.Item, _ place: (n: Int, of: Int)?) -> String {
  [its.title, its.when, its.sort == .picture ? nil : its.is, place.map { "\($0.n + 1) of \($0.of)" }].compactMap { $0 }.joined(separator: ", ")
}

// MARK: - Small and grey

/// The two newest things in a folder, one behind the other. Grey where they aren’t known yet; and with only one in it there’s one.
private struct ShelfFolder: View {
  let two: [ShelfFiles.Folder.Small]?

  var body: some View {
    ZStack(alignment: .topLeading) {
      if two == nil || (two?.count ?? 0) > 1 { ShelfFolderOne(its: two?[1], isKnown: two != nil, isFront: false).offset(x: 13, y: 2) }
      ShelfFolderOne(its: two?.first, isKnown: two?.isEmpty == false, isFront: true).offset(x: 2, y: 6)
    }
    .frame(width: 44, height: 44, alignment: .topLeading)
  }
}
private struct ShelfFolderOne: View {
  let its: ShelfFiles.Folder.Small?
  let isKnown: Bool
  let isFront: Bool
  @Environment(Native.self) private var native
  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 6, style: .continuous) }

  var body: some View {
    // (its picture’s laid over what it’s given, as it’d be as large as it likes otherwise)
    Rectangle()
      .fill(isKnown ? AnyShapeStyle(ShelfInk.sheet) : AnyShapeStyle(FitsInk.ghost))
      .overlay {
        if let pic = its?.pic, let image = native.picture(pic) {
          Image(uiImage: image).resizable().scaledToFill()
        } else if isFront, let says = its?.is {
          Text(says).font(.system(size: 11, weight: .bold)).tracking(-0.2).foregroundStyle(Glow.hex(0x4a4a55)).lineLimit(1).minimumScaleFactor(0.6).padding(.horizontal, 2)
        }
      }
      .frame(width: 29, height: 36)
      .clipShape(shape)
      .overlay { if isKnown { shape.strokeBorder(Color(red: 0.235, green: 0.235, blue: 0.353).opacity(0.24), lineWidth: 0.8) } }
      .background { if isFront { RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Room.ground).padding(-2) } }
  }
}

/// Three of them in grey, each only what would show of it: they can be seen through, and would be darker where one’s over another.
private struct ShelfPileGhost: View {
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.verticalSizeClass) private var high

  var body: some View {
    let tall = pileTall(hand, isLow: high == .compact)
    GeometryReader { room in
      let all = (0...2).map { ShelfRings.place(Double($0), wide: Double(room.size.width), tall: Double(tall)) }
      ZStack(alignment: .topLeading) {
        RoundedRectangle(cornerRadius: CGFloat(all[0].round), style: .continuous).fill(FitsInk.ghost).frame(width: CGFloat(all[0].wide), height: CGFloat(all[0].tall))
        ForEach(1..<3, id: \.self) { n in
          let its = all[n], from = all[n - 1].x + all[n - 1].wide + 5, round = CGFloat(its.round)
          UnevenRoundedRectangle(topLeadingRadius: 0, bottomLeadingRadius: 0, bottomTrailingRadius: round, topTrailingRadius: round, style: .continuous)
            .fill(FitsInk.ghost)
            .frame(width: CGFloat(max(0, its.x + its.wide - from)), height: CGFloat(its.tall))
            .offset(x: CGFloat(from), y: CGFloat(its.y))
        }
      }
    }
    .frame(height: tall)
    .padding(.horizontal, FitsRoom.side)
  }
}
