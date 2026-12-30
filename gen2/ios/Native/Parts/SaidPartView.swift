import SwiftUI
import UIKit

/// A new thing, by saying it: what’s typed is large, the words that were understood are picked out as they’re typed, and each lifts out of the words to its
/// place under them: when, who with, where. Any of them’s pressed to put it right.
struct SaidPartView: View {
  let part: InputPart
  let id: String
  @State private var typed = ""
  @State private var echo = Echo()
  @State private var began = false
  /// Where each understood word is written.
  @State private var words: [Int: CGRect] = [:]
  @EnvironmentObject private var native: Native
  @Environment(\.focusOn) private var focusOn
  @Environment(\.accessibilityReduceMotion) private var still

  static let room = "said"
  private var bits: [Understood.Bit] { part.said?.bits ?? [] }

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      SaidBox(label: part.label, holds: part.holds ?? "", text: $typed, marks: typed == part.value ? part.said?.marks ?? [] : nil, isIn: focusOn == id, enter: { native.press("\(id):enter") }, placed: { words = $0 })
        .padding(.horizontal, 4)
      if !bits.isEmpty {
        VStack(spacing: 8) {
          ForEach(bits, id: \.glyph) { bit in SaidBit(bit: bit, from: still ? nil : bit.of.flatMap { words[$0] }) }
        }
      }
      if let error = part.error { Text(error).font(.footnote.weight(.medium)).foregroundStyle(Look.bad).padding(.horizontal, 4) } else if let hint = part.hint, bits.isEmpty { Text(hint).font(.subheadline).foregroundStyle(Ink.soft).padding(.horizontal, 4) }
    }
    .coordinateSpace(.named(Self.room))
    .frame(maxWidth: .infinity, alignment: .leading)
    .animation(still ? nil : .spring(response: 0.5, dampingFraction: 0.84), value: bits.map(\.glyph))
    .sensoryFeedback(.selection, trigger: bits.count) { was, now in now > was }
    .onAppear {
      guard !began else { return }
      began = true
      typed = part.value
    }
    .onChange(of: part.value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
    .onChange(of: typed) { _, now in
      guard began, now != part.value || !echo.isStill else { return }
      echo.sent(now)
      native.press(id, value: now)
    }
  }
}

/// What a word or two came to. It begins where they’re written, and goes from there to its place.
private struct SaidBit: View {
  let bit: Understood.Bit
  let from: CGRect?
  @State private var place: CGRect?
  @State private var isThere = false
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  /// How much larger it’s written up there.
  private static let up: CGFloat = 1.55
  private var away: CGSize {
    guard !isThere, let from, let place else { return .zero }
    return CGSize(width: from.minX - place.minX, height: from.midY - place.midY)
  }

  var body: some View {
    Button { native.press(bit.id) } label: {
      HStack(spacing: 13) {
        GlyphTile(bit.glyph).scaleEffect(isThere ? 1 : 0.4).opacity(isThere ? 1 : 0)
        Text(bit.label)
          .font(.body.weight(.semibold))
          .tracking(-0.2)
          .foregroundStyle(isThere || from == nil ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Glow.words))
          .multilineTextAlignment(.leading)
          .contentTransition(.numericText())
          .animation(Animation.small, value: bit.label)
          .scaleEffect(isThere || from == nil ? 1 : Self.up, anchor: .leading)
          .offset(away)
          .opacity(isThere || from != nil && place != nil ? 1 : 0)
          .background { GeometryReader { its in Color.clear.onAppear { came(its.frame(in: .named(SaidPartView.room))) } } }
          .frame(maxWidth: .infinity, alignment: .leading)
        if let says = bit.says { Text(says).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.trailing).opacity(isThere ? 1 : 0) }
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 9)
      .frame(minHeight: 58)
      .background { RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Room.paper).opacity(isThere ? 1 : 0) }
      .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    .buttonStyle(Pressing(small: 0.985))
    .zIndex(isThere ? 0 : 1)
    .transition(.asymmetric(insertion: .identity, removal: .opacity.combined(with: .scale(scale: 0.96))))
    .accessibilityHint("Change it")
  }

  @MainActor private func came(_ at: CGRect) {
    guard place == nil else { return }
    place = at
    // (where the words are is known a moment after they’re understood: it’s drawn there once, and then it goes)
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(40))
      withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.62, dampingFraction: 0.8)) { isThere = true }
    }
  }
}

// MARK: - The words themselves

/// Apple’s own text box, as SwiftUI’s can’t colour some of its words. `marks` nil: what’s understood isn’t known for these words yet, so what was stays.
private struct SaidBox: UIViewRepresentable {
  let label: String
  let holds: String
  @Binding var text: String
  let marks: [[Int]]?
  let isIn: Bool
  let enter: () -> Void
  let placed: ([Int: CGRect]) -> Void

  @MainActor final class Keeper: NSObject, UITextViewDelegate {
    var box: SaidBox
    var marks: [[Int]] = []
    var told: [Int: CGRect] = [:]
    var hasBegun = false
    init(_ box: SaidBox) { self.box = box }

    func textViewDidChange(_ view: UITextView) {
      box.text = view.text
      (view as? SaidText)?.hint.isHidden = !view.text.isEmpty
    }
    func textView(_ view: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
      guard text == "\n" else { return true }
      box.enter()
      return false
    }

    /// The understood words in the accent, and where they are.
    func colour(_ view: SaidText) {
      let all = view.textStorage.length, whole = NSRange(location: 0, length: all)
      view.textStorage.beginEditing()
      view.textStorage.addAttribute(.foregroundColor, value: WriteLook.main, range: whole)
      for mark in marks where mark.count == 2 && mark[0] < mark[1] && mark[1] <= all {
        view.textStorage.addAttribute(.foregroundColor, value: UIColor(Glow.words), range: NSRange(location: mark[0], length: mark[1] - mark[0]))
      }
      view.textStorage.endEditing()
      var places: [Int: CGRect] = [:]
      for (n, mark) in marks.enumerated() where mark.count == 2 && mark[0] < mark[1] && mark[1] <= all {
        guard let from = view.position(from: view.beginningOfDocument, offset: mark[0]), let to = view.position(from: view.beginningOfDocument, offset: mark[1]), let range = view.textRange(from: from, to: to) else { continue }
        // (the box has 4 on each side of it)
        places[n] = view.firstRect(for: range).offsetBy(dx: 4, dy: 0)
      }
      view.typingAttributes = view.plain
      guard places != told else { return }
      told = places
      let tell = box.placed
      Task { @MainActor in tell(places) }
    }
  }
  func makeCoordinator() -> Keeper { Keeper(self) }

  func makeUIView(context: Context) -> SaidText {
    let view = SaidText()
    view.delegate = context.coordinator
    view.accessibilityLabel = label
    view.hint.text = holds
    return view
  }
  func updateUIView(_ view: SaidText, context: Context) {
    let keeper = context.coordinator
    keeper.box = self
    if view.text != text, view.markedTextRange == nil {
      view.attributedText = NSAttributedString(string: text, attributes: view.plain)
      view.hint.isHidden = !text.isEmpty
    }
    if let marks { keeper.marks = marks }
    // (not while a word’s being made up from several keys: colouring it would end that)
    if view.markedTextRange == nil { keeper.colour(view) }
    if isIn, !keeper.hasBegun {
      keeper.hasBegun = true
      view.begin()
    }
  }
  func sizeThatFits(_ proposal: ProposedViewSize, uiView: SaidText, context: Context) -> CGSize? {
    let width = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 320
    return CGSize(width: width, height: max(44, uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height))
  }
}

final class SaidText: UITextView {
  let hint = UILabel()
  /// 28 on a line of 36, and larger with the phone’s own text.
  var plain: [NSAttributedString.Key: Any] {
    let line = NSMutableParagraphStyle()
    line.lineSpacing = 2
    return [.font: Self.font, .foregroundColor: WriteLook.main, .paragraphStyle: line, .kern: -0.5]
  }
  /// It’s to be typed in as soon as it’s on the screen.
  private var begins = false
  func begin() { if window != nil { _ = becomeFirstResponder() } else { begins = true } }
  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard begins, window != nil else { return }
    begins = false
    Task { @MainActor in _ = self.becomeFirstResponder() }
  }
  static var font: UIFont { UIFontMetrics(forTextStyle: .title1).scaledFont(for: .systemFont(ofSize: 28, weight: .bold)) }

  init() {
    super.init(frame: .zero, textContainer: nil)
    backgroundColor = .clear
    isScrollEnabled = false
    textContainerInset = .zero
    textContainer.lineFragmentPadding = 0
    tintColor = UIColor(Glow.words)
    returnKeyType = .done
    adjustsFontForContentSizeCategory = true
    font = Self.font
    typingAttributes = plain
    setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    hint.font = Self.font
    hint.textColor = WriteLook.soft
    hint.alpha = 0.7
    hint.numberOfLines = 0
    hint.adjustsFontForContentSizeCategory = true
    hint.isAccessibilityElement = false
    addSubview(hint)
  }
  @available(*, unavailable) required init?(coder: NSCoder) { fatalError("not used") }

  override func layoutSubviews() {
    super.layoutSubviews()
    hint.frame = CGRect(origin: .zero, size: hint.sizeThatFits(CGSize(width: bounds.width, height: .greatestFiniteMagnitude)))
  }
}
