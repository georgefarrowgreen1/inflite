import SwiftUI

/// All: today’s answer and what’s next, and two of the other pages as pictures that open them, straight on the ground.
struct FitsAllView: View {
  let page: FitsPiece<FitsAll>
  /// The pages its two pictures are drawn from. Nil: one couldn’t be read.
  let week: FitsPiece<FitsWeek>?
  let shape: FitsPiece<FitsShape>?
  let go: (FitsId) -> Void

  init(_ page: FitsPiece<FitsAll>, week: FitsPiece<FitsWeek>?, shape: FitsPiece<FitsShape>?, go: @escaping (FitsId) -> Void) {
    self.page = page
    self.week = week
    self.shape = shape
    self.go = go
  }

  var body: some View {
    FitsLaid(page) { got in
      FitsSay(title: got.title, text: got.text)
      if let next = got.next { FitsNext(next: next).padding(.top, -2) }
      FitsUnder(page.now)
      if let head = got.week, let week, let days = week.got?.days {
        VStack(alignment: .leading, spacing: 2) {
          FitsHead(title: head.title, end: head.end, says: Self.says(head, week)) { go(.week) }
          pressed(.week) {
            FitsDays(days: days, most: 0.59, wide: 36, round: 8, gap: 2.5, rest: 16).frame(height: 92).padding(.horizontal, FitsRoom.side)
          }
        }
        .padding(.top, 2)
      }
      if let head = got.shape, let shape, let span = shape.got?.spans.first {
        VStack(alignment: .leading, spacing: -4) {
          FitsHead(title: head.title, end: head.end, says: Self.says(head, shape)) { go(.shape) }
          // (from one edge of the page to the other)
          pressed(.shape) { FitsShapeSmall(span: span).frame(height: 120).padding(.horizontal, -Room.side) }
        }
      }
    }
    .fitsDraws(.all)
  }

  /// A picture that opens its page. Its heading’s a button that does the same, and says all of it, so whoever’s listening isn’t told twice.
  private func pressed<Inside: View>(_ to: FitsId, @ViewBuilder inside: () -> Inside) -> some View {
    Button { go(to) } label: { inside().contentShape(Rectangle()) }
      .buttonStyle(Pressing(small: 0.99))
      .accessibilityHidden(true)
  }

  /// “This week, 2 hours 20 of 7 hours”: what that page says of itself in the bar, under the name that’s here.
  private static func says(_ head: FitsAll.Head, _ page: some FitsSaid) -> String {
    let its = page.says.hasPrefix(page.label + ", ") ? String(page.says.dropFirst(page.label.count + 2)) : head.end ?? ""
    return its.isEmpty ? head.title : "\(head.title), \(its)"
  }
}

/// What’s next as the shape it is, which opens it, and what can be done about it.
private struct FitsNext: View {
  let next: FitsAll.Next
  @ScaledMetric(relativeTo: .body) private var small: CGFloat = 108
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  /// (today’s is named over it already)
  private var isNamed: Bool { next.over != nil || next.bits.isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if let href = next.href {
        Button { native.open(href) } label: { face.contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.985))
          .grows(href, corner: 8)
          .accessibilityLabel(next.says)
      } else { face.accessibilityElement(children: .ignore).accessibilityLabel(next.says) }
      if let acts = next.acts, !acts.isEmpty { buttons(acts) }
    }
    .padding(.horizontal, FitsRoom.side)
  }

  private var face: some View {
    VStack(alignment: .leading, spacing: 12) {
      if isNamed {
        let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
        across {
          Text(next.name).font(.title3.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
          Text([next.over, next.time].compactMap { $0 }.joined(separator: ", ")).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft)
        }
        .multilineTextAlignment(.leading)
        .frame(minHeight: next.bits.isEmpty ? Look.tap : nil)
      }
      if !next.bits.isEmpty { PlanShape(pieces: next.bits, gap: 3, round: 8, inks: { FitsInk.zone($0) }).frame(height: 92) }
    }
  }

  /// The one that’s most of it, and the other beside it. In the largest words, one over the other.
  @ViewBuilder private func buttons(_ acts: [Act]) -> some View {
    if acts.count == 2, acts[0].kind == .go {
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 9)) : AnyLayout(HStackLayout(spacing: 9))
      across {
        ActButton(acts[0])
        ActButton(acts[1]).frame(width: type.isAccessibilitySize ? nil : small)
      }
    } else { ActsRow(acts: acts) }
  }
}

/// Fitness and tiredness as two lines, with what’s between them: pink where they’re more tired than fit, blue where they’re fresher. Paler after today.
private struct FitsShapeSmall: View {
  let span: FitsSpan
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn

  var body: some View {
    GeometryReader { room in
      Lines(laid: Laid(span, wide: Double(room.size.width), tall: Double(room.size.height)), scheme: scheme, part: isDrawn ? 1 : 0)
    }
    .accessibilityHidden(true)
  }

  /// (worked out once, and not at each step as it draws itself in)
  private struct Laid {
    var fit = Path()
    var tired = Path()
    var over = Path()
    var under = Path()
    var now: CGPoint?

    init(_ span: FitsSpan, wide: Double, tall: Double) {
      guard wide > 1, tall > 1 else { return }
      let two = FitsLines.spots(span, wide: wide, tall: tall)
      fit = FitsArc.line(two.fit)
      tired = FitsArc.line(two.tired)
      for piece in FitsLines.between(two.tired, two.fit) {
        var path = Path()
        path.addLines(piece.edge.map { CGPoint(x: $0.x, y: $0.y) })
        path.closeSubpath()
        if piece.isOver { over.addPath(path) } else { under.addPath(path) }
      }
      if two.fit.indices.contains(span.now) { now = CGPoint(x: two.fit[span.now].x, y: two.fit[span.now].y) }
    }
  }

  private struct Lines: View, Animatable {
    let laid: Laid
    let scheme: ColorScheme
    var part: Double
    var animatableData: Double {
      get { part }
      set { part = newValue }
    }

    var body: some View {
      let laid = laid, scheme = scheme, part = part
      Canvas { context, size in
        let isDark = scheme == .dark, today = laid.now?.x ?? size.width
        var all = context
        if part < 1 { all.clip(to: Path(CGRect(x: 0, y: -20, width: size.width * CGFloat(part), height: size.height + 40))) }
        all.fill(laid.over, with: .color(FitsInk.of(FitsScale.tired, scheme).opacity(isDark ? 0.24 : 0.18)))
        all.fill(laid.under, with: .color(FitsInk.of(FitsScale.easy, scheme).opacity(isDark ? 0.28 : 0.18)))
        func lines(_ from: CGFloat, _ to: CGFloat, _ clear: Double) {
          guard to > from else { return }
          var its = all
          its.clip(to: Path(CGRect(x: from, y: -20, width: to - from, height: size.height + 40)))
          its.opacity = clear
          its.stroke(laid.tired, with: .color(FitsInk.of(FitsScale.tired, scheme)), style: StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round))
          its.stroke(laid.fit, with: .color(FitsInk.of(FitsScale.fit, scheme)), style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
        }
        lines(-10, today, 1)
        lines(today, size.width + 10, isDark ? 0.42 : 0.38)
        if let now = laid.now { all.fill(Path(ellipseIn: CGRect(x: now.x - 7, y: now.y - 7, width: 14, height: 14)), with: .color(FitsInk.of(FitsScale.fit, scheme))) }
      }
    }
  }
}
