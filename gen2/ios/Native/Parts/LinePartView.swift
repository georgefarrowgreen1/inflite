import SwiftUI

/// How something’s gone over time, as one line, and where it’s going, dotted. `says` is the same for someone who can’t see it.
struct LinePartView: View {
  private let part: LinePart
  @State private var drawn: Double = 0
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.onCard) private var onCard

  init(_ part: LinePart) { self.part = part }

  /// The last that’s been measured: what’s to come is dotted from there.
  private var now: Int {
    let last = max(0, part.points.count - 1)
    return min(last, max(0, part.ahead ?? last))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if onCard {
        PartHead(title: part.title, value: part.value, detail: part.detail)
        chart
      } else {
        PartTitle(title: part.title)
        VStack(alignment: .leading, spacing: 10) {
          chart
          if part.value != nil || part.detail != nil { said }
        }
        .padding(Room.card)
        .card()
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([part.title, part.value, part.detail].compactMap { $0 }.joined(separator: ", "))
    .accessibilityValue(part.says)
  }

  private var chart: some View {
    VStack(alignment: .leading, spacing: 8) {
      LineChart(points: part.points, now: now, drawn: still ? 1 : drawn)
        .frame(height: 96)
        .firstSeen { withAnimation(still ? nil : .easeInOut(duration: 1.1)) { drawn = 1 } }
      if let ends = part.ends, ends.count == 2 {
        HStack {
          Text(ends[0])
          Spacer(minLength: 8)
          Text(ends[1]).multilineTextAlignment(.trailing)
        }
        .font(.footnote)
        .foregroundStyle(Ink.soft)
      }
    }
  }

  private var said: some View {
    VStack(alignment: .leading, spacing: 2) {
      if let value = part.value {
        Text(value)
          .font(.body.weight(.semibold))
          .monospacedDigit()
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .numericText())
          .animation(still ? nil : Animation.small, value: value)
      }
      if let detail = part.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// The line itself: warm for what’s been, a dot at now, and dots on from there.
private struct LineChart: View {
  let points: [Double?]
  let now: Int
  let drawn: Double

  private var hasMore: Bool { now < points.count - 1 }

  var body: some View {
    ZStack {
      LineArea(points: points, from: 0, to: now)
        .fill(LinearGradient(colors: [Glow.gold.opacity(0.42), Glow.gold.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(drawn)
      if hasMore {
        LineShape(points: points, from: now, to: points.count - 1)
          .stroke(Ink.soft, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round, dash: [0.1, 8]))
          .opacity(drawn)
      }
      LineShape(points: points, from: 0, to: now)
        .trim(from: 0, to: drawn)
        .stroke(LinearGradient(colors: [Glow.gold, Glow.coral], startPoint: .leading, endPoint: .trailing), style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
      LineDot(points: points, at: now)
        .fill(Color.white)
        .overlay { LineDot(points: points, at: now).stroke(hasMore ? Glow.gold : Glow.coral, lineWidth: 3) }
        .opacity(drawn >= 1 ? 1 : 0)
    }
    .padding(.horizontal, 7)
  }
}

/// A part’s own title, with its figure at the end.
struct PartHead: View {
  let title: String
  var value: String?
  var detail: String?
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(title).font(.body.weight(.semibold)).frame(maxWidth: .infinity, alignment: .leading)
        if let value {
          Text(value)
            .font(.body.weight(.semibold))
            .monospacedDigit()
            .contentTransition(still ? .identity : .numericText())
            .animation(still ? nil : Animation.small, value: value)
        }
      }
      .foregroundStyle(Ink.main)
      if let detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
  }
}

private struct Spread {
  /// Where each point is, or nil where nothing was measured.
  let at: [CGPoint?]

  init(_ points: [Double?], in rect: CGRect) {
    let known = points.compactMap { $0 }
    let low = known.min() ?? 0, high = known.max() ?? 0
    let tall = high - low
    let across = CGFloat(max(1, points.count - 1))
    var out: [CGPoint?] = []
    for (i, point) in points.enumerated() {
      guard let point else {
        out.append(nil)
        continue
      }
      // (level all along: in the middle, and not on the floor)
      let up: CGFloat = tall > 0 ? CGFloat((point - low) / tall) : 0.5
      out.append(CGPoint(x: rect.minX + rect.width * CGFloat(i) / across, y: rect.maxY - 9 - (rect.height - 18) * up))
    }
    at = out
  }

  /// Those from one to another, in as many pieces as there are gaps between them.
  func runs(_ from: Int, _ to: Int) -> [[CGPoint]] {
    var out: [[CGPoint]] = [], run: [CGPoint] = []
    for (i, point) in at.enumerated() where i >= from && i <= to {
      if let point {
        run.append(point)
      } else if !run.isEmpty {
        out.append(run)
        run = []
      }
    }
    if !run.isEmpty { out.append(run) }
    return out
  }
}

private struct LineShape: Shape {
  let points: [Double?]
  let from: Int
  let to: Int

  func path(in rect: CGRect) -> Path {
    var path = Path()
    for run in Spread(points, in: rect).runs(from, to) { path.addLines(run) }
    return path
  }
}

/// What’s under the line.
private struct LineArea: Shape {
  let points: [Double?]
  let from: Int
  let to: Int

  func path(in rect: CGRect) -> Path {
    var path = Path()
    for run in Spread(points, in: rect).runs(from, to) {
      guard run.count > 1, let first = run.first, let last = run.last else { continue }
      path.addLines([CGPoint(x: first.x, y: rect.maxY)] + run + [CGPoint(x: last.x, y: rect.maxY)])
      path.closeSubpath()
    }
    return path
  }
}

private struct LineDot: Shape {
  let points: [Double?]
  let at: Int

  func path(in rect: CGRect) -> Path {
    guard let place = Spread(points, in: rect).runs(0, at).last?.last else { return Path() }
    return Path(ellipseIn: CGRect(x: place.x - 6, y: place.y - 6, width: 12, height: 12))
  }
}
