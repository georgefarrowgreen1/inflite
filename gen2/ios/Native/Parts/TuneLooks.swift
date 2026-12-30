import SwiftUI

/// Light, dark, or as the phone is: each a small page of its own, with a ring round the one that’s on.
struct TuneLooks: View {
  let part: LooksBit
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native

  var body: some View {
    TuneThree(label: part.label, items: part.items, on: mine ?? part.on, corner: 24) { to in
      mine = to
      native.press(id, value: to)
    } picture: { its in
      TunePage(look: its).frame(height: 158)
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

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      TuneThree(label: part.title, items: part.items, on: mine ?? part.on, corner: 22) { to in
        mine = to
        native.press(id, value: to)
      } picture: { its in
        TuneIcon(name: its).frame(width: 92, height: 92)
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

/// A few pictures side by side with their names under them.
private struct TuneThree<Its: View>: View {
  let label: String
  let items: [TuneChoice]
  let on: String
  let corner: CGFloat
  let choose: (String) -> Void
  @ViewBuilder let picture: (String) -> Its
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(alignment: .top, spacing: 14) {
      ForEach(items) { item in
        let isOn = item.id == on
        Button { if !isOn { choose(item.id) } } label: {
          VStack(spacing: 11) {
            picture(item.id)
              .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
              .overlay { RoundedRectangle(cornerRadius: corner, style: .continuous).strokeBorder(Ink.line, lineWidth: 0.5) }
              .padding(6)
              .overlay { RoundedRectangle(cornerRadius: corner + 6, style: .continuous).strokeBorder(Glow.turned, lineWidth: 3).opacity(isOn ? 1 : 0) }
            Text(item.label).font(.subheadline.weight(isOn ? .bold : .regular)).foregroundStyle(isOn ? Ink.main : Ink.soft).multilineTextAlignment(.center)
          }
          .frame(maxWidth: .infinity)
          .contentShape(Rectangle())
        }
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
