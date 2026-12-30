import SwiftUI
import WidgetKit

/// The `kind` each has is how people’s phones know it, so none is ever changed.
@main struct InFliteWidgetsBundle: WidgetBundle {
  var body: some Widget {
    DayWidget()
    WeatherWidget()
    TodoWidget()
    TrainingWidget()
    AskWidget()
    RideActivity()
    // (a bundle has room for ten, so these are one of their own)
    PlaceControls().body
  }
}
