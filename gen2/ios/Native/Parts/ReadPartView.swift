import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// The parts a page that’s read off the web’s is made of (app/src/native/reader.ts). Anything typed or chosen is told by the part’s id.
struct ReadPartView: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .head(let p): HeadPartView(part: p)
    case .input(let p): if p.said != nil { SaidPartView(part: p, id: part.id) } else { InputPartView(part: p, id: part.id) }
    case .pick(let p): PickPartView(part: p, id: part.id)
    case .slide(let p): SlidePartView(part: p, id: part.id)
    case .note(let p): NotePartView(part: p)
    case .none(let p): NonePartView(part: p)
    case .going(let p): GoingPartView(part: p)
    case .code(let p): CodePartView(part: p)
    default: ReadPartMore(part: part)
    }
  }
}

/// (in two, as one switch over them all is slow for the compiler to make sense of)
private struct ReadPartMore: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .fold(let p): FoldPartView(part: p)
    case .card(let p): CardPartView(part: p)
    case .image(let p): ImagePartView(part: p)
    case .drawn(let p): DrawnPartView(p)
    case .write(let p): WritePartView(part: p, id: part.id)
    case .people(let p): PeoplePartView(part: p, id: part.id)
    case .chart(let p): ChartPartView(part: p, id: part.id)
    case .model(let p): ModelPartView(part: p, id: part.id)
    default: EmptyView()
    }
  }
}

extension EnvironmentValues {
  /// The field that’s to be typed in at once.
  @Entry var focusOn: String? = nil
  /// It’s in what’s open over a page.
  @Entry var isOver: Bool = false
}

/// Parts of a card or a sheet, one under the other. Their ids are only the page’s to know.
struct PartStack: View {
  let parts: [Part]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      PartsLaid(parts: parts)
    }
  }
}

// MARK: - Headings and words

private struct HeadPartView: View {
  let part: HeadPart
  @Environment(Native.self) private var native
  @Environment(\.onCard) private var onCard

  var body: some View {
    HStack(alignment: .center, spacing: 10) {
      if part.href != nil || part.press != nil {
        Button { native.go(part.href, part.press) } label: {
          HStack(spacing: 5) {
            title
            Glyph("next", size: 15).foregroundStyle(Ink.soft)
          }
          .frame(minHeight: Look.tap)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityAddTraits(.isHeader)
      } else {
        title.accessibilityAddTraits(.isHeader)
      }
      Spacer(minLength: 0)
      ForEach(part.acts ?? []) { act in SmallAct(act: act) }
    }
    .padding(.horizontal, onCard ? 0 : 4)
    .padding(.top, onCard ? 0 : 16)
  }

  private var title: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(part.text).font(onCard ? Font.headline : Font.title3.weight(.bold)).foregroundStyle(Ink.main)
      if let says = part.says { Text(says).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// A button that’s only a glyph, or a word or two: beside a heading, or at the end of a row.
struct SmallAct: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      Group {
        if let glyph = act.glyph, act.small == true { Glyph(glyph, size: 19).dynamicTypeSize(...DynamicTypeSize.xxLarge).frame(width: Look.tap, height: Look.tap) } else {
          Text(act.label).font(.subheadline.weight(.semibold)).lineLimit(1).padding(.horizontal, 12).frame(minHeight: Look.tap)
        }
      }
      .foregroundStyle(act.on == true ? AnyShapeStyle(Glow.onAccent) : act.kind == .danger ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Glow.words))
      .background { Capsule().fill(act.on == true ? AnyShapeStyle(Glow.accent) : AnyShapeStyle(Ink.fill)).padding(.vertical, 4) }
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.92))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.45 : 1)
    .accessibilityLabel(act.label)
    .accessibilityAddTraits(act.on == true ? .isSelected : [])
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// Words with some of them bold, or leading somewhere.
struct RunsText: View {
  let part: SayPart
  @Environment(Native.self) private var native

  private var font: Font {
    if part.code == true { return .system(.footnote, design: .monospaced) }
    switch part.size ?? (part.quiet == true ? 2 : 3) {
    case ...1: return .caption
    case 2: return .footnote
    case 3: return .body
    case 4: return .title3
    case 5: return .title2
    case 6: return .title
    default: return .largeTitle
    }
  }
  private var written: AttributedString {
    guard let runs = part.runs else { return AttributedString(part.text) }
    var all = AttributedString()
    for (at, run) in runs.enumerated() {
      var it = AttributedString(run.t), how: InlinePresentationIntent = []
      if run.b == true { how.insert(.stronglyEmphasized) }
      if run.i == true { how.insert(.emphasized) }
      if run.code == true { how.insert(.code) }
      if run.gone == true { how.insert(.strikethrough) }
      if !how.isEmpty { it.inlinePresentationIntent = how }
      if run.href != nil || run.press != nil {
        it.link = URL(string: "inflite-run:\(at)")
        it.underlineStyle = .single
      }
      all += it
    }
    return all
  }

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      if let dot = part.dot { Text(dot).font(font).foregroundStyle(Ink.soft).frame(minWidth: 14, alignment: .trailing) }
      Text(written)
        .font(font.weight(part.strong == true ? .semibold : .regular))
        .foregroundStyle(part.tone == .bad ? AnyShapeStyle(Look.bad) : part.quiet == true ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Ink.main))
        .tint(Glow.words)
        .textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.leading, part.quote == true ? 12 : 0)
    .overlay(alignment: .leading) { if part.quote == true { Capsule().fill(Ink.line).frame(width: 3) } }
    .environment(\.openURL, OpenURLAction { url in
      guard url.scheme == "inflite-run", let at = Int(url.absoluteString.dropFirst("inflite-run:".count)), let runs = part.runs, runs.indices.contains(at) else { return .discarded }
      native.go(runs[at].href, runs[at].press)
      return .handled
    })
  }
}

// MARK: - Typing

private struct InputPartView: View {
  let part: InputPart
  let id: String
  @State private var typed = ""
  @State private var echo = Echo()
  /// Return’s to be pressed once what’s typed has been told.
  @State private var enters = false
  @State private var began = false
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.focusOn) private var focusOn
  @Environment(\.isOver) private var isOver
  @Environment(\.inRows) private var inRows
  @Environment(\.accessibilityReduceMotion) private var still

  /// (in a row its name is at the left, and there’s nothing in the box)
  private var isNamed: Bool { part.isNamedInside && !inRows }
  private var isLong: Bool { part.kind == "long" }
  private var isDate: Bool { ["date", "time", "datetime-local"].contains(part.kind) }

  var body: some View {
    Labelled(label: isNamed ? "" : part.label, hint: part.hint, error: part.error, off: part.off, fills: !isDate && part.kind != "color") {
      if part.kind == "color" {
        ColourField(part: part) { native.press(id, value: $0) }
      } else if isDate {
        DateField(part: part) { native.press(id, value: $0) }
      } else {
        box
      }
    }
  }

  private var box: some View {
    HStack(spacing: 4) {
      if isNamed { named } else { entry.padding(.vertical, 12) }
      if let after = part.after { Text(after).foregroundStyle(Ink.soft) }
      if part.kind == "search" { clear }
    }
    .modifier(Boxed(isBad: part.error != nil, isIn: isIn))
    .onTapGesture { isIn = true }
    .onAppear {
      guard !began else { return }
      began = true
      typed = part.value
      if focusOn == id { isIn = true }
    }
    .onChange(of: focusOn) { _, now in if now == id { isIn = true } }
    .onChange(of: part.value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
    .onChange(of: typed) { was, now in tell(was, now) }
    .onChange(of: isIn) { _, now in if !now, isOver == (native.over != nil) { native.press("\(id):out") } }
  }

  private var entry: some View {
    field
      .font(.body)
      .foregroundStyle(Ink.main)
      .tint(Glow.words)
      .focused($isIn)
      .accessibilityLabel(part.label)
  }
  /// Its name is where the words go until there are some, or they’re about to be, and then it’s small over them. There’s room for both from the first, so the box never grows.
  private var named: some View {
    let isUp: Bool = isIn || !typed.isEmpty
    return ZStack(alignment: .leading) {
      VStack(alignment: .leading, spacing: 0) {
        Text(part.label).font(.caption)
        Text(verbatim: " ").font(.body)
      }
      .lineLimit(1)
      .hidden()
      if !isUp { Text(part.label).font(.body).foregroundStyle(Ink.soft).lineLimit(1).accessibilityHidden(true).allowsHitTesting(false).transition(.opacity) }
      VStack(alignment: .leading, spacing: 0) {
        if isUp { Text(part.label).font(.caption).foregroundStyle(Ink.soft).lineLimit(1).accessibilityHidden(true).transition(.opacity) }
        entry
      }
    }
    .padding(.vertical, 6)
    .animation(still ? nil : .easeOut(duration: 0.15), value: isUp)
  }

  @ViewBuilder private var clear: some View {
    if typed.isEmpty { Glyph("search", size: 19).foregroundStyle(Ink.soft).accessibilityHidden(true) } else {
      Button { typed = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
        .buttonStyle(.plain)
        .padding(.trailing, -12)
        .accessibilityLabel("Clear")
    }
  }
  @ViewBuilder private var field: some View {
    let hint = Text(part.isNamedInside ? "" : part.holds ?? "").foregroundStyle(Ink.soft)
    if part.kind == "password" {
      SecureField(part.label, text: $typed, prompt: hint).textContentType(content).onSubmit { enter() }
    } else {
      TextField(part.label, text: $typed, prompt: hint, axis: isLong ? .vertical : .horizontal)
        .lineLimit(isLong ? 1...12 : 1...1)
        .keyboardType(keys)
        .textContentType(content)
        .textInputAutocapitalization(capitals)
        .autocorrectionDisabled(isPlain)
        .submitLabel(part.kind == "search" ? .search : .return)
        .onSubmit { enter() }
    }
  }

  /// A key, such as the one that opens their notes: a word put right in it isn’t the key any more, and the keyboard’s to learn nothing of it.
  private var isKey: Bool { part.plain == true }
  private var capitals: TextInputAutocapitalization { isKey ? .characters : isPlain ? .never : .sentences }
  private var isPlain: Bool { isKey || ["email", "url", "tel", "number"].contains(part.kind) || ["email", "url", "numeric", "decimal"].contains(part.keys ?? "") }
  private var keys: UIKeyboardType {
    if isKey { return .asciiCapable }
    switch part.keys ?? part.kind {
    case "email": return .emailAddress
    case "url": return .URL
    case "tel": return .phonePad
    case "numeric": return .numberPad
    case "decimal": return .decimalPad
    case "number": return .numbersAndPunctuation
    case "search": return .webSearch
    default: return .default
    }
  }
  private var content: UITextContentType? {
    switch part.fill ?? "" {
    case "one-time-code": return .oneTimeCode
    case "email", "username": return .username
    case "name": return .name
    case "tel": return .telephoneNumber
    case "current-password": return .password
    default: return nil
    }
  }

  private func tell(_ was: String, _ now: String) {
    guard now != part.value || was != now, began else { return }
    // (Return, at the end of a long one: the page may have something to do for it, and says so by what it says back)
    if isLong, Echo.isReturn(was, now) {
      typed = was
      return enter()
    }
    // (the keyboard put the last word right as it was pressed: that’s told first, and then it’s pressed)
    if isLong, now.hasSuffix("\n"), case .enter(let words) = NoteSums.typed(now, over: was), words != was {
      enters = true
      typed = words
      return
    }
    if let most = part.most, now.utf16.count > most {
      typed = Echo.cut(now, to: most)
      return
    }
    if now != part.value || !echo.isStill {
      echo.sent(now)
      native.press(id, value: now)
    }
    guard enters else { return }
    enters = false
    enter()
  }
  private func enter() { native.press("\(id):enter") }
}

/// A day, a time or both: Apple’s own way to choose one, once there’s one to change.
private struct DateField: View {
  let part: InputPart
  let tell: (String) -> Void
  @Environment(\.inRows) private var inRows

  private var date: Date? { WrittenDate.read(part.value, part.kind) }
  private var shown: DatePickerComponents { part.kind == "date" ? .date : part.kind == "time" ? .hourAndMinute : [.date, .hourAndMinute] }
  private var range: ClosedRange<Date> {
    let from = part.min.flatMap { WrittenDate.read($0, part.kind) } ?? .distantPast, to = part.max.flatMap { WrittenDate.read($0, part.kind) } ?? .distantFuture
    return from...max(from, to)
  }

  var body: some View {
    HStack(spacing: 2) {
      if let date {
        DatePicker(part.label, selection: Binding(get: { date }, set: { tell(WrittenDate.write($0, part.kind)) }), in: range, displayedComponents: shown)
          .labelsHidden()
          .tint(Glow.words)
          // (as everything else says a time: 24 hours of them)
          .environment(\.locale, Locale(identifier: "en_GB"))
        if !inRows { Spacer(minLength: 8) }
        Button { tell("") } label: { Glyph("close", size: 14).foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
          .buttonStyle(Pressing())
          .padding(.trailing, -12)
          .accessibilityLabel("Clear \(part.label)")
      } else {
        Button { tell(WrittenDate.write(Date(), part.kind)) } label: {
          HStack(spacing: 8) {
            Text(part.kind == "time" ? "Choose a time" : "Choose a day").foregroundStyle(Glow.words)
            if !inRows {
              Spacer(minLength: 8)
              Glyph(part.kind == "time" ? "clock" : "day", size: 18).foregroundStyle(Ink.soft)
            }
          }
          .frame(minHeight: Look.tap)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityLabel("Choose \(part.label)")
      }
    }
    .modifier(Boxed(isBad: part.error != nil))
  }
}

/// One of some: side by side where there’s only two or three, and Apple’s own menu where there’s more.
private struct PickPartView: View {
  let part: PickPart
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.inRows) private var inRows
  @Environment(\.dynamicTypeSize) private var type

  private var on: String { mine ?? part.on }
  private var items: [ChoosePart.Item] { part.items.map { .init(id: $0.id, label: $0.label) } }

  var body: some View {
    Labelled(label: part.label, hint: part.hint, error: part.error, off: part.off) {
      if part.isFew, !inRows, !type.isAccessibilitySize {
        // (long ones on a small phone don’t fit)
        ViewThatFits(in: .horizontal) {
          Segments(label: part.label, items: items, on: on) { chose($0) }
          menu
        }
      } else {
        menu
      }
    }
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private var menu: some View {
    ChoiceMenu(label: part.label, items: items, on: on) { chose($0) } shown: { words in
      if inRows { ChosenWords(words: words).frame(minHeight: Look.tap).contentShape(Rectangle()) } else {
        HStack {
          Text(words).foregroundStyle(Ink.main).multilineTextAlignment(.leading)
          Spacer(minLength: 8)
          Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft)
        }
        .modifier(Boxed(isBad: part.error != nil))
      }
    }
  }

  private func chose(_ to: String) {
    mine = to
    native.press(id, value: to)
  }
}

/// A colour, by Apple’s own picker. It’s said once they’ve stopped choosing, as it’s kept each time.
private struct ColourField: View {
  let part: InputPart
  let tell: (String) -> Void
  @State private var mine: Color?
  @State private var telling: Task<Void, Never>?
  @Environment(\.inRows) private var inRows

  var body: some View {
    ColorPicker(selection: Binding(get: { mine ?? Color(uiColor: Self.colour(part.value)) }, set: { chose($0) }), supportsOpacity: false) {
      if !inRows { Text(part.value.uppercased()).font(.body).monospaced().foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: inRows, vertical: false)
    .padding(.vertical, 8)
    .modifier(Boxed())
    .accessibilityLabel(part.label)
    .onChange(of: part.value) { _, _ in mine = nil }
  }

  private func chose(_ colour: Color) {
    mine = colour
    telling?.cancel()
    telling = Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(350))
      if !Task.isCancelled { tell(Self.words(UIColor(colour))) }
    }
  }
  private static func colour(_ words: String) -> UIColor {
    let n = UInt32(words.dropFirst(), radix: 16) ?? 0x808080
    return UIColor(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
  }
  private static func words(_ colour: UIColor) -> String {
    var r: CGFloat = 0
    var g: CGFloat = 0
    var b: CGFloat = 0
    colour.getRed(&r, green: &g, blue: &b, alpha: nil)
    func byte(_ x: CGFloat) -> Int { Int((min(1, max(0, x)) * 255).rounded()) }
    return String(format: "#%02x%02x%02x", byte(r), byte(g), byte(b))
  }
}

private struct SlidePartView: View {
  let part: SlidePart
  let id: String
  @State private var mine: Double?
  @State private var goes = false
  @Environment(Native.self) private var native

  var body: some View {
    Labelled(label: part.label, hint: part.hint, error: part.error, off: part.off) {
      HStack(spacing: 12) {
        Slider(value: Binding(get: { mine ?? part.value }, set: { set($0) }), in: part.from...max(part.to, part.from + 0.0001), step: part.step > 0 ? part.step : 1) { goes = $0 }
          .tint(Glow.gold)
          .accessibilityLabel(part.label)
          .accessibilityValue(part.says ?? Self.words(mine ?? part.value))
        if let says = part.says { Text(says).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(.numericText()).frame(minWidth: 44, alignment: .trailing) }
      }
      .modifier(Boxed())
    }
    .sensoryFeedback(.selection, trigger: part.value)
    // (it stays where it was let go until the page says the same, or has had time to say otherwise)
    .onChange(of: part.value) { _, now in if !goes, now == mine { mine = nil } }
    .task(id: goes ? nil : mine) {
      guard !goes, mine != nil else { return }
      try? await Task.sleep(nanoseconds: 2_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private static func words(_ n: Double) -> String { n == n.rounded() ? String(Int(n)) : String(n) }
  private func set(_ now: Double) {
    guard now != mine else { return }
    mine = now
    native.press(id, value: Self.words(now))
  }
}

// MARK: - What’s said, waited for or copied

/// Quiet, unless something’s wrong.
private struct NotePartView: View {
  let part: NotePart
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  private var isBad: Bool { part.bad == true }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    let words = VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Image(systemName: isBad ? "exclamationmark.circle.fill" : "info.circle").foregroundStyle(isBad ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.soft)).accessibilityHidden(true)
        Text(part.text).foregroundStyle(isBad ? Ink.main : Ink.soft).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
      }
      .font(.subheadline)
      if let acts = part.acts, !acts.isEmpty { ActsRow(acts: acts) }
    }
    .padding(.horizontal, Room.card)
    .padding(.vertical, 14)
    if look == .full && !onCard { words.card() } else { words.background { shape.fill(isBad ? AnyShapeStyle(Look.bad.opacity(0.1)) : AnyShapeStyle(Ink.fill)) } }
  }
}

/// Nothing here yet: one glyph, what it’s for, and the one thing to do about it.
private struct NonePartView: View {
  let part: NonePart
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  var body: some View {
    let words = VStack(spacing: 6) {
      if let glyph = part.glyph {
        Glyph(glyph, size: 34).dynamicTypeSize(...DynamicTypeSize.xxLarge).foregroundStyle(Glow.words).frame(width: 84, height: 84).background(Ink.fill, in: Circle()).padding(.bottom, 12).accessibilityHidden(true)
      }
      Text(part.title).font(.title3.weight(.bold)).foregroundStyle(Ink.main)
      if let text = part.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
      if let acts = part.acts, !acts.isEmpty { ActsRow(acts: acts).frame(maxWidth: 320).padding(.top, 16) }
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity)
    .padding(.horizontal, Room.card)
    if look == .full && !onCard { words.padding(.vertical, 26).card() } else { words.padding(.vertical, onCard ? 14 : part.glyph == nil ? 26 : 56) }
  }
}

private struct GoingPartView: View {
  let part: GoingPart

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.label).font(.subheadline).foregroundStyle(Ink.soft)
      if let much = part.part { ProgressView(value: min(1, max(0, much))).tint(Glow.gold) } else { ProgressView() }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.label)
    .accessibilityValue(part.said ?? part.part.map { "\(Int(($0 * 100).rounded()))%" } ?? "")
  }
}

private struct CodePartView: View {
  let part: CodePart
  @State private var copied = 0
  /// (copied here, by the phone itself)
  private var rest: [Act] { (part.acts ?? []).filter { !$0.label.hasPrefix("Cop") } }
  /// How long something that opens an account, or a part of one, can be pasted.
  private static let brief: TimeInterval = 10 * 60
  private var says: String { copied == 0 ? "Copy" : part.brief == true ? "Copied for ten minutes" : "Copied" }

  /// What opens something is gone from what’s copied by itself. (It’s shown only once, so it can still be pasted on a computer of theirs.) Anything else is copied as anything is.
  private func copy() {
    guard part.brief == true else {
      UIPasteboard.general.string = part.text
      return
    }
    let until = Date().addingTimeInterval(Self.brief)
    UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: part.text]], options: [.expirationDate: until])
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if !part.label.isEmpty { Text(part.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main) }
      Text(part.text).font(.system(.callout, design: .monospaced)).foregroundStyle(Ink.main).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
      Button {
        copy()
        copied += 1
      } label: {
        Text(says).font(.body.weight(.semibold)).foregroundStyle(Glow.onAccent).frame(maxWidth: .infinity, minHeight: 48).background(Glow.accent, in: Capsule())
      }
      .buttonStyle(Pressing())
      .sensoryFeedback(.success, trigger: copied)
      if !rest.isEmpty { ActsRow(acts: rest) }
      if let hint = part.hint { Text(hint).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(Room.card)
    .card()
  }
}

// MARK: - What holds other parts

private struct FoldPartView: View {
  let part: FoldPart
  @Environment(Native.self) private var native
  @Environment(\.onCard) private var onCard
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let all = VStack(alignment: .leading, spacing: 0) {
      FoldRow(label: part.label, isOpen: part.open) { native.press(part.press) }
        .padding(.horizontal, onCard ? -Room.card : 0)
      if part.open { PartStack(parts: part.parts).padding(.horizontal, onCard ? 0 : Room.card).padding(.bottom, onCard ? 0 : Room.card).padding(.top, 2) }
    }
    .animation(still ? nil : Animation.small, value: part.open)
    if onCard { all } else { all.clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)).card() }
  }
}

private struct CardPartView: View {
  let part: CardPart
  @Environment(Native.self) private var native
  @Environment(\.onCard) private var onCard
  private var isPressed: Bool { part.href != nil || part.press != nil }

  var body: some View {
    let all = PartStack(parts: part.parts)
    let held = Group { if onCard { all } else { all.padding(Room.card).card() } }
      .overlay { if part.chosen == true { RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(Glow.accent, lineWidth: 2) } }
    if isPressed {
      // (what’s in it can still be pressed by itself)
      held.contentShape(Rectangle())
        .onTapGesture { native.go(part.href, part.press) }
        .accessibilityAction(named: Text(part.says ?? "Open")) { native.go(part.href, part.press) }
    } else {
      held
    }
  }
}

private struct ImagePartView: View {
  let part: ImagePart

  var body: some View {
    Color.clear
      .aspectRatio(CGFloat(min(6, max(0.3, part.shape))), contentMode: .fit)
      .overlay { Picture(part.pic) }
      .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
      .accessibilityElement()
      .accessibilityLabel(part.says)
      .accessibilityHidden(true, isEnabled: part.says.isEmpty)
      .accessibilityAddTraits(.isImage)
  }
}
