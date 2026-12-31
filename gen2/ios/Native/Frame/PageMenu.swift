import SwiftUI

/// The four places and Ask, floating at the foot. A finger slides along them, and they’re gone to where it’s lifted. While they read down a page
/// it draws in to one round button; it comes back as they scroll up, or when it’s pressed. On an answer of Ask’s the same piece of glass says what it’s
/// doing or puts it back, and while the orb’s held it shows their voice. The orb never moves. A page may have two of its own over its right end, Search and +
/// (`stage.tools`: Library’s), which move into the room it leaves as it draws in.
struct PageMenu: View {
  let path: String
  /// The phone’s on its side, with room for those two right of the orb.
  var isAside = false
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
  @State private var window = CGSize(width: 390, height: 844)
  /// From one side of it to the other, orb and all.
  @State private var all: CGFloat = 350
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
  private var foot: MindFoot { MindFoot.of(mind, hears: hears) }
  private var keep: MindPill.Keep? { hears || foot == .places ? nil : mind?.pill.keep }
  private var isTucked: Bool { stage.tucked && over == nil && !spoken && !switched && !type.isAccessibilitySize }
  /// The glass is one round button: the place they’re at while they read, or what puts an answer back.
  private var isSmall: Bool { foot == .places ? isTucked : MindFoot.isSmall(foot, keeps: keep != nil) }

  /// Search and +, where this is the page they’re for.
  private var tools: StageTools? { stage.tools.flatMap { $0.at == path ? $0 : nil } }
  /// (they’re away while something’s said in passing, which stands just where they do; but never from somebody who’d have to find them again)
  private var pair: ShelfSpots.Place {
    ShelfSpots.place(
      isThere: tools != nil && foot == .places && !hears, isTucked: isSmall, isAside: isAside, isSaid: native.said != nil && native.over == nil, stays: spoken || switched || type.isAccessibilitySize)
  }

  private func go(_ href: String) {
    if isSmall {
      withAnimation(still ? nil : Animation.menu) { stage.tucked = false }
    } else if path == href { stage.toTop += 1 } else { native.open(href) }
  }

  var body: some View {
    let pair = pair, beside = pair == .beside ? CGFloat(ShelfSpots.wide + ShelfSpots.gap) : 0
    GlassTogether(spacing: 8) {
      ZStack(alignment: .bottomTrailing) {
        HStack(spacing: 10) {
          slot
          if let keep { MindKeeps(keep: keep).transition(still ? .opacity : .scale(scale: 0.5, anchor: .leading).combined(with: .opacity)) } else if isSmall { Spacer(minLength: 0) }
          orb
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { all = $0 }
        .padding(.horizontal, beside)
        if let tools, pair != .gone { MenuPair(tools: tools, place: pair, menu: all) }
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isSmall)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: pair)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: foot)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: keep)
    // (the page is dark behind it while it listens)
    .environment(\.colorScheme, hears ? .dark : scheme)
    // (as in Apple’s own bars, it stays the size it is and shows itself large when it’s held)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .frame(maxWidth: CGFloat(ShelfSpots.menu) + beside * 2)
    .padding(.horizontal, 20)
    .sensoryFeedback(.selection, trigger: over ?? at)
    .modifier(MindFelt())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(foot == .places ? "InFlite" : "Ask")
    // (over the whole screen, and under the menu)
    .background(alignment: .bottom) {
      if hears {
        MindHearing(foot: Room.menu)
          .frame(width: window.width, height: window.height)
          .transition(.opacity)
      }
    }
    .animation(.easeOut(duration: still ? 0.15 : 0.28), value: hears)
    .onChange(of: hears, initial: true) { _, now in if now, let its = Screen.window?.bounds.size { window = its } }
    // (gone to a page with no menu, or the app put away: nobody’s holding it any more. Being asked whether it may hear isn’t either)
    .onDisappear { MindTalk.shared.stop() }
    .onChange(of: phase) { _, now in if now == .background { MindTalk.shared.stop() } }
  }

  /// One piece of glass, whatever’s in it: what’s in it comes and goes as it grows and draws in.
  private var slot: some View {
    ZStack {
      if foot == .places { tabs.transition(.opacity) } else { MindPillView(foot: foot, isSmall: isSmall).transition(.opacity) }
    }
    .frame(width: isSmall ? Room.menu : nil, height: Room.menu)
    .frame(maxWidth: isSmall ? nil : .infinity)
    .clipShape(Capsule())
    .glass(Room.menu / 2, live: true)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { if !isSmall, $0 > 120 { wide = $0 } }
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

  private var orb: some View { MenuOrb(path: path, busy: mind?.pill.busy == true) }
}

/// Search and +, in one piece of glass: over the menu’s right end, 10 from it; in the room between the place and the orb once it’s drawn in, where Search has its name; or right of the orb. It’s all one
/// thing that moves. (No wrapper of the app’s has Apple’s own way of one piece of glass becoming another, so it’s moved and made wider as anything is; and they’re near enough to run together on the way)
private struct MenuPair: View {
  let tools: StageTools
  let place: ShelfSpots.Place
  /// How wide the menu is.
  let menu: CGFloat
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var isIn: Bool { place == .within }
  private var tall: CGFloat { isIn ? Room.menu : CGFloat(ShelfSpots.tall) }
  private var wide: CGFloat { CGFloat(isIn ? ShelfSpots.within(Double(menu)) : ShelfSpots.wide) }
  private var its: (lead: Double, gap: Double, add: Double) { ShelfSpots.inside(Double(wide)) }
  private var under: CGFloat { place == .over ? Room.menu + CGFloat(ShelfSpots.gap) : place == .beside ? (Room.menu - CGFloat(ShelfSpots.tall)) / 2 : 0 }

  var body: some View {
    HStack(spacing: 0) {
      search
      Rectangle().fill(Ink.line).frame(width: 1, height: 22).accessibilityHidden(true)
      add
    }
    .frame(width: wide, height: tall)
    .clipShape(Capsule())
    .glass(tall / 2, live: true)
    // (kept clear of the menu by what’s round it, so that all of it is inside what holds the glass together)
    .padding(.bottom, under)
    .padding(.trailing, isIn ? Room.menu + CGFloat(ShelfSpots.gap) : 0)
    // (with less motion it isn’t slid there: one fades as the other comes)
    .id(still ? place : .over)
    .transition(still ? .opacity : .scale(scale: 0.6, anchor: .bottomTrailing).combined(with: .opacity))
  }

  private var search: some View {
    Button { native.press(tools.search) } label: {
      HStack(spacing: isIn ? CGFloat(its.gap) : 10) {
        Image(systemName: Glyph.symbol(tools.search.glyph ?? "search")).font(.system(size: 19, weight: .semibold)).frame(width: 22)
        if isIn { Text(tools.search.label).font(.system(size: 17, weight: .semibold)).tracking(-0.2).lineLimit(1).fixedSize().transition(.opacity) }
      }
      .padding(.leading, isIn ? CGFloat(its.lead) : 5)
      .foregroundStyle(Ink.main)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: isIn ? .leading : .center)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows(tools.search.href, corner: tall / 2)
    .accessibilityLabel(tools.search.label)
    .accessibilityShowsLargeContentViewer { Label(tools.search.label, systemImage: Glyph.symbol(tools.search.glyph ?? "search")) }
  }

  /// What this page is of comes first, nearest the finger, and the rest after a line.
  private var add: some View {
    let acts = tools.add.acts ?? [], own = ShelfSpots.own(acts.map(\.id))
    return Menu {
      items(Array(acts.prefix(own)))
      if own > 0 { Divider() }
      items(Array(acts.dropFirst(own)))
    } label: {
      Image(systemName: Glyph.symbol(tools.add.glyph ?? "plus"))
        .font(.system(size: 20, weight: .semibold))
        .foregroundStyle(Ink.main)
        .padding(.trailing, isIn ? 0 : 5)
        .frame(width: isIn ? CGFloat(its.add) : (wide - 1) / 2, height: tall)
        .contentShape(Rectangle())
    }
    .menuOrder(.priority)
    .accessibilityLabel(tools.add.label)
    .accessibilityShowsLargeContentViewer { Label(tools.add.label, systemImage: Glyph.symbol(tools.add.glyph ?? "plus")) }
  }
  private func items(_ acts: [Act]) -> some View {
    ForEach(acts) { act in Button { native.press(act) } label: { MenuWords(act: act) }.disabled(act.off == true) }
  }
}

/// Ask, wherever they are. Pressed, it opens Ask; held, it listens for as long as it’s held. On Ask, where it’s open already, a press begins to listen and the next one asks.
private struct MenuOrb: View {
  let path: String
  let busy: Bool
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

  var body: some View {
    AskOrb(size: 38, awake: isAsk && !isIdle || talk.isOn || isBusy, busy: isBusy)
      .task(id: Doing(path: path, isBusy: isBusy, isOn: talk.isOn, isDown: isDown)) { await tires() }
      .scaleEffect(talk.isOn && !still ? 1.12 : 1)
      .frame(width: Room.menu, height: Room.menu)
      .glass(Room.menu / 2, live: true)
      .background { MindHalo(isOn: talk.isOn || busy) }
      .scaleEffect(isDown && !still ? 0.93 : 1)
      .animation(.spring(response: 0.35, dampingFraction: 0.6), value: isDown)
      .animation(still ? nil : Animation.menu, value: talk.isOn)
      .contentShape(Circle())
      .gesture(hand)
      .onChange(of: touches) { _, now in if !now, isDown { lost() } }
      .onDisappear { wait?.cancel() }
      .grows("/ask", corner: Room.menu / 2)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(talk.how == .tapped ? "Ask it now" : talksHere ? "Talk to Ask" : "Ask")
      .accessibilityHint(!talksHere && Hearing.can ? "Hold to talk" : "")
      .accessibilityAddTraits(isAsk && !talksHere ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { pressed() }
      .modifier(TalkAction(isOn: Hearing.can && !talksHere, does: { talk.tap(on: path) }))
      .accessibilityShowsLargeContentViewer {
        Image(systemName: "sun.max.fill")
        Text("Ask")
      }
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
    guard Hearing.can, !talk.isOn else { return }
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
    if talk.how == .tapped { talk.tap(on: path) } else if !isAsk { native.open("/ask") } else if talksHere { talk.tap(on: path) } else { Stage.shared.toTop += 1 }
  }
}

/// Another thing that can be done with the orb, for whoever can’t hold it.
private struct TalkAction: ViewModifier {
  let isOn: Bool
  let does: () -> Void
  func body(content: Content) -> some View { if isOn { content.accessibilityAction(named: "Talk to Ask", does) } else { content } }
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
      } else if let mind, mind.state != .ready, let new {
        // (an answer that wasn’t asked from another page: back’s to where they could ask anything, with the menu there)
        Button { native.press(new) } label: { CornerLabel(glyph: "back") }
          .buttonStyle(Pressing())
          .accessibilityLabel("Back to the start of Ask")
          .accessibilityShowsLargeContentViewer { Label("Back to the start of Ask", systemImage: Glyph.symbol("back")) }
      }
      Spacer(minLength: 0)
      if let mind, mind.state != .ready, mind.pill.field != nil {
        Button { MindTalk.shared.types.toggle() } label: { CornerLabel(glyph: "chat") }
          .buttonStyle(Pressing())
          .accessibilityLabel("Type to Ask")
          .accessibilityShowsLargeContentViewer { Label("Type to Ask", systemImage: Glyph.symbol("chat")) }
      }
      ForEach(out) { act in CornerButton(act: act) }
      if !away.isEmpty { MoreActs(acts: away) }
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
