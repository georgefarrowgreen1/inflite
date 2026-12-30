// Buttons for Control Centre, the Lock Screen and the Action button. Each only opens the app at a place: nothing’s begun, added or
// said until they’re there. iOS draws them itself, in one colour, so they have its symbols and not InFlite’s own.
import SwiftUI
import WidgetKit

struct PlaceControls: WidgetBundle {
  var body: some Widget {
    AskControl()
    RideControl()
    EventControl()
    TodoControl()
    NoteControl()
  }
}

struct AskControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "control-ask") {
      ControlWidgetButton(action: OpenPlace("/ask")) { Label("Ask InFlite", systemImage: "circle.hexagongrid.fill") }
    }
    .displayName("Ask InFlite")
    .description("Opens Ask, to type or speak.")
  }
}

struct RideControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "control-ride") {
      ControlWidgetButton(action: OpenPlace("/fitness/record")) { Label("Start ride", systemImage: "bicycle") }
    }
    .displayName("Start ride")
    .description("Opens InFlite ready to record a ride, run or walk.")
  }
}

struct EventControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "control-event") {
      ControlWidgetButton(action: OpenPlace("/new/event")) { Label("New event", systemImage: "calendar") }
    }
    .displayName("New event")
    .description("Opens InFlite at a new event.")
  }
}

struct TodoControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "control-todo") {
      ControlWidgetButton(action: OpenPlace("/new/todo")) { Label("New to-do", systemImage: "checkmark") }
    }
    .displayName("New to-do")
    .description("Opens InFlite at a new to-do.")
  }
}

struct NoteControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "control-note") {
      ControlWidgetButton(action: OpenPlace("/new/note")) { Label("New note", systemImage: "note.text") }
    }
    .displayName("New note")
    .description("Opens InFlite at a new note.")
  }
}
