import SwiftUI

/// What’s being typed in each box, so that it’s still there when they come back to the page. Only in memory, and gone with everything
/// else when anyone signs out.
@MainActor final class Drafts {
  static let shared = Drafts()
  private var typed: [String: String] = [:]

  func clear() { typed = [:] }

  subscript(_ key: String) -> String? {
    get { typed[key] }
    set { typed[key] = newValue?.isEmpty == true ? nil : newValue }
  }
}

/// Somewhere to type, and its button, in one capsule of glass. It’s sent by the button and nothing else: Return is a new line.
struct FieldPartView: View {
  private let part: FieldPart
  private let id: String
  /// What else can be sent from here, at its start.
  private let add: Act?
  /// Ask’s own: a little larger, and the orb says it’s busy.
  private let isAsk: Bool
  /// The page keeps what’s being written as it’s written, so that it’s still there if the phone closes the app: in a chat.
  private let isKept: Bool
  /// Goes up when it should have the cursor: a message has been chosen to answer.
  private let wants: Int
  /// How many there are to go with it, so it can be sent with no words.
  private let more: Int
  /// Pressed in place of `add`: what else can be sent is on this page.
  private let onAdd: (() -> Void)?
  @State private var typed = ""
  /// What the page has of it, or was last told.
  @State private var told = ""
  /// What’s been typed is told once they’ve paused.
  @State private var pause: Task<Void, Never>?
  /// Which box what’s typed is for: the page’s and its own.
  @State private var key: String?
  /// How many have been sent, for a tap under the finger each time.
  @State private var sent = 0
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.focusOn) private var focusOn
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: FieldPart, id: String, add: Act? = nil, isAsk: Bool = false, isKept: Bool = false, wants: Int = 0, more: Int = 0, onAdd: (() -> Void)? = nil) {
    self.part = part
    self.id = id
    self.add = add
    self.isAsk = isAsk
    self.isKept = isKept
    self.wants = wants
    self.more = more
    self.onAdd = onAdd
  }

  private var sends: String? { part.busy == true ? nil : Typed.sends(typed) ?? (more > 0 ? "" : nil) }
  private var round: CGFloat { isAsk ? 46 : 42 }
  private var edge: CGFloat { isAsk ? 8 : 5 }
  /// As tall as it is with one line in it.
  private var tall: CGFloat { round + edge * 2 }

  var body: some View {
    VStack(spacing: 0) {
      if let re = part.re {
        answering(re)
        Rectangle().fill(Ink.line).frame(height: 0.8).accessibilityHidden(true)
      }
      line
    }
    .glass(tall / 2)
    .animation(still ? nil : Animation.small, value: part.re)
    .sensoryFeedback(.impact(weight: .light), trigger: sent)
    // (pages they’ve been to are kept behind, each with a box of its own)
    .onChange(of: wants) { _, _ in if shows { isIn = true } }
    .onAppear {
      if focusOn == id { isIn = true }
      guard key == nil else { return }
      let mine = "\(native.path) \(id)"
      key = mine
      told = part.text ?? ""
      typed = Drafts.shared[mine] ?? part.text ?? ""
    }
    .onChange(of: focusOn) { _, now in if now == id { isIn = true } }
    .onChange(of: part.text) { was, now in
      let next = Typed.now(typed, was: was, said: now), said = now ?? ""
      if next == said { told = next }
      typed = next
    }
    .onChange(of: part.fill) { _, now in
      guard let now else { return }
      if pause != nil { forget() }
      told = now.text
      typed = now.text
    }
    .onChange(of: typed) { _, now in
      // (what the page has already is the page’s to keep: it may be sent from somewhere else)
      if let key { Drafts.shared[key] = now == part.text ? nil : now }
      if isKept { keep(now) }
    }
  }

  /// Who’s being answered and what they said, over the box until it’s sent or they think better of it.
  private func answering(_ re: FieldPart.Re) -> some View {
    HStack(spacing: 0) {
      Glyph("reply", size: 20).dynamicTypeSize(...DynamicTypeSize.xxLarge).foregroundStyle(Glow.words).frame(width: 48)
      VStack(alignment: .leading, spacing: 1) {
        Text(re.label).font(.subheadline.weight(.bold)).foregroundStyle(Ink.main)
        if let text = re.text, !text.isEmpty { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .lineLimit(type.isAccessibilitySize ? 2 : 1)
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      Button { native.press(re.off) } label: {
        Glyph(re.off.glyph ?? "close", size: 16)
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
          .foregroundStyle(Ink.soft)
          .frame(width: 48, height: 48)
          .contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.9))
      .accessibilityLabel(re.off.label)
    }
    .padding(.vertical, 4)
    .frame(minHeight: 56)
    .transition(.opacity)
  }

  private var line: some View {
    HStack(alignment: .bottom, spacing: 0) {
      if let add { plus(add) }
      TextField(part.hint, text: $typed, prompt: Text(part.hint).foregroundStyle(Ink.soft), axis: .vertical)
        .lineLimit(1...5)
        .font(.body)
        .foregroundStyle(Ink.main)
        .tint(Glow.words)
        .focused($isIn)
        .padding(.leading, add == nil ? 20 : 2)
        .padding(.vertical, 12)
        .frame(minHeight: tall)
        .accessibilityLabel(part.hint)
        .background { Color.clear.contentShape(Rectangle()).onTapGesture { isIn = true } }
      button
    }
  }

  /// Tells the page what’s been typed, half a second after the last letter; and before anything else is pressed, or as the app’s left.
  private func keep(_ now: String) {
    if pause != nil { forget() }
    guard now != told else { return }
    let place = native.path
    let tell: @MainActor () -> Void = {
      forget()
      guard native.path == place, native.over == nil else { return }
      told = now
      native.press("\(id):typed", value: now)
    }
    native.unsent = tell
    pause = Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(500))
      if !Task.isCancelled { tell() }
    }
  }
  /// What was about to be told isn’t.
  private func forget() {
    pause?.cancel()
    pause = nil
    native.unsent = nil
  }

  private func plus(_ act: Act) -> some View {
    Button { adds(act) } label: {
      Glyph(act.glyph ?? "plus", size: 22)
        .foregroundStyle(Ink.main)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .frame(width: 48, height: tall)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .disabled(act.off == true)
    .accessibilityLabel(act.label)
  }

  private var button: some View {
    Button(action: send) {
      ZStack {
        Circle().fill(sends == nil ? AnyShapeStyle(Ink.fill) : AnyShapeStyle(Glow.go))
        if part.busy == true && !isAsk {
          ProgressView()
        } else {
          Glyph("send", size: isAsk ? 22 : 20).foregroundStyle(sends == nil ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Glow.onAccent))
        }
      }
      // (its round stays the size it is, so what's in it stops growing before it would fill it)
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .frame(width: round, height: round)
      .animation(still ? nil : Animation.small, value: sends == nil)
      .overlay(alignment: .topTrailing) { if more > 0 { count } }
      .padding(edge)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .disabled(sends == nil)
    // (pages they’ve been to are kept behind, each with a box of its own: only the one they’re in hears it)
    .keyboardShortcut(shows && isIn ? KeyboardShortcut(.return, modifiers: .command) : nil)
    .accessibilityLabel(part.send)
    .accessibilityValue(more > 0 ? "\(more) with it" : "")
  }
  /// How many are going, on the button that sends them.
  private var count: some View {
    Text("\(more)")
      .font(.caption2.weight(.bold))
      .monospacedDigit()
      .foregroundStyle(.black)
      .padding(.horizontal, 5)
      .frame(minWidth: 20, minHeight: 20)
      .background(.white, in: Capsule())
      .shadow(color: .black.opacity(0.25), radius: 2, y: 1)
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .offset(x: 4, y: -4)
      .accessibilityHidden(true)
  }

  /// What’s been typed goes with them, where the page takes it: it’s in the box there, and it’s the page’s from then on.
  private func adds(_ act: Act) {
    if let onAdd { return onAdd() }
    guard act.href == nil else { return native.press(act) }
    // (the page has it from this press, and isn’t to be told it after)
    if pause != nil { forget() }
    told = typed
    native.press(act.id, value: typed)
    if let key { Drafts.shared[key] = nil }
  }

  private func send() {
    guard let text = sends else { return }
    if pause != nil { forget() }
    told = ""
    native.press(id, value: text)
    sent += 1
    // (the box keeps the keyboard, ready for the next)
    typed = ""
  }
}
