import SwiftUI
import UIKit

/// An official warning: which day and when, where it covers, how hard it is at each hour by the forecast, and then only what whoever gave it says.
struct NearWarnView: View {
  let part: NearWarnPart
  /// What it’s for, as whoever gave it has it. One that’s too long to be beside Back is here, whole.
  var name = ""
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 60

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !NearSums.isBeside(name) {
        Text(name).font(.title.weight(.bold)).tracking(-0.6).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).padding(.horizontal, FitsRoom.side).padding(.bottom, 10).accessibilityAddTraits(.isHeader)
      }
      VStack(alignment: .leading, spacing: 2) {
        Text(part.day).font(.system(size: min(size, 84), weight: .bold)).tracking(-2.4).foregroundStyle(Ink.main).lineLimit(1).minimumScaleFactor(0.6)
        Text(part.when).font(.body).monospacedDigit().foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      }
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .combine)
      if let map = part.map { NearWhere(map: map, level: part.level, name: part.tag).padding(.top, 14).padding(.horizontal, -Room.side) }
      NearBar(part: part).padding(.top, part.map == nil ? 26 : 16)
      words.padding(.top, 26)
    }
  }

  /// (who says it is over what they say, and nothing of ours is among it)
  private var words: some View {
    VStack(alignment: .leading, spacing: 6) {
      if !part.title.isEmpty { Text(part.title).font(.title.weight(.bold)).tracking(-0.6).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader) }
      if let by = part.by { Text(by).font(.subheadline).foregroundStyle(Ink.soft) }
      ForEach(part.text.indices, id: \.self) { n in Text(part.text[n]).font(.body).foregroundStyle(Ink.main).padding(.top, n == 0 ? 6 : 4) }
    }
    .textSelection(.enabled)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// The colour of a warning, as its words have it too: never the only sign of it.
struct NearLevel {
  static func ink(_ level: RainBit.Area.Level) -> Color { RainInk.of(level) }
}

/// Beside Back: a triangle of its colour, what it’s for, and how bad in a word. With a longer name only the colour’s in words there, and the name’s the page’s own heading: it’s never cut.
struct NearWarnTop: View {
  let name: String
  let part: NearWarnPart

  private var isBeside: Bool { NearSums.isBeside(name) }

  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: "exclamationmark.triangle.fill").font(.title3).foregroundStyle(NearLevel.ink(part.level)).accessibilityHidden(true)
      if isBeside {
        // (one over the other where there isn’t the room for both in a line: a small phone, or large words)
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            what
            Text(part.tag).font(.title3.weight(.medium)).foregroundStyle(Ink.soft)
          }
          VStack(alignment: .leading, spacing: 0) {
            what.minimumScaleFactor(0.7)
            Text(part.tag).font(.subheadline).foregroundStyle(Ink.soft)
          }
        }
      } else { Text(part.tag).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main).minimumScaleFactor(0.7) }
    }
    .lineLimit(1)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(isBeside ? "\(part.tag) warning: \(name)" : "\(part.tag) warning")
    .accessibilityAddTraits(.isHeader)
  }

  private var what: some View { Text(name).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main) }
}

/// The day it’s in, as a bar with what’s in force coloured. A finger along it says how it’ll be at each hour, by the forecast.
private struct NearBar: View {
  let part: NearWarnPart
  @State private var at: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @State private var wide: CGFloat = 360
  @Environment(\.accessibilityReduceMotion) private var still

  private var bar: NearWarnPart.Bar { part.bar }
  private var near: Int { min(max(0, bar.stops.count - 1), max(0, at ?? bar.rest)) }

  var body: some View {
    VStack(spacing: 8) {
      if !bar.stops.isEmpty { NearBubble(text: bar.stops[near].says, x: x(bar.stops[near].at), wide: wide + 2 * Room.side).padding(.horizontal, -Room.side) }
      line
      NearTicks(ticks: bar.ticks).padding(.horizontal, -4)
    }
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(spot.x)
      rest.begins(6)
    }
    .modifier(Slid { x in
      if let x {
        isHeld = true
        goes(x)
      } else {
        isHeld = false
        rest.begins(6)
      }
    })
    .fitsKeeps("near:bar")
    .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld, !UIAccessibility.isVoiceOverRunning { withAnimation(still ? nil : Animation.page) { at = nil } } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("In force, \(part.when)")
    .accessibilityValue(bar.stops.isEmpty ? "" : bar.stops[near].says)
    .accessibilityAdjustableAction { way in
      let to = near + (way == .increment ? 1 : -1)
      if bar.stops.indices.contains(to) { at = to }
    }
    .accessibilityIdentifier("near-bar")
  }

  /// (the bubble’s laid out over the whole width of the phone)
  private func x(_ part: Double) -> CGFloat { Room.side + wide * CGFloat(part) }
  private var line: some View {
    ZStack(alignment: .leading) {
      Capsule().fill(Ink.fill).frame(height: 16)
      Capsule().fill(NearLevel.ink(part.level)).frame(width: max(16, wide * CGFloat(bar.to - bar.from)), height: 16).offset(x: wide * CGFloat(bar.from))
      if !bar.stops.isEmpty { Color.clear.frame(width: 44, height: 38).lens(19, held: isHeld).offset(x: min(wide - 44, max(0, wide * CGFloat(bar.stops[near].at) - 22))) }
    }
    .frame(height: 44)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
  }
  private func goes(_ x: CGFloat) {
    guard let to = NearSums.near(NearSums.part(Double(x), of: Double(wide)), bar.stops.map(\.at)), to != near || at == nil else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.2, dampingFraction: 0.86)) { at = to }
  }
}
