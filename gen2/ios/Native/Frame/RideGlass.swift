import SwiftUI
import UIKit

/// What the page last said is over a ride, and whether it’s really on the screen. The page hides the engine’s own words and buttons only while this says so, and says it all again each second.
@MainActor @Observable final class RideGlassState {
  static let shared = RideGlassState()

  private(set) var over: RideOver?
  @ObservationIgnored private var said: Date?
  @ObservationIgnored private var goes: Task<Void, Never>?
  /// It’s drawn, and nothing’s in front.
  @ObservationIgnored var isSeen = false

  func say(_ now: RideOver?) -> Bool {
    goes?.cancel()
    said = now == nil ? nil : Date()
    if over != now { over = now }
    guard now != nil else { return false }
    goes = Task { [weak self] in
      try? await Task.sleep(nanoseconds: UInt64(RideOverSums.good * 1_000_000_000))
      guard !Task.isCancelled, let self, !RideOverSums.isGood(since: self.said, now: Date()) else { return }
      self.over = nil
    }
    return isSeen && UIApplication.shared.applicationState == .active
  }
}

/// The app’s own figures and buttons over the 3D world, which is all that the page draws under them. They’re where the app’s own ride page has them (Ride/OutPage.swift): the figures on a dark panel with the road ahead as its top edge, lap, pause and the map
/// at the foot of it, and everything else in the top right corner. What’s between them isn’t touched here: a finger there turns the engine’s own picture, as ever.
struct RideGlass: View {
  let over: RideOver
  let press: (String, String?) -> Void
  @State private var opens = false
  @State private var at: Double?
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var tall

  /// How much of it there’s room for: on a small phone, on its side, or with large words, the figures give way before anything that’s pressed does.
  private enum Amount { case all, some, few, least }
  /// The world’s out of doors and may be snow or noon, and it’s the phone that’s on the bars in a dark room: so it’s night on here, whatever the phone is.
  private static let night = Glow.hex(RideOverSums.night)

  private var foot: RideFoot { RideFoot(over) }
  private var isSideways: Bool { tall == .compact }

  var body: some View {
    Group { if isSideways { halves } else { upright } }
      // (larger than this, and there’d be no road to be seen: each says itself too)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .background(alignment: .top) { if !isSideways { dusk } }
      .environment(\.colorScheme, .dark)
      .foregroundStyle(Ink.main)
      .animation(still ? nil : .smooth(duration: 0.25), value: over.told)
      .animation(still ? nil : .smooth(duration: 0.25), value: over.ways == nil)
      .onChange(of: over.told, initial: true) { _, now in if let now { AccessibilityNotification.Announcement(now).post() } }
      .onAppear {
        RideGlassState.shared.isSeen = true
        StatusWords.shared.use(white: true, by: "ride")
        #if DEBUG
          // (`…-more`, `…-who`: with that open, for its picture)
          let name: String = UserDefaults.standard.string(forKey: "IFGallery") ?? ""
          if name.hasPrefix("ride-glass"), name.hasSuffix("-more") || name.hasSuffix("-who") { opens = true }
        #endif
      }
      .onDisappear {
        RideGlassState.shared.isSeen = false
        StatusWords.shared.use(white: false, by: "ride")
      }
      .sheet(isPresented: $opens) { RideGlassMore(over: RideGlassState.shared.over ?? over, press: press).presentationDetents([.medium, .large]) }
  }

  /// Under iOS’s own words, which are white on any sky.
  private var dusk: some View {
    let dark = Self.night.opacity(RideOverSums.plate), clear = Self.night.opacity(0)
    return LinearGradient(stops: [Gradient.Stop(color: dark, location: 0), Gradient.Stop(color: dark, location: 0.5), Gradient.Stop(color: clear, location: 1)], startPoint: .top, endPoint: .bottom)
      .frame(height: 50)
      .ignoresSafeArea(edges: .top)
      .allowsHitTesting(false)
  }

  // MARK: - Upright

  private var upright: some View {
    ViewThatFits(in: .vertical) {
      column(.all)
      column(.some)
      column(.few)
      column(.least)
    }
    // (with no room even for the least of it, it’s the top that goes: what stops the ride is at the foot)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
  }
  private func column(_ amount: Amount) -> some View {
    VStack(spacing: 0) {
      world(amount)
        .padding(.horizontal, 14)
        .padding(.top, 6)
        .frame(maxWidth: Room.widest)
      panel(amount)
    }
  }
  /// What’s over the world itself.
  private func world(_ amount: Amount) -> some View {
    VStack(spacing: 10) {
      HStack(alignment: .top, spacing: 10) {
        name
        Spacer(minLength: 0)
        corner
      }
      if let told = over.told { note(told).transition(.opacity) }
      if amount != .least, let step = over.step { part(step) }
      Spacer(minLength: 0)
      if let ways = over.ways { junction(ways, isShort: !isFull(amount)) }
    }
  }
  private func panel(_ amount: Amount) -> some View {
    let hills: OutRidge? = amount == .all ? ridge : nil, corner: CGFloat = hills == nil ? 28 : 0
    return VStack(spacing: 0) {
      if let hills { OutRidgeView(ridge: hills, tall: 44) } else { Color.clear.frame(height: 10) }
      VStack(alignment: .leading, spacing: 12) {
        figures(amount)
        if let dial = over.dial { turn(dial) }
        if let slide = over.slide { along(slide) }
        pressed(64, 92).frame(maxWidth: .infinity)
      }
      .padding(.horizontal, 22)
      .padding(.top, hills == nil ? 18 : 0)
      .padding(.bottom, 10)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
      .background(UnevenRoundedRectangle(topLeadingRadius: corner, topTrailingRadius: corner, style: .continuous).fill(Self.night).ignoresSafeArea(edges: .bottom))
    }
  }
  private var ridge: OutRidge? { over.ahead.flatMap { OutRidge(RideOverSums.hills($0.points)) } }

  // MARK: - On its side

  /// The figures down the left and what’s pressed down the right, as on the app’s own ride page, and the world between them.
  private var halves: some View {
    HStack(spacing: 0) {
      if over.main != nil || over.slide != nil || over.dial != nil {
        ViewThatFits(in: .vertical) {
          left(.all)
          left(.some)
          left(.few)
          ScrollView { left(.few) }.scrollIndicators(.hidden)
        }
        .frame(width: 272)
        .frame(maxHeight: .infinity, alignment: .bottom)
        .background(Self.night.ignoresSafeArea(edges: [.leading, .vertical]))
      }
      VStack(spacing: 10) {
        name.frame(maxWidth: .infinity, alignment: .leading)
        if let told = over.told { note(told).transition(.opacity) }
        if let step = over.step { part(step) }
        Spacer(minLength: 0)
        if let ways = over.ways { junction(ways, isShort: true) }
      }
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity)
      VStack(spacing: 14) {
        corner
        Spacer(minLength: 0)
        pressed(54, 76)
        Spacer(minLength: 0)
      }
      .padding(.vertical, 8)
      .frame(width: foot.wides.isEmpty ? 112 : 176)
      .background(Self.night.opacity(0.9).ignoresSafeArea(edges: [.trailing, .vertical]))
    }
  }
  private func left(_ amount: Amount) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      figures(amount)
      if let dial = over.dial { turn(dial) }
      if let slide = over.slide { along(slide) }
    }
    .padding(.horizontal, 18)
    .padding(.vertical, 12)
  }

  // MARK: - Over the world

  private var name: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Text(over.place).font(.body.weight(.semibold)).lineLimit(1)
      if let says = over.says { Text(says).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).lineLimit(1).layoutPriority(1) }
    }
    .minimumScaleFactor(0.8)
    .padding(.horizontal, 18)
    .frame(minHeight: 46)
    .modifier(RidePlate(corner: 23))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
  @ViewBuilder private var corner: some View {
    if !foot.more.isEmpty || over.choose != nil {
      Button { opens = true } label: { Glyph("gear", size: 20).frame(width: 46, height: 46).modifier(RidePlate(corner: 23, live: true)).contentShape(Circle()) }
        .buttonStyle(Pressing())
        .accessibilityLabel("More")
    }
  }

  private func note(_ told: String) -> some View {
    Text(told).font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .modifier(RidePlate(corner: 22))
  }

  private func part(_ step: RideOver.Step) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline) {
        Text(step.title)
        Spacer(minLength: 8)
        Text(step.left).monospacedDigit().layoutPriority(1)
      }
      .font(.headline)
      if let next = step.next { Text(next).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .padding(.horizontal, 18)
    .padding(.vertical, 12)
    .modifier(RidePlate(corner: 22))
    .accessibilityElement(children: .combine)
  }

  private func junction(_ ways: RideOver.Ways, isShort: Bool) -> some View {
    VStack(spacing: 8) {
      Text(ways.title).font(.subheadline.weight(.semibold)).padding(.horizontal, 14).padding(.vertical, 6).modifier(RidePlate(corner: 16)).accessibilityAddTraits(.isHeader)
      ForEach(ways.items) { way in
        Button { press(way.id, nil) } label: {
          HStack(spacing: 12) {
            Image(systemName: way.turn == "left" ? "arrow.turn.up.left" : way.turn == "right" ? "arrow.turn.up.right" : "arrow.up").font(.title3.weight(.semibold)).frame(width: 30).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
              Text(way.label).font(.headline).lineLimit(2)
              if !isShort, !way.says.isEmpty { Text(way.says).font(.footnote).foregroundStyle(Ink.soft).lineLimit(2) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if way.on == true { Image(systemName: "checkmark").font(.headline).foregroundStyle(Glow.accent).accessibilityHidden(true) }
          }
          .padding(.horizontal, 16)
          .padding(.vertical, 8)
          .frame(maxWidth: .infinity, minHeight: isShort ? 48 : 56)
          .modifier(RidePlate(corner: 22, live: true))
        }
        .buttonStyle(Pressing())
        .accessibilityAddTraits(way.on == true ? .isSelected : [])
      }
    }
  }

  // MARK: - On the panel

  @ViewBuilder private func figures(_ amount: Amount) -> some View {
    let all = RideOverFigures(over)
    if let main = over.main {
      if isFull(amount), all.slope != nil || over.ahead != nil { road(all.slope) }
      HStack(alignment: .lastTextBaseline, spacing: 8) {
        HStack(alignment: .lastTextBaseline, spacing: 7) {
          OutNumber(value: main.value, size: large(amount), least: 0.4)
          if let zone = main.zone { Circle().fill(FitsInk.zone(zone)).frame(width: 9, height: 9) }
          // (a dash isn’t so many watts)
          Text(all.isLost ? main.said : main.unit).font(.body).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(main.said)
        Spacer(minLength: 4)
        VStack(alignment: .trailing, spacing: 2) { ForEach(all.side) { beside($0) } }
          .fixedSize()
          .alignmentGuide(.lastTextBaseline) { $0[.bottom] - 6 }
      }
      if isFull(amount), !all.cells.isEmpty { HStack(alignment: .top, spacing: 12) { ForEach(all.cells) { cell($0) } } }
    }
  }
  /// Whether it’s more than the one large figure and what’s pressed.
  private func isFull(_ amount: Amount) -> Bool { amount == .all || amount == .some }
  private func large(_ amount: Amount) -> CGFloat {
    switch amount {
    case .all: min(88, 76 * scale)
    case .some: min(68, 58 * scale)
    case .few, .least: min(52, 46 * scale)
    }
  }
  private func road(_ slope: RideOver.Figure?) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      if let ahead = over.ahead {
        Text("\(ahead.value), \(ahead.detail)").foregroundStyle(Ink.soft).lineLimit(2)
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityLabel(ahead.said)
      }
      if let slope { Text(slope.value).fontWeight(.semibold).monospacedDigit().lineLimit(1).layoutPriority(1).accessibilityLabel(slope.said) }
    }
    .font(.subheadline)
  }
  private func beside(_ fig: RideOver.Figure) -> some View {
    HStack(alignment: .lastTextBaseline, spacing: 5) {
      OutNumber(value: fig.value, size: min(30, 26 * scale))
      // (so many minutes needs no word to say so)
      if fig.id != "time" { Text(fig.unit).font(.footnote).foregroundStyle(Ink.soft).lineLimit(1) }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(fig.said)
  }
  private func cell(_ fig: RideOver.Figure) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      OutNumber(value: fig.value, size: min(32, 27 * scale)).foregroundStyle(fig.heart == true ? AnyShapeStyle(OutInk.heart) : AnyShapeStyle(Ink.main))
      Text(fig.unit).font(.footnote).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(fig.said)
  }

  private func turn(_ dial: RideOver.Dial) -> some View {
    HStack(spacing: 8) {
      nudge(dial.less, "minus", dial.label)
      VStack(spacing: 0) {
        if !dial.value.isEmpty { Text(dial.value).font(.headline).monospacedDigit() }
        Text(dial.label).font(.footnote).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
      }
      .frame(maxWidth: .infinity)
      .accessibilityElement(children: .combine)
      nudge(dial.more, "plus", dial.label)
    }
  }
  private func nudge(_ act: Act, _ sign: String, _ what: String) -> some View {
    Button { press(act.id, nil) } label: {
      Image(systemName: sign).font(.title3.weight(.semibold)).frame(width: 64, height: 46).background(Ink.fill, in: Capsule()).contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityLabel("\(act.label): \(what)")
  }

  /// It stays where the finger has it, and the picture follows.
  private func along(_ slide: RideOver.Slide) -> some View {
    Slider(
      value: Binding(get: { min(slide.to, at ?? slide.value) }, set: { now in
        at = now
        press(slide.id, String(now))
      }), in: 0...max(1, slide.to)
    ) { Text(slide.label) } onEditingChanged: { held in if !held { at = nil } }
    .tint(Glow.accent)
    .frame(minHeight: 44)
    .accessibilityValue(slide.said)
  }

  // MARK: - What’s pressed

  /// Three round ones that never change places, or one or two wide ones with their words.
  @ViewBuilder private func pressed(_ small: CGFloat, _ large: CGFloat) -> some View {
    let foot: RideFoot = self.foot
    if let middle = foot.middle {
      let gap: CGFloat = isSideways ? 14 : 30
      let line = isSideways ? AnyLayout(VStackLayout(spacing: gap)) : AnyLayout(HStackLayout(spacing: gap))
      line {
        round(foot.left, small)
        Button { press(middle.id, nil) } label: {
          Image(systemName: Glyph.symbol(middle.glyph ?? "pause"))
            .font(.system(size: large * 0.37, weight: .bold))
            .foregroundStyle(Glow.onAccent)
            .frame(width: large, height: large)
            .background(Glow.go, in: Circle())
            .shadow(color: Glow.hex(0xffad55).opacity(0.34), radius: 18, y: 5)
            .contentShape(Circle())
        }
        .buttonStyle(Pressing())
        .disabled(middle.off == true)
        .accessibilityLabel(middle.label)
        round(foot.right, small)
      }
    } else {
      let line = isSideways ? AnyLayout(VStackLayout(spacing: 12)) : AnyLayout(HStackLayout(spacing: 12))
      line { ForEach(foot.wides) { wide($0) } }
        .padding(.horizontal, isSideways ? 12 : 0)
    }
  }
  @ViewBuilder private func round(_ act: Act?, _ size: CGFloat) -> some View {
    if let act {
      Button { press(act.id, nil) } label: {
        Image(systemName: Glyph.symbol(act.glyph ?? "more")).font(.system(size: 23, weight: .medium)).frame(width: size, height: size).background(Ink.fill, in: Circle()).contentShape(Circle())
      }
      .buttonStyle(Pressing())
      .disabled(act.off == true)
      .opacity(act.off == true ? 0.5 : 1)
      .accessibilityLabel(act.label)
    } else { Color.clear.frame(width: size, height: size).accessibilityHidden(true) }
  }
  private func wide(_ act: Act) -> some View {
    let isGo = act.kind == .go
    return Button { press(act.id, nil) } label: {
      HStack(spacing: 10) {
        if let glyph = act.glyph { Glyph(glyph, size: 20) }
        Text(act.label).font(.title3.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
      }
      .foregroundStyle(isGo ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 18)
      .frame(maxWidth: .infinity, minHeight: 64)
      .background(isGo ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.6 : 1)
  }
}

/// Glass with enough of the night in it for its words to be read over noon and snow (RideOverSums.plate).
private struct RidePlate: ViewModifier {
  let corner: CGFloat
  var live = false

  func body(content: Content) -> some View {
    content
      .background(Glow.hex(RideOverSums.night).opacity(RideOverSums.plate), in: RoundedRectangle(cornerRadius: corner, style: .continuous))
      .glass(corner, live: live)
  }
}

/// Everything else that can be done during it. It shuts as one’s pressed, so that what it did is seen.
private struct RideGlassMore: View {
  let over: RideOver
  let press: (String, String?) -> Void
  @State private var isWho = Self.startsAtWho
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      List {
        ForEach(over.choose ?? []) { RideGlassPick(one: $0, press: press) }
        ForEach(RideFoot(over).more) { act in
          Button { pressed(act) } label: { RideGlassRow(act: act, opens: act.id == RideOverSums.who) }
            .foregroundStyle(.primary)
            .disabled(act.off == true)
            .accessibilityAddTraits(act.on == true ? .isSelected : [])
        }
      }
      .navigationTitle("More")
      .navigationBarTitleDisplayMode(.inline)
      .navigationDestination(isPresented: $isWho) { RideGlassWho(title: whoTitle, press: press) { dismiss() } }
      .modifier(RideGlassBar(over: over, press: press) { dismiss() })
    }
    .environment(\.colorScheme, .dark)
    .preferredColorScheme(.dark)
  }

  private static var startsAtWho: Bool {
    #if DEBUG
      return UserDefaults.standard.string(forKey: "IFGallery")?.hasSuffix("-who") == true
    #else
      return false
    #endif
  }
  private var whoTitle: String { over.more.first { $0.id == RideOverSums.who }?.label ?? "Who’s on the road" }
  private func pressed(_ act: Act) {
    if act.id == RideOverSums.who {
      press(act.id, "yes")
      isWho = true
      return
    }
    dismiss()
    press(act.id, nil)
  }
}

/// It can be stopped from any page of the sheet too, as its own button is under it.
private struct RideGlassBar: ViewModifier {
  let over: RideOver?
  let press: (String, String?) -> Void
  let done: () -> Void

  private var pause: Act? { over?.kind == .ride ? over?.acts.first { $0.id == "pause" } : nil }

  func body(content: Content) -> some View {
    content.toolbar {
      ToolbarItem(placement: .primaryAction) { Button("Done", action: done) }
      if let pause {
        ToolbarItem(placement: .bottomBar) {
          Button {
            done()
            press(pause.id, nil)
          } label: { Label(pause.label, systemImage: Glyph.symbol("pause")).labelStyle(.titleAndIcon).frame(minHeight: 44) }
        }
      }
    }
  }
}

private struct RideGlassRow: View {
  let act: Act
  let opens: Bool

  var body: some View {
    HStack {
      Text(act.label)
      Spacer()
      if act.on == true { Image(systemName: "checkmark").foregroundStyle(Glow.gold).accessibilityHidden(true) }
      if opens { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.secondary).accessibilityHidden(true) }
    }
    .frame(minHeight: 44)
    .contentShape(Rectangle())
  }
}

private struct RideGlassPick: View {
  let one: RideOver.Choose
  let press: (String, String?) -> Void

  var body: some View {
    Picker(one.label, selection: Binding(get: { one.on }, set: { press(one.id, $0) })) { ForEach(one.items) { Text($0.label).tag($0.id) } }
      .frame(minHeight: 44)
  }
}

/// Who’s near on the road: how far off each is, and what can be done beside them. The page is told as it opens and shuts, as it’s only kept while it’s seen.
private struct RideGlassWho: View {
  let title: String
  let press: (String, String?) -> Void
  let done: () -> Void
  @State private var had = false
  @State private var waited = false
  private let state = RideGlassState.shared

  private var who: RideOver.Who? { state.over?.who }

  var body: some View {
    List {
      if let who { inside(who) } else if waited { Text("Can’t see who’s near just now.").foregroundStyle(.secondary) } else { ProgressView().frame(maxWidth: .infinity, minHeight: 80).accessibilityLabel("Finding who’s near") }
    }
    .navigationTitle(title)
    .navigationBarTitleDisplayMode(.inline)
    .modifier(RideGlassBar(over: state.over, press: press, done: done))
    .onChange(of: who != nil, initial: true) { _, now in
      if !RideOverSums.keeps(state.over, hadWho: had) { done() }
      if now { had = true }
    }
    .onDisappear { press(RideOverSums.who, "no") }
    .task {
      try? await Task.sleep(nanoseconds: UInt64(RideOverSums.waits * 1_000_000_000))
      if !Task.isCancelled { waited = true }
    }
  }

  @ViewBuilder private func inside(_ who: RideOver.Who) -> some View {
    if !who.riders.isEmpty { Section { ForEach(who.riders) { RideGlassRider(rider: $0) } } }
    if let picks = who.choose, !picks.isEmpty { Section { ForEach(picks) { RideGlassPick(one: $0, press: press) } } }
    if !who.acts.isEmpty {
      Section {
        ForEach(who.acts) { act in
          Button { press(act.id, nil) } label: { RideGlassRow(act: act, opens: false) }
            .foregroundStyle(.primary)
            .disabled(act.off == true)
            .accessibilityAddTraits(act.on == true ? .isSelected : [])
        }
      }
    }
    if !who.lines.isEmpty { Section { ForEach(Array(who.lines.enumerated()), id: \.offset) { Text($0.element).font(.subheadline).foregroundStyle(.secondary) } } }
    if who.riders.isEmpty, who.lines.isEmpty, who.acts.isEmpty { Text("Nobody’s near you just now.").foregroundStyle(.secondary) }
  }
}

private struct RideGlassRider: View {
  let rider: RideOver.Who.Rider

  var body: some View {
    HStack(spacing: 12) {
      Circle().fill(AstraSums.ink(rider.ink).map { Glow.hex($0) } ?? Color.white.opacity(0.4)).frame(width: 12, height: 12).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 1) {
        Text(rider.label).fontWeight(rider.you == true ? .semibold : .regular)
        if !rider.says.isEmpty { Text(rider.says).font(.subheadline).foregroundStyle(.secondary) }
      }
      Spacer(minLength: 8)
      Text(rider.end).font(.subheadline).monospacedDigit().foregroundStyle(.secondary)
    }
    .frame(minHeight: 44)
    .accessibilityElement(children: .combine)
  }
}
