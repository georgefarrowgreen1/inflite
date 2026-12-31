import SwiftUI

/// Light, dark, or as the phone is: each a small page of its own, with a ring round the one that’s on.
struct TuneLooks: View {
  let part: LooksBit
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    TuneThree(label: part.label, items: part.items, on: mine ?? part.on, corner: 24) { to in
      mine = to
      native.press(id, value: to)
    } picture: { its in
      // (in a row it’s the same page, smaller)
      if type.isAccessibilitySize { TunePage(look: its).frame(width: 103, height: 157).scaleEffect(0.7).frame(width: 72, height: 110) } else { TunePage(look: its).frame(height: 158) }
    }
    .modifier(TuneMine(mine: $mine, on: part.on))
  }
}

/// The app’s icons, the same way.
struct TuneIcons: View {
  let part: IconsBit
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      TuneThree(label: part.title, items: part.items, on: mine ?? part.on, corner: 22) { to in
        mine = to
        native.press(id, value: to)
      } picture: { its in
        // (smaller where three of them wouldn’t fit side by side)
        TuneIcon(name: its).aspectRatio(1, contentMode: .fit).frame(maxWidth: type.isAccessibilitySize ? 64 : 92)
      }
    }
    .modifier(TuneMine(mine: $mine, on: part.on))
  }
}

/// What’s been pressed shows at once, and goes back if the page never says so.
private struct TuneMine: ViewModifier {
  @Binding var mine: String?
  let on: String

  func body(content: Content) -> some View {
    content
      .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
      .onChange(of: on) { _, _ in mine = nil }
      .task(id: mine) {
        guard mine != nil else { return }
        try? await Task.sleep(for: .seconds(4))
        if !Task.isCancelled { mine = nil }
      }
  }
}

/// A few pictures side by side with their names under them; with the largest text, one under another with their names beside them, so that no word’s broken.
private struct TuneThree<Its: View>: View {
  let label: String
  let items: [TuneChoice]
  let on: String
  let corner: CGFloat
  let choose: (String) -> Void
  @ViewBuilder let picture: (String) -> Its
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let isRows = type.isAccessibilitySize
    let way = isRows ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
    way {
      ForEach(items) { item in
        let isOn = item.id == on
        Button { if !isOn { choose(item.id) } } label: { one(item, isOn: isOn, isRow: isRows) }
          .buttonStyle(Pressing())
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(item.label)
          .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
      }
    }
    .animation(still ? nil : Animation.small, value: on)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }

  @ViewBuilder private func one(_ item: TuneChoice, isOn: Bool, isRow: Bool) -> some View {
    if isRow {
      HStack(spacing: 14) {
        ringed(item, isOn: isOn, corner: corner * 0.7)
        name(item, isOn: isOn).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
      }
      .contentShape(Rectangle())
    } else {
      VStack(spacing: 11) {
        ringed(item, isOn: isOn, corner: corner)
        name(item, isOn: isOn).multilineTextAlignment(.center)
      }
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
    }
  }
  private func ringed(_ item: TuneChoice, isOn: Bool, corner: CGFloat) -> some View {
    picture(item.id)
      .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
      .overlay { RoundedRectangle(cornerRadius: corner, style: .continuous).strokeBorder(Ink.line, lineWidth: 0.5) }
      .padding(6)
      .overlay { RoundedRectangle(cornerRadius: corner + 6, style: .continuous).strokeBorder(Glow.turned, lineWidth: 3).opacity(isOn ? 1 : 0) }
  }
  private func name(_ item: TuneChoice, isOn: Bool) -> some View {
    Text(item.label).font(.subheadline.weight(isOn ? .bold : .regular)).foregroundStyle(isOn ? Ink.main : Ink.soft)
  }
}

/// A page as small as a stamp: its title, two cards, and the menu.
private struct TunePage: View {
  let look: String

  var body: some View {
    ZStack {
      if look != "dark" { TunePaper(dark: false) }
      if look != "light" { TunePaper(dark: true).clipShape(TuneCorner(whole: look == "dark")) }
    }
  }
}

private struct TunePaper: View {
  let dark: Bool

  var body: some View {
    let ink = dark ? Color.white : Glow.hex(0x15151b), card = dark ? Glow.hex(0x232733) : Color.white
    VStack(alignment: .leading, spacing: 8) {
      Capsule().fill(ink).frame(width: 40, height: 9)
      RoundedRectangle(cornerRadius: 9, style: .continuous).fill(card).frame(height: 44)
      RoundedRectangle(cornerRadius: 9, style: .continuous).fill(card).frame(height: 30)
      Spacer(minLength: 0)
      Capsule().fill(Glow.hex(0xef8f2e)).frame(height: 10)
    }
    .padding(12)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(dark ? Glow.hex(0x0b0d14) : Glow.hex(0xf2f1f7))
  }
}

/// The lower right half, cut from corner to corner.
private struct TuneCorner: Shape {
  let whole: Bool

  func path(in rect: CGRect) -> Path {
    if whole { return Path(rect) }
    var its = Path()
    its.move(to: CGPoint(x: rect.maxX, y: rect.minY))
    its.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    its.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
    its.closeSubpath()
    return its
  }
}
