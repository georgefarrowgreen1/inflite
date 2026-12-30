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
  @State private var typed = ""
  /// Which box what’s typed is for: the page’s and its own.
  @State private var key: String?
  /// How many have been sent, for a tap under the finger each time.
  @State private var sent = 0
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: FieldPart, id: String, add: Act? = nil, isAsk: Bool = false) {
    self.part = part
    self.id = id
    self.add = add
    self.isAsk = isAsk
  }

  private var sends: String? { part.busy == true ? nil : Typed.sends(typed) }
  private var round: CGFloat { isAsk ? 46 : 42 }
  private var edge: CGFloat { isAsk ? 8 : 5 }
  /// As tall as it is with one line in it.
  private var tall: CGFloat { round + edge * 2 }

  var body: some View {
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
    .glass(tall / 2)
    .sensoryFeedback(.impact(weight: .light), trigger: sent)
    .onAppear {
      guard key == nil else { return }
      let mine = "\(native.path) \(id)"
      key = mine
      typed = Drafts.shared[mine] ?? part.text ?? ""
    }
    .onChange(of: part.text) { was, now in typed = Typed.now(typed, was: was, said: now) }
    // (what the page has already is the page’s to keep: it may be sent from somewhere else)
    .onChange(of: typed) { _, now in if let key { Drafts.shared[key] = now == part.text ? nil : now } }
  }

  private func plus(_ act: Act) -> some View {
    Button { more(act) } label: {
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
      .padding(edge)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .disabled(sends == nil)
    .accessibilityLabel(part.send)
  }

  /// What’s been typed goes with them, where the page takes it: it’s in the box there, and it’s the page’s from then on.
  private func more(_ act: Act) {
    guard act.href == nil else { return native.press(act) }
    native.press(act.id, value: typed)
    if let key { Drafts.shared[key] = nil }
  }

  private func send() {
    guard let text = sends else { return }
    native.press(id, value: text)
    sent += 1
    // (the box keeps the keyboard, ready for the next)
    typed = ""
  }
}
