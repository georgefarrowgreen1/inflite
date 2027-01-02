// A ride indoors on the lock screen and round the camera: the part they’re in and how long it has left, what they’re giving, and the session as blocks. What’s pressed is handed in, so nothing here
// knows what a Live Activity is, and it can be drawn for a picture of it.
import SwiftUI

/// What a button looks like. The one that carries on is the one that stands out.
struct InsideKey: View {
  enum What: Equatable { case pause, resume, finish(String) }
  let what: What

  var body: some View {
    switch what {
    case .pause: round("pause.fill", Color.white, Color.white.opacity(0.18))
    case .resume: round("play.fill", OnSky.onAccent, OnSky.accent)
    case .finish(let words):
      Text(words).font(Look.text(2).bold()).foregroundStyle(Color.white).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, Look.space4).frame(minHeight: Look.tap).background(Color.white.opacity(0.18), in: Capsule())
    }
  }
  private func round(_ name: String, _ ink: Color, _ ground: Color) -> some View {
    Image(systemName: name).font(.system(size: 20, weight: .bold)).foregroundStyle(ink).frame(width: 51, height: 51).background(ground, in: Circle())
  }
}

/// `press`: makes a button of what it looks like, for `pause`, `resume` or `end`.
struct InsideOnLock<Press: View>: View {
  let now: RideShown
  let signs: RideSigns
  let bits: [InsideBit]
  let press: (_ what: String, _ key: InsideKey) -> Press

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        InsideTitle(now: now, signs: signs, bits: bits)
        Spacer(minLength: Look.space2)
        InsideLeft(now: now, signs: signs)
      }
      InsideMiddle(now: now, signs: signs, press: press)
      if InsideWords.hasBlocks(now, bits) { InsideBlocks(bits: bits, at: now.at ?? 0, tall: 36) }
    }
    // (iOS gives it 160 points and cuts off the rest)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

enum InsideWords {
  static func hasBlocks(_ now: RideShown, _ bits: [InsideBit]) -> Bool { !bits.isEmpty && now.isBare != true && (now.state == .on || now.state == .paused) }

  /// Their heart, while they’re riding. Paused there are two buttons, and no room for it beside them.
  static func beats(_ now: RideShown) -> Int? { now.state == .on ? now.hr : nil }

  /// What row one says. Once the last part’s over it’s the session’s own name.
  static func title(_ now: RideShown, _ signs: RideSigns, _ bits: [InsideBit]) -> String {
    switch now.state {
    case .paused: return now.waits == true ? [signs.paused, signs.pedal].compactMap { $0 }.joined(separator: ". ") : signs.paused
    case .on: return now.part ?? (bits.isEmpty || now.isBare == true ? signs.indoors ?? signs.name : signs.name)
    case .cut, .finished: return signs.indoors ?? signs.name
    }
  }
}

struct InsideTitle: View {
  let now: RideShown
  let signs: RideSigns
  let bits: [InsideBit]

  var body: some View {
    Text(InsideWords.title(now, signs, bits))
      .font(Look.text(2).weight(.semibold))
      .foregroundStyle(now.state == .on && now.part != nil ? InsideTone(now.tone).ink : OnSky.words)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
  }
}

/// How long the part has left. It counts by itself.
struct InsideLeft: View {
  let now: RideShown
  let signs: RideSigns

  var body: some View {
    if now.state == .on, let ends = now.stepEnds, ends > Date() {
      // (a clock that counts takes all the width it can get, so it’s given one)
      Text("\(Text(timerInterval: Date()...ends, countsDown: true)) \(signs.togo ?? "to go")")
        .font(Look.text(2))
        .foregroundStyle(OnSky.quiet)
        .monospacedDigit()
        .lineLimit(1)
        .multilineTextAlignment(.trailing)
        .frame(maxWidth: 124, alignment: .trailing)
    }
  }
}

/// What they’re giving, their heart, and the button. With no watts it’s how long they’ve been.
struct InsideMiddle<Press: View>: View {
  let now: RideShown
  let signs: RideSigns
  let press: (_ what: String, _ key: InsideKey) -> Press
  private static var heart: Color { InsideTone.colour(0xff7d86) }

  var body: some View {
    switch now.state {
    case .on, .paused:
      HStack(spacing: Look.space3) {
        number.layoutPriority(1)
        Spacer(minLength: 0)
        if let hr = InsideWords.beats(now) { beats(hr) }
        // (never cut: it’s the number that gives way, as the largest thing there)
        HStack(spacing: Look.space3) { buttons }.fixedSize().layoutPriority(2)
      }
      .frame(height: 51)
    case .cut: words(signs.cut)
    case .finished: words(signs.ended)
    }
  }

  private func words(_ said: String) -> some View { Text(said).font(Look.text(2)).foregroundStyle(OnSky.quiet).lineLimit(2).frame(maxWidth: .infinity, alignment: .leading) }

  @ViewBuilder private var number: some View {
    if let watts = now.watts {
      HStack(alignment: .lastTextBaseline, spacing: 3.5) {
        Text.close("\(watts)", by: -1.5).font(.system(size: 52, weight: .bold)).monospacedDigit()
        Text(signs.watts ?? "watts").font(Look.text(2).weight(.semibold)).foregroundStyle(OnSky.quiet)
      }
      .foregroundStyle(OnSky.words)
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .accessibilityElement(children: .combine)
    } else {
      InsideTime(now: now).font(.system(size: 44, weight: .bold)).tracking(-1).foregroundStyle(OnSky.words).lineLimit(1).minimumScaleFactor(0.5).accessibilityLabel(signs.time)
    }
  }
  private func beats(_ hr: Int) -> some View {
    HStack(spacing: 6) {
      Image(systemName: "heart").font(.system(size: 17, weight: .semibold)).accessibilityHidden(true)
      Text.close("\(hr)", by: -0.8).font(.system(size: 32, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
    }
    .foregroundStyle(Self.heart)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(hr) beats a minute")
  }
  /// Finishing needs a pause first, so it’s never one tap by accident.
  @ViewBuilder private var buttons: some View {
    if now.state == .on { press("pause", InsideKey(what: .pause)).accessibilityLabel(signs.pause) } else {
      press("end", InsideKey(what: .finish(signs.finish)))
      press("resume", InsideKey(what: .resume)).accessibilityLabel(signs.resume)
    }
  }
}

/// How long they’ve been. It counts by itself while it’s on.
struct InsideTime: View {
  let now: RideShown

  var body: some View {
    if now.state == .on { Text(timerInterval: now.since...now.since.addingTimeInterval(86_400), countsDown: false).monospacedDigit() } else { Text(now.time).monospacedDigit() }
  }
}

/// Round the camera while there’s something else on the screen.
struct InsideMark: View {
  let state: RideShown.State
  static let bike = "figure.indoor.cycle"

  var body: some View {
    Image(systemName: state == .paused ? "pause.fill" : state == .finished ? "flag.checkered" : state == .cut ? "exclamationmark.triangle.fill" : Self.bike).foregroundStyle(OnSky.accent).accessibilityHidden(true)
  }
}
/// And the one figure there’s room for: their watts, or how long the part has left, or how long they’ve been.
struct InsideGlance: View {
  let now: RideShown

  var body: some View {
    if let watts = now.watts, now.state == .on { Text("\(watts)").monospacedDigit().accessibilityLabel("\(watts) watts") } else if now.state == .on, let ends = now.stepEnds, ends > Date() {
      Text(timerInterval: Date()...ends, countsDown: true).monospacedDigit().multilineTextAlignment(.trailing).frame(maxWidth: 48)
    } else { InsideTime(now: now).multilineTextAlignment(.trailing).frame(maxWidth: 56) }
  }
}
