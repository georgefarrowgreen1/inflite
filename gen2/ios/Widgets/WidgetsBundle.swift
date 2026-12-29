import SwiftUI
import WidgetKit

@main struct InFliteWidgetsBundle: WidgetBundle {
  var body: some Widget {
    DayWidget()
    WeatherWidget()
    RideActivity()
  }
}

/// What a widget says when it has nothing to show.
enum WidgetSays {
  static let setUp = "Open InFlite to finish setting up"
  static let away = "No connection. Open InFlite to catch up"
  static let noPlace = "Choose a place in Weather"
}

/// A line of small print in a widget: something to do, or how old it is.
struct WidgetNote: View {
  let words: String
  var body: some View { Text(words).font(Look.text(2)).foregroundStyle(OnSky.quiet) }
}

/// What a widget’s about, over the sky.
struct WidgetHead: View {
  let words: String
  var body: some View {
    Text(words)
      .font(Look.text(1).bold())
      .foregroundStyle(OnSky.accent)
      .lineLimit(1)
      .widgetAccentable()
      .accessibilityAddTraits(.isHeader)
  }
}
