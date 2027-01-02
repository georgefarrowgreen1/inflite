import SwiftUI
import UIKit

/// What’s been said, oldest first. It scrolls with whatever it’s in: ChatPage keeps its foot in view.
struct TalkPartView: View {
  private let part: TalkPart
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: TalkPart) { self.part = part }

  private var holds: TalkHolds { TalkHolds.shared }
  /// Faces only where there’s more than one of them to tell apart.
  private var hasFaces: Bool { part.items.contains { $0.who != nil } }
  /// A new one springs out of the side it’s said from.
  private func comes(_ said: TalkPart.Said) -> AnyTransition {
    if still { return AnyTransition.opacity }
    let up = AnyTransition.scale(scale: 0.6, anchor: said.me ? .bottomTrailing : .bottomLeading).combined(with: .offset(x: said.me ? 24 : -24, y: 46)).combined(with: .opacity)
    return AnyTransition.asymmetric(insertion: up, removal: .opacity)
  }

  var body: some View {
    VStack(spacing: 0) {
      if let more = part.more { earlier(more) }
      ForEach(TalkRow.all(holds.now(part))) { row in
        TalkSaidView(row: row, hasFaces: hasFaces, hold: TalkHold.isOn ? part.hold : nil, isHeld: holds.open?.id == row.id, isAway: holds.isThere && holds.open?.id == row.id, isLit: holds.lit == row.id)
          .equatable()
          .transition(comes(row.said))
      }
    }
    .scrollTargetLayout()
    // (only for one that’s come at the foot. Earlier ones are just there)
    .animation(still ? .easeOut(duration: 0.2) : .spring(response: 0.42, dampingFraction: 0.68), value: part.items.last?.id)
    .onChange(of: part.items) { _, now in holds.heard(now) }
  }

  private func earlier(_ more: Act) -> some View {
    Button { native.press(more) } label: {
      Text(more.label)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Ink.soft)
        .padding(.horizontal, 16)
        .frame(minHeight: Look.tap)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(more.off == true)
    .opacity(more.off == true ? 0.5 : 1)
  }
}

/// One thing said: its day over it when that changes, whose it is, and how it got on. Held, it’s reacted to or has something else done with it (Frame/TalkHeld.swift); pulled to the right, it’s answered.
struct TalkSaidView: View, Equatable {
  let row: TalkRow
  let hasFaces: Bool
  /// Nil in a chat where a message can’t be held.
  let hold: TalkPart.Hold?
  let isHeld: Bool
  /// It’s drawn over everything, and not here as well.
  let isAway: Bool
  /// They’ve just gone to it from an answer.
  let isLit: Bool
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still
  /// How far it’s been pulled.
  @State private var pulled: CGFloat = 0

  nonisolated static func == (a: TalkSaidView, b: TalkSaidView) -> Bool {
    a.row == b.row && a.hasFaces == b.hasFaces && a.isHeld == b.isHeld && a.isAway == b.isAway && a.isLit == b.isLit && a.hold == b.hold
  }

  private var said: TalkPart.Said { row.said }
  private var side: HorizontalAlignment { said.me ? .trailing : .leading }
  private var canHold: Bool { hold != nil && said.can?.isEmpty == false }
  private var canAnswer: Bool { hold != nil && said.can?.contains("answer") == true }
  private var isFar: Bool { Double(pulled) >= TalkHold.enough }

  var body: some View {
    VStack(spacing: 0) {
      if let day = said.day { TalkDay(words: day) }
      HStack(alignment: .bottom, spacing: 8) {
        if said.me { Spacer(minLength: type.isAccessibilitySize ? 16 : 56) } else if hasFaces { face }
        whole
        if !said.me { Spacer(minLength: type.isAccessibilitySize ? 16 : hasFaces ? 32 : 56) }
      }
      .offset(x: still ? 0 : pulled)
      .background(alignment: .leading) { if pulled > 0, !still { answering } }
      // (where nothing moves the bubble’s over that place, so it’s over the bubble)
      .overlay(alignment: .leading) { if pulled > 0, still { answering } }
      .background { lit }
      .contentShape(Rectangle())
      .modifier(Pulled(isThere: hold != nil, isOn: canAnswer, moved: { pull($0) }, ended: { letGo($0) }))
      .sensoryFeedback(.impact(weight: .light), trigger: isFar) { _, now in now }
    }
    .padding(.top, row.first ? 9 : 3)
  }

  @ViewBuilder private var face: some View {
    if row.last, let who = said.who { FaceView(who, size: 30) } else { Color.clear.frame(width: 30, height: 1) }
  }

  private var whole: some View {
    VStack(alignment: side, spacing: 4) {
      if row.first, let who = said.who, !said.me {
        Text(who.name)
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Ink.soft)
          .padding(.leading, 15)
          .accessibilityHidden(true)
      }
      if said.isTyping { TalkTyping().accessibilityElement(children: .ignore).accessibilityLabel(row.spoken) } else { what }
      if let under {
        Text(under)
          .font(.caption)
          .foregroundStyle(Ink.soft)
          .padding(.horizontal, 15)
          .padding(.bottom, 2)
          .contentTransition(.opacity)
          .accessibilityHidden(true)
      }
    }
  }

  private var what: some View {
    TalkWhat(row: row, hold: hold, isHeld: isHeld)
      .modifier(CanHold(isThere: hold != nil, isOn: canHold) { TalkHolds.shared.hold(said, on: native.path) })
      // (only the one that’s held says where it is, as it would be a lot for each of them to at every step of a scroll)
      .background { if isHeld { Color.clear.onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { TalkHolds.shared.at($0, of: said.id) } } }
      .opacity(isAway ? 0 : 1)
      // (its reactions hang under it, and its time’s under those)
      .padding(.bottom, said.marks?.isEmpty == false ? 20 : 0)
  }

  /// When, for the last of a few, and how it got on wherever that’s said.
  private var under: String? {
    // (between two, the top says it)
    if said.isTyping { return hasFaces ? said.state : nil }
    let bits = [row.last ? said.time : nil, said.state].compactMap { $0 }.filter { !$0.isEmpty }
    return bits.isEmpty ? nil : bits.joined(separator: " · ")
  }

  // MARK: Pulled, and gone to

  private var answering: some View {
    let part = min(1, pulled / CGFloat(TalkHold.enough))
    return Glyph("reply", size: 18)
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .foregroundStyle(Glow.onAccent)
      .frame(width: 36, height: 36)
      .background(Glow.go, in: Circle())
      .scaleEffect(still || isFar ? 1 : 0.6 + 0.3 * part)
      .opacity(Double(part))
      .offset(x: still ? 0 : -24 + 30 * part)
      .animation(still ? nil : Animation.small, value: isFar)
      .accessibilityHidden(true)
  }
  private func pull(_ by: CGFloat) {
    guard TalkHolds.shared.open == nil else { return }
    TalkHolds.shared.isPulling = true
    pulled = CGFloat(TalkHold.pulled(Double(by)))
  }
  private func letGo(_ by: CGFloat) {
    let answers = TalkHold.answers(reached: Double(pulled), ended: Double(by))
    withAnimation(still ? nil : Animation.small) { pulled = 0 }
    if answers { TalkHolds.shared.answer(said.id, native: native) }
    Task { @MainActor in
      // (what was under the finger may hear that it was let go after this does)
      try? await Task.sleep(nanoseconds: 200_000_000)
      TalkHolds.shared.isPulling = false
    }
  }

  private var lit: some View {
    RoundedRectangle(cornerRadius: 18, style: .continuous)
      .fill(Glow.go)
      .opacity(isLit ? 0.25 : 0)
      .padding(.horizontal, -8)
      .padding(.vertical, -4)
      .animation(.easeInOut(duration: 0.3), value: isLit)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

// (what can be done with a message changes as it’s sent. With and without one of these are two views to SwiftUI, and going from the one to the other shuts a picture that’s open: so in a chat where one can be held each is always there, and `isOn` is whether it does anything)
/// Held for a moment, by the phone’s own way of holding: until it has been, the thread scrolls.
private struct CanHold: ViewModifier {
  let isThere: Bool
  let isOn: Bool
  let began: () -> Void

  func body(content: Content) -> some View {
    if isThere { content.contentShape(Rectangle()).gesture(DayHold(isOn: isOn, overButtons: true, began: { _ in began() }, moved: { _ in }, ended: { _ in })) } else { content }
  }
}
private struct Pulled: ViewModifier {
  let isThere: Bool
  let isOn: Bool
  let moved: (CGFloat) -> Void
  let ended: (CGFloat) -> Void

  func body(content: Content) -> some View { if isThere { content.gesture(SidePull(right: isOn, left: false, moved: moved, ended: ended)) } else { content } }
}

/// Three dots, one after another, for somebody who’s writing.
private struct TalkTyping: View {
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    TimelineView(.animation(minimumInterval: 1 / 30, paused: !shows || still)) { now in
      let t = now.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.2) / 1.2
      HStack(spacing: 5) {
        ForEach(0..<3, id: \.self) { n in
          let up = still ? 0.3 : max(0, sin((t - Double(n) * 0.15) * 2 * .pi))
          Circle().fill(Ink.soft).frame(width: 8, height: 8).opacity(0.45 + 0.55 * up).offset(y: -4 * up)
        }
      }
    }
    .padding(.horizontal, 15)
    .frame(height: 40)
    .card(21)
  }
}

/// The day over the first thing said on it, what happened there, and where they’d left off, a line each.
private struct TalkDay: View {
  let words: String

  private var lines: [String] { words.split(separator: "\n").map { String($0) } }

  var body: some View {
    VStack(spacing: 6) {
      ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
        if line == "New" { fresh(line) } else {
          Text(line)
            .font(.footnote.weight(.medium))
            .foregroundStyle(Ink.soft)
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
        }
      }
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 20)
    .padding(.bottom, 8)
  }

  /// From here on they haven’t read it.
  private func fresh(_ line: String) -> some View {
    HStack(spacing: 10) {
      Rectangle().fill(Glow.words).frame(height: 1).opacity(0.5)
      Text(line).font(.footnote.weight(.bold)).foregroundStyle(Glow.words).fixedSize().accessibilityAddTraits(.isHeader)
      Rectangle().fill(Glow.words).frame(height: 1).opacity(0.5)
    }
  }
}

/// Addresses in what’s been said, and where each goes.
enum TalkLinks {
  enum Goes: Equatable { case here(String), outside, no }

  /// What they’ve said themselves is the evening’s own colour, from the light in the sky down. The words on it are eight times as dark or
  /// more, all the way down.
  static let mine = LinearGradient(colors: [Glow.hex(0xffc98d), Glow.hex(0xffb566)], startPoint: .top, endPoint: .bottom)
  static let onMine = Glow.onAccent

  /// Whether it’s in a language that’s written from the right, by the first letter in it.
  static func isRightToLeft(_ text: String) -> Bool {
    guard let first = text.unicodeScalars.first(where: { $0.properties.isAlphabetic }) else { return false }
    return (0x0590...0x08ff).contains(first.value) || (0xfb1d...0xfdff).contains(first.value) || (0xfe70...0xfefc).contains(first.value)
  }

  private static let finder = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

  private static func found(_ text: String) -> [(Range<String.Index>, URL)] {
    let all = finder?.matches(in: text, options: [], range: NSRange(text.startIndex..., in: text)) ?? []
    return all.compactMap { one in
      guard let url = one.url, let range = Range(one.range, in: text), way(url) != .no else { return nil }
      return (range, url)
    }
  }

  static func links(_ text: String) -> [URL] {
    var out: [URL] = []
    for (_, url) in found(text) where !out.contains(url) { out.append(url) }
    return out
  }

  static func of(_ text: String) -> AttributedString {
    var out = AttributedString(text)
    for (range, url) in found(text) {
      guard let from = AttributedString.Index(range.lowerBound, within: out), let to = AttributedString.Index(range.upperBound, within: out) else { continue }
      out[from..<to].link = url
      out[from..<to].underlineStyle = Text.LineStyle.single
    }
    return out
  }

  static func way(_ url: URL) -> Goes {
    if WebRules.isOurs(url), !WebRules.isFile(url), let parts = URLComponents(url: url, resolvingAgainstBaseURL: false) {
      let path = parts.percentEncodedPath.isEmpty ? "/" : parts.percentEncodedPath
      return .here(path + (parts.percentEncodedQuery.map { "?\($0)" } ?? "") + (parts.percentEncodedFragment.map { "#\($0)" } ?? ""))
    }
    return ["https", "http", "mailto", "tel"].contains(url.scheme?.lowercased() ?? "") ? .outside : .no
  }
}

/// The whole of a message, to take part of it.
struct SelectText: View {
  let text: String
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      SelectBox(text: text)
        .navigationTitle("Select text")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
  }
}

private struct SelectBox: UIViewRepresentable {
  let text: String

  func makeUIView(context: Context) -> UITextView {
    let view = UITextView()
    view.isEditable = false
    view.isSelectable = true
    view.font = .preferredFont(forTextStyle: .body)
    view.adjustsFontForContentSizeCategory = true
    view.textContainerInset = UIEdgeInsets(top: 16, left: 16, bottom: 16, right: 16)
    view.backgroundColor = .clear
    return view
  }
  func updateUIView(_ view: UITextView, context: Context) { if view.text != text { view.text = text } }
}
