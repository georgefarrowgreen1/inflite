import SwiftUI

/// How much room’s left, large, and one bar of what’s in the rest.
struct TuneRoom: View {
  let part: RoomBit
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 76
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      VStack(alignment: .leading, spacing: 0) {
        Text(part.name).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 8) { figure }
          VStack(alignment: .leading, spacing: 0) { figure }
        }
      }
      bar.frame(height: 22)
    }
    .padding(.horizontal, 4)
    .padding(.bottom, 8)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(part.items.map { "\($0.name), \($0.value)" }.joined(separator: ". "))
  }

  @ViewBuilder private var figure: some View {
    Text(part.value)
      .font(.system(size: min(large, 104), weight: .bold))
      .tracking(-2.5)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .foregroundStyle(Ink.main)
      .contentTransition(still ? .identity : .numericText())
    Text(part.unit).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft)
  }

  private var bar: some View {
    let widths = RoomSums.widths(part.items.map(\.part))
    return GeometryReader { room in
      HStack(spacing: 3) {
        ForEach(Array(part.items.enumerated()), id: \.element.id) { at, piece in
          Rectangle().fill(piece.hue.flat).frame(width: max(2, room.size.width * CGFloat(widths[at]) - 3))
        }
        Rectangle().fill(Ink.fill)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
    .animation(still ? nil : Animation.page, value: part)
  }
}
