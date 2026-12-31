import SwiftUI

/// The four places and Ask, floating at the foot. A finger slides along them, and they’re gone to where it’s lifted. While they read down a page
/// it draws in to one round button; it comes back as they scroll up, or when it’s pressed. On an answer of Ask’s the same piece of glass says what it’s
/// doing or puts it back, and while the orb’s held it shows their voice. Where the page has a line (MindFootNow), that glass is the line, with the orb in its end and one row
/// over it. The orb never moves.
struct PageMenu: View {
  let path: String
  /// How large the screen is.
  let screen: CGSize
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme
  @Environment(\.scenePhase) private var phase
  @State private var wide: CGFloat = 280
  /// Which the finger’s over, and where it is, while it slides along.
  @State private var over: Int?
  @State private var slid: CGFloat = 0
  /// What’s typed in the line, where there is one.
  @State private var typed = MindTyped()
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100
  /// (the phone can take a finger away, to go home: then nothing says that it ended)
  @GestureState private var slides = false

  private struct Place {
    let href: String
    let name: String
    let glyph: String
  }
  private static let places = [
    Place(href: "/", name: "Today", glyph: "sun.max"), Place(href: "/people", name: "People", glyph: "person.2"), Place(href: "/fitness", name: "Fitness", glyph: "mountain.2"),
    Place(href: "/library", name: "Library", glyph: "square.stack"),
  ]
  private static let home = ["/week", "/day", "/month", "/weather", "/settings", "/new", "/item", "/coming"]
  private static let fit = ["/fitness", "/astra"]

  /// What the menu calls a place it goes to. Nil for any other page.
  static func name(_ path: String) -> String? { path == "/ask" ? "Ask" : places.first { $0.href == path }?.name }
  static var ways: [String] { places.map(\.href) }

  /// Which of the four a page belongs to. Ask is none of them.
  static func place(_ path: String) -> String {
    if path == "/" || home.contains(where: { path.hasPrefix($0) }) { return "/" }
    if path.hasPrefix("/people") { return "/people" }
    if fit.contains(where: { path.hasPrefix($0) }) { return "/fitness" }
    return path == "/ask" || path.hasPrefix("/ask/") ? "" : "/library"
  }

  private var isIn: String { Self.place(path) }
  private var at: Int? { Self.places.firstIndex { $0.href == isIn } }
  /// Ask’s answer, where that’s what shows.
  private var mind: MindPart? { path == "/ask" ? native.papers[path]?.mind : nil }
  private var hears: Bool { MindTalk.shared.isOn }
  /// The line and what’s over it, where the page has one. The rest of this is the menu’s, and the foot’s from before.
  private var line: MindFootNow? { MindTalk.shared.foot(mind, tall: screen.height, text: text / 100, isLargest: type.isAccessibilitySize) }
  private var foot: MindFoot { mind?.hasLine == true ? .places : MindFoot.of(mind, hears: hears) }
  private var keep: MindPill.Keep? { hears || foot == .places ? nil : mind?.pill.keep }
  private var isTucked: Bool { stage.tucked && over == nil && !spoken && !switched && !type.isAccessibilitySize }
  /// The glass is one round button: the place they’re at while they read, or what puts an answer back.
  private var isSmall: Bool { mind?.hasLine == true ? false : foot == .places ? isTucked : MindFoot.isSmall(foot, keeps: keep != nil) }

  private func go(_ href: String) {
    if isSmall {
      withAnimation(still ? nil : Animation.menu) { stage.tucked = false }
    } else if path == href { stage.toTop += 1 } else { native.open(href) }
  }

  // (in pieces: it’s too much for the compiler as one)
  var body: some View {
    let line = line
    moved(line)
      // (the page is dark behind it while it listens)
      .environment(\.colorScheme, hears ? .dark : scheme)
      // (as in Apple’s own bars, the menu stays the size it is and shows itself large when it’s held. The line’s words are for reading, so they’re as large as any)
      .dynamicTypeSize(...(line == nil ? DynamicTypeSize.xLarge : DynamicTypeSize.accessibility5))
      .padding(.horizontal, 20)
      .sensoryFeedback(.selection, trigger: over ?? at)
      .modifier(MindFelt())
      .sensoryFeedback(.impact(weight: .light), trigger: typed.sent)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(foot == .places && line == nil ? "InFlite" : "Ask")
      // (over the whole screen, and under the menu)
      .background(alignment: .bottom) { if hears { heard(line != nil).transition(.opacity) } }
      .animation(.easeOut(duration: still ? 0.15 : 0.28), value: hears)
      .modifier(MindReaches(mind: mind, isGoldInPage: line?.isGoldInPage == true))
      // (gone to a page with no menu, or the app put away: nobody’s holding it any more. Being asked whether it may hear isn’t either)
      .onDisappear { MindTalk.shared.stop() }
      .onChange(of: phase) { _, now in if now == .background { MindTalk.shared.stop() } }
  }

  /// What they’re saying, on a page that’s dimmed for it, or over the line with the page left where it is.
  private func heard(_ hasLine: Bool) -> some View {
    Group { if hasLine { MindSpoken() } else { MindHearing(foot: Room.menu) } }.frame(width: screen.width, height: screen.height)
  }

  private func moved(_ line: MindFootNow?) -> some View {
    let moves: Animation = still ? .easeInOut(duration: 0.15) : Animation.menu
    return laid(line)
      .animation(moves, value: isSmall)
      .animation(moves, value: foot)
      .animation(moves, value: keep)
      .animation(moves, value: line == nil)
  }

  /// (its room is the same whatever’s in it, and all of it’s laid out from the foot of that: a line that grows, or a row that comes, never moves the orb)
  private func laid(_ line: MindFootNow?) -> some View {
    Color.clear
      .frame(maxWidth: 460)
      .frame(height: Room.menu)
      .overlay(alignment: .bottom) { bar(line) }
      .overlay(alignment: .bottom) {
        if let line {
          MindSlotView(slot: line.slot, tall: screen.height)
            .padding(.bottom, Room.menu + MindTalk.shared.grown + CGFloat(FootLine.gap))
            .accessibilityElement(children: .contain)
            .accessibilitySortPriority(3)
            .transition(.opacity)
        }
      }
      .overlay(alignment: .bottom) { if line != nil { MindSends(typed: typed, wide: screen.width) } }
  }

  /// The glass, and the orb at its end.
  private func bar(_ line: MindFootNow?) -> some View {
    GlassTogether(spacing: 8) {
      ZStack(alignment: .bottomTrailing) {
        HStack(spacing: 10) {
          slot(line)
          if let keep { MindKeeps(keep: keep).transition(still ? .opacity : .scale(scale: 0.5, anchor: .leading).combined(with: .opacity)) } else if isSmall { Spacer(minLength: 0) }
        }
        // (the line goes under the orb, and the menu only as far as it)
        .padding(.trailing, line == nil ? Room.menu + 10 : 0)
        orb(line)
      }
    }
  }

  /// One piece of glass, whatever’s in it: what’s in it comes and goes as it grows and draws in.
  private func slot(_ line: MindFootNow?) -> some View {
    ZStack {
      if let line, let saying = mind?.pill.line {
        MindLineInside(saying: saying, line: line.line, field: mind?.pill.field ?? "say", typed: typed, wide: screen.width).transition(.opacity)
      } else if foot == .places { tabs.transition(.opacity) } else { MindPillView(foot: foot, isSmall: isSmall).transition(.opacity) }
    }
    // (only the line’s ever taller, for what’s typed in it)
    .frame(width: isSmall ? Room.menu : nil, height: line == nil ? Room.menu : nil)
    .frame(maxWidth: isSmall ? nil : .infinity)
    .clipShape(RoundedRectangle(cornerRadius: Room.menu / 2, style: .continuous))
    .footGlass(line == nil ? .menu : .line, live: true)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { if !isSmall, line == nil, $0 > 120 { wide = $0 } }
  }

  private var each: CGFloat { max(1, (wide - 8) / CGFloat(Self.places.count)) }

  private var tabs: some View {
    HStack(spacing: 0) {
      ForEach(Array(Self.places.enumerated()), id: \.element.href) { n, place in
        let isOn = isIn == place.href
        if !isSmall || isOn || at == nil && n == 0 {
          Button { go(place.href) } label: { label(place, isOn: over.map { $0 == n } ?? isOn) }
            .buttonStyle(Pressing())
            .accessibilityLabel(place.name)
            .accessibilityAddTraits(isOn ? .isSelected : [])
            .accessibilityShowsLargeContentViewer {
              Image(systemName: place.glyph)
              Text(place.name)
            }
            .transition(.opacity)
        }
      }
    }
    .background(alignment: .leading) { finger }
    .padding(4)
    .frame(width: isSmall ? Room.menu : nil, height: Room.menu)
    .frame(maxWidth: isSmall ? nil : .infinity)
    .highPriorityGesture(slide, including: isSmall ? .subviews : .all)
    .onChange(of: slides) { _, now in if !now { over = nil } }
  }

  /// What’s under the one they’re at: it goes with the finger, and is a little bigger while it does.
  @ViewBuilder private var finger: some View {
    if at != nil || over != nil {
      Capsule()
        .fill(scheme == .dark ? Color.white.opacity(0.18) : Color.black.opacity(0.09))
        .frame(width: isSmall ? Room.menu - 8 : each)
        .scaleEffect(over == nil ? 1 : 1.08)
        .offset(x: isSmall ? 0 : over == nil ? CGFloat(at ?? 0) * each : slid)
        .animation(still ? .easeInOut(duration: 0.15) : over == nil ? Animation.menu : .interactiveSpring(response: 0.18, dampingFraction: 0.86), value: slid)
        .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: at)
        .animation(still ? nil : Animation.menu, value: over == nil)
    }
  }

  /// Lifted well above or below the menu, it’s been thought better of, as with any button.
  private func isOff(_ y: CGFloat) -> Bool { y < -60 || y > Room.menu + 60 }
  private func nth(_ x: CGFloat) -> Int { min(Self.places.count - 1, max(0, Int((x - 4) / each))) }
  private var slide: some Gesture {
    DragGesture(minimumDistance: 10)
      .updating($slides) { _, now, _ in now = true }
      .onChanged { drag in
        guard !isOff(drag.location.y) else {
          if over != nil { over = nil }
          return
        }
        let n = nth(drag.location.x)
        slid = min(CGFloat(Self.places.count - 1) * each, max(0, drag.location.x - 4 - each / 2))
        if over != n { over = n }
      }
      .onEnded { drag in
        let to = Self.places[nth(drag.location.x)].href
        over = nil
        if path != to, !isOff(drag.location.y) { native.open(to) }
      }
  }

  private func label(_ place: Place, isOn: Bool) -> some View {
    VStack(spacing: 2) {
      Image(systemName: place.glyph).symbolVariant(isOn ? .fill : .none).font(.system(size: 20, weight: .semibold)).frame(height: 24)
        .symbolEffect(.bounce.up.byLayer, options: .speed(1.4), value: isOn && !still)
      if !isSmall { Text(place.name).font(.caption2.weight(.semibold)).lineLimit(1) }
    }
    .foregroundStyle(Ink.main)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(Rectangle())
  }

  private func orb(_ line: MindFootNow?) -> some View { MenuOrb(path: path, busy: mind?.pill.busy == true, end: line.map { end($0) }) }

  /// What’s beside the orb in the line, and what pressing the two of them does: it asks what’s typed, or listens, or, where it can’t hear them, brings the keyboard.
  private func end(_ line: MindFootNow) -> MindLineEnd {
    let hasWords = MindTalk.shared.hasWords, isDeaf = !Hearing.can || Hearing.isRefused
    let isGold: Bool = if case .gold(_, _, false) = mind?.pill.slot { true } else { false }
    let its = mind
    return MindLineEnd(
      wide: screen.width, sign: hasWords || hears ? "arrow.up" : isDeaf ? "keyboard" : "mic", hasWords: hasWords, isDeaf: isDeaf, about: its?.pill.line?.about, hasSaid: its?.said != nil, hasGold: isGold,
      press: {
        if hasWords { typed.ask(native, field: its?.pill.field ?? "say") } else if isDeaf { MindTalk.shared.isIn = true } else { MindTalk.shared.tap(on: path) }
      })
  }
}

/// Tells whoever draws the page whether gold’s for it to draw, and that what was asked has reached it.
private struct MindReaches: ViewModifier {
  let mind: MindPart?
  let isGoldInPage: Bool

  func body(content: Content) -> some View {
    content
      .onChange(of: mind) { _, _ in MindTalk.shared.reached() }
      .onChange(of: isGoldInPage, initial: true) { _, now in if MindTalk.shared.goldInPage != now { MindTalk.shared.goldInPage = now } }
      .onDisappear { MindTalk.shared.goldInPage = false }
  }
}

/// The end of the line, which is one place to press: a sign, and the orb.
struct MindLineEnd {
  let wide: CGFloat
  let sign: String
  let hasWords: Bool
  /// It can’t hear them, or mayn’t.
  let isDeaf: Bool
  let about: String?
  /// There’s more that’s been said than what’s on the page.
  let hasSaid: Bool
  let hasGold: Bool
  let press: () -> Void
}

/// Ask, wherever they are. Pressed, it opens Ask; held, it listens for as long as it’s held. On Ask, where it’s open already, a press begins to listen and the next one asks.
private struct MenuOrb: View {
  let path: String
  let busy: Bool
  /// It’s in the end of the line, and has no glass of its own.
  let end: MindLineEnd?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var isDown = false
  /// It’s been held long enough to be listening, so letting go isn’t a press.
  @State private var isHeld = false
  @State private var wait: Task<Void, Never>?
  /// Ask’s been open a while with nothing happening, so it rests.
  @State private var isIdle = false
  /// (the phone can take a finger away: then nothing says that it ended)
  @GestureState private var touches = false

  private var isAsk: Bool { path == "/ask" }
  /// A press begins to listen. Where the phone has no model of its own, Ask is the older page, and a press goes to its top.
  private var talksHere: Bool { isAsk && Hearing.can && native.papers[path]?.mind != nil }
  private var talk: MindTalk { MindTalk.shared }
  private var isBusy: Bool { busy || talk.isAsking }

  private struct Doing: Equatable {
    let path: String
    let isBusy: Bool
    let isOn: Bool
    let isDown: Bool
  }
  private func tires() async {
    isIdle = false
    guard isAsk, !isBusy, !talk.isOn, !isDown else { return }
    try? await Task.sleep(nanoseconds: 60_000_000_000)
    if !Task.isCancelled { isIdle = true }
  }

  /// As wide as what’s pressed, from the end of the glass.
  private var across: CGFloat { end.map { CGFloat(FootLine.capsule(wide: Double($0.wide)) + FootLine.capsuleIn) } ?? Room.menu }

  var body: some View {
    pressable
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
      .accessibilityHint(hint)
      .accessibilityAddTraits(isAsk && !talksHere && end == nil ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { pressed() }
      .modifier(TalkAction(isOn: Hearing.can && !talksHere && end == nil, does: { talk.tap(on: path) }))
      .modifier(LineActions(end: end))
      .accessibilitySortPriority(end == nil ? 0 : 1)
      .accessibilityShowsLargeContentViewer {
        Image(systemName: "sun.max.fill")
        Text("Ask")
      }
  }

  private var pressable: some View {
    drawn
      .scaleEffect(isDown && !still ? (end == nil ? 0.93 : 0.97) : 1)
      .animation(.spring(response: 0.35, dampingFraction: 0.6), value: isDown)
      .animation(still ? nil : Animation.menu, value: talk.isOn)
      .contentShape(end == nil ? AnyShape(Circle()) : AnyShape(Rectangle()))
      .gesture(hand)
      .onChange(of: touches) { _, now in if !now, isDown { lost() } }
      .onDisappear { wait?.cancel() }
      .grows("/ask", corner: Room.menu / 2)
  }

  private var drawn: some View {
    AskOrb(size: 38, awake: isAsk && !isIdle || talk.isOn || isBusy, busy: isBusy)
      .task(id: Doing(path: path, isBusy: isBusy, isOn: talk.isOn, isDown: isDown)) { await tires() }
      .scaleEffect(talk.isOn && !still && end == nil ? 1.12 : 1)
      .frame(width: Room.menu, height: Room.menu)
      // (in with the orb, and not behind the two of them: what’s only near the line’s glass is seen through it, blurred)
      .background(alignment: .trailing) {
        if let end { MindSign(name: end.sign, wide: end.wide, glows: talk.isOn).padding(.trailing, CGFloat(FootLine.capsuleIn)).transition(.opacity) }
      }
      .footGlass(end == nil ? .menu : .none, live: true)
      .background { MindHalo(isOn: end == nil && (talk.isOn || busy)) }
      .frame(width: across, height: Room.menu, alignment: .trailing)
  }

  private var hint: String {
    if let end { return end.isDeaf && !end.hasWords ? "Brings the keyboard" : "" }
    return !talksHere && Hearing.can ? "Hold to talk" : ""
  }
  private var label: String {
    if talk.how == .tapped { return "Ask it now" }
    if let end { return end.hasWords ? "Ask what you’ve typed" : end.about.map { "Ask, about \($0)" } ?? "Ask" }
    return talksHere ? "Talk to Ask" : "Ask"
  }

  private var hand: some Gesture {
    DragGesture(minimumDistance: 0, coordinateSpace: .global)
      .updating($touches) { _, now, _ in now = true }
      .onChanged { drag in
        if !isDown { down() }
        if isHeld { talk.slid(drag.translation) } else if MindHold.isAway(Double(drag.translation.width) * 4, Double(drag.translation.height) * 4) { wait?.cancel() }
      }
      .onEnded { drag in
        let was = isHeld, isNear = !MindHold.isAway(Double(drag.translation.width) * 3, Double(drag.translation.height) * 3)
        up()
        if was { talk.letGo(cancelled: false) } else if isNear { pressed() }
      }
  }

  private func down() {
    isDown = true
    isHeld = false
    talk.touched()
    // (where they’ve typed something, or said it can’t use the microphone, it does the same however long it’s pressed for)
    guard Hearing.can, !talk.isOn, end?.hasWords != true, end?.isDeaf != true else { return }
    wait = Task { @MainActor in
      try? await Task.sleep(nanoseconds: UInt64(MindHold.after * 1_000_000_000))
      guard !Task.isCancelled, isDown else { return }
      isHeld = true
      talk.hold(on: path)
    }
  }
  private func up() {
    wait?.cancel()
    wait = nil
    isDown = false
    isHeld = false
  }
  /// (told a moment after it’s ended the usual way, when there’s nothing left to do)
  private func lost() {
    Task { @MainActor in
      guard isDown else { return }
      let was = isHeld
      up()
      if was { talk.letGo(cancelled: true) }
    }
  }
  private func pressed() {
    if talk.how == .tapped { talk.tap(on: path) } else if let end { end.press() } else if !isAsk { native.open("/ask") } else if talksHere { talk.tap(on: path) } else { Stage.shared.toTop += 1 }
  }
}

/// Another thing that can be done with the orb, for whoever can’t hold it.
private struct TalkAction: ViewModifier {
  let isOn: Bool
  let does: () -> Void
  func body(content: Content) -> some View { if isOn { content.accessibilityAction(named: "Talk to Ask", does) } else { content } }
}

/// What else can be done from the end of the line, for whoever can’t see what’s on the page.
private struct LineActions: ViewModifier {
  let end: MindLineEnd?
  @Environment(Native.self) private var native

  func body(content: Content) -> some View {
    content.accessibilityActions {
      if end?.hasSaid == true { Button("What’s been said") { MindSoFar.shared.isOpen = true } }
      // (said for them, as anything pressed in the slot is. Nothing’s changed by it)
      if end?.hasGold == true { Button("Leave it as it was") { native.press("say", value: "leave it") } }
    }
  }
}

/// The way back from a page.
struct BackWay {
  let label: String
  /// Said beside the arrow.
  var words: String?
  let go: () -> Void
}

/// Back, and what’s in the corner.
struct PageTop: View {
  let paper: Paper?
  let back: BackWay?
  @Environment(Native.self) private var native

  /// Two at most by themselves; the rest are behind “More”.
  private var acts: [Act] { paper?.acts ?? [] }
  private var out: [Act] { acts.count <= 2 ? acts : Array(acts.prefix(1)) }
  private var away: [Act] { acts.count <= 2 ? [] : Array(acts.dropFirst(1)) }

  private var mind: MindPart? { paper?.mind }
  private var new: Act? { acts.flatMap { [$0] + ($0.acts ?? []) }.first { $0.id == "new" } }

  // (none of these is read before the page: from iOS 27, what’s read first is what’s underneath to VoiceOver’s finger)
  static func has(_ paper: Paper?, back: Bool) -> Bool { back || paper?.acts?.isEmpty == false }
  var body: some View {
    HStack(spacing: 10) {
      if let back {
        Button(action: back.go) { CornerLabel(glyph: "back", words: back.words ?? (mind == nil ? nil : paper?.up?.label)) }
          .buttonStyle(Pressing())
          .accessibilityLabel(back.label)
          .accessibilityShowsLargeContentViewer { Label(back.label, systemImage: Glyph.symbol("back")) }
      } else if let mind, mind.state != .ready, mind.hasLine {
        // (a talk that wasn’t begun from another page: back’s to where anything can be asked, which offers to carry on with it)
        Button { native.press("rest") } label: { CornerLabel(glyph: "back") }
          .buttonStyle(Pressing())
          .accessibilityLabel("Back to the start of Ask")
          .accessibilityShowsLargeContentViewer { Label("Back to the start of Ask", systemImage: Glyph.symbol("back")) }
      } else if let mind, mind.state != .ready, let new {
        // (an answer that wasn’t asked from another page: back’s to where they could ask anything, with the menu there)
        Button { native.press(new) } label: { CornerLabel(glyph: "back") }
          .buttonStyle(Pressing())
          .accessibilityLabel("Back to the start of Ask")
          .accessibilityShowsLargeContentViewer { Label("Back to the start of Ask", systemImage: Glyph.symbol("back")) }
      }
      Spacer(minLength: 0)
      if let mind, mind.state != .ready, mind.hasLine { MindTopEnd(mind: mind, acts: acts) } else {
        if let mind, mind.state != .ready, mind.pill.field != nil {
          Button { MindTalk.shared.types.toggle() } label: { CornerLabel(glyph: "chat") }
            .buttonStyle(Pressing())
            .accessibilityLabel("Type to Ask")
            .accessibilityShowsLargeContentViewer { Label("Type to Ask", systemImage: Glyph.symbol("chat")) }
        }
        ForEach(out) { act in CornerButton(act: act) }
        if !away.isEmpty { MoreActs(acts: away) }
      }
    }
    .padding(.horizontal, 16)
    .frame(height: Self.tall)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }

  static let tall: CGFloat = 52
}

private struct MoreActs: View {
  let acts: [Act]
  @State private var asks = false
  @State private var asking: Act?
  @Environment(Native.self) private var native

  var body: some View {
    Menu {
      ForEach(acts) { act in
        Button(role: act.kind == .danger ? ButtonRole.destructive : nil) {
          if act.sure != nil {
            asking = act
            asks = true
          } else {
            native.press(act)
          }
        } label: {
          MenuWords(act: act)
        }
        .disabled(act.off == true)
        .accessibilityAddTraits(act.on == true ? .isSelected : [])
      }
    } label: {
      CornerLabel(glyph: "more")
    }
    .accessibilityLabel("More")
    .modifier(Asking(act: asking ?? acts[0], asks: $asks))
  }
}

/// Something said in passing: over the menu, with a way to undo it, and gone by itself.
struct SaidView: View {
  let said: Native.Said
  @Environment(Native.self) private var native
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched

  var body: some View {
    HStack(spacing: 12) {
      Text(said.text)
        .font(.subheadline.weight(.medium))
        .foregroundStyle(Ink.main)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, 12)
      if let act = said.act {
        Button {
          native.said = nil
          native.press(act)
        } label: {
          Text(act.label)
            .font(.subheadline.weight(.bold))
            .foregroundStyle(Ink.main)
            .padding(.horizontal, 10)
            .frame(minWidth: Look.tap, minHeight: Look.tap)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
      }
    }
    .padding(.leading, 18)
    .padding(.trailing, said.act == nil ? 18 : 6)
    .glass(24)
    .frame(maxWidth: 460)
    .padding(.horizontal, 20)
    .task(id: said) {
      // (longer for someone who has to find the way to undo it by ear)
      try? await Task.sleep(nanoseconds: spoken || switched ? 20_000_000_000 : 5_000_000_000)
      if !Task.isCancelled, native.said == said { native.said = nil }
    }
  }
}
