import SwiftUI

/// One sort of thing on Library, with its name over it. `hand` is the page’s, where it’s on one.
struct RoomView: View {
  let part: Part
  let hand: RoomHand?

  var body: some View {
    if case .room(let what) = part.what {
      switch what {
      case .jump: EmptyView()
      case .post(let p): RoomPostView(part: p)
      case .purse(let p): RoomPurseView(part: p, id: part.id, hand: hand)
      case .sheets(let p): RoomSheetsView(part: p, id: part.id, hand: hand)
      case .jots(let p): RoomJotsView(part: p)
      case .lists(let p): RoomListsView(part: p)
      }
    }
  }
}

/// Its name, which opens all of it.
struct RoomHead: View {
  let title: String
  let href: String
  let end: String?
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.open(href) } label: {
      HStack(spacing: 7) {
        Text(title).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main)
        Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(Ink.soft).opacity(0.7).accessibilityHidden(true)
        Spacer(minLength: 8)
        if let end { Text(end).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .frame(minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .padding(.horizontal, 2)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits([.isHeader, .isButton])
    .accessibilityHint("Opens all of it")
  }
}

/// A hairline that begins under the words, and not under what’s before them.
private struct RoomRule: View {
  var from: CGFloat = 0
  var body: some View { Rectangle().fill(Ink.line).frame(height: 1).padding(.leading, from).accessibilityHidden(true) }
}

// MARK: Mail

private struct RoomPostView: View {
  let part: RoomPost
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RoomHead(title: part.title, href: part.href, end: part.end)
      if let ask = part.ask {
        RoomAskView(ask: ask)
          .transition(still ? .opacity : .opacity.combined(with: .scale(scale: 0.96, anchor: .top)))
        if !part.rows.isEmpty { RoomRule(from: 60) }
      }
      ForEach(part.rows) { row in
        RoomPostRow(row: row)
        if row.id != part.rows.last?.id { RoomRule(from: 60) }
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.page, value: part)
  }
}

/// The one that’s waiting for them, with its question and both answers.
private struct RoomAskView: View {
  let ask: RoomPost.Ask
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    HStack(alignment: .top, spacing: 14) {
      if !type.isAccessibilitySize { FaceView(ask.face, size: 46) }
      VStack(alignment: .leading, spacing: 0) {
        Button { native.open(ask.href) } label: { words }
          .buttonStyle(Pressing(small: 0.99))
          .grows(ask.href, corner: 16)
          .accessibilityElement(children: .combine)
          .accessibilityAddTraits(.isButton)
        answers.padding(.top, 12)
      }
    }
    .padding(.top, 6)
    .padding(.bottom, 16)
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 3) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Text(ask.name).font(.body.weight(.bold)).foregroundStyle(Ink.main).lineLimit(type.isAccessibilitySize ? 2 : 1)
        Spacer(minLength: 0)
        Text(ask.time).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft)
      }
      Text(ask.says).font(.callout).foregroundStyle(Ink.main)
      if let then = ask.then { Text(then).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }

  @ViewBuilder private var answers: some View {
    let row = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
    row { ForEach(ask.acts) { act in RoomPill(act: act) } }
  }
}

/// A short thing to press, only as wide as its words.
private struct RoomPill: View {
  let act: Act
  @State private var pressed = 0
  @Environment(Native.self) private var native
  private var isGo: Bool { act.kind == .go }

  var body: some View {
    Button {
      pressed += 1
      native.press(act)
    } label: {
      Text(act.label)
        .font(.callout.weight(.bold))
        .foregroundStyle(isGo ? AnyShapeStyle(RoomInk.onAmber) : AnyShapeStyle(Ink.main))
        .lineLimit(1)
        .padding(.horizontal, 20)
        .frame(minHeight: Look.tap)
        .background(isGo ? AnyShapeStyle(RoomInk.go) : AnyShapeStyle(Ink.fill), in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .sensoryFeedback(.success, trigger: pressed) { _, _ in isGo }
  }
}

private struct RoomPostRow: View {
  let row: RoomPost.Row
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  private var isNew: Bool { row.fresh == true }

  var body: some View {
    Button { native.open(row.href) } label: {
      HStack(spacing: 14) {
        if !type.isAccessibilitySize { FaceView(row.face, size: 46) }
        VStack(alignment: .leading, spacing: 3) {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(row.name).font(.body.weight(isNew ? .bold : .medium)).foregroundStyle(Ink.main).lineLimit(1)
            Spacer(minLength: 0)
            Text(row.time).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft)
          }
          Text(row.says).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(type.isAccessibilitySize ? 3 : 1)
        }
        .multilineTextAlignment(.leading)
      }
      .padding(.vertical, 10)
      .frame(minHeight: 68)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(row.href, corner: 16)
    .modifier(RoomMenu(acts: row.acts ?? []))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityValue(isNew ? "New" : "")
  }
}

/// What a long press offers: a swipe on this page goes to the next room. (Library’s letters at 13 have it too)
struct RoomMenu: ViewModifier {
  let acts: [Act]
  @Environment(Native.self) private var native

  @ViewBuilder func body(content: Content) -> some View {
    if acts.isEmpty { content } else {
      content.contextMenu {
        ForEach(acts) { act in
          Button(role: act.kind == .danger ? ButtonRole.destructive : nil) { native.press(act) } label: { MenuWords(act: act) }
        }
      }
    }
  }
}

// MARK: Files

private struct RoomSheetsView: View {
  let part: RoomSheets
  let id: String
  let hand: RoomHand?
  @Environment(Native.self) private var native
  @Environment(\.isRoomCopy) private var isCopy
  @Environment(\.dynamicTypeSize) private var type
  /// (as wide as their names want, in the largest words)
  private var wide: CGFloat { type.isAccessibilitySize ? 230 : 112 }
  private var lines: Int { type.isAccessibilitySize ? 2 : 1 }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RoomHead(title: part.title, href: part.href, end: part.end)
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: 12) {
          ForEach(part.items) { item in one(item) }
          if let add = part.add { more(add) }
        }
        .padding(.horizontal, Room.side)
        .padding(.top, 6)
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .padding(.horizontal, -Room.side)
      // (few enough to be seen at once, there’s nothing to slide: a swipe there is the page’s)
      .scrollDisabled(few)
      .modifier(RoomKeeps(id: id, hand: isCopy || few ? nil : hand))
    }
  }

  private var few: Bool { part.items.count + (part.add == nil ? 0 : 1) <= 2 }

  private func one(_ item: RoomSheets.Item) -> some View {
    Button { native.open(item.href) } label: {
      VStack(alignment: .leading, spacing: 2) {
        RoomSheet(item: item).frame(width: 112, height: 142).clipShape(shape).overlay { shape.strokeBorder(Ink.line, lineWidth: 1) }
        Text(item.title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(lines).padding(.top, 7)
        if let detail = item.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft).lineLimit(lines) }
      }
      .frame(width: wide, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows(item.href, corner: 16)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }

  private func more(_ add: Act) -> some View {
    Button { native.press(add) } label: {
      VStack(alignment: .leading, spacing: 2) {
        shape.fill(Ink.fill).frame(width: 112, height: 142).overlay { Glyph(add.glyph ?? "plus", size: 28).foregroundStyle(Ink.main) }
        Text(add.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(lines).padding(.top, 7)
      }
      .frame(width: wide, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(add.label)
  }

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 16, style: .continuous) }
}

/// A file as it looks: its own picture, or a sheet with its name on it.
private struct RoomSheet: View {
  let item: RoomSheets.Item
  @Environment(Native.self) private var native

  var body: some View {
    if let pic = item.pic, native.picture(pic) != nil {
      Picture(pic).frame(width: 112, height: 142).clipped()
    } else if item.glyph == "file" {
      VStack(alignment: .leading, spacing: 9) {
        Text(item.title).font(.system(size: 12, weight: .bold)).foregroundStyle(Glow.hex(0x15161c)).lineLimit(2)
        ForEach(0..<6, id: \.self) { i in
          Capsule().fill(Glow.hex(0xcfd1dc)).frame(width: CGFloat([84, 76, 84, 62, 80, 44][i]), height: 3.5)
        }
      }
      .padding(14)
      .frame(width: 112, height: 142, alignment: .topLeading)
      .background(Color.white)
      .accessibilityHidden(true)
    } else {
      Rectangle().fill(Ink.fill).overlay { Glyph(item.glyph, size: 34).foregroundStyle(Ink.main) }.accessibilityHidden(true)
    }
  }
}

/// It’s slid along by itself, so a swipe that begins on it isn’t the page’s.
struct RoomKeeps: ViewModifier {
  let id: String
  let hand: RoomHand?

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { now in hand?.keeps[id] = now }
      .onDisappear { hand?.keeps[id] = nil }
  }
}

// MARK: Notes, trips, and what’s at the top

private struct RoomJotsView: View {
  let part: RoomJots
  @Environment(Native.self) private var native

  private var ink: Color { part.ink == "trip" ? RoomInk.trip : RoomInk.note }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RoomHead(title: part.title, href: part.href, end: part.end)
      VStack(alignment: .leading, spacing: 6) { ForEach(part.items) { item in one(item) } }
    }
  }

  private func one(_ item: RoomJots.Item) -> some View {
    Button { native.open(item.href) } label: {
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 6) {
          if item.sealed == true { Glyph("lock", size: 16).foregroundStyle(Ink.soft) }
          Text(item.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(2)
        }
        if let says = item.says { Text(says).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(2) }
      }
      .multilineTextAlignment(.leading)
      .padding(.leading, 18)
      .padding(.vertical, 3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .leading) { Capsule().fill(ink).frame(width: 4).padding(.vertical, 2) }
      .padding(.vertical, 5)
      .frame(minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(item.href, corner: 14)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

// MARK: Lists

private struct RoomListsView: View {
  let part: RoomLists
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RoomHead(title: part.title, href: part.href, end: part.end)
      ForEach(part.lists) { list in
        Button { native.open(list.href) } label: {
          HStack(alignment: .firstTextBaseline) {
            Text(list.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(2)
            Spacer(minLength: 8)
            Text(list.left).font(.subheadline).foregroundStyle(Ink.soft).contentTransition(still ? .identity : .numericText())
          }
          .multilineTextAlignment(.leading)
          .padding(.horizontal, 2)
          .frame(minHeight: Look.tap)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.99))
        .grows(list.href, corner: 14)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        ForEach(list.items) { item in RoomTick(item: item) }
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.page, value: part)
  }
}

/// One line of a list. All of it’s pressed, not only its ring.
private struct RoomTick: View {
  let item: RoomLists.Item
  /// What they’ve just done to it, until the page says the same.
  @State private var mine: Bool?
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still
  private var isOn: Bool { mine ?? item.on }

  var body: some View {
    Button {
      let next = !isOn
      withAnimation(still ? nil : .spring(response: 0.34, dampingFraction: 0.58)) { mine = next }
      native.press(item.id, value: next ? "on" : "off")
    } label: {
      HStack(spacing: 14) {
        ZStack {
          Circle().strokeBorder(RoomInk.tick, lineWidth: 2.2).opacity(isOn ? 0 : 1)
          Circle().fill(RoomInk.tick).scaleEffect(isOn ? 1 : 0.2).opacity(isOn ? 1 : 0)
          Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(scheme == .dark ? Color.black : Color.white).scaleEffect(isOn ? 1 : 0.2).opacity(isOn ? 1 : 0)
        }
        .frame(width: 24, height: 24)
        Text(item.text)
          .font(.body)
          .strikethrough(isOn, color: Color.secondary)
          .foregroundStyle(isOn ? Ink.soft : Ink.main)
          .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
      }
      .padding(.horizontal, 2)
      .frame(minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .disabled(item.off == true)
    .sensoryFeedback(.success, trigger: isOn) { _, now in now }
    .onChange(of: item.on) { _, _ in mine = nil }
    .accessibilityLabel(item.text)
    .accessibilityValue(isOn ? "Done" : "Not done")
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
