import SwiftUI
import UniformTypeIdentifiers

/// A step of signing in, or a page that’s open to anybody: over the same lake as the way in’s first page (SignInPage.swift), with one thing to do on it. All of it is the web page’s own (app/src/native/way-page.ts):
/// its words, their order, and what each thing does. What’s typed is only ever in the field it’s typed in.
struct WayInPage: View {
  let paper: Paper
  let press: (Act) -> Void
  let type: (String, String?) -> Void
  @Environment(\.accessibilityReduceMotion) private var still

  private var frame: WayFrame { paper.way ?? WayFrame(kind: .step, step: paper.title) }

  var body: some View {
    let its: WayFrame = frame
    ZStack {
      WayStep(paper: paper, frame: its, press: press, type: type)
        .id(its.step)
        .transition(still ? .opacity : .asymmetric(insertion: .opacity.combined(with: .offset(x: 26)), removal: .opacity))
    }
    .background { SignInSky(scene: paper.scene, isDeep: true) }
    .environment(\.colorScheme, .dark)
    .environment(\.paperLook, .full)
    .foregroundStyle(.white)
    .animation(.easeInOut(duration: still ? 0.15 : 0.32), value: its.step)
    .onAppear {
      StatusWords.shared.use(white: true, by: "way in step")
      AccessibilityNotification.ScreenChanged().post()
    }
    .onDisappear { StatusWords.shared.use(white: false, by: "way in step") }
    .onChange(of: its.step) { _, _ in AccessibilityNotification.ScreenChanged().post() }
    .accessibilityIdentifier("way-in")
  }
}

private struct WayStep: View {
  let paper: Paper
  let frame: WayFrame
  let press: (Act) -> Void
  let type: (String, String?) -> Void
  @Environment(\.dynamicTypeSize) private var size

  private var isLarge: Bool { size.isAccessibilitySize }
  /// There’s nothing on it yet but what it’s called.
  private var isBare: Bool { paper.waiting == true && paper.wayParts.isEmpty && (frame.foot ?? []).allSatisfy { $0.kind != .go } }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        heading
        if frame.kind == .words { LongWords(parts: paper.wayParts, press: press) } else {
          WayParts(parts: paper.wayParts, isWorking: paper.waiting == true, press: press, type: type)
        }
        if isBare { WayWaits() }
        // (the largest words leave no room for what’s always there)
        if isLarge { foot }
      }
      .frame(maxWidth: 460, alignment: .leading)
      .frame(maxWidth: .infinity)
      .padding(.horizontal, 24)
      .padding(.top, 10)
      .padding(.bottom, 24)
    }
    .scrollBounceBehavior(.basedOnSize)
    .scrollDismissesKeyboard(.interactively)
    .safeAreaInset(edge: .top, spacing: 0) { top }
    .safeAreaInset(edge: .bottom, spacing: 0) { if !isLarge { foot.padding(.horizontal, 24).padding(.bottom, 8).frame(maxWidth: 508).frame(maxWidth: .infinity).background { WayShade() } } }
    .simultaneousGesture(pull)
    .accessibilityAction(.escape) { if let back = frame.back { press(back) } }
  }

  @ViewBuilder private var top: some View {
    HStack {
      if let back = frame.back {
        Button { press(back) } label: {
          Image(systemName: Glyph.symbol(back.label == "Close" ? "close" : "back")).font(.body.weight(.semibold)).dynamicTypeSize(...DynamicTypeSize.xxxLarge).frame(width: 48, height: 48).glass(24, live: true)
        }
        .buttonStyle(Pressing())
        .accessibilityLabel(back.label)
      }
      Spacer(minLength: 0)
    }
    .frame(minHeight: frame.back == nil ? 12 : 48)
    .padding(.horizontal, 16)
    .padding(.top, 4)
  }

  private var heading: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(paper.title).font(.largeTitle.weight(.bold)).tracking(-0.4).accessibilityAddTraits(.isHeader)
      if let says = paper.says { Text(says).font(.body).foregroundStyle(.white.opacity(0.9)) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .modifier(WayShadow())
  }

  @ViewBuilder private var foot: some View {
    let acts: [Act] = frame.foot ?? [], links: [Act] = frame.links ?? []
    if !acts.isEmpty || !links.isEmpty {
      VStack(spacing: 10) {
        WayButtons(acts: acts, isWorking: paper.waiting == true, press: press)
        if !links.isEmpty { WayLinks(acts: links, press: press) }
      }
      .padding(.top, 12)
    }
  }

  /// From the left edge, as anything’s gone back from.
  private var pull: some Gesture {
    DragGesture(minimumDistance: 24, coordinateSpace: .global).onEnded { its in
      guard let back = frame.back, its.startLocation.x < 28, its.translation.width > 90, abs(its.translation.height) < 80 else { return }
      press(back)
    }
  }
}

/// What’s on one of them, in its order.
struct WayParts: View {
  let parts: [Part]
  let isWorking: Bool
  let press: (Act) -> Void
  let type: (String, String?) -> Void

  var body: some View {
    ForEach(parts, id: \.id) { part in
      switch part.what {
      case .input(let its): WayField(id: part.id, part: its, tell: type)
      case .choose(let its): WayChoose(part: its) { type(part.id, $0) }
      case .acts(let its): WayActs(acts: its.acts, isWorking: isWorking, press: press)
      case .list(let its): WayRows(part: its) { press(Act(id: $0, label: "")) }
      default: WayWords(part: part, press: press)
      }
    }
  }
}

/// What’s only to be read, or copied.
struct WayWords: View {
  let part: Part
  let press: (Act) -> Void

  var body: some View {
    switch part.what {
    case .say(let its): WaySay(part: its)
    case .head(let its): Text(its.text).font(.title3.weight(.bold)).accessibilityAddTraits(.isHeader).padding(.top, 8).modifier(WayShadow())
    case .note(let its): WayNote(part: its, press: press)
    case .code(let its): WayCopy(label: its.label, text: its.text, hint: its.hint, isSecret: false, isBrief: its.brief == true)
    case .way(let its): WayMoreView(part: its)
    default: EmptyView()
    }
  }
}

/// What came with these pages.
struct WayMoreView: View {
  let part: WayMore

  var body: some View {
    switch part {
    case .frame: EmptyView()
    case .code(let its): WayPicture(code: its)
    case .loud(let its): WayLoudView(part: its)
    case .secret(let its): WayCopy(label: its.label, text: its.text, hint: its.hint, isSecret: true, isBrief: true)
    case .verdict(let its): WayVerdictView(part: its)
    case .told(let its): WayToldView(part: its)
    }
  }
}

// MARK: - Words

private struct WaySay: View {
  let part: SayPart

  private var ink: Color {
    switch part.tone {
    case .bad: return Color(red: 1, green: 0.73, blue: 0.69)
    case .good: return Color(red: 0.62, green: 0.94, blue: 0.72)
    case nil: return .white.opacity(part.quiet == true ? 0.8 : 0.94)
    }
  }

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      if let dot = part.dot { Text(dot).font(.body.weight(.semibold)).monospacedDigit().accessibilityHidden(true, isEnabled: dot == "•") }
      Text(part.text).font(part.strong == true ? .title3.weight(.semibold) : part.quiet == true ? .subheadline : .body)
    }
    .foregroundStyle(ink)
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .combine)
    .modifier(WayShadow())
  }
}

private struct WayNote: View {
  let part: NotePart
  let press: (Act) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        if part.bad == true { Image(systemName: Glyph.symbol("alert")).font(.body.weight(.semibold)).foregroundStyle(Glow.accent).accessibilityHidden(true) }
        Text(part.text).font(.callout.weight(.medium))
      }
      if let acts = part.acts, !acts.isEmpty { WayLinks(acts: acts, press: press) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .padding(14)
    .card(18)
    .onAppear { said(part.text) }
    .onChange(of: part.text) { _, now in said(now) }
  }
  private func said(_ text: String) { AccessibilityNotification.Announcement(text).post() }
}

private struct WayLoudView: View {
  let part: WayLoud

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(part.label).font(.subheadline).foregroundStyle(Ink.soft)
      Text(part.text).font(.system(.largeTitle, design: .rounded).weight(.bold)).monospacedDigit().tracking(1).foregroundStyle(Ink.main)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .padding(18)
    .card(22)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.label)
    .accessibilityValue(part.text.contains(where: \.isNumber) ? WayTyping.spelled(part.text) : part.text)
  }
}

private struct WayVerdictView: View {
  let part: WayVerdict

  private var glyph: String {
    switch part.state {
    case .fine: return "check"
    case .trouble, .down: return "alert"
    case .some: return "clock"
    case .works: return "gear"
    case .unknown: return "minus"
    }
  }
  private var ink: Color { part.state == .fine ? Glow.on : part.state == .down || part.state == .trouble ? Glow.coral : Glow.gold }

  var body: some View {
    HStack(alignment: .top, spacing: 14) {
      Image(systemName: Glyph.symbol(glyph)).font(.title3.weight(.bold)).dynamicTypeSize(...DynamicTypeSize.xxxLarge).foregroundStyle(Glow.onAccent).frame(width: 46, height: 46).background(ink, in: Circle()).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 4) {
        Text(part.title).font(.title3.weight(.bold)).foregroundStyle(Ink.main)
        if let text = part.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    .padding(16)
    .card(22)
    .accessibilityElement(children: .combine)
  }
}

private struct WayToldView: View {
  let part: WayTold

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(part.items) { its in
        VStack(alignment: .leading, spacing: 4) {
          Text(its.title).font(.headline).foregroundStyle(Ink.main)
          Text(its.text).font(.body).foregroundStyle(Ink.main)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(16)
        .accessibilityElement(children: .combine)
        if its.id != part.items.last?.id { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, 16) }
      }
    }
    .card(22)
  }
}

// MARK: - A code, and a key

/// Dark on white whatever the hour, with the white all round it that a camera needs.
private struct WayPicture: View {
  let code: WayCode

  var body: some View {
    let runs: [(x: Int, y: Int, long: Int)] = code.runs, wide: Int = code.rows.count + 8
    Canvas { draw, size in
      let one: CGFloat = size.width / CGFloat(wide)
      var path = Path()
      for run in runs { path.addRect(CGRect(x: CGFloat(run.x + 4) * one, y: CGFloat(run.y + 4) * one, width: CGFloat(run.long) * one, height: one)) }
      // (no hair of light between one line and the next)
      draw.fill(path, with: .color(.black), style: FillStyle(antialiased: false))
    }
    .aspectRatio(1, contentMode: .fit)
    .frame(maxWidth: 300)
    .background(Color.white)
    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(code.says)
    .accessibilityAddTraits(.isImage)
  }
}

/// Something to be copied exactly. A key that opens the account is covered as soon as InFlite isn’t what’s being looked at, so that it isn’t in the picture of it among the apps; and it’s copied for this iPhone and ten minutes only.
private struct WayCopy: View {
  let label: String
  let text: String
  let hint: String?
  let isSecret: Bool
  let isBrief: Bool
  @State private var copied = 0
  @Environment(\.scenePhase) private var phase
  private static let brief: TimeInterval = 10 * 60

  private var isCovered: Bool { isSecret && phase != .active }
  private var says: String { copied == 0 ? "Copy" : isBrief ? "Copied for ten minutes" : "Copied" }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
      Text(text)
        .font(.system(isSecret ? .title3 : .callout, design: .monospaced).weight(isSecret ? .semibold : .regular))
        .lineSpacing(isSecret ? 6 : 2)
        .foregroundStyle(Ink.main)
        .opacity(isCovered ? 0 : 1)
        .fixedSize(horizontal: false, vertical: true)
        .privacySensitive(isSecret)
        .accessibilityLabel(label)
        .accessibilityValue(isSecret ? WayTyping.spelled(text) : text)
      Button {
        copy()
        copied += 1
      } label: {
        Text(says).font(.body.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, minHeight: 48).background(Ink.fill, in: Capsule()).contentShape(Capsule())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel(copied == 0 ? "Copy: \(label)" : says)
      .sensoryFeedback(.success, trigger: copied) { _, now in now > 0 }
      if let hint { Text(hint).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
    }
    .padding(18)
    .frame(maxWidth: .infinity, alignment: .leading)
    .card(22)
    // (another one in its place hasn’t been copied)
    .onChange(of: text) { _, _ in copied = 0 }
  }

  private func copy() {
    var options: [UIPasteboard.OptionsKey: Any] = [:]
    if isBrief { options[.expirationDate] = Date().addingTimeInterval(Self.brief) }
    if isSecret { options[.localOnly] = true }
    UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: text]], options: options)
  }
}

// MARK: - To press

/// A few ways on, or what’s said yes to, a line each.
private struct WayRows: View {
  let part: ListPart
  let press: (String) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { Text(title).font(.headline).accessibilityAddTraits(.isHeader).modifier(WayShadow()) }
      VStack(spacing: 0) {
        ForEach(part.rows) { row in
          WayRow(row: row, press: press)
          if row.id != part.rows.last?.id { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, row.glyph == nil ? 16 : 54) }
        }
      }
      .card(22)
    }
  }
}

private struct WayRow: View {
  let row: PaperRow
  let press: (String) -> Void
  @Environment(\.dynamicTypeSize) private var size

  private var does: String? { row.tick?.id ?? row.press }
  private var isOff: Bool { row.off == true || row.tick?.off == true }
  private var isOn: Bool { row.tick?.on ?? row.chosen ?? false }
  private var isChoice: Bool { row.tick != nil || row.chosen != nil }

  var body: some View {
    if let does {
      Button { press(does) } label: { inside }
        .buttonStyle(Pressing())
        .disabled(isOff)
        .opacity(isOff ? 0.55 : 1)
        .accessibilityAddTraits(isChoice && isOn ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: isOn)
    } else { inside.accessibilityElement(children: .combine) }
  }

  private var inside: some View {
    HStack(spacing: 12) {
      if row.tick != nil { mark("checkmark.square.fill", "square") }
      if let glyph = row.glyph { Image(systemName: Glyph.symbol(glyph)).font(.body.weight(.medium)).foregroundStyle(Glow.accent).frame(minWidth: 26).accessibilityHidden(true) }
      VStack(alignment: .leading, spacing: 3) {
        Text(row.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        if size.isAccessibilitySize, let end = row.end { Text(end).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      if !size.isAccessibilitySize, let end = row.end { Text(end).font(.subheadline).foregroundStyle(Ink.soft) }
      if row.chosen != nil { mark("checkmark.circle.fill", "circle") } else if row.tick == nil, row.press != nil { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft).accessibilityHidden(true) }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
    .contentShape(Rectangle())
  }
  private func mark(_ on: String, _ off: String) -> some View {
    Image(systemName: isOn ? on : off).font(.title3).foregroundStyle(isOn ? AnyShapeStyle(Glow.accent) : AnyShapeStyle(Ink.soft)).frame(minWidth: 26).accessibilityHidden(true)
  }
}

/// One answer of a few, each as big as a thumb.
private struct WayChoose: View {
  let part: ChoosePart
  let pick: (String) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { Text(title).font(.headline).modifier(WayShadow()) }
      VStack(spacing: 0) {
        ForEach(part.items) { its in
          WayRow(row: PaperRow(id: its.id, title: its.label, glyph: its.glyph, chosen: its.id == part.on, press: its.id), press: pick)
          if its.id != part.items.last?.id { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, 16) }
        }
      }
      .card(22)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
  }
}

private struct WayActs: View {
  let acts: [Act]
  let isWorking: Bool
  let press: (Act) -> Void

  var body: some View {
    let loud: [Act] = acts.filter { $0.kind != .plain }, quiet: [Act] = acts.filter { $0.kind == .plain }
    VStack(spacing: 10) {
      WayButtons(acts: loud, isWorking: isWorking, press: press)
      if !quiet.isEmpty { WayLinks(acts: quiet, press: press) }
    }
  }
}

/// Each is known by where it is and not by what it says: “Get back in” is the same button once it’s “Getting you back in”, and whoever’s on it with VoiceOver stays on it.
struct WayButtons: View {
  let acts: [Act]
  let isWorking: Bool
  let press: (Act) -> Void

  var body: some View {
    ForEach(acts.indices, id: \.self) { at in
      if acts.indices.contains(at) { one(acts[at]) }
    }
  }
  private func one(_ act: Act) -> some View { WayButton(act: act, isWorking: isWorking && act.kind == .go) { press(act) } }
}

/// The quieter ones, in words: side by side where there’s room.
struct WayLinks: View {
  let acts: [Act]
  let press: (Act) -> Void

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 2) { ForEach(acts) { link($0) } }
      VStack(alignment: .leading, spacing: 0) { ForEach(acts) { link($0) } }
    }
    .frame(maxWidth: .infinity)
  }
  private func link(_ act: Act) -> some View {
    Button { press(act) } label: {
      Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(act.kind == .danger ? Color(red: 1, green: 0.73, blue: 0.69) : Glow.accent).multilineTextAlignment(.leading).padding(.horizontal, 10).frame(minHeight: 44).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
  }
}

/// The one that stands out is the colour of the sun going down; the rest are glass.
struct WayButton: View {
  let act: Act
  let isWorking: Bool
  let press: () -> Void

  private var isMain: Bool { act.kind == .go }
  private var isOff: Bool { act.off == true }
  private var ink: Color { isMain ? Glow.onAccent : act.kind == .danger ? Color(red: 1, green: 0.73, blue: 0.69) : .white }

  var body: some View {
    Button {
      UIImpactFeedbackGenerator(style: isMain ? .medium : .light).impactOccurred()
      press()
    } label: {
      if isMain { inside.background(Glow.go, in: Capsule()).contentShape(Capsule()) } else if act.kind == .plain { inside.contentShape(Rectangle()) } else { inside.glass(26, live: true) }
    }
    .buttonStyle(Pressing())
    .disabled(isOff)
    // (one that’s being done stays as bright as it was)
    .opacity(isOff && !isWorking ? 0.5 : 1)
  }

  private var inside: some View {
    HStack(spacing: 10) {
      if isWorking { ProgressView().tint(ink) }
      Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.center)
    }
    .foregroundStyle(ink)
    .padding(.horizontal, 18)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, minHeight: isMain ? 56 : 52)
  }
}

// MARK: - Nothing yet

/// It’s on its way: nothing for a moment, then that it’s slow, and then something to press.
private struct WayWaits: View {
  @State private var late = 0

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        ProgressView().tint(.white)
        if late > 0 { Text("Still on its way. The connection’s slow.").font(.body).transition(.opacity) }
      }
      if late > 1 { WayButton(act: Act(id: "again", label: "Try again"), isWorking: false) { Stage.shared.again() } }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.top, 8)
    .animation(.easeInOut(duration: 0.2), value: late)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("On its way")
    .task {
      try? await Task.sleep(nanoseconds: UInt64(LateSums.slow * 1_000_000_000))
      if Task.isCancelled { return }
      late = 1
      try? await Task.sleep(nanoseconds: UInt64((LateSums.late - LateSums.slow) * 1_000_000_000))
      if !Task.isCancelled { late = 2 }
    }
  }
}

// MARK: - What’s behind

/// So that words over the lake can be read whatever’s under them.
struct WayShadow: ViewModifier {
  func body(content: Content) -> some View { content.shadow(color: LateInk.shade.opacity(0.5), radius: 8, y: 1) }
}

/// Under what’s always at the foot: what’s scrolled goes away behind it.
private struct WayShade: View {
  var body: some View {
    LinearGradient(stops: [.init(color: LateInk.shade.opacity(0), location: 0), .init(color: LateInk.shade.opacity(0.9), location: 0.3), .init(color: LateInk.shade.opacity(0.94), location: 1)], startPoint: .top, endPoint: .bottom)
      .padding(.top, -14)
      .ignoresSafeArea()
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}
