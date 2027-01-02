import SwiftUI

/// Recording a ride, a run or a walk, from before it starts until it’s saved. It has the whole screen: no menu, no bar.
struct OutPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let ride = paper.ride {
      switch ride.state {
      case .ready, .on, .paused, .over: OutGoing(ride: ride)
      case .cut, .finished, .kept: OutDone(ride: ride, title: ride.title ?? paper.title)
      }
    }
  }
}

/// Before it, and during it.
private struct OutGoing: View {
  let ride: OutPart
  @State private var faces: OutFaces
  @State private var pull: CGFloat = 0
  @State private var wide: CGFloat = 0
  @State private var panel: CGFloat = 300
  @State private var foot: CGFloat = 120
  /// What the island and the corners take of each side, with the phone on its side.
  @State private var edge: CGFloat = 0
  @State private var isLocked = false
  @State private var isMore = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var tall

  init(ride: OutPart) {
    self.ride = ride
    var first = OutFaces(ride.shown)
    #if DEBUG
      // (`-IFOpen figures`: on that one, for its picture)
      if let name = UserDefaults.standard.string(forKey: "IFOpen"), let face = OutPart.Face(rawValue: name) { first.show(face) }
    #endif
    _faces = State(initialValue: first)
  }

  private var isOn: Bool { ride.state == .on }
  /// On its side there’s no height to spare: what’s pressed goes down the right, and each face is in two halves.
  private var isSideways: Bool { tall == .compact }
  /// How wide what’s pressed is there, and the half with the figures while there’s a map.
  private var side: CGFloat { !isSideways ? 0 : isOn ? 112 : 176 }
  private var half: CGFloat { max(260, (wide - edge * 2 - side) * 0.52) }
  private var isDark: Bool { ride.dim == true || isLocked && ride.state != .ready }
  /// With a way or a session to follow they go on looking at it for hours and touch nothing, so the phone’s to leave the screen on. With neither it goes off as it would, and it’s all recorded just the same.
  private var isWatched: Bool { isOn && shows && (isLocked || ride.land?.way != nil || ride.session != nil || ride.inside != nil) }

  var body: some View {
    ZStack {
      if isDark { OutDark(ride: ride, isLocked: $isLocked).transition(.opacity) } else if let inside = ride.inside, ride.state != .ready {
        InsidePage(ride: ride, inside: inside, more: { isMore = true }).transition(.opacity)
      } else { page.transition(.opacity) }
    }
    .animation(still ? nil : .easeInOut(duration: 0.3), value: isDark)
    // (there’s nothing to unlock once it isn’t going)
    .onChange(of: ride.state) { _, now in if now != .on { isLocked = false } }
    // (only what this turned on is turned off: a TV has its own reasons)
    .onChange(of: isWatched, initial: true) { was, now in if was || now { UIApplication.shared.isIdleTimerDisabled = now } }
    .onDisappear { if isWatched { UIApplication.shared.isIdleTimerDisabled = false } }
    .onChange(of: ride.shown) { _, now in withAnimation(still ? nil : Animation.page) { faces.become(now) } }
    .onChange(of: ride.told) { _, now in if shows, let now { AccessibilityNotification.Announcement(now).post() } }
    .sensoryFeedback(.impact(weight: .heavy), trigger: ride.pill?.now == true) { _, now in now }
    .sensoryFeedback(.selection, trigger: faces.on)
    .sheet(isPresented: $isMore) { OutMoreSheet(more: ride.more, note: ride.note) }
    #if DEBUG
      .task {
        switch UserDefaults.standard.string(forKey: "IFOpen") {
        case "more": isMore = true
        case "lock": isLocked = true
        default: break
        }
      }
    #endif
    .accessibilityAction(.escape) { native.press("leave") }
  }

  private var page: some View {
    ZStack(alignment: .bottom) {
      behind.ignoresSafeArea()
      pager
      OutFoot(ride: ride, faces: faces, side: side, lock: { isLocked = true }, show: { face in withAnimation(still ? nil : Animation.page) { faces.show(face) } }, more: { isMore = true })
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foot = $0 }
        .environment(\.colorScheme, faces.on == .session && ride.session?.low != nil && !isSideways ? .dark : scheme)
        .frame(maxWidth: .infinity, maxHeight: isSideways ? .infinity : nil, alignment: isSideways ? .trailing : .bottom)
    }
    .overlay(alignment: .top) {
      VStack(spacing: 10) {
        OutBar(ride: ride, face: faces.on, more: { isMore = true })
        // (over the corner’s own, which has no room for it beside the three there are to choose from)
        if let tv = ride.tv, ride.state == .ready { InsideTV(act: tv).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .trailing) }
        if let note = ride.note { OutNote(note: note).frame(maxWidth: isSideways ? 460 : .infinity).padding(.horizontal, 14).transition(still ? .opacity : .move(edge: .top).combined(with: .opacity)) }
      }
      .frame(maxWidth: isSideways ? .infinity : Room.widest)
      .padding(.top, 6)
      .animation(still ? nil : Animation.small, value: ride.note)
    }
    // (what’s read in passing is large as it is: larger still, and the half of it wouldn’t be on the page)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
  @Environment(\.colorScheme) private var scheme

  @ViewBuilder private var behind: some View {
    if let land = ride.land {
      OutLandView(land: land, one: ride.one, isMoving: isOn, foot: isSideways ? 0 : panel, lead: isSideways ? edge + half : 0, trail: isSideways ? edge + side : 0, isHidden: faces.on != .road && pull == 0)
        .overlay(alignment: .top) {
          LinearGradient(colors: [OutInk.panel.opacity(0.86), OutInk.panel.opacity(0)], startPoint: .top, endPoint: .bottom).frame(height: 190).allowsHitTesting(false)
        }
    } else {
      LinearGradient(colors: [OutInk.hill, OutInk.panel], startPoint: .top, endPoint: .bottom)
    }
  }

  private var pager: some View {
    let on = CGFloat(faces.all.firstIndex(of: faces.on) ?? 0)
    return ZStack {
      ForEach(Array(faces.all.enumerated()), id: \.element) { i, face in
        one(face)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .offset(x: (CGFloat(i) - on) * wide + pull)
          .accessibilityHidden(true, isEnabled: face != faces.on)
          .allowsHitTesting(face == faces.on)
      }
    }
    // (from edge to edge, as what’s behind each face goes that far)
    .onGeometryChange(for: CGFloat.self) { $0.size.width + $0.safeAreaInsets.leading + $0.safeAreaInsets.trailing } action: { wide = $0 }
    .onGeometryChange(for: CGFloat.self) { max($0.safeAreaInsets.leading, $0.safeAreaInsets.trailing) } action: { edge = $0 }
    .gesture(swipe, including: faces.all.count > 1 ? .all : .subviews)
  }
  private var swipe: some Gesture {
    DragGesture(minimumDistance: 16)
      .onChanged { drag in
        guard abs(drag.translation.width) > abs(drag.translation.height) || pull != 0 else { return }
        let i = faces.all.firstIndex(of: faces.on) ?? 0, isEnd = drag.translation.width > 0 ? i == 0 : i == faces.all.count - 1
        pull = drag.translation.width * (isEnd ? 0.25 : 1)
      }
      .onEnded { drag in
        let far = drag.predictedEndTranslation.width
        withAnimation(still ? nil : Animation.page) {
          if pull != 0, abs(far) > wide * 0.4 { faces.step(far < 0 ? 1 : -1) }
          pull = 0
        }
      }
  }

  @ViewBuilder private func one(_ face: OutPart.Face) -> some View {
    switch face {
    case .road where isSideways:
      HStack(spacing: 0) {
        OutPanel(ride: ride, foot: 10, isSide: true).frame(width: half)
        Color.clear.contentShape(Rectangle()).allowsHitTesting(!lets)
      }
    case .road:
      VStack(spacing: 0) {
        Spacer(minLength: 0)
        OutPanel(ride: ride, foot: foot).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { panel = $0 }
      }
      .contentShape(Rectangle())
      .allowsHitTesting(!lets)
      .overlay(alignment: .bottom) { if lets { OutPanel(ride: ride, foot: foot) } }
    case .climb: if let climb = ride.climb { OutClimb(climb: climb, foot: isSideways ? 10 : foot, side: side) }
    case .session: if let session = ride.session { OutSession(session: session, foot: isSideways ? 10 : foot, side: side) }
    case .figures: if let all = ride.all { OutFigures(all: all, foot: isSideways ? 10 : foot, side: side) }
    }
  }
  /// Standing still, the map can be moved about, so nothing’s laid over it.
  private var lets: Bool { !isOn }
}

/// The top of it: the way out, what’s next, and everything else there is.
private struct OutBar: View {
  let ride: OutPart
  let face: OutPart.Face
  let more: () -> Void
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var tall

  private var isTurn: Bool { ride.pill?.now == true && ride.pill?.turn != nil }

  var body: some View {
    ZStack {
      if isTurn, let pill = ride.pill { card(pill).transition(still ? .opacity : .scale(scale: 0.7, anchor: .top).combined(with: .opacity)) } else { bar.transition(.opacity) }
    }
    .padding(.horizontal, 14)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isTurn)
  }

  private var bar: some View {
    HStack(spacing: 10) {
      if ride.state == .ready { OutCorner(glyph: "close", label: "Close") { native.press("leave") } } else { OutCorner(glyph: "down", label: "Leave this page. It goes on recording") { native.press("leave") } }
      Spacer(minLength: 0)
      middle
      Spacer(minLength: 0)
      if ride.more != nil { OutCorner(glyph: "gear", label: "Sensors and settings", act: more) } else { Color.clear.frame(width: 46, height: 46) }
    }
  }

  @ViewBuilder private var middle: some View {
    if let sports = ride.sports, ride.state == .ready { OutSports(sports: sports) } else if let pill = shown {
      HStack(spacing: 8) {
        if let glyph = pill.turn.map({ "turn:\($0)" }) ?? pill.glyph { Glyph(glyph, size: 20).foregroundStyle(pill.turn == nil ? AnyShapeStyle(Ink.main) : AnyShapeStyle(OutInk.power)) }
        Text(pill.text).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
        if let then = pill.then { Text(then).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .padding(.horizontal, 18)
      .frame(minHeight: 46)
      .glass(23)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(pill.said ?? pill.text)
    }
  }
  /// A climb and a part of a session say which one they are. A turn that’s soon comes first.
  private var shown: OutPart.Pill? {
    if ride.pill?.soon == true, ride.pill?.turn != nil { return ride.pill }
    if face == .climb, let climb = ride.climb { return OutPart.Pill(text: climb.title, glyph: "mountain") }
    if face == .session, let session = ride.session { return OutPart.Pill(text: session.title) }
    return ride.pill
  }

  private func card(_ pill: OutPart.Pill) -> some View {
    let isLow = tall == .compact
    return HStack(spacing: 18) {
      if let turn = pill.turn { Image(systemName: Glyph.symbol("turn:\(turn)")).font(.system(size: isLow ? 30 : 42, weight: .bold)) }
      OutNumber(value: pill.text, size: isLow ? 34 : 50)
    }
    .foregroundStyle(Glow.onAccent)
    .frame(maxWidth: isLow ? 340 : .infinity, minHeight: isLow ? 54 : 92)
    .background(Glow.go, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
    .shadow(color: Glow.hex(0xffad55).opacity(0.4), radius: 20, y: 6)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(pill.said ?? pill.text)
  }
}

/// Which it is: only the one that’s chosen has its word.
private struct OutSports: View {
  let sports: OutPart.Sports
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 0) {
      ForEach(sports.items) { sport in
        let isOn = sport.id == sports.on
        Button { native.press("sport", value: sport.id) } label: {
          HStack(spacing: 7) {
            Glyph(sport.glyph, size: 20)
            if isOn { Text(sport.label).font(.subheadline.weight(.semibold)).lineLimit(1).fixedSize() }
          }
          .foregroundStyle(isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft))
          .padding(.horizontal, 12)
          .frame(minWidth: 46, minHeight: 38)
          .background { if isOn { Capsule().fill(Ink.fill) } }
          .frame(minHeight: 46)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .accessibilityLabel(sport.label)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(.horizontal, 4)
    .glass(23, live: true)
    .animation(still ? nil : Animation.small, value: sports.on)
  }
}

/// The three round ones while it’s going, and one or two wide ones when it isn’t. Under what’s shown, or down the right of a phone that’s on its side.
private struct OutFoot: View {
  let ride: OutPart
  let faces: OutFaces
  /// How wide it is there. Nought: it’s upright.
  let side: CGFloat
  let lock: () -> Void
  let show: (OutPart.Face) -> Void
  let more: () -> Void
  @Environment(Native.self) private var native

  var body: some View {
    if side > 0 { column } else { row }
  }

  private var column: some View {
    VStack(spacing: 10) {
      if faces.all.count > 1 { dots }
      if ride.state == .on { rounds } else {
        ForEach(ride.acts) { OutWide(act: $0) }
        if let signs = ride.signs, !signs.isEmpty { OutSigns(signs: signs, isColumn: true, more: more) }
      }
    }
    .padding(.horizontal, 12)
    // (the corner’s button is over it)
    .padding(.top, 58)
    .padding(.bottom, 8)
    .frame(width: side)
    .frame(maxHeight: .infinity)
    .background(OutInk.panel.opacity(faces.on == .road ? 0.9 : 0).ignoresSafeArea(edges: [.trailing, .vertical]))
  }

  private var row: some View {
    VStack(spacing: 12) {
      if faces.all.count > 1 { dots }
      if ride.state == .on { rounds } else {
        HStack(spacing: 12) { ForEach(ride.acts) { OutWide(act: $0) } }
        if let signs = ride.signs, !signs.isEmpty { OutSigns(signs: signs, more: more) }
      }
    }
    .padding(.horizontal, 20)
    .padding(.top, 8)
    .padding(.bottom, 10)
    .frame(maxWidth: Room.widest)
  }

  private var dots: some View {
    HStack(spacing: 7) {
      ForEach(faces.all, id: \.self) { Capsule().fill(Ink.main).opacity($0 == faces.on ? 0.9 : 0.28).frame(width: $0 == faces.on ? 16 : 6, height: 6) }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("What’s shown")
    .accessibilityValue(Self.word(faces.on))
    .accessibilityAdjustableAction { way in
      var to = faces
      to.step(way == .increment ? 1 : -1)
      show(to.on)
    }
  }
  private static func word(_ face: OutPart.Face) -> String {
    switch face {
    case .session: "The session"
    case .climb: "The climb"
    case .road: "The road ahead"
    case .figures: "All the figures"
    }
  }

  @ViewBuilder private var rounds: some View {
    let isColumn = side > 0
    Group {
      if isColumn { VStack(spacing: 14) { three(54, 76) } } else { HStack(spacing: 30) { three(64, 92) } }
    }
    .sensoryFeedback(.impact, trigger: ride.more?.laps.count) { old, now in (now ?? 0) > (old ?? 0) }
  }
  @ViewBuilder private func three(_ small: CGFloat, _ large: CGFloat) -> some View {
    if let lap = ride.act("lap") { one(lap.glyph ?? "lap", lap.label, small) { native.press(lap) } } else { Color.clear.frame(width: small, height: small) }
    if let pause = ride.act("pause") {
      Button { native.press(pause) } label: {
        Image(systemName: Glyph.symbol(pause.glyph ?? "pause"))
          .font(.system(size: large * 0.37, weight: .bold))
          .foregroundStyle(Glow.onAccent)
          .frame(width: large, height: large)
          .background(Glow.go, in: Circle())
          .shadow(color: Glow.hex(0xffad55).opacity(0.34), radius: 18, y: 5)
          .contentShape(Circle())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel(pause.label)
    }
    one("lock", "Lock the screen", small, lock)
  }
  private func one(_ glyph: String, _ label: String, _ size: CGFloat, _ act: @escaping () -> Void) -> some View {
    Button(action: act) {
      Image(systemName: Glyph.symbol(glyph)).font(.system(size: 23, weight: .medium)).foregroundStyle(Ink.main).frame(width: size, height: size).background(Ink.fill, in: Circle()).contentShape(Circle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(label)
  }
}

/// What it can hear: where they are, and what they wear.
private struct OutSigns: View {
  let signs: [OutPart.Sign]
  /// One under another, where it’s narrow.
  var isColumn = false
  /// Where one’s added.
  let more: () -> Void
  @Environment(Native.self) private var native

  var body: some View {
    if isColumn { VStack(spacing: 2) { all } } else { HStack(spacing: 16) { all }.frame(minHeight: 28) }
  }
  private var all: some View {
    ForEach(signs) { sign in
      if let go = does(sign) { Button(action: go) { one(sign).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(Pressing()) } else { one(sign) }
    }
  }
  private func does(_ sign: OutPart.Sign) -> (() -> Void)? { sign.press.map { id in { native.press(id) } } ?? (sign.id == "sensors" ? more : nil) }
  private func one(_ sign: OutPart.Sign) -> some View {
    let waits = sign.waits == true, tone: OutPart.Tone? = sign.glyph == "heart" ? .heart : sign.glyph == "bolt" ? .power : nil
    return HStack(spacing: 6) {
      Glyph(sign.glyph, size: 16).foregroundStyle(OutInk.of(tone)).opacity(waits ? 0.5 : 1)
      Text(sign.text).font(.subheadline.weight(.medium)).foregroundStyle(waits ? Ink.soft : Ink.main).lineLimit(1).minimumScaleFactor(0.7)
    }
    .accessibilityElement(children: .combine)
  }
}
