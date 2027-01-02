import SwiftUI

/// Somewhere to type on the way in. It’s told as it’s typed, to this step alone, and what’s in it is nowhere else: the web page never says it back, and the app keeps none of it.
struct WayField: View {
  let id: String
  let part: InputPart
  let tell: (String, String?) -> Void
  @State private var typed = ""
  @State private var last = Date.distantPast
  @State private var began = false
  /// What the page put here itself. It isn’t said back, or a field it had just emptied would look to it like one being put right.
  @State private var given: String?
  @FocusState private var isIn: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  private var look: WayTyping.Look { WayTyping.look(part) }
  private var edge: Color { part.error != nil ? Color(red: 1, green: 0.73, blue: 0.69) : isIn ? Glow.accent : .white.opacity(contrast == .increased ? 0.9 : 0.34) }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.label).font(.subheadline.weight(.semibold)).modifier(WayShadow()).accessibilityHidden(true)
      box
      if let error = part.error { Text(error).font(.subheadline.weight(.medium)).foregroundStyle(Color(red: 1, green: 0.73, blue: 0.69)).modifier(WayShadow()) }
      if let hint = part.hint { Text(hint).font(.footnote).foregroundStyle(.white.opacity(0.86)).modifier(WayShadow()) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .onChange(of: part.error) { _, now in if let now { AccessibilityNotification.Announcement(now).post() } }
  }

  private var box: some View {
    HStack(spacing: 6) {
      field
        .foregroundStyle(Ink.main)
        .tint(Glow.accent)
        .focused($isIn)
        .accessibilityLabel(part.label)
        .accessibilityHint(part.hint ?? "")
      if let after = part.after { Text(after).foregroundStyle(Ink.soft) }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
    .frame(minHeight: 54)
    .card(18)
    .overlay { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(edge, lineWidth: isIn || part.error != nil ? 2 : 1).allowsHitTesting(false) }
    .contentShape(Rectangle())
    .onTapGesture { isIn = true }
    .disabled(part.off == true)
    .onAppear {
      guard !began else { return }
      began = true
      typed = part.value
    }
    .onChange(of: typed) { _, now in changed(now) }
    .onChange(of: part) { _, now in if let its = WayTyping.takes(now, over: typed, since: Date().timeIntervalSince(last)) { given = its; typed = its } }
    // (what it said just after a letter was typed is looked at again once that’s been long enough ago, or a field the page had emptied by then would look full here for good)
    .task(id: part) {
      guard part.typed != true, part.value != typed else { return }
      try? await Task.sleep(nanoseconds: UInt64((WayTyping.settles + 0.1) * 1_000_000_000))
      if !Task.isCancelled, let its = WayTyping.takes(part, over: typed, since: Date().timeIntervalSince(last)) {
        given = its
        typed = its
      }
    }
    .onChange(of: isIn) { _, now in if !now { tell("\(id):out", nil) } }
  }

  @ViewBuilder private var field: some View {
    let hint = Text(part.holds ?? "").foregroundStyle(Ink.soft)
    switch look {
    case .digits:
      TextField(part.label, text: $typed, prompt: hint)
        .font(.system(.title, design: .rounded).weight(.semibold))
        .monospacedDigit()
        .tracking(6)
        .keyboardType(.numberPad)
        .textContentType(part.fill == "one-time-code" ? .oneTimeCode : nil)
        .autocorrectionDisabled()
    case .key:
      // (nothing’s put right in it, and the keyboard’s to learn nothing of it)
      TextField(part.label, text: $typed, prompt: hint, axis: .vertical)
        .font(.system(.title3, design: .monospaced).weight(.medium))
        .lineLimit(2...5)
        .keyboardType(.asciiCapable)
        .textInputAutocapitalization(.characters)
        .autocorrectionDisabled()
        .submitLabel(.go)
    case .password:
      SecureField(part.label, text: $typed, prompt: hint).font(.body).textContentType(.password).submitLabel(.go).onSubmit(enter)
    case .long:
      TextField(part.label, text: $typed, prompt: hint, axis: .vertical).font(.body).lineLimit(5...14)
    case .line:
      TextField(part.label, text: $typed, prompt: hint)
        .font(.body)
        .keyboardType(part.kind == "email" ? .emailAddress : part.kind == "url" ? .URL : .default)
        .textContentType(content)
        .textInputAutocapitalization(WayTyping.isAddress(part) ? .never : .words)
        .autocorrectionDisabled()
        .submitLabel(.go)
        .onSubmit(enter)
    }
  }
  private var content: UITextContentType? {
    switch part.fill ?? "" {
    case "email": return .emailAddress
    case "username": return .username
    case "name": return .name
    default: return nil
    }
  }

  private func changed(_ now: String) {
    if let its = given {
      given = nil
      if its == now { return }
    }
    let put = WayTyping.put(now, part)
    // (it comes back here as what it’s been made into)
    if put.words != now { typed = put.words }
    if put.words == now, now != part.value || part.typed == true || last != .distantPast {
      last = Date()
      tell(id, now)
    }
    if put.enters { enter() }
  }
  /// Return. The keyboard goes first: a passkey’s only asked for by a page that the keys go to (WebScreen.attend).
  private func enter() {
    isIn = false
    tell("\(id):enter", nil)
  }
}
