import SwiftUI

/// The few they’re in touch with most: afloat, as big as they’re close, where the page says how close that is; else four abreast, or two in the largest letters.
struct FacesPartView: View {
  private let part: FacesPart
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: FacesPart) { self.part = part }

  var body: some View {
    if type.isAccessibilitySize {
      LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 16) {
        ForEach(part.items) { one in FaceButton(one: one, size: 92, lines: 2) }
      }
    } else if part.items.contains(where: { $0.near != nil }) {
      // (it’s as wide as the page is)
      PoolView(part.items).padding(.horizontal, -Room.side)
    } else {
      // (a narrow phone has smaller faces, never fewer)
      ViewThatFits(in: .horizontal) {
        row(74)
        row(58)
      }
    }
  }

  private func row(_ size: CGFloat) -> some View {
    HStack(alignment: .top, spacing: 8) {
      ForEach(part.items.prefix(4)) { one in
        FaceButton(one: one, size: size, lines: 1).frame(maxWidth: .infinity)
      }
      // (fewer than four keep to the same places)
      ForEach(Array(0..<max(0, 4 - part.items.count)), id: \.self) { _ in
        Color.clear.frame(width: size + 4, height: 1).frame(maxWidth: .infinity)
      }
    }
  }
}

private struct FaceButton: View {
  let one: FacesPart.One
  let size: CGFloat
  let lines: Int
  @EnvironmentObject private var native: Native

  var body: some View {
    Button { native.open(one.href) } label: {
      VStack(spacing: 7) {
        FaceView(one.face, size: size)
          .overlay { if (one.count ?? 0) > 0 { Circle().strokeBorder(Glow.accent, lineWidth: 3).padding(-6) } }
          .overlay(alignment: .bottomTrailing) { if one.on == true { dot } }
        Text(one.name)
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Ink.main)
          .lineLimit(lines)
          .multilineTextAlignment(.center)
          .frame(width: lines == 1 ? size + 4 : nil)
      }
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows(one.href, corner: size / 2)
    .accessibilityLabel(one.face.name)
    .accessibilityValue([one.says, one.on == true ? "Here now" : nil].compactMap { $0 }.joined(separator: ". "))
  }

  private var dot: some View {
    Circle()
      .fill(Glow.on)
      .frame(width: 13, height: 13)
      .padding(3)
      .background(Look.ground, in: Circle())
  }
}
