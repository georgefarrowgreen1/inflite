// What’s to be done, ticked where it is.
import SwiftUI
import WidgetKit

struct TodoWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "todos", provider: LakeProvider(wants: .day, what: .todos)) { entry in
      LakeWidget(lake: entry.lake, part: .water, isCalm: true, opens: entry.lake.day != nil && entry.lake.todos.isEmpty ? "/new/todo" : "/") { TodoFaceView(lake: entry.lake, family: $0) }
    }
    .configurationDisplayName("To-dos")
    .description("What’s to be done, to tick from here.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    .contentMarginsDisabled()
    .hearsOfChanges()
  }
}

/// A circle, and a tick in it. The whole line’s pressed.
struct TickStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: Look.space3) {
      TickMark(isOn: configuration.isOn)
      configuration.label.opacity(configuration.isOn ? 0.72 : 1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }
}

struct TickMark: View {
  let isOn: Bool
  @Environment(\.lakeInk) private var ink

  var body: some View {
    ZStack {
      if isOn, ink == .full { Circle().fill(OnSky.accent) } else { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 2) }
      if isOn { Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(ink == .full ? OnSky.onAccent : OnSky.words) }
    }
    .frame(width: 24, height: 24)
    .widgetAccentable()
  }
}

struct TodoFaceView: View {
  let lake: Lake
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if lake.day == nil {
      LakeNote(words: lake.note ?? WidgetSays.away, family: family)
    } else if family == .accessoryCircular {
      ZStack {
        AccessoryWidgetBackground()
        VStack(spacing: -2) {
          Text("\(lake.left)").font(Look.text(5).bold()).widgetAccentable()
          Text("to do").font(Look.text(1).weight(.semibold)).minimumScaleFactor(0.7)
        }
      }
      .privacySensitive()
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(lake.left == 1 ? "1 thing to do today" : "\(lake.left) things to do today")
    } else if lake.todos.isEmpty {
      LakeNote(words: "Nothing to do", family: family)
    } else {
      Group {
        if isTight {
          list(2)
        } else {
          ViewThatFits(in: .vertical) {
            list(3)
            list(2)
            list(1)
          }
        }
      }
      .overLake(ink)
      .padding(.leading, family == .systemSmall ? 14 : Look.space4)
      .padding(.trailing, family == .systemSmall ? 10 : 18)
      .padding(.vertical, 10)
    }
  }

  /// The largest words on the smallest face: two that can be read, each over two lines, and not three that can’t.
  private var isTight: Bool { family == .systemSmall && type.isAccessibilitySize }

  private func list(_ most: Int) -> some View {
    let shown = Array(lake.todos.prefix(most))
    return VStack(spacing: 0) {
      ForEach(shown) { todo in
        line(todo).frame(minHeight: 40, maxHeight: .infinity)
        if family != .systemSmall, todo.id != shown.last?.id { LakeRule() }
      }
      // (one or two stay at the top, where three would have them)
      ForEach(shown.count..<max(shown.count, most), id: \.self) { _ in Color.clear.frame(minHeight: 40, maxHeight: .infinity) }
    }
  }

  @ViewBuilder private func line(_ todo: Todo) -> some View {
    if let tick = todo.tick {
      Toggle(isOn: todo.done, intent: TickIntent(tick, done: !todo.done)) { words(todo) }.toggleStyle(TickStyle())
    } else {
      HStack(spacing: Look.space3) {
        Image(systemName: "checkmark.circle.dotted").font(Look.text(4)).frame(width: 24)
        words(todo)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder private func words(_ todo: Todo) -> some View {
    if family == .systemSmall {
      VStack(alignment: .leading, spacing: 0) {
        Text(todo.title).font(Look.text(2).weight(.semibold)).lineLimit(isTight ? 2 : 1).minimumScaleFactor(isTight ? 0.55 : 1).privacySensitive()
        if todo.missed { Text(todo.when).font(Look.text(1)).lineLimit(isTight ? 1 : nil).minimumScaleFactor(isTight ? 0.55 : 1).privacySensitive() }
      }
    } else {
      HStack(spacing: Look.space2) {
        Text(todo.title).font(Look.text(4).weight(.semibold)).lineLimit(1).minimumScaleFactor(type.isAccessibilitySize ? 0.65 : 1).privacySensitive()
        Spacer(minLength: 0)
        Text(todo.when).font(Look.text(3)).monospacedDigit().lineLimit(1).layoutPriority(1).privacySensitive()
      }
    }
  }
}
