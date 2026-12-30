import MapKit
import SwiftUI

/// What’s worth a picture of its own about the day, two side by side: the wind’s a compass, the sun’s an arc, the moon’s as it really is. One that’s pressed opens
/// all of its day and the days beside it. At the largest words they’re a plain list.
struct DialsPartView: View {
  private let part: DialsPart
  @State private var open: Dial?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: DialsPart) { self.part = part }

  var body: some View {
    Group {
      if type.isAccessibilitySize { list } else { tiles }
    }
    .sheet(item: $open) { dial in DialSheet(dial: dial) }
    #if DEBUG
      .task {
        // (`-IFOpen wind`: with that one open, for its picture)
        if let id = UserDefaults.standard.string(forKey: "IFOpen"), let one = part.items.first(where: { $0.id == id }) { open = one }
      }
    #endif
  }

  private func press(_ dial: Dial) { if let href = dial.href { native.open(href) } else if dial.more != nil { open = dial } }

  private var tiles: some View {
    VStack(spacing: Room.between) {
      ForEach(SkySums.rows(part.items), id: \.first?.id) { row in
        HStack(spacing: Room.between) { ForEach(row) { dial in tile(dial) } }
          .fixedSize(horizontal: false, vertical: true)
      }
    }
  }

  @ViewBuilder private func tile(_ dial: Dial) -> some View {
    let face = DialTile(dial: dial).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).foregroundStyle(.white).card()
    if dial.more != nil || dial.href != nil {
      Button { press(dial) } label: { face }
        .buttonStyle(Pressing(small: 0.97))
        .modifier(DialTold(dial: dial, isButton: true))
    } else {
      face.modifier(DialTold(dial: dial, isButton: false))
    }
  }

  private var list: some View {
    VStack(spacing: 0) {
      ForEach(part.items) { dial in
        Button { press(dial) } label: { DialRow(dial: dial) }
          .buttonStyle(Pressing(small: 0.985))
          .disabled(dial.more == nil && dial.href == nil)
          .modifier(DialTold(dial: dial, isButton: dial.more != nil || dial.href != nil))
        if dial.id != part.items.last?.id { Rectangle().fill(Color.white.opacity(0.18)).frame(height: 0.5).padding(.leading, Room.card) }
      }
    }
    .foregroundStyle(.white)
    .card()
  }
}

private struct DialTold: ViewModifier {
  let dial: Dial
  let isButton: Bool
  func body(content: Content) -> some View {
    content
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(dial.title)
      .accessibilityValue(dial.says)
      .accessibilityAddTraits(isButton ? .isButton : [])
      .accessibilityIdentifier("dial:\(dial.id)")
  }
}

/// (for the largest words: all of it as a sentence)
private struct DialRow: View {
  let dial: Dial
  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(dial.title).font(.body.weight(.semibold))
      Text(dial.says).font(.body).opacity(0.9)
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .padding(Room.card)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }
}

// MARK: - A tile

private struct DialTile: View {
  let dial: Dial

  var body: some View {
    switch dial.kind {
    case .wear: WearTile(dial: dial)
    case .map: MapTile(dial: dial)
    case .tide: TideTile(dial: dial)
    case .range: RangeTile(dial: dial)
    default:
      VStack(alignment: .leading, spacing: 0) {
        DialTitle(dial.title)
        DialFace(dial: dial)
      }
      .padding(14)
      .frame(maxWidth: .infinity, minHeight: 160, alignment: .topLeading)
    }
  }
}

private struct DialTitle: View {
  let title: String
  init(_ title: String) { self.title = title }
  var body: some View { Text(title).font(.subheadline.weight(.semibold)).opacity(0.9).lineLimit(1).minimumScaleFactor(0.75) }
}
private struct Big: View {
  let text: String
  var unit: String?
  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      Text(text).font(.system(.title, design: .default).weight(.semibold)).tracking(-0.6).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
      if let unit, !unit.isEmpty { Text(unit).font(.subheadline).opacity(0.85).lineLimit(1).minimumScaleFactor(0.7) }
    }
  }
}
private struct Small: View {
  let text: String?
  var body: some View { if let text { Text(text).font(.footnote).opacity(0.88).multilineTextAlignment(.leading).lineLimit(3).minimumScaleFactor(0.85) } }
}

private struct DialFace: View {
  let dial: Dial

  var body: some View {
    switch dial.kind {
    case .wind: wind
    case .sun: sun
    case .scale: scale
    case .moon: moon
    case .gauge: gauge
    default: words
    }
  }

  private var wind: some View {
    VStack(spacing: 5) {
      Compass(from: dial.from, value: dial.value ?? "", unit: dial.unit ?? "").frame(width: 104, height: 104)
      Small(text: dial.detail)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 2)
  }
  private var gauge: some View {
    VStack(spacing: 0) {
      Barometer(part: dial.part ?? 0.5, value: dial.value ?? "", unit: dial.unit ?? "").frame(width: 108, height: 98)
      Small(text: dial.detail)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 6)
  }
  private var sun: some View {
    VStack(alignment: .leading, spacing: 4) {
      SunWay(from: dial.from ?? 6, to: dial.to ?? 18, now: dial.now).frame(height: 74).padding(.top, 4)
      HStack {
        Text(dial.up ?? "")
        Spacer(minLength: 4)
        Text(dial.down ?? "")
      }
      .font(.callout.weight(.semibold))
      .monospacedDigit()
      Small(text: dial.detail)
    }
  }
  private var scale: some View {
    VStack(alignment: .leading, spacing: 14) {
      Big(text: dial.value ?? "", unit: dial.unit)
      ScaleBar(part: dial.part ?? 0)
      Spacer(minLength: 0)
      Small(text: dial.detail)
    }
    .padding(.top, 6)
  }
  private var moon: some View {
    ZStack(alignment: .bottomTrailing) {
      VStack(alignment: .leading, spacing: 0) {
        Big(text: dial.value ?? "")
        Spacer(minLength: 0)
        Small(text: dial.detail)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      MoonFace(age: dial.age ?? 0).frame(width: 76, height: 76).padding(.bottom, 24)
    }
    .padding(.top, 6)
  }
  private var words: some View {
    VStack(alignment: .leading, spacing: 0) {
      Big(text: dial.value ?? dial.title)
      Spacer(minLength: 8)
      if let glyph = dial.glyph { SkySign(glyph, size: 30).opacity(0.9).padding(.bottom, 8) }
      Small(text: dial.detail)
    }
    .padding(.top, 6)
  }
}

// MARK: - What’s drawn on them

private func round(_ centre: CGPoint, _ far: CGFloat, _ degrees: Double) -> CGPoint {
  let a = degrees * Double.pi / 180
  return CGPoint(x: centre.x + far * CGFloat(sin(a)), y: centre.y - far * CGFloat(cos(a)))
}

/// Where the wind’s from, and where it’s going.
private struct Compass: View {
  let from: Double?
  let value: String
  let unit: String

  var body: some View {
    ZStack {
      Canvas { paint, size in
        let middle = CGPoint(x: size.width / 2, y: size.height / 2), far = size.width / 2 - 2
        for n in 0..<48 {
          let isBig = n % 12 == 0, a = Double(n) * 7.5
          var tick = Path()
          tick.move(to: round(middle, far, a))
          tick.addLine(to: round(middle, far - (isBig ? 8 : 5), a))
          paint.stroke(tick, with: .color(.white.opacity(isBig ? 0.95 : 0.42)), style: StrokeStyle(lineWidth: isBig ? 2.2 : 1.2, lineCap: .round))
        }
        guard let from else { return }
        var way = Path()
        way.move(to: round(middle, far, from))
        way.addLine(to: round(middle, far - 17, from))
        way.move(to: round(middle, far - 15, from + 180))
        way.addLine(to: round(middle, far - 7, from + 180))
        paint.stroke(way, with: .color(Glow.accent), style: StrokeStyle(lineWidth: 4, lineCap: .round))
        var head = Path()
        head.move(to: round(middle, far + 1, from + 180))
        head.addLine(to: round(middle, far - 11, from + 170))
        head.addLine(to: round(middle, far - 11, from + 190))
        head.closeSubpath()
        paint.fill(head, with: .color(Glow.accent))
      }
      ForEach(Array(["N", "E", "S", "W"].enumerated()), id: \.offset) { n, name in
        let at = round(.zero, 35, Double(n) * 90)
        // (the arrow’s drawn over the one it’s at)
        if !hides(Double(n) * 90) { Text(name).font(.system(size: 10, weight: .semibold)).opacity(0.85).offset(x: at.x, y: at.y) }
      }
      VStack(spacing: -3) {
        Text(value).font(.system(size: 27, weight: .semibold)).tracking(-0.8).monospacedDigit()
        Text(unit).font(.system(size: 11)).opacity(0.88)
      }
    }
  }
  private func hides(_ at: Double) -> Bool {
    guard let from else { return false }
    return [from, from + 180].contains { abs(($0 - at + 540).truncatingRemainder(dividingBy: 360) - 180) < 16 }
  }
}

/// The pressure on a round of ticks: all of them there’s ever likely to be, lit as far as it is.
private struct Barometer: View {
  let part: Double
  let value: String
  let unit: String

  var body: some View {
    ZStack {
      Canvas { paint, size in
        let middle = CGPoint(x: size.width / 2, y: size.width / 2), far = size.width / 2 - 2
        for n in 0...40 {
          let a = -120 + Double(n) * 6, isOn = Double(n) / 40 <= part
          var tick = Path()
          tick.move(to: round(middle, far, a))
          tick.addLine(to: round(middle, far - 9, a))
          paint.stroke(tick, with: .color(isOn ? Glow.accent : .white.opacity(0.35)), style: StrokeStyle(lineWidth: 2, lineCap: .round))
        }
      }
      VStack(spacing: -2) {
        Text(value).font(.system(size: 23, weight: .semibold)).tracking(-0.6).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        Text(unit).font(.system(size: 11)).opacity(0.88)
      }
      .padding(.horizontal, 16)
      .offset(y: 5)
    }
  }
}

/// The sun’s way over the day: up out of the ground, and down into it again.
private struct SunWay: View {
  let from: Double
  let to: Double
  let now: Double?

  var body: some View {
    Canvas { paint, size in
      let deepest = SkySums.sun((from + to) / 2 + 12, up: from, down: to), all = 1 - deepest
      func y(_ of: Double) -> CGFloat { 9 + (size.height - 18) * CGFloat((1 - of) / max(0.2, all)) }
      func at(_ hour: Double) -> CGPoint { CGPoint(x: 5 + (size.width - 10) * CGFloat(hour / 24), y: y(SkySums.sun(hour, up: from, down: to))) }
      var way = Path()
      way.move(to: at(0))
      for n in 1...96 { way.addLine(to: at(Double(n) / 4)) }
      let ground = y(0)
      paint.stroke(way, with: .color(.white.opacity(0.32)), style: StrokeStyle(lineWidth: 3, lineCap: .round))
      var day = paint
      day.clip(to: Path(CGRect(x: 0, y: 0, width: size.width, height: ground)))
      day.stroke(way, with: .color(Glow.accent), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
      var line = Path()
      line.move(to: CGPoint(x: 0, y: ground))
      line.addLine(to: CGPoint(x: size.width, y: ground))
      paint.stroke(line, with: .color(.white.opacity(0.45)), lineWidth: 1)
      guard let now else { return }
      let spot = at(now), isUp = now >= from && now <= to
      if isUp { paint.fill(Path(ellipseIn: CGRect(x: spot.x - 14, y: spot.y - 14, width: 28, height: 28)), with: .color(Glow.hex(0xffd257).opacity(0.26))) }
      paint.fill(Path(ellipseIn: CGRect(x: spot.x - 7, y: spot.y - 7, width: 14, height: 14)), with: .color(isUp ? Glow.hex(0xffe08a) : Glow.hex(0xb9c3dc)))
    }
  }
}

/// Good at one end and bad at the other, and where it is.
private struct ScaleBar: View {
  let part: Double
  private static let ways = [Glow.hex(0x6fd08c), Glow.hex(0xf7dc6e), Glow.hex(0xf29a4c), Glow.hex(0xe0565b), Glow.hex(0x8b4a9c)]

  var body: some View {
    GeometryReader { room in
      let x: CGFloat = 7 + (room.size.width - 14) * CGFloat(min(1, max(0, part)))
      ZStack(alignment: .leading) {
        Capsule().fill(LinearGradient(colors: Self.ways, startPoint: .leading, endPoint: .trailing)).frame(height: 7)
        Circle().fill(Color.white).frame(width: 15, height: 15).shadow(color: .black.opacity(0.4), radius: 2, y: 1).offset(x: x - 7.5)
      }
      .frame(height: 15)
    }
    .frame(height: 15)
  }
}

/// The moon as it’ll be that night: lit from the right as it grows, and from the left as it goes.
struct MoonFace: View {
  /// 0 new, a half full, 1 new again.
  let age: Double

  var body: some View {
    ZStack {
      Circle().fill(Glow.hex(0x0d1531).opacity(0.72))
      Lit(age: age).fill(RadialGradient(colors: [Glow.hex(0xfffdf4), Glow.hex(0xd3d6e4)], center: UnitPoint(x: 0.4, y: 0.4), startRadius: 0, endRadius: 52))
      Seas().fill(Glow.hex(0x9ea4bc).opacity(0.5)).mask(Lit(age: age))
    }
  }
  private struct Lit: Shape {
    let age: Double
    func path(in rect: CGRect) -> Path {
      let far = min(rect.width, rect.height) / 2, middle = CGPoint(x: rect.midX, y: rect.midY)
      let grows = age <= 0.5, bend = cos(age * 2 * Double.pi)
      var path = Path()
      // (its own round edge down one side, and the edge of the light back up)
      for n in 0...40 {
        let a = Double(n) / 40 * Double.pi, x = CGFloat(sin(a)) * far * (grows ? 1 : -1), y = -CGFloat(cos(a)) * far
        let to = CGPoint(x: middle.x + x, y: middle.y + y)
        if n == 0 { path.move(to: to) } else { path.addLine(to: to) }
      }
      for n in 0...40 {
        let a = Double(40 - n) / 40 * Double.pi, x = CGFloat(sin(a) * bend) * far * (grows ? 1 : -1), y = -CGFloat(cos(a)) * far
        path.addLine(to: CGPoint(x: middle.x + x, y: middle.y + y))
      }
      path.closeSubpath()
      return path
    }
  }
  private struct Seas: Shape {
    func path(in rect: CGRect) -> Path {
      var path = Path()
      for (x, y, r) in [(0.27, 0.38, 0.07), (0.35, 0.63, 0.1), (0.62, 0.3, 0.09), (0.7, 0.55, 0.06), (0.52, 0.74, 0.05), (0.42, 0.24, 0.045)] {
        path.addEllipse(in: CGRect(x: rect.minX + rect.width * (x - r), y: rect.minY + rect.height * (y - r), width: rect.width * r * 2, height: rect.height * r * 2))
      }
      return path
    }
  }
}

// MARK: - The wide ones

private struct WearTile: View {
  let dial: Dial

  var body: some View {
    HStack(spacing: 15) {
      Garment(kind: dial.wears ?? "coat", isWet: dial.wet == true).frame(width: 52, height: 56)
      VStack(alignment: .leading, spacing: 2) {
        Text(dial.value ?? dial.title).font(.title3.weight(.semibold)).tracking(-0.2)
        Text(dial.detail ?? "").font(.subheadline).opacity(0.9)
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
  }
}

/// A coat, a jacket or a top, out of the same few lines. When it’s to be wet, the coat’s the blue of rain.
private struct Garment: View {
  let kind: String
  let isWet: Bool

  var body: some View {
    Canvas { paint, size in
      let k = size.width / 52, isTop = kind == "top", foot: CGFloat = kind == "coat" ? 52 : 45, cuff: CGFloat = isTop ? 24 : 35
      func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * k, y: y * k) }
      func shape(_ points: [CGPoint]) -> Path {
        var path = Path()
        path.addLines(points)
        path.closeSubpath()
        return path
      }
      let ink = isWet ? Glow.hex(0x7cc4f5) : Glow.accent, dark = isWet ? Glow.hex(0x1f4b74) : Glow.hex(0x7a4210)
      let arm: CGFloat = isTop ? 4 : 2
      let all = [p(18, 5), p(6.5, 12), p(arm, cuff), p(arm + 8, cuff + 2), p(11.5, 30), p(11.5, foot), p(40.5, foot), p(40.5, 30), p(44 - arm, cuff + 2), p(52 - arm, cuff), p(45.5, 12), p(34, 5), p(26, 12)]
      let body = shape(isTop ? [p(18, 5), p(6.5, 12), p(2, 22), p(9, 26), p(12.5, 22), p(12.5, foot), p(39.5, foot), p(39.5, 22), p(43, 26), p(50, 22), p(45.5, 12), p(34, 5), p(26, 11)] : all)
      paint.fill(body, with: .color(ink))
      paint.stroke(body, with: .color(ink), style: StrokeStyle(lineWidth: 1.5 * k, lineJoin: .round))
      if isTop { return }
      var lines = Path()
      lines.move(to: p(26, 12))
      lines.addLine(to: p(26, foot))
      paint.stroke(lines, with: .color(dark), style: StrokeStyle(lineWidth: 2 * k, lineCap: .round))
      paint.fill(shape([p(17, 5.5), p(35, 5.5), p(26, 12.5)]), with: .color(Glow.hex(0xfff1df)))
      for y in [22, 31, 40] as [CGFloat] where y < foot - 4 { paint.fill(Path(ellipseIn: CGRect(x: (30 - 1.6) * k, y: (y - 1.6) * k, width: 3.2 * k, height: 3.2 * k)), with: .color(dark)) }
    }
    .accessibilityHidden(true)
  }
}

private struct TideTile: View {
  let dial: Dial
  private static let ink = Glow.hex(0x7fd6e8)

  var body: some View {
    let tides = dial.tides ?? [], shown = tides.filter { $0.at >= 0 && $0.at < 24 }
    VStack(alignment: .leading, spacing: 6) {
      DialTitle(dial.title)
      Small(text: dial.detail)
      Canvas { paint, size in
        func at(_ hour: Double) -> CGPoint { CGPoint(x: size.width * CGFloat(hour / 24), y: 8 + (size.height - 16) * CGFloat(1 - SkySums.sea(tides, hour))) }
        var line = Path()
        line.move(to: at(0))
        for n in 1...96 { line.addLine(to: at(Double(n) / 4)) }
        var under = line
        under.addLine(to: CGPoint(x: size.width, y: size.height))
        under.addLine(to: CGPoint(x: 0, y: size.height))
        under.closeSubpath()
        paint.fill(under, with: .linearGradient(Gradient(colors: [Self.ink.opacity(0.55), Self.ink.opacity(0.05)]), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
        paint.stroke(line, with: .color(Self.ink), style: StrokeStyle(lineWidth: 3, lineCap: .round))
        if let now = dial.now {
          let spot = at(now)
          paint.fill(Path(ellipseIn: CGRect(x: spot.x - 7, y: spot.y - 7, width: 14, height: 14)), with: .color(.white))
        }
      }
      .frame(height: 62)
      HStack(alignment: .top, spacing: 10) {
        ForEach(Array(shown.enumerated()), id: \.offset) { _, tide in
          VStack(alignment: .leading, spacing: 0) {
            Text(tide.high ? "High" : "Low").font(.footnote).opacity(0.88)
            Text(tide.time).font(.callout.weight(.semibold)).monospacedDigit()
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      Small(text: dial.note)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// The day beside what’s usual at this time of year.
private struct RangeTile: View {
  let dial: Dial

  var body: some View {
    let from = min(1, max(0, dial.from ?? 0)), to = min(1, max(0, dial.to ?? 1)), at = min(1, max(0, dial.at ?? 0.5))
    VStack(alignment: .leading, spacing: 6) {
      DialTitle(dial.title)
      Text(dial.value ?? "").font(.title3.weight(.semibold)).tracking(-0.2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
      GeometryReader { room in
        let wide: CGFloat = room.size.width, x: CGFloat = wide * CGFloat(at)
        ZStack(alignment: .topLeading) {
          Capsule().fill(Color.white.opacity(0.18)).frame(height: 8).offset(y: 26)
          Capsule()
            .fill(LinearGradient(colors: [SkyInk.heat(0.26), SkyInk.heat(0.43)], startPoint: .leading, endPoint: .trailing))
            .frame(width: max(8, wide * CGFloat(to - from)), height: 8)
            .offset(x: wide * CGFloat(from), y: 26)
          Circle().fill(Color.white).frame(width: 16, height: 16).shadow(color: .black.opacity(0.35), radius: 2, y: 1).offset(x: min(wide - 16, max(0, x - 8)), y: 22)
          Text(dial.its ?? "").font(.footnote.weight(.semibold)).fixedSize().frame(width: 100).offset(x: min(wide - 80, max(-20, x - 50)))
        }
      }
      .frame(height: 40)
      HStack(alignment: .firstTextBaseline) {
        Text(dial.low ?? "")
        Spacer(minLength: 6)
        Text(dial.usual ?? "").fontWeight(.semibold)
        Spacer(minLength: 6)
        Text(dial.high ?? "")
      }
      .font(.footnote)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .opacity(0.9)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A piece of the map round where it’s for. Pressed, it’s the rain map itself.
private struct MapTile: View {
  let dial: Dial
  @State private var image: UIImage?
  @State private var wide: CGFloat = 0
  @MainActor private static var kept: [String: UIImage] = [:]
  private static let tall: CGFloat = 172

  private var key: String { "\(dial.spot ?? []) \(Int(wide))" }

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      LinearGradient(colors: [Glow.hex(0x2c4c6b), Glow.hex(0x24425f)], startPoint: .top, endPoint: .bottom)
      if let image { Image(uiImage: image).resizable().scaledToFill().frame(maxWidth: .infinity, maxHeight: .infinity).saturation(0.45).transition(.opacity) }
      LinearGradient(colors: [SkyInk.night.opacity(0), SkyInk.night.opacity(0.82)], startPoint: UnitPoint(x: 0.5, y: 0.3), endPoint: .bottom)
      if image != nil {
        Circle().fill(Glow.accent).overlay { Circle().strokeBorder(.white, lineWidth: 2.5) }.frame(width: 15, height: 15).frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      HStack(alignment: .bottom) {
        VStack(alignment: .leading, spacing: 1) {
          Text(dial.title).font(.title3.weight(.semibold)).tracking(-0.2)
          Text(dial.detail ?? "").font(.subheadline).opacity(0.92)
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 8)
        Image(systemName: "arrow.up.left.and.arrow.down.right").font(.subheadline.weight(.semibold)).frame(width: 36, height: 36).background(Color.white.opacity(0.2), in: Circle())
      }
      .padding(14)
    }
    .frame(minHeight: Self.tall)
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .task(id: key) { await look() }
  }

  private func look() async {
    guard wide > 60, let spot = dial.spot, spot.count == 2 else { return }
    let key = key
    if let had = Self.kept[key] {
      image = had
      return
    }
    let options = MKMapSnapshotter.Options()
    options.region = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: spot[0], longitude: spot[1]), span: MKCoordinateSpan(latitudeDelta: 0.9, longitudeDelta: 0.9))
    options.size = CGSize(width: wide, height: Self.tall)
    options.traitCollection = UITraitCollection(userInterfaceStyle: .dark)
    let kind = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    kind.pointOfInterestFilter = .excludingAll
    options.preferredConfiguration = kind
    guard let made = try? await MKMapSnapshotter(options: options).start() else { return }
    Self.kept[key] = made.image
    withAnimation(.easeOut(duration: 0.3)) { image = made.image }
  }
}
