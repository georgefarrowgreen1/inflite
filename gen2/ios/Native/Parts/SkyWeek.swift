import SwiftUI

/// The days side by side, a week of them at once: how each looks, whether it’ll rain, and how warm and how cold out of all of them. The one that’s picked is what the
/// page is about.
struct SkyWeek: View {
  let days: [SkyPart.Day]
  let on: String
  let pick: (String) -> Void
  @State private var all = false
  @Namespace private var space
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Group { if type.isAccessibilitySize { list } else { across } }
      .skyCard()
      .sensoryFeedback(.selection, trigger: on)
  }

  private var across: some View {
    ScrollViewReader { reader in
      ScrollView(.horizontal) {
        HStack(spacing: 0) {
          ForEach(days) { day in
            Button { pick(day.day) } label: { DayColumn(day: day, isOn: day.day == on, space: space) }
              .buttonStyle(Pressing(small: 0.94))
              .containerRelativeFrame(.horizontal, count: 7, spacing: 0)
              .modifier(Told(day: day, isOn: day.day == on))
              .id(day.day)
          }
        }
      }
      .scrollIndicators(.hidden)
      .contentMargins(.horizontal, 5, for: .scrollContent)
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .onChange(of: on) { _, now in withAnimation(still ? nil : Animation.page) { reader.scrollTo(now) } }
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }

  // (the largest words have a row for each)
  private var list: some View {
    VStack(spacing: 0) {
      ForEach(all ? days : Array(days.prefix(7))) { day in
        Button { pick(day.day) } label: { DayRow(day: day, isOn: day.day == on) }
          .buttonStyle(Pressing(small: 0.985))
          .modifier(Told(day: day, isOn: day.day == on))
      }
      if days.count > 7 {
        Button { withAnimation(still ? nil : Animation.page) { all.toggle() } } label: {
          Text(all ? "Fewer days" : "More days").font(.body.weight(.semibold)).foregroundStyle(Glow.words).frame(maxWidth: .infinity, minHeight: 56).contentShape(Rectangle())
        }
      }
    }
    .padding(8)
  }
}

private struct Told: ViewModifier {
  let day: SkyPart.Day
  let isOn: Bool
  func body(content: Content) -> some View {
    content
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(day.says)
      .accessibilityValue("High \(day.high), low \(day.low)")
      .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
      .accessibilityIdentifier("day:\(day.day)")
  }
}

private struct DayColumn: View {
  let day: SkyPart.Day
  let isOn: Bool
  let space: Namespace.ID

  var body: some View {
    VStack(spacing: 3) {
      Text(day.short).font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
      SkySign(day.glyph, size: 25).frame(height: 28)
      Text(day.chance ?? " ").font(.caption2.weight(.semibold)).foregroundStyle(SkyInk.rain).lineLimit(1).minimumScaleFactor(0.8)
      Text(day.high).font(.subheadline.weight(.semibold))
      RangeBar(day: day).frame(width: 6, height: 40)
      Text(day.low).font(.subheadline).opacity(0.82)
    }
    .monospacedDigit()
    .foregroundStyle(.white)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity)
    .background {
      if isOn {
        RoundedRectangle(cornerRadius: 20, style: .continuous)
          .fill(Color.white.opacity(0.2))
          .overlay { RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Color.white.opacity(0.3), lineWidth: 0.7) }
          .matchedGeometryEffect(id: "on", in: space)
      }
    }
    .padding(.vertical, 6)
    .contentShape(Rectangle())
  }
}

private struct DayRow: View {
  let day: SkyPart.Day
  let isOn: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 12) {
        Text(day.short).font(.body.weight(.semibold))
        SkySign(day.glyph, size: 25)
        Spacer(minLength: 0)
      }
      Text("\(day.high) to \(day.low)").font(.body).monospacedDigit()
      if let chance = day.chance { Text("\(chance) chance of rain").font(.body).foregroundStyle(SkyInk.rain) }
    }
    .foregroundStyle(.white)
    .multilineTextAlignment(.leading)
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background { if isOn { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.white.opacity(0.2)) } }
    .contentShape(Rectangle())
  }
}

/// How cold to how warm, up and down, out of all the days there are.
private struct RangeBar: View {
  let day: SkyPart.Day

  var body: some View {
    GeometryReader { room in
      let tall: CGFloat = room.size.height
      let high = CGFloat(min(1, max(0, day.to))), low = CGFloat(min(1, max(0, day.from)))
      let much: CGFloat = max(6, tall * (high - low))
      ZStack(alignment: .top) {
        Capsule().fill(Color.white.opacity(0.18))
        Capsule()
          .fill(LinearGradient(colors: [SkyInk.heat(day.warm), SkyInk.heat(day.cool)], startPoint: .top, endPoint: .bottom))
          .frame(height: much)
          .offset(y: min(tall - much, tall * (1 - high)))
      }
    }
  }
}

/// A picture of the weather, in its own colours: the sun’s yellow and rain’s blue, straight on a card that’s always dark enough for a cloud.
struct SkySign: View {
  private let glyph: String
  private let size: CGFloat
  init(_ glyph: String, size: CGFloat) { (self.glyph, self.size) = (glyph, size) }

  var body: some View {
    let isPicture = Glow.sky(glyph) != nil && glyph != "wind"
    Image(systemName: Glyph.symbol(glyph) + (isPicture ? ".fill" : ""))
      .symbolRenderingMode(isPicture ? .multicolor : .monochrome)
      .font(.system(size: size * 0.86, weight: .medium))
      .foregroundStyle(.white)
      .accessibilityHidden(true)
  }
}
