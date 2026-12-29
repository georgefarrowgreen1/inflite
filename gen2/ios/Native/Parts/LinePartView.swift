import SwiftUI

/// How something’s gone over time, as one line. `says` is the same for someone who can’t see it.
struct LinePartView: View {
  private let part: LinePart
  @State private var drawn: Double = 0
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: LinePart) { self.part = part }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartHead(title: part.title, value: part.value, detail: part.detail)
      ZStack {
        LineShape(points: part.points)
          .trim(from: 0, to: still ? 1 : drawn)
          .stroke(Ink.main, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
        LineEnd(points: part.points).fill(Ink.main).opacity(still || drawn >= 1 ? 1 : 0)
      }
      .frame(height: 74)
      .padding(.horizontal, 6)
      .onAppear { withAnimation(.easeOut(duration: 0.9)) { drawn = 1 } }
      if let ends = part.ends, ends.count == 2 {
        HStack {
          Text(ends[0])
          Spacer(minLength: 8)
          Text(ends[1])
        }
        .font(.footnote)
        .foregroundStyle(Ink.soft)
      }
    }
    .padding(Room.card)
    .card()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([part.title, part.value, part.detail].compactMap { $0 }.joined(separator: ", "))
    .accessibilityValue(part.says)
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
      out.append(CGPoint(x: rect.minX + rect.width * CGFloat(i) / across, y: rect.maxY - 6 - (rect.height - 12) * up))
    }
    at = out
  }
}

private struct LineShape: Shape {
  let points: [Double?]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    var pen = false
    for point in Spread(points, in: rect).at {
      guard let point else {
        pen = false
        continue
      }
      if pen { path.addLine(to: point) } else { path.move(to: point) }
      pen = true
    }
    return path
  }
}

private struct LineEnd: Shape {
  let points: [Double?]

  func path(in rect: CGRect) -> Path {
    guard let last = Spread(points, in: rect).at.last(where: { $0 != nil }), let at = last else { return Path() }
    return Path(ellipseIn: CGRect(x: at.x - 6, y: at.y - 6, width: 12, height: 12))
  }
}

// MARK: - Bars

struct BarsPartView: View {
  private let part: BarsPart
  @State private var grown = false
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: BarsPart) { self.part = part }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let title = part.title {
        Text(title).font(.body.weight(.semibold)).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
      }
      ForEach(Array(part.rows.enumerated()), id: \.offset) { _, bar in one(bar) }
    }
    .padding(Room.card)
    .card()
    .onAppear { withAnimation(still ? nil : .easeOut(duration: 0.7)) { grown = true } }
  }

  private func one(_ bar: BarsPart.Bar) -> some View {
    let part = CGFloat(min(1, max(0, bar.part)))
    return VStack(spacing: 5) {
      HStack(alignment: .firstTextBaseline) {
        Text(bar.name).font(.callout).frame(maxWidth: .infinity, alignment: .leading)
        Text(bar.value).font(.callout.weight(.semibold)).monospacedDigit()
      }
      .foregroundStyle(Ink.main)
      Capsule()
        .fill(Ink.fill)
        .frame(height: 8)
        .overlay(alignment: .leading) {
          GeometryReader { room in
            Capsule().fill(Ink.main).frame(width: part == 0 ? 0 : max(8, room.size.width * (grown || still ? part : 0)))
          }
        }
        .animation(still ? nil : Animation.small, value: bar.part)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(bar.name)
    .accessibilityValue(bar.value)
  }
}
