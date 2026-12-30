import SwiftUI

/// One step of the first time, all of it, where it’s laid out as any other part is.
struct LateFirst: View {
  let part: FirstBit

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      LateWords(part: part)
      LateAnswers(part: part)
      LateNext(part: part)
    }
    .environment(\.colorScheme, .dark)
  }
}

enum LateInk {
  static let shade = Color(red: 0.03, green: 0.04, blue: 0.1)
}

struct LateWords: View {
  let part: FirstBit
  @ScaledMetric(relativeTo: .largeTitle) private var tall: CGFloat = 44

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(part.big)
        .font(.system(size: min(tall, 68), weight: .bold))
        .tracking(-1)
        .foregroundStyle(Color.white)
        .accessibilityAddTraits(.isHeader)
      if let says = part.says { Text(says).font(.body.weight(.medium)).foregroundStyle(Color.white.opacity(0.92)) }
    }
    .shadow(color: LateInk.shade.opacity(0.55), radius: 12, y: 2)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// What’s asked: pills to turn on and off, or a few things to set up.
struct LateAnswers: View {
  let part: FirstBit

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let pills = part.pills { LetterFlow(gap: 10) { ForEach(pills) { LatePill(pill: $0) } } }
      if let ways = part.ways { ForEach(ways) { LateWay(way: $0) } }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// It’s on or off as soon as it’s pressed, and InFlite is told.
private struct LatePill: View {
  let pill: FirstBit.Pill
  @State private var held: Bool?
  @Environment(Native.self) private var native

  private var isOn: Bool { held ?? pill.on }

  var body: some View {
    Button {
      let now = !isOn
      held = now
      native.press(pill.id, value: now ? "on" : "off")
    } label: {
      HStack(spacing: 8) {
        if let glyph = pill.glyph { Image(systemName: Glyph.symbol(glyph)).font(.system(size: 17, weight: .semibold)).accessibilityHidden(true) }
        Text(pill.label).font(.body.weight(.semibold))
      }
      .foregroundStyle(isOn ? LateInk.shade : Color.white)
      .padding(.horizontal, 18)
      .padding(.vertical, 10)
      .frame(minHeight: 50)
      .background(isOn ? Color.white : LateInk.shade.opacity(0.42), in: Capsule())
      .overlay { Capsule().strokeBorder(Color.white.opacity(isOn ? 0 : 0.32), lineWidth: 1) }
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .animation(.easeOut(duration: 0.16), value: isOn)
    .sensoryFeedback(.selection, trigger: held)
    // (as InFlite has it from now on: it’s back as it was if it couldn’t be kept)
    .onChange(of: pill.on) { _, _ in held = nil }
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

private struct LateWay: View {
  let way: FirstBit.Way
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(way.id) } label: {
      HStack(spacing: 14) {
        GlyphTile(way.glyph, size: 38)
        VStack(alignment: .leading, spacing: 2) {
          Text(way.title).font(.body.weight(.semibold)).foregroundStyle(Color.white)
          if let detail = way.detail { Text(detail).font(.subheadline).foregroundStyle(Color.white.opacity(0.8)) }
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Image(systemName: way.done == true ? "checkmark.circle.fill" : "chevron.right")
          .font(.system(size: way.done == true ? 22 : 15, weight: .semibold))
          .foregroundStyle(way.done == true ? Glow.accent : Color.white.opacity(0.6))
          .accessibilityHidden(true)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 12)
      .frame(maxWidth: .infinity, minHeight: 64)
      .background(LateInk.shade.opacity(0.5), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
      .overlay { RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Color.white.opacity(0.18), lineWidth: 1) }
      .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
    .buttonStyle(Pressing())
    .accessibilityValue(way.done == true ? "Done" : "")
  }
}

/// How far they are, and on to the next.
struct LateNext: View {
  let part: FirstBit
  @State private var gone = 0
  @Environment(Native.self) private var native

  var body: some View {
    VStack(spacing: 16) {
      HStack(spacing: 7) {
        ForEach(0..<max(1, part.steps), id: \.self) { n in
          Capsule().fill(Color.white.opacity(n == part.at ? 1 : 0.45)).frame(width: n == part.at ? 24 : 7, height: 7)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Step \(part.at + 1) of \(part.steps)")
      Button {
        gone += 1
        native.press(part.next)
      } label: {
        Text(part.next.label).font(.title3.weight(.semibold)).foregroundStyle(Glow.onAccent).frame(maxWidth: .infinity, minHeight: 62).background(Glow.go, in: Capsule()).contentShape(Capsule())
      }
      .buttonStyle(Pressing())
      .disabled(part.next.off == true)
      .sensoryFeedback(.impact(weight: .medium), trigger: gone)
      if let rest = part.rest {
        Button { native.press(rest) } label: { Text(rest.label).font(.subheadline.weight(.medium)).foregroundStyle(Color.white.opacity(0.9)).padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(Pressing())
      }
    }
    .frame(maxWidth: .infinity)
  }
}
