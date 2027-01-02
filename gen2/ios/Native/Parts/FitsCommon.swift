import SwiftUI

/// Room at the sides of what’s said and drawn on Fitness’s seven, inside the page’s own: words and pictures stand 24 in, and only a card goes to `Room.side`.
enum FitsRoom {
  static let side: CGFloat = 8
}

/// What a page says: its title, and a line under it. What’s being held changes it.
struct FitsSay: View {
  let title: String
  var text: String?
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 28
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(title)
        .font(.system(size: size, weight: .bold))
        .tracking(-0.6)
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .opacity)
        .accessibilityAddTraits(.isHeader)
      // (“ ” is a line whose words aren’t here yet, with its room kept)
      if let text, !text.isEmpty { Text(text).font(.body).foregroundStyle(Ink.soft).contentTransition(still ? .identity : .opacity).accessibilityHidden(true, isEnabled: text == " ") }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// A few figures, two across, or one under another in the largest words. Each rolls from what it was.
struct FitsFigs: View {
  private let items: [FitsFig]
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 27
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ items: [FitsFig]) { self.items = items }

  var body: some View {
    let across = Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: type.isAccessibilitySize ? 1 : 2)
    LazyVGrid(columns: across, alignment: .leading, spacing: 16) {
      ForEach(items.indices, id: \.self) { n in one(items[n]) }
    }
    .padding(.horizontal, FitsRoom.side)
  }

  private func one(_ item: FitsFig) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(item.value)
        .font(.system(size: size, weight: .bold))
        .tracking(-0.7)
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.label).font(.subheadline).foregroundStyle(Ink.soft)
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

/// The name of something that opens another of the seven, with a word at its end. `says`: all of it, for whoever’s listening.
struct FitsHead: View {
  let title: String
  var end: String?
  var says: String?
  let does: () -> Void
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    Button(action: does) {
      across {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(title).font(.title3.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main)
          Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft)
        }
        if !type.isAccessibilitySize { Spacer(minLength: 0) }
        if let end { Text(end).font(.callout).monospacedDigit().foregroundStyle(Ink.soft).multilineTextAlignment(.leading) }
      }
      .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .accessibilityLabel(says ?? [title, end].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(.isHeader)
  }
}

/// There’s nothing to draw: why, and what would change that.
struct FitsNoneView: View {
  private let none: FitsNone
  init(_ none: FitsNone) { self.none = none }

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      FitsSay(title: none.title, text: none.text)
      if let acts = none.acts, !acts.isEmpty { ActsRow(acts: acts) }
    }
    .padding(.top, 10)
    .environment(\.actsAreFlat, true)
  }
}

/// A page as all seven are laid: what’s drawn where there’s something to draw (which has its own heading and, straight under that, its own `now`), or why there’s nothing, or that
/// it’s coming; and then what’s at its foot.
struct FitsLaid<Got: FitsGot, Inside: View>: View {
  private let page: FitsPiece<Got>
  private let inside: (Got) -> Inside
  @Environment(FitsHand.self) private var hand: FitsHand?

  init(_ page: FitsPiece<Got>, @ViewBuilder inside: @escaping (Got) -> Inside) {
    self.page = page
    self.inside = inside
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 22) {
      // (the bar has no room for the name of the one that’s open on the narrowest phones)
      if let hand, hand.wide < 360 { Text(page.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side).padding(.bottom, -14) }
      switch page.state {
      case .got(let got): inside(got)
      case .none(let none):
        FitsNoneView(none)
        FitsUnder(page.now)
      case .waits:
        FitsUnder(page.now)
        FitsWaits()
      }
      FitsUnder(page.parts)
    }
    .environment(\.actsAreFlat, true)
  }
}

/// It isn’t known yet, and may not be for as long as there’s no connection. So it’s a word that’s true of both, and nothing turns.
private struct FitsWaits: View {
  @State private var isSlow = false

  var body: some View {
    Text("Not here yet")
      .font(.body)
      .foregroundStyle(Ink.soft)
      .opacity(isSlow ? 1 : 0)
      .frame(maxWidth: .infinity, minHeight: 240)
      .task {
        // (most come at once: nothing flashes up for those)
        try? await Task.sleep(nanoseconds: 350_000_000)
        withAnimation { isSlow = true }
      }
  }
}

// MARK: - Under a page

/// What’s under a page, straight on the ground with no boxes: rows with hairlines between them. What’s pressed to answer something keeps its own quiet fill, and anything else
/// is drawn as it is everywhere.
struct FitsUnder: View {
  private let parts: [Part]
  /// Rows with no name over them begin with a line, as they’re under something else.
  private let ruled: Bool
  @Environment(\.colorScheme) private var scheme

  /// (what this app can’t draw has no room kept for it)
  init(_ parts: [Part], ruled: Bool = false) {
    self.parts = parts.filter { if case .other = $0.what { false } else { true } }
    self.ruled = ruled
  }

  /// More than one was done today, so how it felt says which.
  private var isNamed: Bool {
    for part in parts { if part.id == "did", case .front(.outs(let p)) = part.what { return p.items.count > 1 } }
    return false
  }

  var body: some View {
    if !parts.isEmpty {
      VStack(alignment: .leading, spacing: 18) { ForEach(parts) { part in one(part) } }
        .environment(\.arrows, true)
        .environment(\.onCard, false)
        .environment(\.actsAreFlat, true)
    }
  }

  @ViewBuilder private func one(_ part: Part) -> some View {
    if case .list(let p) = part.what { FitsRows(part: p, ruled: ruled) } else if case .front(.outs(let p)) = part.what { FitsOuts(part: p) } else if part.id == "felt", case .choose(let p) = part.what, p.items.count == 5 {
      FrontFelt(part: p, id: part.id, isNamed: isNamed, inks: FitsInk.felt(scheme), glows: false)
    } else if case .acts = part.what {
      // (as wide as Start, and everything else)
      PartView(part).padding(.horizontal, FitsRoom.side)
    } else { PartView(part) }
  }
}

/// A list with nothing behind it. Its rows are pressed from one side of the page to the other, and their words line up with the page’s.
private struct FitsRows: View {
  let part: ListPart
  var ruled = false
  @State private var isOpen = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { PartTitle(title: title).padding(.horizontal, FitsRoom.side - 4) }
      VStack(spacing: 0) {
        if ruled, part.title == nil { RowLine(lead: 0) }
        if let fold = part.fold {
          FoldRow(label: fold, isOpen: isOpen) { withAnimation(still ? nil : Animation.small) { isOpen.toggle() } }
          if isOpen { RowLine(lead: 0) }
        }
        if part.fold == nil || isOpen { ListRows(part: part) }
      }
      .padding(.horizontal, FitsRoom.side - Room.card)
    }
  }
}

/// What they’ve done, each a row: the shape it made, its name, the day and how far, and how long it took.
private struct FitsOuts: View {
  let part: FrontOuts

  private var isBig: Bool { part.big == true }
  private var lead: CGFloat { isBig ? 64 : 44 }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { FrontTitle(title: title, act: part.end).padding(.horizontal, FitsRoom.side - 4) }
      VStack(spacing: 0) {
        ForEach(Array(part.items.enumerated()), id: \.element.id) { n, it in
          if n > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, FitsRoom.side + lead + RowView.gap).padding(.trailing, FitsRoom.side).accessibilityHidden(true) }
          FitsOut(it: it, lead: lead)
        }
      }
    }
  }
}

private struct FitsOut: View {
  let it: FrontOuts.One
  let lead: CGFloat
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  /// “Sunday, 46 km”. One with nothing to measure only says its day.
  private var under: String {
    let far = it.one.unit.map { "\(it.one.value) \($0)" }
    return [it.detail, far].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
  }
  private var says: String { it.one.says.hasPrefix(it.one.title) ? it.one.says : "\(it.one.title), \(it.one.says)" }

  var body: some View {
    Button { native.open(it.one.href) } label: {
      HStack(spacing: RowView.gap) {
        OutingMark(one: it.one, thick: lead > 50 ? 3 : 2.4, isDrawn: true).frame(width: lead, height: lead)
        let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) : AnyLayout(HStackLayout(spacing: 10))
        across {
          words.frame(maxWidth: .infinity, alignment: .leading)
          Text(it.time).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft)
        }
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(it.one.href, corner: 18)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isButton)
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(it.one.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
      if !under.isEmpty { Text(under).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }
}
