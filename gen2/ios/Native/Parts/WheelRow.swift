import SwiftUI

/// One of the day’s things on the wheel under the sun: when it is, what it is, and its sign or whoever it’s with, or a tick where it’s to do.
struct WheelRow: View {
  struct Row: Identifiable, Equatable {
    let id: String
    let time: String?
    let title: String
    let detail: String?
    let glyph: String?
    let face: Face?
    let href: String?
    let tick: Flag?

    init(_ bead: ArcPart.Bead) {
      id = bead.id
      time = bead.time
      title = bead.title
      detail = bead.detail
      glyph = bead.glyph
      face = bead.face
      href = bead.href
      tick = bead.tick
    }
    init(_ row: PaperRow) {
      id = row.id
      time = nil
      title = row.title
      detail = row.detail
      glyph = row.glyph
      face = row.face
      href = row.href
      tick = nil
    }
  }

  let row: Row
  /// It’s one of a wheel’s, all as high as each other. If not it’s as high as its words.
  let isWheel: Bool
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .body) private var wide: CGFloat = 58
  /// It’s been ticked, until the page says so itself.
  @State private var isDone: Bool?

  static let high: CGFloat = 78

  var body: some View {
    HStack(spacing: 12) {
      if let href = row.href {
        Button { native.open(href) } label: { words.contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.98))
          .grows(href, corner: 24)
      } else {
        words.accessibilityElement(children: .combine)
      }
      if let tick = row.tick { ticked(tick) }
    }
    .padding(.horizontal, 4)
    .frame(height: isWheel ? Self.high : nil)
    .frame(minHeight: Self.high)
    .onChange(of: row.tick) { _, _ in isDone = nil }
  }

  private func ticked(_ tick: Flag) -> some View {
    TickButton(on: isDone ?? tick.on, title: row.title) {
      let next = !(isDone ?? tick.on)
      withAnimation(still ? nil : Animation.small) { isDone = next }
      native.press(tick.id, value: next ? "on" : "off")
    }
    .disabled(tick.off == true)
    .padding(.trailing, 3)
    .task(id: isDone) {
      // (if the page never says so, it wasn’t done, and it goes back to how it is)
      guard isDone != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { isDone = nil }
    }
  }

  private var words: some View {
    HStack(spacing: 12) {
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
      across {
        if row.time != nil || !type.isAccessibilitySize {
          Text(row.time ?? "").font(.body.weight(.semibold)).monospacedDigit().opacity(0.92).frame(minWidth: wide, alignment: .leading)
        }
        VStack(alignment: .leading, spacing: 1) {
          Text(row.title).font(.title2.weight(.bold)).tracking(-0.4).lineLimit(isWheel ? 1 : nil).minimumScaleFactor(isWheel ? 0.8 : 1)
          if let detail = row.detail { Text(detail).font(.subheadline).opacity(0.95).lineLimit(isWheel ? 1 : nil).minimumScaleFactor(isWheel && type > .large ? 0.65 : 1) }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if row.tick == nil { sign }
    }
    .foregroundStyle(Color.white)
    .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(0.55), radius: 8, y: 1)
    .multilineTextAlignment(.leading)
    .frame(maxHeight: isWheel ? .infinity : nil)
  }

  @ViewBuilder private var sign: some View {
    if let face = row.face {
      FaceView(face, size: 46)
    } else if let glyph = row.glyph {
      Image(systemName: Glyph.symbol(glyph))
        .symbolVariant(.fill)
        .font(.system(size: 20, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: 46, height: 46)
        .background { Circle().fill(Color.white.opacity(0.22)) }
        .overlay { Circle().strokeBorder(Color.white.opacity(0.3), lineWidth: 0.5) }
        .accessibilityHidden(true)
    }
  }
}
