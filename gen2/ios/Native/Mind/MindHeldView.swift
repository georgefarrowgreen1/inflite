import SwiftUI
import UIKit

/// Which figure is held, and on which page. The title opens it, MindPage draws it, and the line at the foot says more about it for as long as it’s open.
@MainActor @Observable final class MindHolds {
  static let shared = MindHolds()
  private(set) var open: HeldFigure.Open?

  /// The one that’s held on this page, and nil on any other.
  func on(_ mind: MindPart?) -> MindHeld? { open?.held(on: mind) }
  /// Held again, it goes back.
  func hold(_ held: MindHeld, on mind: MindPart) { open = on(mind)?.id == held.id ? nil : HeldFigure.Open(id: held.id, page: HeldFigure.page(mind)) }
  func shut() { if open != nil { open = nil } }
  /// Where what they’ve said aloud goes: to what’s held, where something is and that’s the page they said it on. It’s put back as it’s said.
  func takes(on path: String) -> String? {
    guard open != nil, path == "/ask", Native.shared.path == path, let held = on(Native.shared.papers[path]?.mind) else { return nil }
    shut()
    return held.field
  }
}

extension MindPart {
  /// What the line at the foot says, and what’s said in it is said of: what’s held, or the page.
  @MainActor var lineNow: MindSaying? { pill.line == nil ? nil : MindHolds.shared.on(self)?.line ?? pill.line }
  @MainActor var fieldNow: String { MindHolds.shared.on(self)?.field ?? pill.field ?? "say" }
}

extension MindInks {
  /// What’s held, in the title and among its rows: the one gold thing there is, and white once what it’s about has been done (`mindLooks`).
  static func held(_ looks: MindLooks) -> Color { looks == .kept ? Color.white : sun }
}

// MARK: - Holding it

/// Words with figures in them: held, they show where the first of those is from, and whoever hears the page has each of them by name. (It’s the same whether or not there are any, so that nothing’s drawn afresh as they come)
struct MindCanHold: ViewModifier {
  let mind: MindPart
  let place: MindHeld.Place

  private var all: [MindHeld] { mind.holds.filter { $0.place == place } }

  func body(content: Content) -> some View {
    content
      .contentShape(Rectangle())
      // (the phone’s own way of holding, as what’s slid is the page’s to scroll)
      .gesture(DayHold(began: { _ in if let first = HeldFigure.first(mind.holds, place) { MindHolds.shared.hold(first, on: mind) } }, moved: { _ in }, ended: { _ in }))
      .accessibilityActions { ForEach(all) { held in Button("Where \(held.line.about ?? held.put) is from") { MindHolds.shared.hold(held, on: mind) } } }
  }
}

// MARK: - What’s under it

/// Lifts the part of the day that a figure’s from off the page, under the words it’s in, with the rest of the page soft behind. Pressed anywhere else, it goes back.
struct MindHeldOver: ViewModifier {
  let mind: MindPart
  /// Where the words at the top of the page end.
  let under: CGFloat
  @State private var tall: CGFloat = 0
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private static let gap: CGFloat = 16
  private var comes: AnyTransition { still ? .opacity : .scale(scale: 0.96, anchor: .top).combined(with: .offset(y: -10)).combined(with: .opacity) }

  func body(content: Content) -> some View {
    let held = MindHolds.shared.on(mind)
    content
      // (one that’s longer than the page makes the page longer, to be read to its end)
      .frame(minHeight: held == nil ? nil : under + Self.gap + tall + 24, alignment: .top)
      .overlay(alignment: .top) {
        if let held {
          ZStack(alignment: .top) {
            Color.clear.contentShape(Rectangle()).onTapGesture { MindHolds.shared.shut() }.accessibilityHidden(true)
            MindHeldCard(held: held)
              .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
              .padding(.top, under + Self.gap)
          }
          .id(held.id)
          .transition(comes)
        }
      }
      .animation(still ? .easeOut(duration: 0.2) : .spring(response: 0.38, dampingFraction: 0.84), value: held?.id)
      .sensoryFeedback(.impact(weight: .medium), trigger: held?.id) { _, now in now != nil }
      // (another answer, another page, or something over this one: it doesn’t come back by itself)
      .onChange(of: held == nil) { _, none in if none { MindHolds.shared.shut() } }
      .onChange(of: shows) { _, now in if !now { MindHolds.shared.shut() } }
      .onChange(of: native.over == nil) { _, none in if !none { MindHolds.shared.shut() } }
      .onDisappear { MindHolds.shared.shut() }
  }
}

/// The day down a thin line, from the figure to what it comes down to: how long each thing allows for is how far it is to the next. The figure itself is the one that’s lit, here and in the title.
private struct MindHeldCard: View {
  let held: MindHeld
  @AccessibilityFocusState private var reads: Bool
  @Environment(Native.self) private var native
  @Environment(\.colorSchemeContrast) private var contrast

  private var soft: Color { Color.white.opacity(contrast == .increased ? 1 : 0.8) }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      // (what it is, for whoever can’t see that the figure over it is lit: they’re taken to this as it opens)
      Color.clear.frame(height: 1).accessibilityElement().accessibilityLabel(held.heard).accessibilityAddTraits(.isHeader).accessibilityFocused($reads)
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(held.rows.enumerated()), id: \.element.id) { nth, row in MindHeldRow(row: row, isLast: nth == held.rows.count - 1, hasTimes: held.rows.contains { $0.time != nil }) }
      }
      // (beside what shuts it)
      .padding(.trailing, 28)
      if let says = held.says { Text(says).font(.system(.subheadline, weight: .semibold)).foregroundStyle(soft).fixedSize(horizontal: false, vertical: true).padding(.top, 14) }
      if let open = held.open { door(open).padding(.top, 14) } else { Color.clear.frame(height: 18) }
    }
    .padding(.top, 18)
    .padding(.horizontal, 20)
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay(alignment: .topTrailing) { shuts }
    .foregroundStyle(Color.white)
    .mindBack(26, over: true)
    .padding(.horizontal, Room.side)
    .accessibilityElement(children: .contain)
    .accessibilityAction(.escape) { MindHolds.shared.shut() }
    .task {
      // (once it’s been drawn: there’s nothing to go to before that)
      try? await Task.sleep(nanoseconds: 450_000_000)
      if !Task.isCancelled { reads = true }
    }
  }

  private var shuts: some View {
    Button { MindHolds.shared.shut() } label: {
      Image(systemName: "xmark").font(.system(size: 15, weight: .semibold)).foregroundStyle(soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .padding(.top, 6)
    .padding(.trailing, 6)
    .accessibilityLabel("Close")
  }

  private func door(_ open: MindHeld.Door) -> some View {
    Button {
      MindHolds.shared.shut()
      native.open(open.href)
    } label: {
      HStack(spacing: 8) {
        Text(open.label).font(.system(.body, weight: .semibold)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        Image(systemName: "chevron.right").font(.system(.subheadline, weight: .semibold)).foregroundStyle(soft)
      }
      .padding(.vertical, 12)
      .frame(minHeight: 50)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .overlay(alignment: .top) { Color.white.opacity(contrast == .increased ? 0.6 : 0.22).frame(height: 0.8).accessibilityHidden(true) }
  }
}

/// A time, and what’s then. Where the letters are very large the time’s over the words, so that neither’s squeezed.
private struct MindHeldRow: View {
  let row: MindHeld.Row
  let isLast: Bool
  let hasTimes: Bool
  /// The middle of the first line of words, which the dot’s beside.
  @ScaledMetric(relativeTo: .body) private var middle: CGFloat = 11
  @ScaledMetric(relativeTo: .body) private var dot: CGFloat = 9
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.mindLooks) private var looks
  @Environment(\.colorSchemeContrast) private var contrast

  private var isOn: Bool { row.on == true }
  private var ink: Color { isOn ? MindInks.held(looks) : Color.white }
  /// Somebody’s own words, which are smaller than what’s said of them.
  private var isQuote: Bool { row.detail?.hasPrefix("“") == true }

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      if hasTimes, !type.isAccessibilitySize {
        ZStack(alignment: .trailing) {
          Text(verbatim: "00:00").hidden()
          if let time = row.time { Text(verbatim: time).foregroundStyle(ink) }
        }
        .font(.system(.body, weight: .semibold))
        .monospacedDigit()
        .lineLimit(1)
        .fixedSize()
      }
      words
        .padding(.bottom, isLast ? 0 : CGFloat(HeldFigure.gap(row.gap)))
        .padding(.leading, dot + 12)
        .background(alignment: .topLeading) { rail }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(HeldFigure.spoken(row))
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 2) {
      if type.isAccessibilitySize, let time = row.time { Text(verbatim: time).font(.system(.body, weight: .semibold)).monospacedDigit().foregroundStyle(ink) }
      Text(verbatim: row.title).font(.system(.body, weight: .semibold)).foregroundStyle(ink)
      if let detail = row.detail { Text(verbatim: detail).font(isQuote ? .footnote : .subheadline).foregroundStyle(Color.white.opacity(contrast == .increased ? 1 : 0.8)) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// From the middle of this dot to the middle of the next, which is drawn over its end.
  private var rail: some View {
    ZStack(alignment: .top) {
      if !isLast { Rectangle().fill(Color.white.opacity(contrast == .increased ? 0.7 : 0.34)).frame(width: 1.5).padding(.top, middle).padding(.bottom, -middle) }
      Circle().fill(ink).frame(width: dot, height: dot).scaleEffect(isOn ? 1.3 : 1).offset(y: middle - dot / 2)
    }
    .frame(width: dot)
  }
}
