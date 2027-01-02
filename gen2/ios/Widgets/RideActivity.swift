// A ride on the lock screen and round the camera: how long, how far and how fast, large enough for a glance, with Pause and
// what’s next. The words and figures all come made (RideShown).
import ActivityKit
import SwiftUI
import WidgetKit

struct RideActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RideLock.self) { context in
      Group {
        if context.attributes.isInside == true {
          InsideOnLock(now: Self.now(context.state, context.isStale), signs: context.attributes.signs, bits: context.attributes.bits ?? [], press: Self.pressing(context.attributes))
        } else {
          RideOnLock(ride: context.attributes, now: Self.now(context.state, context.isStale))
        }
      }
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space3)
        .background { RideSky() }
        .activityBackgroundTint(Self.deep)
        .activitySystemActionForegroundColor(OnSky.words)
        .widgetURL(Self.page)
    } dynamicIsland: { context in
      let ride = context.attributes, now = Self.now(context.state, context.isStale), isInside = ride.isInside == true, bits = ride.bits ?? []
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          if isInside { InsideTitle(now: now, signs: ride.signs, bits: bits).padding(.leading, Look.space1) } else { RideFigure(label: ride.signs.time) { RideTime(now: now) } }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if isInside { InsideLeft(now: now, signs: ride.signs).padding(.trailing, Look.space1) } else { RideFigure(label: ride.signs.distance) { Text(now.distance) } }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: Look.space2) {
            if isInside {
              InsideMiddle(now: now, signs: ride.signs, press: Self.pressing(ride))
              if InsideWords.hasBlocks(now, bits) { InsideBlocks(bits: bits, at: now.at ?? 0, tall: 26) }
            } else {
              if now.state == .on || now.state == .paused { RideStepLine(now: now) }
              RideButtons(ride: ride, now: now)
            }
          }
        }
      } compactLeading: {
        if isInside { InsideMark(state: now.state) } else { RideMarkImage(sport: ride.sport, state: now.state) }
      } compactTrailing: {
        if isInside { InsideGlance(now: now) } else { RideTime(now: now).frame(maxWidth: 56) }
      } minimal: {
        if isInside { InsideMark(state: now.state) } else { RideMarkImage(sport: ride.sport, state: now.state) }
      }
      .widgetURL(Self.page)
      .keylineTint(OnSky.accent)
    }
  }

  /// Round the edges, and all of it on a dimmed screen.
  private static let deep = Color(red: 0.055, green: 0.086, blue: 0.22)
  private static let page = AppLink.url("/fitness/record")

  /// What a ride indoors has for buttons. Its looks are made where it’s drawn (InsideLock.swift), and what they do is iOS’s own kind of button, here.
  private static func pressing(_ ride: RideLock) -> (_ what: String, _ key: InsideKey) -> AnyView {
    { what, key in AnyView(Button(intent: RideButton(ride.ride, what)) { key }.buttonStyle(.plain)) }
  }

  /// Nothing’s been heard for a while: iOS ended the app, and nobody was left to say so.
  private static func now(_ state: RideShown, _ stale: Bool) -> RideShown {
    var now = state
    if stale, state.state != .finished { now.state = .cut }
    return now
  }
}

/// The sky of the hour it was last drawn in. Left out where the screen’s dimmed.
private struct RideSky: View {
  @Environment(\.isLuminanceReduced) private var isDim
  var body: some View {
    if !isDim { SkyPicture(sky: HourSky.at(Date()), shore: 0.82) }
  }
}

private struct RideOnLock: View {
  let ride: RideLock
  let now: RideShown

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        RideMarkImage(sport: ride.sport, state: now.state)
        Text(now.state == .paused ? ride.signs.paused : ride.signs.name)
          .font(Look.text(2).bold())
          .foregroundStyle(OnSky.words)
          .lineLimit(1)
        Spacer(minLength: Look.space2)
        if now.state == .on || now.state == .paused { RideButtons(ride: ride, now: now) }
      }
      .frame(minHeight: Look.tap)
      HStack(alignment: .top, spacing: Look.space4) {
        RideFigure(label: ride.signs.time) { RideTime(now: now) }
        RideFigure(label: ride.signs.distance) { Text(now.distance) }
        if now.state == .on || now.state == .paused { RideFigure(label: ride.signs.third) { Text(now.third ?? ride.signs.quiet) } }
      }
      switch now.state {
      case .on, .paused: RideStepLine(now: now)
      case .cut: RideNote(words: ride.signs.cut)
      case .finished: RideNote(words: ride.signs.ended)
      }
    }
    // (iOS gives it 160 points and cuts off the rest)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

private struct RideFigure<Value: View>: View {
  let label: String
  @ViewBuilder let value: () -> Value

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(label).font(Look.text(1)).foregroundStyle(OnSky.quiet).lineLimit(1)
      value()
        .font(Look.text(5).bold())
        .fontDesign(.rounded)
        .foregroundStyle(OnSky.words)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

/// It counts by itself while the ride’s on, and stands still when it isn’t.
private struct RideTime: View {
  let now: RideShown
  var body: some View {
    if now.state == .on {
      Text(timerInterval: now.since...now.since.addingTimeInterval(86_400), countsDown: false).monospacedDigit()
    } else {
      Text(now.time).monospacedDigit()
    }
  }
}

private struct RideStepLine: View {
  let now: RideShown
  var body: some View {
    if let step = now.step {
      HStack(spacing: Look.space2) {
        Text(step).lineLimit(1)
        Spacer(minLength: Look.space2)
        if let ends = now.stepEnds, ends > Date() { Text(timerInterval: Date()...ends, countsDown: true).monospacedDigit().multilineTextAlignment(.trailing).frame(maxWidth: 72) }
      }
      .font(Look.text(2))
      .foregroundStyle(OnSky.quiet)
      .accessibilityElement(children: .combine)
    }
  }
}

private struct RideNote: View {
  let words: String
  var body: some View { Text(words).font(Look.text(2)).foregroundStyle(OnSky.quiet).lineLimit(2) }
}

/// Finishing needs a pause first, so it’s never one tap by accident.
private struct RideButtons: View {
  let ride: RideLock
  let now: RideShown

  var body: some View {
    switch now.state {
    case .on: button(ride.signs.pause, "pause", OnSky.onAccent, OnSky.accent)
    case .paused:
      HStack(spacing: Look.space2) {
        button(ride.signs.finish, "end", OnSky.words, Color.white.opacity(0.2))
        button(ride.signs.resume, "resume", OnSky.onAccent, OnSky.accent)
      }
    case .cut: RideNote(words: ride.signs.cut)
    case .finished: RideNote(words: ride.signs.ended)
    }
  }

  private func button(_ words: String, _ what: String, _ ink: Color, _ ground: Color) -> some View {
    Button(intent: RideButton(ride.ride, what)) {
      Text(words)
        .font(Look.text(2).bold())
        .foregroundStyle(ink)
        .lineLimit(1)
        .padding(.horizontal, Look.space4)
        .frame(minHeight: Look.tap)
        .background(ground, in: Capsule())
    }
    .buttonStyle(.plain)
  }
}

private struct RideMarkImage: View {
  let sport: String
  let state: RideShown.State
  private var name: String {
    switch state {
    case .paused: return "pause.fill"
    case .finished: return "flag.checkered"
    case .cut: return "exclamationmark.triangle.fill"
    case .on: return sport == "run" ? "figure.run" : sport == "walk" ? "figure.walk" : "figure.outdoor.cycle"
    }
  }
  var body: some View {
    Image(systemName: name)
      .foregroundStyle(OnSky.accent)
      .accessibilityHidden(true)
  }
}
