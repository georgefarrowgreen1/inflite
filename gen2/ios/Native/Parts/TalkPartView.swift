import SwiftUI
import UIKit

/// What’s been said, oldest first. It scrolls with whatever it’s in: ChatPage keeps its foot in view.
struct TalkPartView: View {
  private let part: TalkPart
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: TalkPart) { self.part = part }

  /// Faces only where there’s more than one of them to tell apart.
  private var hasFaces: Bool { part.items.contains { $0.who != nil } }
  /// A new one springs out of the side it’s said from.
  private func comes(_ said: TalkPart.Said) -> AnyTransition {
    if still { return AnyTransition.opacity }
    return AnyTransition.scale(scale: 0.8, anchor: said.me ? .bottomTrailing : .bottomLeading).combined(with: AnyTransition.opacity)
  }

  var body: some View {
    VStack(spacing: 0) {
      if let more = part.more { earlier(more) }
      ForEach(TalkRow.all(part.items)) { row in
        TalkSaidView(row: row, hasFaces: hasFaces)
          .equatable()
          .transition(comes(row.said))
      }
    }
    .scrollTargetLayout()
    // (only for one that’s come at the foot. Earlier ones are just there)
    .animation(still ? .easeOut(duration: 0.2) : .spring(response: 0.4, dampingFraction: 0.72), value: part.items.last?.id)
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

/// One thing said: its day over it when that changes, whose it is, and how it got on.
struct TalkSaidView: View, Equatable {
  let row: TalkRow
  let hasFaces: Bool
  @EnvironmentObject private var native: Native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.layoutDirection) private var direction
  @State private var selects = false

  nonisolated static func == (a: TalkSaidView, b: TalkSaidView) -> Bool { a.row == b.row && a.hasFaces == b.hasFaces }

  private var said: TalkPart.Said { row.said }
  private var side: HorizontalAlignment { said.me ? .trailing : .leading }
  private var text: String { said.text ?? "" }

  var body: some View {
    VStack(spacing: 0) {
      if let day = said.day { TalkDay(words: day) }
      HStack(alignment: .bottom, spacing: 8) {
        if said.me { Spacer(minLength: type.isAccessibilitySize ? 16 : 56) } else if hasFaces { face }
        whole
        if !said.me { Spacer(minLength: type.isAccessibilitySize ? 16 : hasFaces ? 32 : 56) }
      }
    }
    .padding(.top, row.first ? 12 : 3)
    .sheet(isPresented: $selects) { SelectText(text: text) }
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
      if said.pic != nil { picture }
      if !text.isEmpty { bubble }
      if let other = said.other { card(other) }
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

  /// When, for the last of a few, and how it got on wherever that’s said.
  private var under: String? {
    let bits = [row.last ? said.time : nil, said.state].compactMap { $0 }.filter { !$0.isEmpty }
    return bits.isEmpty ? nil : bits.joined(separator: " · ")
  }

  // MARK: What it is

  private var words: some View {
    Text(TalkLinks.of(text))
      .font(.body)
      .multilineTextAlignment(TalkLinks.isRightToLeft(text) == (direction == .rightToLeft) ? .leading : .trailing)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 15)
      .padding(.vertical, 10)
  }

  @ViewBuilder private var bubble: some View {
    let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    Group {
      if said.me {
        words.foregroundStyle(TalkLinks.onMine).tint(TalkLinks.onMine).background(TalkLinks.mine, in: shape)
      } else {
        words.foregroundStyle(Ink.main).tint(Glow.words).card(22)
      }
    }
    .contentShape(.contextMenuPreview, shape)
    .contextMenu {
      Button { UIPasteboard.general.string = text } label: { Label("Copy", systemImage: "doc.on.doc") }
      Button { selects = true } label: { Label("Select text", systemImage: "text.cursor") }
    }
    .environment(\.openURL, OpenURLAction { url in goes(url) })
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.spoken)
    .accessibilityAddTraits(.isStaticText)
    .accessibilityActions {
      ForEach(TalkLinks.links(text), id: \.self) { link in
        Button("Open \(link.host ?? link.absoluteString)") { open(link) }
      }
      Button("Copy") { UIPasteboard.general.string = text }
    }
  }

  @ViewBuilder private var picture: some View {
    let size = pictureSize
    let shown = Picture(said.pic)
      .frame(width: size.width, height: size.height)
      .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
      .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    if let other = said.other {
      Button { native.open(other.href) } label: { shown }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityLabel(text.isEmpty ? row.spoken : other.label)
    } else {
      shown
        .accessibilityElement()
        .accessibilityLabel(text.isEmpty ? row.spoken : "Picture")
        .accessibilityAddTraits(.isImage)
    }
  }

  /// As it is, within reason. Room’s kept for one that hasn’t come.
  private var pictureSize: CGSize {
    let wide: CGFloat = 236
    guard let key = said.pic, let image = native.pictures[key], image.size.width > 0, image.size.height > 0 else { return CGSize(width: wide, height: 177) }
    let tall = wide * image.size.height / image.size.width
    return tall > 320 ? CGSize(width: max(140, 320 / tall * wide), height: 320) : CGSize(width: wide, height: max(90, tall))
  }

  /// What the app can’t draw itself: it opens the page that can.
  private func card(_ other: TalkPart.Other) -> some View {
    Button { native.open(other.href) } label: {
      HStack(spacing: 10) {
        Text(other.label)
          .font(.body.weight(.semibold))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
        Glyph("next", size: 16).foregroundStyle(Ink.soft)
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 15)
      .padding(.vertical, 10)
      .frame(minHeight: Look.tap)
      .card(22)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    // (with nothing else to it, it says whose it is and when as well)
    .accessibilityLabel(text.isEmpty && said.pic == nil ? row.spoken : other.label)
  }

  /// InFlite’s own open here. Anything else is the phone’s to open, and only what a link in a message should be.
  private func goes(_ url: URL) -> OpenURLAction.Result {
    switch TalkLinks.way(url) {
    case .here(let href):
      native.open(href)
      return .handled
    case .outside: return .systemAction
    case .no: return .discarded
    }
  }
  private func open(_ url: URL) {
    switch TalkLinks.way(url) {
    case .here(let href): native.open(href)
    case .outside: UIApplication.shared.open(url)
    case .no: break
    }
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
  static let mine = LinearGradient(colors: [Glow.hex(0xffcf94), Glow.hex(0xf99a62)], startPoint: .top, endPoint: .bottom)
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
private struct SelectText: View {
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
