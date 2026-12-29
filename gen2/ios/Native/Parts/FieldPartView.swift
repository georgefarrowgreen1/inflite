import Combine
import SwiftUI

/// What’s being typed in each box, so that it’s still there when they come back to the page. Only in memory, and gone with everything
/// else when anyone signs out.
@MainActor final class Drafts {
  static let shared = Drafts()
  private var typed: [String: String] = [:]
  private var ear: AnyCancellable?

  private init() {
    ear = Native.shared.$papers.sink { [weak self] papers in
      if papers.isEmpty { MainActor.assumeIsolated { self?.typed = [:] } }
    }
  }

  subscript(_ key: String) -> String? {
    get { typed[key] }
    set { typed[key] = newValue?.isEmpty == true ? nil : newValue }
  }
}

/// Somewhere to type, and its button. It’s sent by the button and nothing else: Return is a new line.
struct FieldPartView: View {
  private let part: FieldPart
  private let id: String
  @State private var typed = ""
  /// Which box what’s typed is for: the page’s and its own.
  @State private var key: String?
  @FocusState private var isIn: Bool
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: FieldPart, id: String) {
    self.part = part
    self.id = id
  }

  private var sends: String? { part.busy == true ? nil : Typed.sends(typed) }

  var body: some View {
    HStack(alignment: .bottom, spacing: 8) {
      TextField(part.hint, text: $typed, prompt: Text(part.hint).foregroundStyle(Ink.soft), axis: .vertical)
        .lineLimit(1...5)
        .font(.body)
        .foregroundStyle(Ink.main)
        .tint(Look.link)
        .focused($isIn)
        .padding(.leading, 17)
        .padding(.vertical, 13)
        .accessibilityLabel(part.hint)
        .background { Color.clear.contentShape(Rectangle()).onTapGesture { isIn = true } }
      button
    }
    .card(24)
    .onAppear {
      guard key == nil else { return }
      let mine = "\(native.path) \(id)"
      key = mine
      typed = Drafts.shared[mine] ?? part.text ?? ""
    }
    .onChange(of: part.text) { was, now in typed = Typed.now(typed, was: was, said: now) }
    .onChange(of: typed) { _, now in if let key { Drafts.shared[key] = now } }
  }

  private var button: some View {
    Button(action: send) {
      ZStack {
        Circle().fill(sends == nil ? AnyShapeStyle(Ink.fill) : AnyShapeStyle(Look.lime))
        if part.busy == true {
          ProgressView().tint(Look.mut)
        } else {
          Glyph("send", size: 20).foregroundStyle(sends == nil ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Look.onLime))
        }
      }
      // (its round stays the size it is, so what's in it stops growing before it would fill it)
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .frame(width: 38, height: 38)
      .animation(still ? nil : Animation.small, value: sends == nil)
      .padding(5)
      .frame(minWidth: Look.tap, minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .disabled(sends == nil)
    .accessibilityLabel(part.send)
  }

  private func send() {
    guard let text = sends else { return }
    native.press(id, value: text)
    // (the box keeps the keyboard, ready for the next)
    typed = ""
  }
}
