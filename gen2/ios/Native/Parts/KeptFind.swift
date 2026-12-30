import SwiftUI

/// Where what’s looked for is typed. What’s in it is the phone’s own: the page hears of each letter, and never puts back one that’s been typed over since.
struct KeptFind: View {
  let part: FindBit
  let id: String
  /// It floats over what was found, on glass.
  var floats = false
  @State private var typed = ""
  @State private var echo = Echo()
  @State private var began = false
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows

  var body: some View {
    HStack(spacing: 9) {
      Glyph("search", size: 18).foregroundStyle(typed.isEmpty ? Ink.soft : Ink.main).accessibilityHidden(true)
      TextField(part.label, text: $typed, prompt: Text(part.holds).foregroundStyle(Ink.soft))
        .font(.body.weight(typed.isEmpty ? .regular : .medium))
        .foregroundStyle(Ink.main)
        .tint(Glow.turned)
        .focused($isIn)
        .submitLabel(.search)
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .onSubmit { native.press("\(id):enter", value: typed) }
        .accessibilityLabel(part.label)
      if !typed.isEmpty { clear }
    }
    .padding(.leading, 16)
    .padding(.trailing, typed.isEmpty ? 16 : 2)
    .frame(minHeight: 48)
    .contentShape(Capsule())
    .onTapGesture { isIn = true }
    .modifier(FindBack(floats: floats))
    .onAppear {
      guard !began else { return }
      began = true
      typed = part.value
    }
    .onChange(of: part.value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
    .onChange(of: typed) { _, now in tell(now) }
    .task(id: shows) {
      // (once the page has opened, so that the keyboard doesn’t hold it up)
      guard shows, part.first == true, typed.isEmpty else { return }
      try? await Task.sleep(nanoseconds: 420_000_000)
      if !Task.isCancelled { isIn = true }
    }
  }

  private var clear: some View {
    Button {
      typed = ""
      isIn = true
    } label: {
      Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Clear")
  }

  private func tell(_ now: String) {
    guard began else { return }
    if now.utf16.count > part.most {
      typed = Echo.cut(now, to: part.most)
      return
    }
    // (it’s what the page said, and not something typed)
    if now == part.value, echo.isStill { return }
    echo.sent(now)
    native.press(id, value: now)
  }
}

private struct FindBack: ViewModifier {
  let floats: Bool
  func body(content: Content) -> some View {
    if floats { content.glass(24, live: true) } else { content.background(Ink.fill, in: Capsule()) }
  }
}

/// Which sort shows, along a line that’s pushed, each with how many there are. It answers at once, and the page after it.
struct KeptSorts: View {
  let part: SortsBit
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var on: String { mine ?? part.on }

  var body: some View {
    ScrollView(.horizontal) {
      HStack(spacing: 8) { ForEach(part.items) { one in chip(one) } }.padding(.horizontal, Room.side)
    }
    .scrollIndicators(.hidden)
    .padding(.horizontal, -Room.side)
    .padding(.top, 6)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
  }

  private func chip(_ one: SortsBit.One) -> some View {
    let isOn = one.id == on, words = [one.label, one.n.map { String($0) }].compactMap { $0 }.joined(separator: " ")
    return Button {
      guard one.id != on else { return }
      withAnimation(still ? nil : Animation.small) { mine = one.id }
      native.press(id, value: one.id)
    } label: {
      Text(words)
        .font(.subheadline.weight(.semibold))
        .monospacedDigit()
        .lineLimit(1)
        .fixedSize()
        .foregroundStyle(isOn ? (scheme == .dark ? Color.black : Color.white) : (scheme == .dark ? Color.white : Color.black))
        .padding(.horizontal, 15)
        .frame(minHeight: 40)
        .background(isOn ? Ink.main : Ink.fill, in: Capsule())
        .frame(minHeight: Look.tap)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
