import SwiftUI
import UIKit

/// Adding something: it’s said in large words over the lake, and what’s understood of them is on a panel under it, with every sort of thing there is and one button.
struct LetterAddView: View {
  let its: LetterAdding
  /// Whatever else is on the sheet: what’s wrong with it.
  let others: [Part]
  /// It’s typed in as soon as it’s open.
  let begins: Bool
  @State private var typed = ""
  @State private var telling = Telling()
  @State private var isTyping = false
  @State private var tall: CGFloat = 0
  @State private var said: CGFloat = 44
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      VStack(spacing: 12) {
        top(room.size.height).layoutPriority(1)
        Spacer(minLength: 0)
        panel
      }
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
    }
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, .plain)
    .environment(\.isOver, true)
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in types(true) }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in types(false) }
    .presentationDetents([.large])
    .presentationDragIndicator(.hidden)
    .presentationCornerRadius(44)
    .presentationBackground { LetterLake(scene: native.papers["/"]?.scene) }
    .accessibilityAction(.escape) { native.shut() }
  }
  private func types(_ now: Bool) { withAnimation(still ? .easeOut(duration: 0.15) : Animation.small) { isTyping = now } }

  // MARK: What’s said

  private func top(_ room: CGFloat) -> some View {
    HStack(alignment: .top, spacing: 8) {
      ScrollView {
        LetterSaid(say: its.say, text: $typed, marks: typed == its.say.value ? its.say.marks : nil, isIn: begins) { words in
          // (a word may have been put right as Return was pressed, and that’s what’s meant)
          if telling.tells(words) { native.press(its.say.id, value: words) }
          native.press("\(its.say.id):enter")
        }
          .modifier(LetterKeeps(id: its.say.id, value: its.say.value, typed: $typed, telling: $telling))
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { said = $0 }
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      .frame(height: min(said, max(84, room * 0.36)))
      // Said to take what’s left beside the button: words asked how wide they’d like to be answer the same however they’re asked, and were given half.
      .frame(maxWidth: .infinity)
      Button { native.shut() } label: { Glyph("close", size: 17).foregroundStyle(Color.white).frame(width: 44, height: 44).glass(22, live: true) }
        .buttonStyle(Pressing())
        .accessibilityLabel("Close")
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
    .environment(\.colorScheme, .dark)
    .padding(.leading, 22)
    .padding(.trailing, 16)
    .padding(.top, isTyping ? 20 : 38)
  }

  // MARK: What it came to

  private var panel: some View {
    VStack(spacing: 0) {
      Capsule().fill(Ink.fill).frame(width: 38, height: 5).padding(.top, 12).padding(.bottom, 10).accessibilityHidden(true)
      ScrollView {
        VStack(spacing: 16) {
          if let card = its.card { LetterAddCard(card: card).transition(still ? .opacity : .scale(scale: 0.96, anchor: .top).combined(with: .opacity)) }
          PartsLaid(parts: others)
          LetterKinds(kinds: its.kinds, more: its.more, isRow: isTyping)
        }
        .padding(.horizontal, 16)
        .padding(.top, 6)
        .padding(.bottom, 8)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      .scrollDismissesKeyboard(.interactively)
      .frame(maxHeight: tall == 0 ? nil : tall)
      ActButton(its.main).padding(.horizontal, 16).padding(.top, 6).padding(.bottom, isTyping ? 12 : 20)
    }
    .background(Room.sheet, in: RoundedRectangle(cornerRadius: 38, style: .continuous))
    .clipShape(RoundedRectangle(cornerRadius: 38, style: .continuous))
    .shadow(color: Color.black.opacity(0.28), radius: 25, y: -5)
    .padding(.horizontal, 12)
    .padding(.bottom, isTyping ? 8 : 0)
    .animation(still ? .easeOut(duration: 0.15) : Animation.small, value: its.card)
    .sensoryFeedback(.selection, trigger: its.card?.when) { _, now in now != nil }
  }
}

/// The lake as it is, still, and dark enough at the top for white words.
private struct LetterLake: View {
  let scene: Scene?
  @State private var image: UIImage?

  var body: some View {
    ZStack {
      SkyPicture(sky: sky, shore: 0.62)
      if let image { Color.clear.overlay { Image(uiImage: image).resizable().scaledToFill() }.clipped().transition(.opacity) }
      LinearGradient(stops: [.init(color: Self.night.opacity(0.56), location: 0), .init(color: Self.night.opacity(0.42), location: 0.34), .init(color: Self.night.opacity(0.1), location: 0.6)], startPoint: .top, endPoint: .bottom)
    }
    .ignoresSafeArea()
    .contentShape(Rectangle())
    // (pressed, it puts the keyboard away)
    .onTapGesture { Screen.window?.endEditing(true) }
    .accessibilityHidden(true)
    .task(id: scene) {
      guard let scene, let made = await ValleyStage.shared.small(scene), !Task.isCancelled else { return }
      withAnimation(.easeOut(duration: 0.35)) { image = made }
    }
  }
  private static let night = Color(red: 0.063, green: 0.063, blue: 0.133)
  private var sky: HourSky {
    guard let scene else { return HourSky.at(Date()) }
    let isSummer = scene.month > 3 && scene.month < 9.2
    return HourSky.at(scene.now.at, up: scene.up ?? (isSummer ? 0 : 12), down: scene.down ?? (isSummer ? 24 : 12), weather: scene.now.snow > 0 ? "snow" : scene.now.rain > 0 ? "rain" : scene.now.cloud > 0.75 ? "cloud" : nil)
  }
}

// MARK: - The words themselves

/// Apple’s own text box, as SwiftUI’s can’t colour some of its words. `marks` nil: what’s understood isn’t known for these words yet, so what was stays.
private struct LetterSaid: UIViewRepresentable {
  let say: LetterAdding.Say
  @Binding var text: String
  let marks: [[Int]]?
  let isIn: Bool
  let enter: (String) -> Void

  @MainActor final class Keeper: NSObject, UITextViewDelegate {
    var box: LetterSaid
    var marks: [[Int]] = []
    var hasBegun = false
    init(_ box: LetterSaid) { self.box = box }

    func textViewDidChange(_ view: UITextView) {
      box.text = view.text
      (view as? LetterSaidText)?.hint.isHidden = !view.text.isEmpty
    }
    func textView(_ view: UITextView, shouldChangeTextIn range: NSRange, replacementText new: String) -> Bool {
      if new == "\n" {
        box.text = view.text
        box.enter(view.text)
        return false
      }
      guard view.markedTextRange == nil else { return true }
      let fits = LetterSums.line(new, room: box.say.most.map { max(0, $0 - (view.text as NSString).length + range.length) })
      if fits == new { return true }
      // (what’s pasted is put in as far as there’s room for it, on one line)
      if !fits.isEmpty, let from = view.position(from: view.beginningOfDocument, offset: range.location), let to = view.position(from: from, offset: range.length), let whole = view.textRange(from: from, to: to) {
        view.replace(whole, withText: fits)
        textViewDidChange(view)
      }
      return false
    }
    func colour(_ view: LetterSaidText) {
      let all = view.textStorage.length
      view.textStorage.beginEditing()
      view.textStorage.addAttribute(.foregroundColor, value: UIColor.white, range: NSRange(location: 0, length: all))
      for mark in marks where mark.count == 2 && mark[0] >= 0 && mark[0] < mark[1] && mark[1] <= all {
        view.textStorage.addAttribute(.foregroundColor, value: LetterSaidText.amber, range: NSRange(location: mark[0], length: mark[1] - mark[0]))
      }
      view.textStorage.endEditing()
      view.typingAttributes = view.plain
    }
  }
  func makeCoordinator() -> Keeper { Keeper(self) }

  func makeUIView(context: Context) -> LetterSaidText {
    let view = LetterSaidText()
    view.delegate = context.coordinator
    view.accessibilityLabel = say.label
    view.hint.text = say.holds
    return view
  }
  func updateUIView(_ view: LetterSaidText, context: Context) {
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
  func sizeThatFits(_ proposal: ProposedViewSize, uiView: LetterSaidText, context: Context) -> CGSize? {
    let width = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 320, room = CGSize(width: width, height: .greatestFiniteMagnitude)
    let words = uiView.sizeThatFits(room).height, holds = uiView.hint.isHidden ? CGFloat(0) : uiView.hint.sizeThatFits(room).height
    return CGSize(width: width, height: max(44, words, holds))
  }
}

final class LetterSaidText: UITextView {
  static let amber = UIColor(red: 1, green: 0.788, blue: 0.553, alpha: 1)
  /// 33 as the phone comes, and larger with its own text, as far as leaves room for the rest.
  static var font: UIFont { UIFontMetrics(forTextStyle: .title1).scaledFont(for: .systemFont(ofSize: 33, weight: .bold), maximumPointSize: 50) }
  let hint = UILabel()
  var plain: [NSAttributedString.Key: Any] { [.font: Self.font, .foregroundColor: UIColor.white, .kern: -0.8] }
  /// It’s to be typed in as soon as it’s on the screen.
  private var begins = false
  func begin() { if window != nil { _ = becomeFirstResponder() } else { begins = true } }

  init() {
    super.init(frame: .zero, textContainer: nil)
    backgroundColor = .clear
    isScrollEnabled = false
    textContainerInset = .zero
    textContainer.lineFragmentPadding = 0
    tintColor = Self.amber
    returnKeyType = .done
    font = Self.font
    typingAttributes = plain
    setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
    hint.font = Self.font
    hint.textColor = UIColor.white.withAlphaComponent(0.72)
    hint.numberOfLines = 0
    hint.isAccessibilityElement = false
    addSubview(hint)
  }
  @available(*, unavailable) required init?(coder: NSCoder) { fatalError("not used") }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard begins, window != nil else { return }
    begins = false
    Task { @MainActor in _ = self.becomeFirstResponder() }
  }
  override func layoutSubviews() {
    super.layoutSubviews()
    hint.frame = CGRect(origin: .zero, size: hint.sizeThatFits(CGSize(width: bounds.width, height: .greatestFiniteMagnitude)))
  }
}
