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

  var body: some View {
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
