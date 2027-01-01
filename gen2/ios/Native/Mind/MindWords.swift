import Accessibility
import SwiftUI

private struct MindBreaks: LayoutValueKey { static let defaultValue = 0 }
/// What the word is, where it’s one: the same word in the same type is as wide wherever it’s met.
private struct MindSpells: LayoutValueKey { static let defaultValue: String? = nil }
/// Not a word: two that say how wide a space is in this type.
private struct MindRulers: LayoutValueKey { static let defaultValue = false }

/// Words one after another, and down a line where there’s no more room. Apple’s own text may take a word down to keep the last line company, which would move words that
/// are being read as more are written; here a word that’s been put down stays where it is.
struct MindLines: Layout {
  var line: CGFloat = 4
  var paragraph: CGFloat = 14
  /// What’s between things that aren’t words.
  var space: CGFloat?

  struct Kept {
    var flow: MindFlow?
    var room: Double = -1
    var count = 0
    /// How large each word is, kept as more come, so that only new ones are measured. `type` is what the letters measured then: in another size of them, none of it’s so.
    var sizes: [String: CGSize] = [:]
    var type: [CGSize] = []
  }
  func makeCache(subviews: Subviews) -> Kept { Kept() }
  func updateCache(_ cache: inout Kept, subviews: Subviews) { cache.flow = nil }

  private func laid(_ width: CGFloat?, _ views: Subviews, _ cache: inout Kept) -> MindFlow {
    let room: Double = width.map { $0.isFinite ? Double($0) : 10_000 } ?? 10_000
    if let had = cache.flow, cache.room == room, cache.count == views.count { return had }
    let type = views.filter { $0[MindRulers.self] }.map { $0.sizeThatFits(.unspecified) }, rulers = type.map { Double($0.width) }
    if type != cache.type { (cache.type, cache.sizes) = (type, [:]) }
    let gap: Double = space.map { Double($0) } ?? (rulers.count == 2 ? max(1, rulers[0] - rulers[1]) : 5)
    var sizes: [MindFlow.Size] = []
    for view in views where !view[MindRulers.self] {
      let word = view[MindSpells.self]
      var size = word.flatMap { cache.sizes[$0] } ?? view.sizeThatFits(.unspecified)
      if let word { cache.sizes[word] = size }
      // (one longer than a line is made to fit it)
      if Double(size.width) > room { size = view.sizeThatFits(ProposedViewSize(width: CGFloat(room), height: nil)) }
      sizes.append(MindFlow.Size(wide: min(room, Double(size.width)), high: Double(size.height), breaks: view[MindBreaks.self]))
    }
    let flow = MindFlow(sizes, room: room, space: gap, line: Double(line), paragraph: Double(paragraph))
    (cache.flow, cache.room, cache.count) = (flow, room, views.count)
    return flow
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Kept) -> CGSize {
    let flow = laid(proposal.width, subviews, &cache)
    return CGSize(width: CGFloat(flow.wide), height: CGFloat(flow.high))
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Kept) {
    let flow = laid(proposal.width ?? bounds.width, subviews, &cache), room = proposal.width ?? bounds.width
    var n = 0
    for view in subviews {
      if view[MindRulers.self] {
        view.place(at: bounds.origin, proposal: .unspecified)
        continue
      }
      guard n < flow.spots.count else { return }
      let spot = flow.spots[n]
      view.place(at: CGPoint(x: bounds.minX + CGFloat(spot.x), y: bounds.minY + CGFloat(spot.y)), proposal: ProposedViewSize(width: room, height: nil))
      n += 1
    }
  }
}

/// Its own words, which fade in one after another where they’ll stay as they’re written. All of them are one thing to whoever hears them.
struct MindWords: View {
  let text: String
  var writing = false
  let font: Font
  var tracking: CGFloat = 0
  var line: CGFloat = 4
  var paragraph: CGFloat = 14
  @State private var queue = Queue()
  @Environment(\.accessibilityReduceMotion) private var still

  /// When each comes. (Kept, and not watched)
  private final class Queue {
    private var pace = MindTurns()
    func wait(_ nth: Int, _ count: Int) -> Double { pace.wait(nth, of: count, now: Date().timeIntervalSinceReferenceDate) }
  }

  var body: some View {
    let words = MindWord.split(text, writing: writing), count = words.count
    Group { if !writing && count > MindWord.many { whole } else { apart(words, count) } }
      .font(font)
      .tracking(tracking)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(text)
  }

  /// A long one that’s finished. A view for each of a thousand words would be a thousand to lay out each time the page moves.
  private var whole: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(MindWord.stretches(text)) { its in
        Text(verbatim: its.text).lineSpacing(line).fixedSize(horizontal: false, vertical: true).padding(.top, its.nth == 0 ? 0 : its.breaks > 1 ? paragraph : line)
      }
    }
    .transition(.identity)
  }

  private func apart(_ words: [MindWord], _ count: Int) -> some View {
    MindLines(line: line, paragraph: paragraph) {
      Text(verbatim: "n n").font(font).tracking(tracking).hidden().layoutValue(key: MindRulers.self, value: true)
      Text(verbatim: "nn").font(font).tracking(tracking).hidden().layoutValue(key: MindRulers.self, value: true)
      ForEach(words) { word in
        MindOneWord(text: word.text, wait: { still ? 0 : queue.wait(word.nth, count) })
          .layoutValue(key: MindBreaks.self, value: word.breaks)
          .layoutValue(key: MindSpells.self, value: word.text)
          .transition(.asymmetric(insertion: .identity, removal: .opacity))
      }
    }
    .transition(.identity)
  }
}

private struct MindOneWord: View {
  let text: String
  let wait: () -> Double
  @State private var here = false

  var body: some View {
    Text(verbatim: text)
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      .opacity(here ? 1 : 0)
      .onAppear { if !here { withAnimation(.easeOut(duration: 0.38).delay(wait())) { here = true } } }
  }
}

/// What they said, small, and the answer to it, large.
struct MindHead: View {
  let mind: MindPart
  /// It’s over the lake or a sky, and not plain dark.
  let isOver: Bool
  @ScaledMetric(relativeTo: .title) private var large: CGFloat = 32
  @ScaledMetric(relativeTo: .largeTitle) private var figure: CGFloat = 59
  @ScaledMetric(relativeTo: .body) private var body17: CGFloat = 17

  /// The figure by itself, or a title that’s nothing but one.
  private var big: String? { MindSums.big(figure: mind.figure, title: mind.title, writing: mind.writing) }
  /// Nothing under it has been begun.
  private var isLast: Bool { mind.writing && MindSums.written(mind.blocks) == nil }
  private var title: String? { mind.title.flatMap { $0 == big || $0.isEmpty ? nil : $0 } }
  @Environment(\.mindLooks) private var looks

  var body: some View { if looks == .before { whole } else { MindHeadline(mind: mind, isOver: isOver, big: big, title: title, isLast: isLast) } }

  private var whole: some View {
    VStack(alignment: .leading, spacing: 6) {
      if let asked = mind.asked, !asked.isEmpty {
        Text(asked)
          .font(.system(size: body17 - 1, weight: .semibold))
          .foregroundStyle(Color.white.opacity(0.84))
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityLabel("You said: \(asked)")
          .transition(.opacity)
      }
      if let big {
        Text(big)
          .font(.system(size: min(figure, 96), weight: .bold))
          .tracking(-2)
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.4)
          .contentTransition(.numericText())
          .accessibilityAddTraits(.isHeader)
          .transition(.opacity)
      }
      if let title {
        MindWords(text: title, writing: isLast && mind.says == nil, font: .system(size: big == nil ? min(large, 58) : body17 + 3, weight: .bold), tracking: big == nil ? -0.8 : -0.2, line: 0)
          .accessibilityAddTraits(.isHeader)
          .transition(.opacity)
      }
      if let says = mind.says, !says.isEmpty {
        MindWords(text: says, writing: isLast, font: .system(size: body17 + 0.5), line: 3)
          .foregroundStyle(Color.white.opacity(0.88))
          .transition(.opacity)
      }
    }
    .foregroundStyle(Color.white)
    .mindShade(isOver)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Room.side)
  }
}

/// The same on a page with the line, where one answer changes into the next. Only the words over the title are theirs, so those come up into their place as something’s said; the title stays until there’s another, and then the one fades into the other.
private struct MindHeadline: View {
  let mind: MindPart
  let isOver: Bool
  let big: String?
  let title: String?
  let isLast: Bool
  @State private var turns = Turns()
  @ScaledMetric(relativeTo: .title) private var large: CGFloat = 32
  @ScaledMetric(relativeTo: .largeTitle) private var figure: CGFloat = 59
  @ScaledMetric(relativeTo: .body) private var body17: CGFloat = 17
  @AccessibilityFocusState private var reads: Reads?
  @Environment(\.pageShows) private var shows
  @Environment(\.mindLooks) private var looks
  @Environment(\.accessibilityReduceMotion) private var still

  private enum Reads: Hashable { case title, figure }
  /// Which title it is, and which words under it: one that’s only written further is the same one. (Kept, and not watched)
  private final class Turns {
    private var over: (words: String, nth: Int) = ("", 0), under: (words: String, nth: Int) = ("", 0)
    private static func next(_ had: inout (words: String, nth: Int), _ now: String) -> Int {
      if MindSaidSums.isAnother(had.words, now) { had.nth += 1 }
      had.words = now
      return had.nth
    }
    func title(_ now: String) -> Int { Self.next(&over, now) }
    func says(_ now: String) -> Int { Self.next(&under, now) }
  }

  private var rises: AnyTransition { still ? .opacity : .asymmetric(insertion: .offset(y: 24).combined(with: .opacity), removal: .opacity) }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      // (each in a place of its own, so that what’s going is under what’s coming and doesn’t push it down)
      if let asked = mind.asked, !asked.isEmpty {
        ZStack(alignment: .topLeading) { MindAskedWords(mind: mind).id(asked).transition(rises) }.padding(.bottom, 7)
      }
      if let big { number(big) }
      if let title {
        ZStack(alignment: .topLeading) {
          MindTitle(text: title, size: big == nil ? min(large, 58) : body17 + 3, tight: big == nil, lit: lit(title), ink: MindInks.held(looks)).id(turns.title(title)).transition(.opacity)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isHeader)
        .modifier(MindCanHold(mind: mind, place: .title))
        .accessibilityFocused($reads, equals: .title)
      }
      if let says = mind.says, !says.isEmpty {
        ZStack(alignment: .topLeading) {
          MindWords(text: says, writing: isLast, font: .system(size: body17 + 0.5), line: 3).foregroundStyle(Color.white.opacity(0.94)).modifier(MindCanHold(mind: mind, place: .says)).id(turns.says(says)).transition(.opacity)
        }
        .padding(.top, 6)
        .transition(.opacity)
      }
      // (last, so that nothing over it moves as it comes and goes)
      if let how = mind.how { MindHowLine(how: how).padding(.top, 8).transition(.opacity) }
    }
    .foregroundStyle(Color.white)
    .mindShade(isOver)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Room.side)
    .onChange(of: answered) { was, now in if shows, let now, now != was { read(now) } }
    .onChange(of: mind.how?.heard) { _, now in if shows, let now { tell(now) } }
    // (a figure that was held has been put back, and they’re taken back to what they held it in)
    .onChange(of: held?.place) { was, now in if shows, was != nil, now == nil, mind.state != .look { reads = title == nil ? .figure : .title } }
  }

  /// The figure in these words that’s held.
  private var held: MindHeld? { MindHolds.shared.on(mind) }
  private func lit(_ words: String) -> (before: String, lit: String, after: String)? { HeldFigure.parts(words, mind.holds, .title, lit: held?.id) }

  private func number(_ big: String) -> some View {
    Text(big)
      .font(.system(size: min(figure, 96), weight: .bold))
      .tracking(-2)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      .contentTransition(.numericText())
      .foregroundStyle(lit(big) == nil ? Color.white : MindInks.held(looks))
      .accessibilityAddTraits(.isHeader)
      .modifier(MindCanHold(mind: mind, place: .title))
      .accessibilityFocused($reads, equals: .figure)
      .transition(.opacity)
  }

  /// The whole of an answer, once it’s come, and nil until then: what whoever can’t see the page is taken to.
  private var answered: String? {
    guard !mind.writing, !mind.isKeeping, mind.state == .made || mind.state == .done, mind.missed == nil else { return nil }
    return [mind.state.rawValue, mind.asked, mind.figure, mind.title, mind.says].compactMap { $0 }.joined(separator: "\n")
  }
  /// They’re taken to the title, which is read to them, and everything else is after it. Where they’re on it already nothing would be said of its having changed, so it’s said.
  private func read(_ words: String) {
    let to: Reads = title == nil ? .figure : .title
    if reads == to {
      AccessibilityNotification.Announcement([mind.figure, title, mind.says].compactMap { $0 }.joined(separator: ". ")).post()
      return
    }
    Task { @MainActor in
      // (once it’s been drawn: there’s nothing to go to before that)
      try? await Task.sleep(nanoseconds: 450_000_000)
      if shows { reads = to }
    }
  }
  /// That it’s known how they are, once, as it comes: it’s the same on the pages after. It waits for the title, and never talks over anything.
  private func tell(_ heard: String) {
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 900_000_000)
      guard shows, mind.how?.heard == heard else { return }
      var words = AttributedString(heard)
      words.accessibilitySpeechAnnouncementPriority = .low
      AccessibilityNotification.Announcement(words).post()
    }
  }
}

/// How they are, plainly, with a small rose mark. There’s nothing to press: they say so when it’s changed.
private struct MindHowLine: View {
  let how: MindHow
  @ScaledMetric(relativeTo: .body) private var letters: CGFloat = 15
  @ScaledMetric(relativeTo: .body) private var mark: CGFloat = 7

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 7) {
      // (in the middle of the capitals beside it, however large they are)
      Circle().fill(MindInks.heart).frame(width: mark, height: mark).alignmentGuide(.firstTextBaseline) { $0[.bottom] + mark * 0.26 }.accessibilityHidden(true)
      Text(how.says).font(.system(size: letters, weight: .semibold)).foregroundStyle(Color.white.opacity(0.92)).fixedSize(horizontal: false, vertical: true)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(how.heard)
  }
}

/// The title. One that’s a little too long for the line is made a little smaller, and only then does it take two.
private struct MindTitle: View {
  let text: String
  let size: CGFloat
  /// It’s large, and its letters closer.
  let tight: Bool
  /// The figure in it that’s held, between what’s before and after that: it’s lit, and the rest goes soft as the page does.
  let lit: (before: String, lit: String, after: String)?
  let ink: Color

  var body: some View {
    ViewThatFits(in: .horizontal) {
      words(1).lineLimit(1)
      words(0.95).lineLimit(1)
      words(0.9).lineLimit(1)
      words(0.85).lineLimit(1)
      words(1).fixedSize(horizontal: false, vertical: true)
    }
    .contentTransition(.opacity)
  }
  private func words(_ part: CGFloat) -> some View { said.font(.system(size: size * part, weight: .bold)).tracking(tight ? -0.9 * part : -0.2) }
  private var said: Text {
    guard let lit else { return Text(verbatim: text) }
    return Text("\(Text(verbatim: lit.before).foregroundStyle(Self.soft))\(Text(verbatim: lit.lit).foregroundStyle(ink))\(Text(verbatim: lit.after).foregroundStyle(Self.soft))")
  }
  private static let soft = Color.white.opacity(0.7)
}
