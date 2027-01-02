import Accessibility
import SwiftUI
import UIKit

/// Which message is held, in which chat, and what’s been done with one that the page hasn’t said back yet. The thread holds it, and what comes round it is drawn over everything (TalkHeld).
@MainActor @Observable final class TalkHolds {
  static let shared = TalkHolds()
  struct Open: Equatable {
    let path: String
    let id: String
  }
  /// One reaction pressed, and which press it was. Nothing in `r` takes theirs off.
  struct Pressed: Equatable {
    let r: String
    let turn: Int
  }
  /// To be gone to, in the thread it’s in.
  struct Going: Equatable {
    let re: TalkPart.Re
    let turn: Int
  }

  private(set) var open: Open?
  /// Where the message is on the screen, for as long as it’s held. Nothing’s drawn until its row has said.
  private(set) var rect: CGRect?
  /// It’s drawn over everything, so the one in the thread isn’t. (By itself, so that the thread isn’t gone through each time `rect` moves)
  private(set) var isThere = false
  /// Shown as if the page had heard, by message: until it says so, or for four seconds.
  private(set) var pressed: [String: Pressed] = [:]
  /// Goes up when the box should have the cursor.
  private(set) var writes = 0
  private(set) var going: Going?
  /// What’s just been gone to, lit for a moment.
  private(set) var lit: String?
  /// To be asked about first, and where: each time there is one `asks` goes up.
  private(set) var asking = Act(id: "ask", label: "")
  private(set) var asks = 0
  private(set) var spot: CGPoint?
  /// The words of one that part of is to be taken.
  var reading: String?
  /// How many reactions have been chosen, to be felt each time.
  private(set) var chosen = 0
  /// Whoever’s listening goes back to the message as it shuts.
  @ObservationIgnored private(set) var returns = true
  /// One’s being pulled.
  @ObservationIgnored var isPulling = false
  @ObservationIgnored private var turn = 0

  /// Whether what’s pressed is meant to be: not as one that’s been held or pulled is let go.
  var isFree: Bool { open == nil && !isPulling }

  /// The message in the chat’s own page on the web, which has everything there is to do with it.
  static func web(_ path: String, _ id: String) -> String { "\(path)?at=\(id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id)" }

  func hold(_ said: TalkPart.Said, on path: String) {
    guard open == nil, said.can?.isEmpty == false else { return }
    Screen.window?.endEditing(true)
    rect = nil
    returns = true
    open = Open(path: path, id: said.id)
  }
  func at(_ now: CGRect, of id: String) {
    guard open?.id == id, now.width > 0, now.height > 0 else { return }
    if rect != now { rect = now }
    if !isThere { isThere = true }
  }
  func shut() {
    guard open != nil else { return }
    open = nil
    rect = nil
    isThere = false
  }

  func react(_ r: String, to said: TalkPart.Said, _ hold: TalkPart.Hold, native: Native) {
    let value = TalkHold.value(r, given: TalkHold.given(said.marks)), name = TalkHold.name(r, hold.six), id = said.id
    turn += 1
    chosen += 1
    let mine = turn
    pressed[id] = Pressed(r: value, turn: mine)
    shut()
    native.press(TalkHold.key("mark", id), value: value)
    AccessibilityNotification.Announcement(value.isEmpty ? "\(name) taken off" : name).post()
    Task { @MainActor in
      // (if the page never says so, it wasn’t done, and it goes back to how it is)
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if self.pressed[id]?.turn == mine { self.pressed[id] = nil }
    }
  }
  /// The page has said how they are now.
  func heard(_ items: [TalkPart.Said]) {
    guard !pressed.isEmpty else { return }
    for said in items { if let its = pressed[said.id], TalkHold.same(its.r, TalkHold.given(said.marks) ?? "") { pressed[said.id] = nil } }
  }
  /// The messages with what’s been pressed on them.
  func now(_ talk: TalkPart) -> [TalkPart.Said] {
    guard !pressed.isEmpty else { return talk.items }
    return talk.items.map { now($0, talk.hold) }
  }
  func now(_ said: TalkPart.Said, _ hold: TalkPart.Hold?) -> TalkPart.Said {
    guard let its = pressed[said.id] else { return said }
    var out = said
    out.marks = TalkHold.now(said.marks, pressed: its.r, six: hold?.six ?? [])
    return out
  }

  /// One of its rows. Copying and taking part of it are done here; the rest is the page’s, once it’s been asked about if it has to be.
  func does(_ act: TalkPart.HoldAct, with said: TalkPart.Said, native: Native) {
    let at = rect
    switch act.id {
    case "copy":
      UIPasteboard.general.string = said.text ?? ""
      AccessibilityNotification.Announcement("Copied").post()
    case "select": reading = said.text
    case "answer": answer(said.id, native: native)
    default:
      let its = Act(id: TalkHold.key(act.id, said.id), label: act.label, kind: act.kind, sure: act.sure)
      returns = act.sure != nil
      if act.sure == nil { native.press(its) } else {
        asking = its
        spot = at.map { CGPoint(x: $0.midX, y: $0.midY) }
        asks += 1
      }
    }
    shut()
  }
  func answer(_ id: String, native: Native) {
    returns = false
    native.press(TalkHold.key("answer", id))
    writes += 1
  }

  func goes(to re: TalkPart.Re) {
    turn += 1
    going = Going(re: re, turn: turn)
  }
  func light(_ id: String) {
    lit = id
    turn += 1
    let mine = turn
    lights = mine
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 1_200_000_000)
      if self.lights == mine { self.lit = nil }
    }
  }
  @ObservationIgnored private var lights = 0

  /// Somebody’s signed out: nothing of theirs is left.
  func clear() {
    shut()
    pressed = [:]
    going = nil
    lit = nil
    reading = nil
    asking = Act(id: "ask", label: "")
  }
}

/// What’s round a message that’s held, over the whole of the app: the six, the message itself where it was, and what can be done with it. There’s nothing of it otherwise, but for what has to be asked after it’s shut.
struct TalkHeld: View {
  let native: Native
  let room: CGSize
  let edges: EdgeInsets
  let shows: Bool
  @State private var asks = false
  @Environment(\.scenePhase) private var phase
  @Environment(\.accessibilityReduceMotion) private var still

  private var holds: TalkHolds { TalkHolds.shared }

  private struct Its {
    let said: TalkPart.Said
    let hold: TalkPart.Hold
    let look: Paper.Look
  }
  /// As the page has it now, or nil when it’s gone from there, or been locked.
  private var its: Its? {
    guard let open = holds.open, !Locks.shared.isShut(open.path), let paper = native.papers[open.path] else { return nil }
    for part in paper.parts {
      guard case .talk(let talk) = part.what, let hold = talk.hold, let said = talk.items.first(where: { $0.id == open.id }) else { continue }
      return Its(said: holds.now(said, hold), hold: hold, look: paper.look == .plain ? .plain : .strip)
    }
    return nil
  }

  var body: some View {
    watching
      .confirmed(asks: $asks, spot: holds.spot ?? CGPoint(x: room.width / 2, y: room.height / 2), act: holds.asking)
      .frame(width: room.width, height: room.height, alignment: .topLeading)
      .sheet(isPresented: Binding(get: { holds.reading != nil }, set: { if !$0 { holds.reading = nil } })) { SelectText(text: holds.reading ?? "") }
      .onChange(of: holds.asks) { _, _ in asks = true }
      .sensoryFeedback(.impact(weight: .medium), trigger: holds.open) { _, now in now != nil }
      .sensoryFeedback(.impact(weight: .light), trigger: holds.chosen)
  }

  /// (something else is there, or it’s gone: it doesn’t come back by itself)
  private var watching: some View {
    let its = self.its
    return drawn(its)
      .animation(.easeOut(duration: still ? 0.15 : 0.2), value: holds.isThere)
      .onChange(of: its == nil) { _, none in if none { holds.shut() } }
      .onChange(of: native.path) { _, _ in
        holds.shut()
        asks = false
      }
      .onChange(of: native.over == nil) { _, none in if !none { holds.shut() } }
      .onChange(of: shows) { _, now in if !now { holds.shut() } }
      .onChange(of: phase) { _, now in if now == .background { holds.shut() } }
  }

  private func drawn(_ its: Its?) -> some View {
    ZStack(alignment: .topLeading) {
      if let its, let rect = holds.rect {
        HeldOver(said: its.said, hold: its.hold, rect: rect, room: room, edges: edges)
          .environment(\.paperLook, its.look)
          .id(its.said.id)
          .transition(.opacity)
      }
    }
    .frame(width: room.width, height: room.height, alignment: .topLeading)
  }
}

private extension View {
  /// Asked from where the message was, as the question comes out of that.
  func confirmed(asks: Binding<Bool>, spot: CGPoint, act: Act) -> some View {
    overlay(alignment: .topLeading) { Color.clear.frame(width: 2, height: 2).modifier(Asking(act: act, asks: asks)).position(spot).allowsHitTesting(false) }
  }
}

private struct HeldOver: View {
  let said: TalkPart.Said
  let hold: TalkPart.Hold
  /// Where the message is in the thread.
  let rect: CGRect
  let room: CGSize
  let edges: EdgeInsets
  /// As tall as its rows are.
  @State private var menuTall: CGFloat = 0
  /// What’s behind More.
  @State private var isMore = false
  /// Any other emoji’s being chosen, from the phone’s own keyboard.
  @State private var picks = false
  /// It’s come in.
  @State private var isUp = false
  /// Where whoever’s listening is: an emoji, or a row by its id.
  @AccessibilityFocusState private var reads: String?
  @ScaledMetric(relativeTo: .body) private var menuLeast: CGFloat = 240
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast

  private static let strip: CGFloat = 58
  private static let row: CGFloat = 50

  private var can: [String] { said.can ?? [] }
  private var canReact: Bool { can.contains("mark") }
  private var given: String? { TalkHold.given(said.marks) }
  private var behind: [TalkPart.HoldAct] { TalkHold.rows(hold, can: can, more: true) }
  private var rows: [TalkPart.HoldAct] {
    if isMore { return [TalkPart.HoldAct(id: Self.back, label: "Back", glyph: "back")] + behind }
    let first = TalkHold.rows(hold, can: can, more: false)
    return behind.isEmpty ? first : first + [TalkPart.HoldAct(id: Self.more, label: "More", glyph: "more")]
  }
  /// (the app’s own, and no id of the page’s has a space in it)
  private static let more = "its more", back = "its back"

  /// From under the clock to the foot, or to the keyboard while there is one.
  private var across: ClosedRange<Double> { Double(Room.side)...Double(max(Room.side + 1, room.width - Room.side)) }
  private var place: TalkHold.Place {
    let top = Double(edges.top) + 4, foot = Double(room.height - max(edges.bottom, 8)) - 8
    let menu: CGFloat = menuTall > 0 ? menuTall : CGFloat(rows.count) * Self.row
    return TalkHold.place(top: Double(rect.minY), tall: Double(rect.height), room: top...max(top + 1, foot), strip: canReact ? Double(Self.strip) : 0, menu: picks ? 0 : Double(menu))
  }
  private var spring: Animation? { still ? nil : .spring(response: 0.38, dampingFraction: 0.84) }

  var body: some View {
    let place = self.place
    ZStack(alignment: .topLeading) {
      behindIt
      message(place)
      GlassTogether {
        ZStack(alignment: .topLeading) {
          if canReact { strip.offset(x: left(stripWide), y: CGFloat(place.strip)) }
          if !picks { menu(CGFloat(place.menuTall)).offset(x: left(menuWide), y: CGFloat(place.menu)).transition(.opacity) }
        }
        .frame(width: room.width, height: room.height, alignment: .topLeading)
      }
      if picks { EmojiBox(took: { took($0) }).frame(width: 1, height: 1).opacity(0.02).accessibilityHidden(true) }
    }
    .animation(spring, value: place)
    .accessibilityElement(children: .contain)
    .accessibilityAddTraits(.isModal)
    .accessibilityAction(.escape) { TalkHolds.shared.shut() }
    .onAppear { withAnimation(spring) { isUp = true } }
    .task {
      // (once it’s been drawn: there’s nothing to go to before that)
      try? await Task.sleep(nanoseconds: 450_000_000)
      if !Task.isCancelled { reads = canReact ? hold.six.first?.r : rows.first?.id }
    }
  }

  private func left(_ wide: CGFloat) -> CGFloat { CGFloat(TalkHold.left(from: Double(rect.minX), to: Double(rect.maxX), isMine: said.me, wide: Double(wide), room: across)) }

  // MARK: What’s behind, and the message

  /// (a material, and not a blur of the pages themselves: the lake under them is drawn by the graphics chip, and isn’t theirs to blur)
  private var behindIt: some View {
    ZStack {
      if solid || contrast == .increased { Rectangle().fill(Room.ground).opacity(0.92) } else {
        Rectangle().fill(.ultraThinMaterial)
        Rectangle().fill(Color.black).opacity(scheme == .dark ? 0.3 : 0.1)
      }
    }
    .frame(width: room.width, height: room.height)
    .contentShape(Rectangle())
    .onTapGesture { TalkHolds.shared.shut() }
    .accessibilityHidden(true)
  }

  private func message(_ place: TalkHold.Place) -> some View {
    let tall = CGFloat(place.saidTall), isCut = tall < rect.height - 1
    return TalkWhat(row: TalkRow(said: said, first: false, last: false), hold: hold, isCopy: true)
      .frame(width: rect.width, alignment: said.me ? .trailing : .leading)
      .frame(height: tall, alignment: .top)
      .modifier(CutShort(isOn: isCut))
      .scaleEffect(isUp && !still ? 1.02 : 1, anchor: said.me ? .trailing : .leading)
      .offset(x: rect.minX, y: CGFloat(place.said))
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }

  // MARK: The six

  private var stripWide: CGFloat { CGFloat(TalkHold.stripWide(Double(room.width - Room.side * 2))) }
  private var spot: CGFloat { CGFloat(TalkHold.spot(Double(stripWide))) }

  private var strip: some View {
    HStack(spacing: 0) {
      ForEach(hold.six, id: \.r) { six in emoji(six) }
      plus
    }
    .frame(width: stripWide, height: Self.strip)
    .glass(Self.strip / 2)
    .scaleEffect(isUp || still ? 1 : 0.9, anchor: said.me ? .bottomTrailing : .bottomLeading)
  }

  private func emoji(_ six: TalkPart.Six) -> some View {
    let isGiven = given.map { TalkHold.same($0, six.r) } ?? false
    return Button { TalkHolds.shared.react(six.r, to: said, hold, native: native) } label: {
      Text(verbatim: six.r)
        .font(.system(size: 30))
        .scaleEffect(isGiven ? 1.15 : 1)
        .frame(width: spot, height: Self.strip)
        .background { if isGiven { Circle().fill(Glow.go).opacity(0.35).frame(width: min(50, spot), height: min(50, spot)) } }
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.85))
    .accessibilityLabel(six.name)
    .accessibilityAddTraits(isGiven ? .isSelected : [])
    .accessibilityFocused($reads, equals: six.r)
  }

  private var plus: some View {
    Button(action: others) {
      Glyph("plus", size: 20)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .foregroundStyle(Ink.main)
        .frame(width: min(44, spot), height: min(44, spot))
        .background(Ink.fill, in: Circle())
        .frame(width: spot, height: Self.strip)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .accessibilityLabel("Another emoji")
  }
  /// The phone’s own, or a sheet of them where this phone has no keyboard of them.
  private func others() {
    if EmojiBox.isHere { withAnimation(spring) { picks = true } } else {
      TalkHolds.shared.shut()
      native.press(TalkHold.key("emoji", said.id))
    }
  }
  private func took(_ r: String?) { if let r { TalkHolds.shared.react(r, to: said, hold, native: native) } else { TalkHolds.shared.shut() } }

  // MARK: What can be done with it

  private var menuWide: CGFloat { min(room.width - Room.side * 2, max(240, menuLeast)) }

  private func menu(_ tall: CGFloat) -> some View {
    let all = rows
    return ScrollView {
      VStack(spacing: 0) {
        ForEach(all) { act in line(act, isFirst: act.id == all.first?.id) }
      }
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { menuTall = $0 }
    }
    .scrollBounceBehavior(.basedOnSize)
    .frame(width: menuWide, height: tall)
    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    .glass(22)
    .scaleEffect(isUp || still ? 1 : 0.9, anchor: said.me ? .topTrailing : .topLeading)
  }

  private func line(_ act: TalkPart.HoldAct, isFirst: Bool) -> some View {
    Button { does(act) } label: {
      HStack(spacing: 14) {
        Glyph(act.glyph ?? "more", size: 20).frame(minWidth: 26)
        Text(act.label).font(.body).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .foregroundStyle(act.kind == .danger ? AnyShapeStyle(Color.red) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 17)
      .padding(.vertical, 12)
      .frame(minHeight: Self.row)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .overlay(alignment: .top) { if !isFirst { Rectangle().fill(Ink.line).frame(height: 0.8).accessibilityHidden(true) } }
    .accessibilityFocused($reads, equals: act.id)
  }

  private func does(_ act: TalkPart.HoldAct) {
    switch act.id {
    case Self.more: turns(true)
    case Self.back: turns(false)
    default: TalkHolds.shared.does(act, with: said, native: native)
    }
  }
  private func turns(_ now: Bool) {
    withAnimation(still ? nil : .easeOut(duration: 0.18)) { isMore = now }
    reads = now ? Self.back : rows.first?.id
  }
}

/// One that’s too long for the screen goes softly at its foot, where the rest of it would be.
private struct CutShort: ViewModifier {
  let isOn: Bool

  func body(content: Content) -> some View {
    content.mask {
      LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.7), .init(color: .black.opacity(isOn ? 0 : 1), location: 1)], startPoint: .top, endPoint: .bottom)
        // (and one that isn’t has what’s round it, its edge say, left as it is)
        .padding(isOn ? 0 : -12)
    }
  }
}

// MARK: - Any other emoji

/// Nothing to be seen: it has the cursor, so that the phone’s emoji are there to choose from, and the first that’s typed is what they chose.
private struct EmojiBox: UIViewRepresentable {
  /// The one they chose, or nil if they put the keyboard away.
  let took: (String?) -> Void

  /// Whether this phone has a keyboard of them. (Apple asks why an app looks: App/PrivacyInfo.xcprivacy)
  @MainActor static var isHere: Bool { Box.emoji != nil }

  final class Box: UITextField {
    @MainActor static var emoji: UITextInputMode? { UITextInputMode.activeInputModes.first { $0.primaryLanguage == "emoji" } }
    /// (without one of its own, iOS keeps to the keyboard they had)
    override var textInputContextIdentifier: String? { "" }
    override var textInputMode: UITextInputMode? { Self.emoji ?? super.textInputMode }
    override func didMoveToWindow() {
      super.didMoveToWindow()
      if window != nil { Task { @MainActor [weak self] in _ = self?.becomeFirstResponder() } }
    }
  }

  @MainActor final class Coordinator: NSObject, UITextFieldDelegate {
    var took: ((String?) -> Void)?

    func textField(_ textField: UITextField, shouldChangeCharactersIn range: NSRange, replacementString string: String) -> Bool {
      if let r = TalkHold.emoji(string) { done(r) }
      return false
    }
    func textFieldDidEndEditing(_ textField: UITextField) { done(nil) }
    /// Only the first time: as it goes, its keyboard does too.
    private func done(_ r: String?) {
      let say = took
      took = nil
      say?(r)
    }
  }
  func makeCoordinator() -> Coordinator { Coordinator() }

  func makeUIView(context: Context) -> Box {
    let box = Box()
    context.coordinator.took = took
    box.delegate = context.coordinator
    box.tintColor = .clear
    box.autocorrectionType = .no
    return box
  }
  func updateUIView(_ view: Box, context: Context) {}
  static func dismantleUIView(_ view: Box, coordinator: Coordinator) {
    coordinator.took = nil
    view.resignFirstResponder()
  }
}
