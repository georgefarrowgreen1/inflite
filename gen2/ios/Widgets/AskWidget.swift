// Ask, and the things most often added. It asks InFlite for nothing itself.
import SwiftUI
import WidgetKit

struct AskWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ask", provider: LakeProvider(wants: .nothing, what: .ask)) { entry in
      LakeWidget(lake: entry.lake, part: .sky, isCalm: true, opens: "/ask") { AskFaceView(family: $0) }
    }
    .configurationDisplayName("Ask and add")
    .description("Ask InFlite, or add something new.")
    .supportedFamilies([.systemSmall, .systemMedium])
    .contentMarginsDisabled()
  }
}

struct AskFaceView: View {
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink
  @Environment(\.accessibilityReduceTransparency) private var solid

  var body: some View {
    if family == .systemMedium { medium } else { small }
  }

  private var small: some View {
    VStack(spacing: Look.space1) {
      StillOrb(size: 88)
      Text("Ask").font(Look.text(4).bold()).overLake(ink)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .combine)
  }

  private var medium: some View {
    VStack(spacing: Look.space3) {
      Link(destination: AppLink.url("/ask")) {
        HStack {
          Text("What’s on tomorrow?").font(Look.text(4)).lineLimit(1).minimumScaleFactor(0.8)
          Spacer(minLength: Look.space2)
          StillOrb(size: 38)
        }
        .padding(.leading, 18)
        .padding(.trailing, 6)
        .frame(height: 50)
        .background { frost(Capsule()) }
        .contentShape(Capsule())
      }
      .accessibilityLabel("Ask InFlite")
      HStack(spacing: 0) {
        add("Event", "calendar", "/new/event")
        add("To-do", "checkmark", "/new/todo")
        add("Note", "note.text", "/new/note")
        add("Ride", "bicycle", "/fitness/record")
      }
    }
    .overLake(ink)
    .padding(14)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }

  private func add(_ words: String, _ symbol: String, _ path: String) -> some View {
    Link(destination: AppLink.url(path)) {
      VStack(spacing: Look.space1) {
        Image(systemName: symbol).font(.system(size: 19, weight: .semibold)).frame(width: 46, height: 46).background { frost(Circle()) }.widgetAccentable()
        Text(words).font(Look.text(1).weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
      }
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
    }
    .accessibilityLabel(words == "Ride" ? "Start a ride" : "New \(words.lowercased())")
  }

  private func frost<Outline: InsettableShape>(_ shape: Outline) -> some View {
    shape.fill(ink == .full && solid ? AnyShapeStyle(Color(red: 0.235, green: 0.157, blue: 0.329)) : AnyShapeStyle(Color.white.opacity(0.17))).overlay { shape.strokeBorder(Color.white.opacity(solid ? 0.6 : 0.26), lineWidth: 1) }
  }
}
