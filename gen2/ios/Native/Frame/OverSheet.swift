import SwiftUI

/// What’s open over a page: a sheet, a question or a menu, as the web page says it. Pulled down it’s shut, there as well.
struct OverSheet: View {
  let paper: Paper
  @State private var tall: CGFloat = 0
  @State private var head: CGFloat = 0
  @State private var foot: CGFloat = 0
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  /// As tall as what’s in it, and never so tall that the page behind is gone.
  private var most: CGFloat { (Screen.window?.bounds.height ?? 800) * 0.88 }
  private var all: CGFloat { tall + head + foot }
  private var isMenu: Bool { paper.menu == true }

  /// Adding something is over the lake; every other sheet’s as tall as what’s in it.
  var body: some View {
    Group {
      if let own = paper.adding { LetterAddView(its: own.its, others: paper.parts.filter { $0.id != own.id }, begins: paper.focus == own.its.say.id) } else if let shape = paper.shape, shape != .acts, !isMenu { SheetKit(paper: paper, shape: shape, foot: $foot) } else { usual }
    }
    .background { KeyWays(back: { native.shut() }) }
    .overlay(alignment: .bottom) { if let said = native.said { SaidView(said: said).padding(.bottom, foot + 10) } }
  }

  @ViewBuilder private var usual: some View {
    let its = isMenu ? nil : FootActs(paper.parts, sheet: true)
    VStack(spacing: 0) {
      if !paper.title.isEmpty || !isMenu { top }
      ScrollView {
        inside(its?.rest ?? paper.parts)
          .padding(.horizontal, Room.side)
          .padding(.top, paper.title.isEmpty && isMenu ? 30 : 6)
          .padding(.bottom, isMenu ? 12 : 18)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollDismissesKeyboard(.interactively)
      if let its, !its.acts.isEmpty {
        FootBar(acts: its.acts, ground: Room.sheet).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foot = $0 }
      }
    }
    // (its buttons have gone, and the room for them goes too)
    .onChange(of: its?.acts.isEmpty != false) { _, none in if none { foot = 0 } }
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, .plain)
    .environment(\.focusOn, paper.focus)
    .environment(\.isOver, true)
    .presentationDetents(tall == 0 ? [.medium] : all > most || type.isAccessibilitySize ? [.large] : [.height(all)])
    .presentationDragIndicator(.visible)
    .presentationCornerRadius(44)
    .presentationBackground(Room.sheet)
  }

  @ViewBuilder private func inside(_ parts: [Part]) -> some View {
    if isMenu { MenuRows(parts: parts) } else {
      VStack(alignment: .leading, spacing: 14) { PaperParts(paper: paper, parts: parts) }
    }
  }

  private var top: some View {
    HStack(alignment: .top, spacing: 12) {
      Text(paper.title)
        .font(.title2.weight(.bold))
        .tracking(-0.4)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
        .accessibilityAddTraits(.isHeader)
      Button { native.shut() } label: {
        Glyph("close", size: 17).dynamicTypeSize(...DynamicTypeSize.xxLarge).foregroundStyle(Ink.main).frame(width: Look.tap, height: Look.tap).background(Ink.fill, in: Circle()).contentShape(Circle())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel("Close")
      .accessibilityShowsLargeContentViewer { Label("Close", systemImage: Glyph.symbol("close")) }
    }
    .padding(.leading, Room.side + 4)
    .padding(.trailing, Room.side)
    .padding(.top, 24)
    .padding(.bottom, 8)
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
  }
}

extension Room {
  /// Under what’s in a sheet: a little lighter than the page behind it in the dark, so that its edge is seen.
  static let sheet = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.075, green: 0.075, blue: 0.09, alpha: 1) : UIColor(red: 0.953, green: 0.953, blue: 0.969, alpha: 1) })
}

// MARK: - A menu

/// What can be done with something, as Apple’s own menus have it: what it is, then its glyph at the end, and what’s for good last and in red.
private struct MenuRows: View {
  let parts: [Part]

  /// Each lot of things to press is a card of its own; anything else is as it is on a page.
  var body: some View {
    VStack(spacing: 10) {
      ForEach(parts) { part in
        if case .acts(let its) = part.what {
          VStack(spacing: 0) {
            ForEach(Array(its.acts.enumerated()), id: \.element.id) { n, act in
              if n > 0 { RowLine(lead: 0) }
              MenuRow(act: act)
            }
          }
          .card()
        } else {
          PartView(part)
        }
      }
    }
  }
}

private struct MenuRow: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  private var isBad: Bool { act.kind == .danger || act.glyph == "bin" }

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      HStack(spacing: 12) {
        Text(act.label).font(.body.weight(.medium)).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
        if act.on == true { Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Glow.words) } else if let glyph = act.glyph { Glyph(glyph, size: 20) }
      }
      .foregroundStyle(isBad ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 18)
      .padding(.vertical, 10)
      .frame(minHeight: 54)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.45 : 1)
    .accessibilityAddTraits(act.on == true ? .isSelected : [])
    .modifier(Asking(act: act, asks: $asks))
  }
}
