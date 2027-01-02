import SwiftUI

/// Over the box in a chat: what’s going with the words, in order, and everything else that can be sent from here. Hold one and drag it to change their order.
struct SendTray: View {
  let part: TrayPart
  let id: String
  /// The rest of what can be sent is showing.
  let isOpen: Bool
  /// The one that’s being carried, how far, and where it would go.
  @State private var held: String?
  @State private var moved: CGFloat = 0
  /// Where the finger took hold of it.
  @State private var from: CGFloat = 0
  @State private var place = 0
  /// How tall everything else that can be sent would be.
  @State private var toolsTall: CGFloat = 150
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  static let size: CGFloat = 88
  private static let gap: CGFloat = 10
  private var step: CGFloat { Self.size + Self.gap }

  var body: some View {
    if !part.items.isEmpty || isOpen {
      VStack(alignment: .leading, spacing: 12) {
        if !part.items.isEmpty { strip }
        if let says = part.says {
          Text(says).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 16)
        }
        if isOpen { tools }
      }
      .padding(.vertical, 14)
      .frame(maxWidth: .infinity, alignment: .leading)
      .glass(26)
      .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      .sensoryFeedback(.selection, trigger: place) { _, _ in held != nil }
    }
  }

  // MARK: What’s going

  private var strip: some View {
    ScrollView(.horizontal) {
      HStack(spacing: Self.gap) {
        ForEach(Array(part.items.enumerated()), id: \.element.id) { n, item in one(item, n) }
        if let another { more(another) }
      }
      .padding(.horizontal, 16)
      .padding(.top, 6)
    }
    .scrollIndicators(.hidden)
    .scrollDisabled(held != nil)
    .scrollClipDisabled()
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
  }

  /// One more picture, after the last of them, until there’s no room for any.
  private var another: Act? { part.tools.first { $0.id == "send:pictures" && $0.off != true } }
  private func more(_ act: Act) -> some View {
    Button { native.press(act) } label: {
      Glyph("plus", size: 20)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .foregroundStyle(Ink.main)
        .frame(width: 44, height: 44)
        .background(Ink.fill, in: Circle())
        .frame(width: 56, height: Self.size)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .opacity(held == nil ? 1 : 0)
    .accessibilityLabel("Add another picture")
  }

  private func one(_ item: TrayPart.Item, _ n: Int) -> some View {
    let isHeld: Bool = held == item.id, began: Int = part.items.firstIndex { $0.id == held } ?? 0
    let aside: CGFloat = held == nil ? 0 : CGFloat(TrayPart.aside(n, from: began, to: place, step: Double(step)))
    return TrayItem(item: item, nth: n + 1, of: part.items.count, isFree: held == nil)
      .overlay(alignment: .topTrailing) { out(item) }
      .scaleEffect(isHeld && !still ? 1.06 : 1)
      .offset(x: isHeld ? moved : aside)
      .zIndex(isHeld ? 1 : 0)
      .animation(still || isHeld ? nil : Animation.small, value: aside)
      .gesture(carry(item, n))
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(spoken(item, n))
      .accessibilityAddTraits(item.acts.isEmpty ? [] : .isButton)
      .accessibilityActions { actions(item, n) }
  }
  private func spoken(_ item: TrayPart.Item, _ n: Int) -> String {
    let bits: [String?] = [item.name, item.note, item.bad == true ? "Can’t be opened here" : nil, part.items.count > 1 ? "\(n + 1) of \(part.items.count)" : nil]
    return bits.compactMap { $0 }.joined(separator: ", ")
  }
  @ViewBuilder private func actions(_ item: TrayPart.Item, _ n: Int) -> some View {
    ForEach(item.acts) { act in Button(act.label) { native.press(act) } }
    if n > 0 { Button("Move earlier") { goes(item, to: n - 1) } }
    if n < part.items.count - 1 { Button("Move later") { goes(item, to: n + 1) } }
    Button("Take it out") { takes(item) }
  }

  private func out(_ item: TrayPart.Item) -> some View {
    Button { takes(item) } label: {
      Image(systemName: "xmark")
        .font(.system(size: 11, weight: .bold))
        .foregroundStyle(.white)
        .frame(width: 24, height: 24)
        .background(.black.opacity(0.62), in: Circle())
        .frame(width: 44, height: 44)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .offset(x: 14, y: -14)
    .opacity(held == nil ? 1 : 0)
  }
  private func takes(_ item: TrayPart.Item) { native.press("\(id):out:\(item.id)") }
  private func goes(_ item: TrayPart.Item, to: Int) { native.press("\(id):move", value: "\(item.id):\(to)") }

  /// Held for a moment first, so that a finger along them scrolls.
  private func carry(_ item: TrayPart.Item, _ n: Int) -> DayHold {
    DayHold(isOn: part.items.count > 1, overButtons: true, began: { x in
      held = item.id
      from = x
      moved = 0
      place = n
    }, moved: { x in
      guard held == item.id else { return }
      moved = x - from
      place = TrayPart.place(n, moved: Double(moved), step: Double(step), of: part.items.count)
    }, ended: { isLet in
      guard held == item.id else { return }
      let to: Int = place
      withAnimation(still ? nil : Animation.small) {
        held = nil
        moved = 0
      }
      if isLet, to != n { goes(item, to: to) }
    })
  }

  // MARK: What else can be

  private var tools: some View {
    // (six across, as they are on the widest phones, until the words are too large for it)
    let least: CGFloat = type.isAccessibilitySize ? 120 : type > .large ? 72 : 56
    return ScrollView {
      LazyVGrid(columns: [GridItem(.adaptive(minimum: least), spacing: 4, alignment: .top)], spacing: 10) {
        ForEach(part.tools) { act in TrayTool(act: act) }
      }
      .padding(.horizontal, 12)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { toolsTall = $0 }
    }
    // (as tall as they are, where there’s room: with the keyboard up on a small phone, or words this large, the box would be pushed off it)
    .frame(height: min(toolsTall, most))
    .scrollBounceBehavior(.basedOnSize)
  }
  private var most: CGFloat { (Screen.window?.bounds.height ?? 800) * 0.22 }
}

/// One of those that are going: its picture, or what it is, and its place among them. Pressed, it’s what else can be done with it.
private struct TrayItem: View {
  let item: TrayPart.Item
  let nth: Int
  let of: Int
  /// None of them’s being carried: letting one go doesn’t press it.
  let isFree: Bool
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button { if isFree { asks = true } } label: { look }
      .buttonStyle(Pressing(small: 0.96))
      .disabled(item.acts.isEmpty)
      .confirmationDialog(item.name, isPresented: $asks, titleVisibility: .visible) { ForEach(item.acts) { act in Button(act.label) { native.press(act) } } }
  }
  private var look: some View {
    let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
    return ZStack {
      if item.pic != nil { Picture(item.pic) } else {
        VStack(spacing: 4) {
          Glyph(item.glyph, size: 22).foregroundStyle(item.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Glow.words))
          Text(item.name).font(.caption2).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.center)
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(.horizontal, 5)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Ink.fill)
      }
    }
    .frame(width: SendTray.size, height: SendTray.size)
    .clipShape(shape)
    .overlay(alignment: .topLeading) { if of > 1 { place } }
    .overlay(alignment: .bottomLeading) { if let note = item.note { badge(note) } }
    .contentShape(shape)
  }
  /// Which it is, in the order they’ll go.
  private var place: some View {
    Text("\(nth)")
      .font(.footnote.weight(.bold))
      .monospacedDigit()
      .foregroundStyle(Glow.onAccent)
      .padding(.horizontal, 6)
      .frame(minWidth: 24, minHeight: 24)
      .background(Glow.go, in: Capsule())
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .padding(5)
  }
  private func badge(_ words: String) -> some View {
    Text(words)
      .font(.caption2.weight(.bold))
      .monospacedDigit()
      .foregroundStyle(.white)
      .padding(.horizontal, 7)
      .frame(minWidth: 22, minHeight: 22)
      .background(.black.opacity(0.62), in: Capsule())
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .padding(5)
  }
}

/// A round one with its name under it.
private struct TrayTool: View {
  let act: Act
  /// There’s one of these going already.
  private var isOn: Bool { act.on == true }
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(act) } label: {
      VStack(spacing: 6) {
        Glyph(act.glyph ?? "plus", size: 22)
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
          .foregroundStyle(isOn ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.main))
          .frame(width: 48, height: 48)
          .background { Circle().fill(isOn ? AnyShapeStyle(Glow.gold.opacity(0.28)) : AnyShapeStyle(Ink.fill)) }
        Text(act.label).font(.caption.weight(.semibold)).foregroundStyle(isOn ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.main)).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
      .opacity(act.off == true ? 0.4 : 1)
    }
    .buttonStyle(Pressing(small: 0.94))
    .disabled(act.off == true)
  }
}
