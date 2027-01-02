import Accessibility
import SwiftUI
import UIKit

/// Where the lens is on each of a page’s pictures, and where something else on the page wants it: the table under a session moves it to that effort.
@MainActor @Observable final class LensHand {
  /// The stop each picture’s on, by the picture’s id.
  var at: [String: String] = [:]
  /// A stop to go to. A new one each time, so that the same can be asked for twice.
  private(set) var wanted: Wanted?

  struct Wanted: Equatable {
    let stop: String
    let count: Int
  }
  func goes(to stop: String) { wanted = Wanted(stop: stop, count: (wanted?.count ?? 0) + 1) }
}

/// A picture with what it says: a finger anywhere along it takes the lens there, and the figures and words under it become that week’s, that length’s or that minute’s. Everything a finger lands on came with the page.
///
/// It’s all a page needs for one. `part` says what’s drawn, where its stops are and what each says (app/src/native/parts-deep.ts).
struct LensChart: View {
  private let part: DeepPart
  private let id: String
  /// Which it’s on. Nil: where it opened, which says what the page does.
  @State private var at: Int?
  /// Only this of its colours, as its name was pressed.
  @State private var only: Int?
  /// How far through a step a finger is, where what’s left of it is said.
  @State private var through: Double?
  @Environment(LensHand.self) private var hand: LensHand?
  @Environment(\.pageShows) private var shows

  init(_ part: DeepPart, id: String) {
    self.part = part
    self.id = id
  }

  private var near: Int { min(max(0, part.stops.count - 1), at ?? part.home) }
  private var stop: DeepPart.Stop? { part.stops.indices.contains(near) ? part.stops[near] : nil }
  private var isInside: Bool { part.inside == true && !part.figs.isEmpty }
  /// (a picture that comes in place of this one may have no such colour, and nothing to press to have them all again)
  private var lit: Int? { part.figs.count > 1 && part.figs.contains { $0.part == only } ? only : nil }

  var body: some View {
    let stop = stop
    VStack(alignment: .leading, spacing: 0) {
      if let lead = part.lead { LensLead(lead: lead).padding(.bottom, 6) }
      LensPicture(part: part, id: id, only: lit, at: $at, through: $through)
        .overlay(alignment: LensSums.isLeft(part) ? .topLeading : .topTrailing) {
          if isInside, let fig = part.figs.first { LensInside(fig: fig, value: stop?.figs.first ?? "", beside: stop?.beside).padding(.top, 3) }
        }
        .padding(.horizontal, -Room.side)
      if part.mark == .hills { LensEdge(part: part) } else if let turn = part.turn { LensTurn(turn: turn).padding(.top, 8).padding(.horizontal, FitsRoom.side - 6) }
      if let pick = part.pick { ChoosePartView(ChoosePart(label: pick.label, title: nil, items: pick.items, on: pick.on), id: pick.id).padding(.top, 12).padding(.horizontal, FitsRoom.side) }
      if !isInside, !part.figs.isEmpty, let stop {
        LensFigs(part: part, stop: stop, beside: LensSums.beside(stop, through: through), only: $only).padding(.top, part.pick == nil ? 22 : 18)
      }
      if let facts = part.facts, !facts.isEmpty { DeepFactsView(part: DeepFactsPart(across: 3, items: facts)).padding(.top, 20) }
      LensWords(part: part, stop: at == nil ? nil : stop).padding(.top, 18)
      if part.stops.contains(where: { $0.open != nil }) { LensOpen(stop: stop) }
    }
    .onChange(of: stop?.id, initial: true) { _, now in if hand?.at[id] != now { hand?.at[id] = now } }
    .onChange(of: lit == nil) { _, now in if now { only = nil } }
    .onChange(of: shows) { _, now in
      if !now {
        at = nil
        through = nil
      }
    }
  }
}

/// The picture itself. (By itself, as it alone is laid out again for each place a finger’s at: what’s under it only is as the stop changes)
private struct LensPicture: View {
  let part: DeepPart
  let id: String
  let only: Int?
  @Binding var at: Int?
  @Binding var through: Double?
  /// Where the lens is. Nil: where it opened.
  @State private var place: Double?
  @State private var isHeld = false
  @State private var isDrawn = false
  @State private var rest = FitsRest()
  @State private var kept = LensKept()
  @State private var told = LensTold()
  @State private var wide: CGFloat = 0
  @Environment(LensHand.self) private var hand: LensHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.colorScheme) private var scheme
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.accessibilityReduceMotion) private var still

  private var tall: CGFloat { CGFloat(LensSums.tall(part, within: min(part.tall ?? 300, high == .compact ? 220 : 400))) }
  private var near: Int { min(max(0, part.stops.count - 1), at ?? part.home) }

  var body: some View {
    GeometryReader { room in laid(kept.of(part, wide: Double(room.size.width), tall: Double(room.size.height))) }
      .frame(height: tall)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .fitsKeeps("lens:\(id)")
      .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
      .task(id: rest) { if await rest.isOver, !isHeld, !UIAccessibility.isVoiceOverRunning { goBack() } }
      .onChange(of: shows) { _, now in if !now { place = nil } }
      // (turned on its side, it’s on the same stop, which is somewhere else)
      .onChange(of: wide) { _, _ in place = at.map { home($0) } }
      .onChange(of: part.stops) { was, now in
        guard was.map(\.id) != now.map(\.id) else { return }
        let its = LensSums.still(at, was: was, now: now)
        at = its
        place = its.map { home($0) }
        through = nil
      }
      .onChange(of: hand?.wanted) { _, now in if let now, let to = part.stops.firstIndex(where: { $0.id == now.stop }) { steps(to: to) } }
      .onAppear(perform: draws)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(part.name)
      .accessibilityValue(part.stops.indices.contains(near) ? part.stops[near].said : part.title)
      .accessibilityAdjustableAction { way in
        switch way {
        case .increment: steps(to: LensSums.step(from: near, on: true, count: part.stops.count))
        case .decrement: steps(to: LensSums.step(from: near, on: false, count: part.stops.count))
        @unknown default: break
        }
      }
      .accessibilityChartDescriptor(LensHeard(part: part, told: told))
  }

  @ViewBuilder private func laid(_ drawing: LensDrawing) -> some View {
    let room = drawing.room, place = place ?? room.home(part.home), isFull = !part.stops.isEmpty
    ZStack(alignment: .topLeading) {
      LensGround(drawing: drawing, scheme: scheme, only: only).equatable().opacity(isDrawn ? 1 : 0)
      // (under the lines and bars, which stay sharp)
      if room.hasLens { LensPane(room: room, isHeld: isHeld || FitsHand.isHeldForItsPicture, place: place, wide: room.lensWide(on: near)).opacity(isDrawn ? 1 : 0) }
      if isBars { LensBars(drawing: drawing, scheme: scheme, only: only, near: near, through: through, place: place, grown: isDrawn ? 1 : 0) } else {
        LensLines(drawing: drawing, scheme: scheme, only: only)
          .equatable()
          .mask(alignment: .leading) { Rectangle().padding(.vertical, -20).frame(width: isDrawn ? CGFloat(room.wide) : 0) }
        LensDots(drawing: drawing, near: near, only: only, scheme: scheme, place: place).opacity(isDrawn ? 1 : 0)
      }
      LensFoot(part: part, room: room, near: near)
      if isFull {
        LensNamed(part: part, room: room, drawn: drawing.named, near: near, hasTop: part.stops[near].top != nil)
        LensOver(part: part, room: room, near: near, place: place)
      } else if let usual = part.usual, let label = usual.label { LensUsual(label: label, top: CGFloat(room.y(usual.high.prefix(max(1, usual.high.count * 2 / 5)).max() ?? 1))) }
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        isHeld = true
        goes(Double(x), room)
      } else {
        isHeld = false
        rest.begins(4)
      }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      if part.mark == .dots { picks(room.dot(part, x: Double(spot.x), y: Double(spot.y)), room) } else { goes(Double(spot.x), room) }
      rest.begins(4)
    }
    .allowsHitTesting(isFull)
  }

  private var isBars: Bool { part.mark == .bars || part.mark == .twin || part.mark == .blocks }

  private func draws() {
    guard !isDrawn else { return }
    if still || FitsHand.isHeldForItsPicture || ProcessInfo.processInfo.isLowPowerModeEnabled { isDrawn = true } else { withAnimation(.easeOut(duration: 0.45)) { isDrawn = true } }
  }
  /// To where a finger is. What has an edge to it is gone to whole.
  private func goes(_ x: Double, _ room: LensRoom) {
    guard !part.stops.isEmpty else { return }
    let finger = room.place(finger: x), to = room.stop(finger), isWhole = part.mark == .blocks || part.mark == .steps || part.mark == .dots
    withAnimation(still ? nil : .interactiveSpring(response: isWhole ? 0.28 : 0.16, dampingFraction: 0.86)) { place = isWhole ? room.home(to) : finger }
    if at != to { at = to }
    guard part.stops[to].left != nil, room.wides.indices.contains(to) else {
      if through != nil { through = nil }
      return
    }
    let from = room.x(at: room.ats[to]), end = room.x(at: min(1, room.ats[to] + room.wides[to]))
    through = end > from ? RoomsSums.within((x - from) / (end - from)) : nil
  }
  private func home(_ i: Int) -> Double { kept.of(part, wide: Double(wide), tall: Double(tall)).room.home(i) }
  private func steps(to: Int) {
    guard part.stops.indices.contains(to) else { return }
    picks(to, kept.of(part, wide: Double(wide), tall: Double(tall)).room)
    rest.begins(8)
  }
  private func picks(_ to: Int, _ room: LensRoom) {
    guard part.stops.indices.contains(to) else { return }
    withAnimation(still ? nil : .spring(response: 0.34, dampingFraction: 0.84)) { place = room.home(to) }
    at = to
    through = nil
  }
  private func goBack() {
    withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.84)) { place = nil }
    withAnimation(still ? nil : .easeInOut(duration: 0.25)) {
      at = nil
      through = nil
    }
  }
}

// MARK: - Words on it

/// Along the foot: what there’s room for beside the lens’s own.
private struct LensFoot: View {
  let part: DeepPart
  let room: LensRoom
  let near: Int
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14
  @Environment(\.accessibilityReduceMotion) private var still

  private struct Word: Identifiable {
    let id: Int
    let text: String
    let x: Double
  }
  /// Where each is. A bar’s is under its bar, from its left edge, as a month begins there.
  private var all: [Word] {
    let home = room.home(near)
    // (a range of hills has its words on it and under it: LensEdge)
    if part.mark == .hills { return [] }
    if part.axis.isEmpty, part.mark == .twin { return part.stops.enumerated().map { i, stop in Word(id: i, text: stop.foot ?? "", x: room.x(bar: i, place: home)) } }
    return part.axis.enumerated().map { n, tick in
      guard room.isRow, let i = nearest(tick.at) else { return Word(id: n, text: tick.label, x: room.x(at: tick.at)) }
      let wide = FitsWords.wide(tick.label, size, .semibold)
      return Word(id: n, text: tick.label, x: room.x(bar: i, place: home) - room.bar / 2 + wide / 2)
    }
  }
  private func nearest(_ at: Double) -> Int? { room.ats.indices.min { abs(room.ats[$0] - at) < abs(room.ats[$1] - at) } }

  var body: some View {
    let all = all, mine = part.stops.indices.contains(near) ? part.stops[near].foot : nil
    let lens: (x: Double, wide: Double)? = mine.map { (room.x(place: room.home(near)), FitsWords.wide($0, size, .bold)) }
    let seen = LensSums.kept(all.map { ($0.x, FitsWords.wide($0.text, size, .semibold)) }, lens: lens, within: room.wide, gap: part.mark == .twin && part.axis.isEmpty ? 2 : 8)
    ZStack(alignment: .topLeading) {
      ForEach(all) { word in
        FitsCentred(x: CGFloat(word.x - LensSums.side)) { Text(word.text).font(.system(size: size, weight: .semibold)).foregroundStyle(Ink.soft).lineLimit(1).fixedSize() }
          .padding(.horizontal, CGFloat(LensSums.side))
          .opacity(seen.contains(word.id) ? 1 : 0)
      }
    }
    .padding(.top, CGFloat(room.words))
    .animation(still ? nil : .easeOut(duration: 0.18), value: near)
    .allowsHitTesting(false)
  }
}

/// Over the pale band that’s all there is yet: “Where it usually is”.
private struct LensUsual: View {
  let label: String
  /// How high it is under those words.
  let top: CGFloat
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14

  var body: some View {
    Text(label).font(.system(size: size, weight: .semibold)).foregroundStyle(Ink.soft).lineLimit(1).fixedSize().padding(.leading, Room.side + FitsRoom.side).padding(.top, max(0, top - size - 14)).allowsHitTesting(false)
  }
}

/// What’s over the lens and under it, which go along with it. (By themselves, as they’re laid again at every step)
private struct LensOver: View, Animatable {
  let part: DeepPart
  let room: LensRoom
  let near: Int
  var place: Double
  var animatableData: Double {
    get { place }
    set { place = newValue }
  }
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 15

  var body: some View {
    let stop = part.stops[min(near, part.stops.count - 1)], x = CGFloat(room.x(place: place))
    ZStack(alignment: .topLeading) {
      if let top = stop.top { LensWord(text: top, size: size, x: x, y: CGFloat(room.label)) }
      if let foot = stop.foot, part.mark != .hills { LensWord(text: foot, size: size - 1, x: x, y: CGFloat(room.words)) }
    }
    .allowsHitTesting(false)
  }
}

private struct LensWord: View {
  let text: String
  let size: CGFloat
  let x: CGFloat
  let y: CGFloat

  var body: some View {
    FitsCentred(x: x - 8) { Text(text).font(.system(size: size, weight: .bold)).monospacedDigit().foregroundStyle(Ink.main).lineLimit(1) }.padding(.horizontal, 8).padding(.top, max(0, y))
  }
}

/// The names of what’s behind the lens, which stay where they are. A band’s is where neither the lens nor the line is.
private struct LensNamed: View {
  let part: DeepPart
  let room: LensRoom
  /// What’s on the picture, for a band’s name to keep clear of.
  let drawn: [LensSums.Drawn]
  let near: Int
  /// The lens has words of its own over it, where a stretch’s would be.
  let hasTop: Bool
  @Environment(\.accessibilityReduceMotion) private var still
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 15

  var body: some View {
    ZStack(alignment: .topLeading) {
      if !hasTop { spans }
      if part.mark == .hills, let first = part.axis.first, first.at < 0.5, let low = part.stops.first?.values.compactMap({ $0 }).min() {
        mine(first.label, size - 1, CGFloat(FitsRoom.side + Room.side) + CGFloat(FitsWords.wide(first.label, size - 1, .bold) / 2), CGFloat(room.y(low)) + 14)
      }
      if let band = part.band, let label = band.label { quiet(label, CGFloat(across), CGFloat(room.y(band.high)) - size - 8).id(across).transition(.opacity) }
      if let ahead = part.ahead, let label = ahead.label { mine(label, size, CGFloat(room.x(at: ahead.at)), CGFloat(room.y(ahead.value)) - size - 16) }
    }
    .allowsHitTesting(false)
    .animation(still ? nil : .easeOut(duration: 0.18), value: across)
  }

  /// Where a band’s name begins.
  private var across: Double {
    guard let band = part.band, let label = band.label else { return LensSums.named }
    let lens: (x: Double, wide: Double)? = room.hasLens ? (room.x(place: room.home(near)), room.lensWide(on: near)) : nil
    // (letters are about a fifth taller than their size)
    let top = room.y(band.high) - Double(size) - 8, foot = top + Double(size - 1) * 1.2
    return LensSums.beside(FitsWords.wide(label, size - 1, .semibold), lens: lens, within: room.wide, drawn: drawn, top: top, foot: foot)
  }
  private func mine(_ text: String, _ size: CGFloat, _ x: CGFloat, _ y: CGFloat) -> some View { LensWord(text: text, size: size, x: x, y: y) }
  private func quiet(_ text: String, _ x: CGFloat, _ y: CGFloat) -> some View {
    Text(text).font(.system(size: size - 1, weight: .semibold)).foregroundStyle(Ink.soft).lineLimit(1).fixedSize().padding(.leading, x).padding(.top, max(0, y))
  }
  /// (not where the large figure is)
  @ViewBuilder private var spans: some View {
    ForEach((part.spans ?? []).indices, id: \.self) { n in
      let span = (part.spans ?? [])[n], x = room.x(at: (span.from + span.to) / 2)
      if let label = span.label, isClear(x, label) { mine(label, part.mark == .ribbon ? size : size - 1, CGFloat(x), over(span)) }
    }
  }
  /// Where a stretch’s name goes: over it.
  private func over(_ span: DeepPart.Span) -> CGFloat {
    switch part.mark {
    case .hills: return max(0, CGFloat(room.y(height(at: span.from))) - 38)
    case .ribbon: return 4
    default: return CGFloat(room.label)
    }
  }
  /// How high the further range is at the stop nearest there.
  private func height(at: Double) -> Double { part.stops.min { abs($0.at - at) < abs($1.at - at) }?.values.first.flatMap { $0 } ?? 0 }
  private func isClear(_ x: Double, _ label: String) -> Bool {
    // (which week it is is already said on the glass under it)
    if part.mark == .hills { return part.turn == nil }
    guard part.inside == true else { return true }
    let half = FitsWords.wide(label, size - 1, .bold) / 2, taken = 206.0
    return LensSums.isLeft(part) ? x - half > taken : x + half < room.wide - taken
  }
}

// MARK: - What it says

/// The one figure that’s what the page is about, over its picture.
private struct LensLead: View {
  let lead: DeepPart.Lead
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 72
  @ScaledMetric(relativeTo: .title3) private var small: CGFloat = 20

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        Text(lead.value).font(.system(size: min(size, 96), weight: .bold)).tracking(-3).monospacedDigit().foregroundStyle(Ink.main)
        if let unit = lead.unit { Text(unit).font(.system(size: min(small, 34), weight: .semibold)).foregroundStyle(Ink.soft) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      // (a figure this large has nothing over it or under it in its line)
      .padding(.vertical, -min(size, 96) * 0.11)
      if let text = lead.text { Text(text).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .combine)
  }
}

/// Over the picture, on whichever side there’s less of it.
private struct LensInside: View {
  let fig: DeepPart.Fig
  let value: String
  let beside: String?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 50

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 7) {
        if fig.bare != true { Circle().fill(LensInk.of(fig.ink, scheme)).frame(width: 10, height: 10) }
        Text(fig.label).font(.subheadline.weight(.medium)).foregroundStyle(Ink.soft)
      }
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Text.close(value.isEmpty ? "–" : value, by: -2).font(.system(size: min(size, 60), weight: .bold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(still ? .identity : .numericText())
        if let beside { Text(beside).font(.body.weight(.medium)).foregroundStyle(Ink.soft) }
      }
    }
    .lineLimit(1)
    .fixedSize()
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .animation(still ? nil : Animation.small, value: value)
    .padding(.horizontal, Room.side + FitsRoom.side)
    .allowsHitTesting(false)
    .accessibilityElement(children: .combine)
  }
}

/// A dot, a name and what it is at the lens, for each colour. Pressed, the picture’s only that colour; again, and it’s all of them.
private struct LensFigs: View {
  let part: DeepPart
  let stop: DeepPart.Stop
  let beside: String?
  @Binding var only: Int?
  @Environment(\.dynamicTypeSize) private var type

  /// The first is large, and what’s next to it is beside it and not under.
  private var isBig: Bool { part.big == true }
  private var across: Int { type.isAccessibilitySize || isBig ? 1 : part.figs.count == 4 ? 2 : min(3, part.figs.count) }

  var body: some View {
    let across = Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: across)
    LazyVGrid(columns: across, alignment: .leading, spacing: 14) {
      ForEach(Array(part.figs.enumerated()), id: \.element.id) { n, fig in
        if let its = fig.part, part.figs.count > 1 {
          Button { only = only == its ? nil : its } label: { one(n, fig) }
            .buttonStyle(Pressing())
            .accessibilityHint(only == its ? "Shows all of them" : "Shows only this")
            .accessibilityAddTraits(only == its ? .isSelected : [])
        } else { one(n, fig).accessibilityElement(children: .combine) }
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .sensoryFeedback(.selection, trigger: only)
  }

  private func one(_ n: Int, _ fig: DeepPart.Fig) -> some View {
    LensFig(fig: fig, value: stop.figs.indices.contains(n) ? stop.figs[n] : "", beside: n == 0 ? beside : nil, isBig: isBig, isLarge: part.mark == .hills, isOut: only != nil && fig.part != nil && only != fig.part)
  }
}

private struct LensFig: View {
  let fig: DeepPart.Fig
  let value: String
  let beside: String?
  /// It’s the only one, and the page says what it is: it needs no name over it.
  let isBig: Bool
  let isLarge: Bool
  let isOut: Bool
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 34
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      if !isBig {
        HStack(spacing: 7) {
          if fig.bare != true { Circle().fill(LensInk.of(fig.ink, scheme)).frame(width: 10, height: 10) }
          Text(fig.label).font(.subheadline.weight(.medium)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
      }
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Text.close(value.isEmpty ? "–" : value, by: isLarge || isBig ? -1.6 : -1)
          .font(.system(size: isLarge ? size * 1.4 : isBig ? size * 1.2 : size, weight: .bold))
          .monospacedDigit()
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .numericText())
        if let beside { Text(beside).font(.body.weight(.medium)).foregroundStyle(Ink.soft) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .animation(still ? nil : Animation.small, value: value)
    }
    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(fig.label), \(value.isEmpty ? "not known" : value)\(beside.map { ", \($0)" } ?? "")")
    .opacity(isOut ? 0.45 : 1)
    .contentShape(Rectangle())
  }
}

/// The page’s own words, or the stop’s. There’s as much room as the longest of them takes, so that nothing under it moves with a finger.
private struct LensWords: View {
  let part: DeepPart
  /// Nil: where it opened.
  let stop: DeepPart.Stop?
  @Environment(\.accessibilityReduceMotion) private var still

  private var longest: (title: String, text: String?) {
    let titles = [part.title] + part.stops.compactMap(\.title), texts = [part.text].compactMap { $0 } + part.stops.compactMap(\.text)
    return (titles.max { $0.count < $1.count } ?? part.title, texts.max { $0.count < $1.count })
  }

  var body: some View {
    let most = longest, title = stop?.title ?? part.title, text = stop?.title == nil ? part.text : stop?.text
    ZStack(alignment: .topLeading) {
      FitsSay(title: most.title, text: most.text).hidden()
      FitsSay(title: title, text: text).id(title).transition(.opacity)
    }
    .animation(still ? nil : .easeOut(duration: 0.16), value: title)
  }
}

/// Under a range of hills: the week it’s about and, where the lens is, the day it’s all for.
private struct LensEdge: View {
  let part: DeepPart
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14

  var body: some View {
    let last = part.axis.last { $0.at >= 0.5 }
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
    laid {
      if let turn = part.turn { LensTurn(turn: turn).frame(maxWidth: type.isAccessibilitySize ? .infinity : 272) }
      if !type.isAccessibilitySize { Spacer(minLength: 0) }
      if let last { Text(last.label).font(.system(size: size, weight: .bold)).foregroundStyle(Ink.main).lineLimit(1).fixedSize().frame(minWidth: 76, alignment: .center) }
    }
    .frame(minHeight: part.turn == nil ? 24 : 46)
    .padding(.top, 6)
    .accessibilityElement(children: .contain)
  }
}

/// Which week it’s about, on glass, and the one before and after: “Week of 11 January”.
private struct LensTurn: View {
  let turn: DeepPart.Turn
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 0) {
      way(turn.before, "back", "Before")
      Text(turn.label).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).multilineTextAlignment(.center).contentTransition(still ? .identity : .numericText()).padding(.vertical, 6)
      way(turn.after, "next", "After")
    }
    .glass(23)
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    .animation(still ? nil : Animation.small, value: turn.label)
    .sensoryFeedback(.selection, trigger: turn.label)
    .accessibilityElement(children: .contain)
  }
  private func way(_ act: Act?, _ glyph: String, _ name: String) -> some View {
    Button { if let act { native.press(act) } } label: { Glyph(glyph, size: 13).foregroundStyle(Ink.main).opacity(act == nil || act?.off == true ? 0.3 : 1).frame(width: 46, height: 46).contentShape(Rectangle()) }
      .buttonStyle(Pressing())
      .disabled(act == nil || act?.off == true)
      .accessibilityLabel(act?.label ?? name)
  }
}

/// What the stop’s from: “River loop”.
private struct LensOpen: View {
  let stop: DeepPart.Stop?
  @Environment(Native.self) private var native

  var body: some View {
    let name = stop?.open, href = stop?.href
    Button { native.go(href, nil) } label: {
      HStack(spacing: 6) {
        Text(name ?? " ").font(.body.weight(.semibold)).lineLimit(1)
        Glyph("next", size: 14)
      }
      .foregroundStyle(Glow.words)
      .frame(minHeight: 44)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .padding(.horizontal, FitsRoom.side)
    .opacity(name == nil || href == nil ? 0 : 1)
    .disabled(name == nil || href == nil)
    .accessibilityHidden(true, isEnabled: name == nil || href == nil)
  }
}

// MARK: - To be heard

/// The picture as it was last told to the phone’s own sound of it. (On no actor: whoever asks for that sound isn’t promised to be)
private final class LensTold {
  var part: DeepPart?
}
/// The same picture for Apple’s audio graph: a sound as high as each stop is, and its words.
private struct LensHeard: AXChartDescriptorRepresentable {
  let part: DeepPart
  let told: LensTold

  func makeChartDescriptor() -> AXChartDescriptor {
    told.part = part
    return made
  }
  /// (another year or another sport on the same page. Without this it goes on sounding like the last, and it’s asked at every step of a finger)
  func updateChartDescriptor(_ descriptor: AXChartDescriptor) {
    guard told.part != part else { return }
    told.part = part
    let now = made
    descriptor.title = now.title
    descriptor.summary = now.summary
    descriptor.xAxis = now.xAxis
    descriptor.yAxis = now.yAxis
    descriptor.series = now.series
  }

  private var made: AXChartDescriptor {
    let scale = part.scale, unit = scale.unit, names = part.stops.map { $0.foot ?? $0.top ?? $0.id }
    let most = max(1, Double(part.stops.count - 1)), from = scale.low, to = max(scale.high, scale.low + 0.001)
    let across = AXNumericDataAxisDescriptor(title: part.name, range: 0...most, gridlinePositions: []) { place in
      let i = Int(place.rounded())
      return names.indices.contains(i) ? names[i] : ""
    }
    let up = AXNumericDataAxisDescriptor(title: unit, range: from...to, gridlinePositions: []) { value in "\(value.formatted(.number.precision(.fractionLength(0...1)))) \(unit)" }
    let points: [AXDataPoint] = part.stops.enumerated().map { i, stop in
      let value = LensSums.sound(stop, part.mark).map { LensSums.real($0, scale) }
      return AXDataPoint(x: Double(i), y: value, additionalValues: [], label: stop.said)
    }
    let isLine = part.mark == .curve || part.mark == .ribbon || part.mark == .hills || part.mark == .steps
    return AXChartDescriptor(title: part.name, summary: [part.title, part.text].compactMap { $0 }.joined(separator: ". "), xAxis: across, yAxis: up, additionalAxes: [], series: [AXDataSeriesDescriptor(name: part.name, isContinuous: isLine, dataPoints: points)])
  }
}
