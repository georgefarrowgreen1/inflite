// The weather at home: how warm it is, whether it’ll be dry, and the rain itself when it’s nearly here.
import SwiftUI
import WidgetKit

struct WeatherWidget: Widget {
  var body: some WidgetConfiguration {
    // (its name on people’s Home Screens already, so it stays)
    StaticConfiguration(kind: "weather", provider: LakeProvider(wants: .weather, what: .weather)) { entry in
      LakeWidget(lake: entry.lake, part: .sky, opens: "/weather") { WeatherFaceView(lake: entry.lake, family: $0) }
    }
    .configurationDisplayName("Weather")
    .description("The weather at home.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    .contentMarginsDisabled()
  }
}

struct WeatherFaceView: View {
  let lake: Lake
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .largeTitle) private var tall: CGFloat = 68

  var body: some View {
    if let sky = lake.weather {
      switch family {
      case .accessoryInline: Label("\(sky.temp) \(lake.outlook ?? sky.label)", systemImage: sky.symbol)
      case .accessoryCircular: round(sky)
      case .accessoryRectangular: locked(sky)
      case .systemMedium: if let rain = lake.rain, !type.isAccessibilitySize { raining(rain) } else { medium(sky) }
      case .systemLarge: large(sky)
      default: small(sky)
      }
    } else {
      LakeNote(words: lake.note ?? WidgetSays.away, family: family)
    }
  }

  private func says(_ sky: SkyPlan) -> String { lake.outlook ?? sky.label }
  private func spoken(_ sky: SkyPlan) -> String { ["\(sky.temp), \(sky.label)", lake.outlook, sky.from].compactMap { $0 }.joined(separator: ". ") }

  // MARK: The Home Screen

  private func number(_ sky: SkyPlan, most: CGFloat = 84) -> some View {
    Text.close(sky.temp, by: -3).font(.system(size: min(tall, most), weight: .thin)).lineLimit(1).minimumScaleFactor(0.5)
  }

  private func small(_ sky: SkyPlan) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      // (with the largest words, it’s what’s said of it that needs the room)
      number(sky, most: type.isAccessibilitySize ? 48 : 84).layoutPriority(1)
      Spacer(minLength: 0)
      Text(says(sky)).font(Look.text(4).weight(.semibold)).lineLimit(type.isAccessibilitySize ? 3 : 2).minimumScaleFactor(type.isAccessibilitySize ? 0.55 : 0.75)
      if let from = sky.from { Text(from).font(Look.text(1)) }
    }
    .overLake(ink)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .padding(.horizontal, 14)
    .padding(.top, 6)
    .padding(.bottom, 14)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken(sky))
  }

  private func head(_ sky: SkyPlan) -> some View {
    HStack(spacing: 14) {
      number(sky).layoutPriority(1)
      VStack(alignment: .leading, spacing: 0) {
        Text(says(sky)).font(Look.text(4).weight(.semibold)).lineLimit(2).minimumScaleFactor(0.75)
        if let from = sky.from { Text(from).font(Look.text(1)) }
      }
      Spacer(minLength: 0)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken(sky))
  }

  private func medium(_ sky: SkyPlan) -> some View {
    ViewThatFits(in: .vertical) {
      VStack(spacing: 0) {
        head(sky)
        Spacer(minLength: 0)
        hours
      }
      head(sky)
    }
    .overLake(ink)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .padding(.horizontal, Look.space4)
    .padding(.top, 6)
    .padding(.bottom, 14)
  }

  private func large(_ sky: SkyPlan) -> some View {
    ViewThatFits(in: .vertical) {
      long(sky, days: 4)
      long(sky, days: 3)
      long(sky, days: 2)
      head(sky)
    }
    .overLake(ink)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .padding(.horizontal, Look.space4)
    .padding(.top, Look.space2)
    .padding(.bottom, 10)
  }

  private func long(_ sky: SkyPlan, days: Int) -> some View {
    VStack(spacing: Look.space3) {
      head(sky)
      hours
      Spacer(minLength: 0)
      if !lake.soon.days.isEmpty {
        VStack(spacing: 0) {
          ForEach(lake.soon.days.prefix(days)) { day in line(day).frame(minHeight: 40) }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 2)
        .background { LakeGlass(shape: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
        .padding(.horizontal, -6)
      }
    }
  }

  private var hours: some View {
    HStack(alignment: .top, spacing: 0) {
      ForEach(lake.soon.hours.prefix(type.isAccessibilitySize ? 3 : 6)) { hour in
        VStack(spacing: Look.space1) {
          Text(hour.time.prefix(2)).monospacedDigit()
          Image(systemName: hour.symbol).symbolRenderingMode(.hierarchical).font(Look.text(3)).frame(minHeight: 20)
          Text(hour.temp).monospacedDigit()
        }
        .font(Look.text(1).weight(.semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(["\(hour.time), \(hour.temp)", hour.label].filter { !$0.isEmpty }.joined(separator: ", "))
      }
    }
  }

  private func line(_ day: SkySoon.Day) -> some View {
    HStack(spacing: Look.space2) {
      Text(day.name).font(Look.text(3).weight(.semibold))
      Spacer(minLength: Look.space2)
      if let symbol = day.symbol { Image(systemName: symbol).symbolRenderingMode(.hierarchical).font(Look.text(2)) }
      Text("\(day.low) to \(day.high)").font(Look.text(3)).monospacedDigit().frame(minWidth: 90, alignment: .trailing)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(day.name). Low \(day.low), high \(day.high)")
  }

  /// How hard it’ll rain over the next four hours.
  private func raining(_ rain: RainFace) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(rain.title).font(Look.text(5).bold()).lineLimit(1).minimumScaleFactor(0.7)
      Text(rain.under).font(Look.text(2)).lineLimit(1).minimumScaleFactor(0.75)
      RainLine(amounts: rain.amounts).padding(.top, Look.space2)
      HStack(spacing: 0) {
        ForEach(Array(rain.hours.enumerated()), id: \.offset) { i, hour in
          Text(hour).font(Look.text(1).weight(.semibold)).monospacedDigit()
          if i < rain.hours.count - 1 { Spacer(minLength: 0) }
        }
      }
      .padding(.top, Look.space1)
      .accessibilityHidden(true)
    }
    .overLake(ink)
    .padding(.horizontal, 18)
    .padding(.vertical, 14)
    .accessibilityElement(children: .combine)
  }

  // MARK: The Lock Screen

  private func round(_ sky: SkyPlan) -> some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 0) {
        Image(systemName: sky.symbol).font(Look.text(2)).widgetAccentable()
        Text(sky.temp).font(Look.text(4).bold())
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken(sky))
  }

  private func locked(_ sky: SkyPlan) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Label("\(sky.temp) \(sky.label)", systemImage: sky.symbol).font(Look.text(2).bold()).lineLimit(1).widgetAccentable()
      if let outlook = lake.outlook { Text(outlook).font(Look.text(2)).lineLimit(sky.from == nil ? 2 : 1) }
      if let from = sky.from { Text(from).font(Look.text(1)) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken(sky))
  }
}

struct RainLine: View {
  let amounts: [Double]
  @Environment(\.lakeInk) private var ink

  var body: some View {
    GeometryReader { room in
      let size: CGSize = room.size
      let points: [CGPoint] = amounts.enumerated().map { i, v in CGPoint(x: size.width * CGFloat(i) / CGFloat(max(1, amounts.count - 1)), y: size.height * (0.94 - 0.86 * CGFloat(v))) }
      SmoothLine.path(points, down: size.height).fill(LinearGradient(colors: [Color(red: 0.78, green: 0.88, blue: 1).opacity(ink == .full ? 0.7 : 0.3), Color(red: 0.78, green: 0.88, blue: 1).opacity(0)], startPoint: .top, endPoint: .bottom))
      SmoothLine.path(points).stroke(Color.white, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
    }
    .accessibilityHidden(true)
  }
}
