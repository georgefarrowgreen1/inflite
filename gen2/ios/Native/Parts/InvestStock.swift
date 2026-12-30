import SwiftUI

/// The top of an investment’s page: whose it is, one large figure, and what its price has done, from one side of the phone to the other. A finger slid along the
/// line has the figure say what it was then, and where they bought or sold it says that. Let go, it comes back to now.
struct InvestStock: View {
  let part: StockBit
  @State private var held: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 390
  @Environment(\.accessibilityReduceMotion) private var still

  private var points: [StockBit.Spot] { part.line?.points ?? [] }
  private var ink: InvestInk { InvestInk(part.ink) }
  private var at: Int { min(held ?? points.count - 1, points.count - 1) }
  private var near: Int { InvestSums.near(9, points: points.count, width: Double(wide)) }
  /// What’s bought or sold where they are, for a tick of its own.
  private var mark: Int? { held == nil ? nil : part.line.flatMap { InvestSums.mark($0, at: at, near: near)?.at } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      InvestName(part: part)
      InvestFigure(part: part, big: then?.value ?? part.big, then: then?.said)
        .animation(still ? nil : Animation.small, value: held)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(part.line?.says ?? part.name)
        .accessibilityValue(voice)
        .accessibilityAdjustableAction { way in
          guard !points.isEmpty else { return }
          isHeld = false
          held = sums.step(from: at, on: way == .increment)
        }
        .padding(.top, 18)
      line.padding(.top, 14)
      if let spans = part.spans, !spans.items.isEmpty { InvestSpans(spans: spans).padding(.top, 14) }
      if let more = part.more, !more.isEmpty {
        Text(more)
          .font(.footnote)
          .foregroundStyle(Ink.soft)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, 4)
          .padding(.top, 12)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .sensoryFeedback(.selection, trigger: sums.notch(at)) { _, _ in isHeld }
    .sensoryFeedback(.impact(weight: .light), trigger: mark) { _, now in isHeld && now != nil }
    .onChange(of: part.line) { _, _ in if !isHeld { held = nil } }
    .task(id: isHeld) {
      // (it stays a moment, to be read, before it goes back)
      guard !isHeld, held != nil else { return }
      try? await Task.sleep(nanoseconds: 900_000_000)
      if !Task.isCancelled { withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { held = nil } }
    }
  }

  private var sums: TrackSums { TrackSums(parts: points.map(\.part), width: Double(wide), height: Double(InvestLine.tall)) }

  private var then: (value: String, said: (text: String, isMark: Bool))? {
    guard held != nil, let line = part.line, points.indices.contains(at) else { return nil }
    return (points[at].value, InvestSums.said(line, at: at, near: near, each: part.each))
  }
  private var voice: String {
    if let then { return [then.value, then.said.text].joined(separator: ", ") }
    return [part.big, part.beside?.text, part.under?.text].compactMap { $0 }.joined(separator: ", ")
  }

  @ViewBuilder private var line: some View {
    if part.line != nil, points.count > 1 {
      InvestLine(parts: points.map(\.part), marks: part.line?.marks ?? [], close: part.line?.close, ink: ink.line, at: at, isOut: held != nil, isHeld: isHeld, wide: $wide) { x in
        if let x {
          if !isHeld { isHeld = true }
          let now = sums.near(Double(x))
          if held != now { held = now }
        } else { isHeld = false }
      }
    } else if let none = part.none {
      Text(none)
        .font(.subheadline)
        .foregroundStyle(Ink.soft)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, minHeight: 92, alignment: .leading)
        .padding(.horizontal, 4)
    } else if part.waits == true {
      ProgressView()
        .frame(maxWidth: .infinity)
        .frame(height: InvestLine.tall)
        .accessibilityLabel("Getting what its price has done")
    }
  }
}

/// Its letter on its colour, its name, and how many they have.
private struct InvestName: View {
  let part: StockBit
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 46
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let ink = InvestInk(part.ink), across: CGFloat = min(size, 72)
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 12))
    laid {
      Text(part.letter)
        .font(.system(size: across * 0.42, weight: .bold))
        .foregroundStyle(.white)
        .frame(width: across, height: across)
        .background(LinearGradient(colors: [ink.top, ink.foot], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: across * 0.3, style: .continuous))
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 1) {
        Text(part.name).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
        if let detail = part.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// The page’s one large figure, and beside it or under it which way it’s gone. While it’s slid, both say how it was.
private struct InvestFigure: View {
  let part: StockBit
  let big: String
  let then: (text: String, isMark: Bool)?
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 64
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let beside = part.beside {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 11) {
            // (beside the figure only where there’s room for all of both)
            figure.fixedSize()
            side(beside).lineLimit(1).fixedSize()
          }
          VStack(alignment: .leading, spacing: 4) {
            figure
            side(beside)
          }
        }
      } else {
        figure
        if part.under != nil || part.line != nil { under }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var figure: some View {
    Text(big)
      .font(.system(size: min(large, 96), weight: .bold))
      .tracking(-2.4)
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      .contentTransition(still ? .identity : .numericText())
  }

  private func side(_ told: StockBit.Told) -> some View {
    Text(then?.text ?? told.text)
      .font(.body.weight(.semibold))
      .foregroundStyle(then == nil ? InvestInk.words(told.tone, dark: scheme == .dark) : AnyShapeStyle(Ink.soft))
      .contentTransition(.opacity)
  }

  /// (its line’s always there, so that nothing moves as a finger comes down)
  private var under: some View {
    HStack(alignment: .firstTextBaseline, spacing: 7) {
      if then == nil, let tone = part.under?.tone {
        Image(systemName: tone == .up ? "arrow.up" : "arrow.down").font(.subheadline.weight(.bold))
      }
      Text(then?.text ?? part.under?.text ?? " ")
        .font(.body.weight(.semibold))
        .fixedSize(horizontal: false, vertical: true)
        .contentTransition(.opacity)
    }
    .foregroundStyle(then == nil ? InvestInk.words(part.under?.tone, dark: scheme == .dark) : AnyShapeStyle(Ink.soft))
    .padding(.horizontal, 2)
  }
}

/// How far back the line goes: five side by side, or along a line that’s pushed where there isn’t room.
private struct InvestSpans: View {
  let spans: StockBit.Spans
  /// What’s just been chosen, until the page says so itself.
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var on: String { mine ?? spans.on }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 0) {
        ForEach(Array(spans.items.enumerated()), id: \.element.id) { n, item in
          if n > 0 { Spacer(minLength: 4) }
          pill(item)
        }
      }
      .sensoryFeedback(.selection, trigger: on)
      .accessibilityElement(children: .contain)
      .accessibilityLabel("How far back")
      KindChips(label: "How far back", items: spans.items.map { ChoosePart.Item(id: $0.id, label: $0.label) }, on: on) { chose($0) }
    }
    .onChange(of: spans.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private func pill(_ item: StockBit.Span) -> some View {
    let isOn = item.id == on
    return Button { if !isOn { chose(item.id) } } label: {
      Text(item.label)
        .font(.subheadline.weight(.semibold))
        .lineLimit(1)
        .fixedSize()
        .foregroundStyle(isOn ? AnyShapeStyle(Room.ground) : AnyShapeStyle(Ink.main))
        .padding(.horizontal, 13)
        .frame(minHeight: 40)
        .background(isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.fill), in: Capsule())
        .animation(still ? nil : Animation.small, value: isOn)
        .frame(minWidth: 44, minHeight: 44)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private func chose(_ to: String) {
    mine = to
    native.press("over", value: to)
  }
}
