import SwiftUI

/// Everywhere else in Fitness: a small picture to each, two abreast.
struct FrontDoorsView: View {
  let part: FrontDoors
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: type.isAccessibilitySize ? 1 : 2), spacing: 10) {
        ForEach(part.items) { FrontDoor(door: $0) }
      }
    }
  }
}

private struct FrontDoor: View {
  let door: FrontDoors.Door
  @Environment(Native.self) private var native

  private var hue: (UInt32, UInt32) {
    switch door.art {
    case "race", "season": return (0x53306f, 0xc25a42)
    case "routes": return (0x1b3f3b, 0x132c2a)
    case "astra": return (0x0f1430, 0x24336e)
    case "progress": return (0xe09540, 0xb34a26)
    case "friends": return (0x1c7f7a, 0x2a5d9e)
    default: return (0x59606f, 0x2b303c)
    }
  }

  var body: some View {
    Button { native.open(door.href) } label: {
      VStack(alignment: .leading, spacing: 1) {
        Spacer(minLength: 62)
        Text(door.title).font(.headline.weight(.bold)).lineLimit(2)
        if let says = door.says { Text(says).font(.footnote.weight(.medium)).opacity(0.94) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .foregroundStyle(Color.white)
      .shadow(color: Color.black.opacity(0.4), radius: 5, y: 1)
      .padding(.horizontal, 15)
      .padding(.bottom, 12)
      .frame(maxWidth: .infinity, minHeight: 136, maxHeight: .infinity, alignment: .bottomLeading)
      .background { FrontArt(door: door).background(LinearGradient(colors: [Glow.hex(hue.0), Glow.hex(hue.1)], startPoint: .top, endPoint: .bottom)) }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
    .buttonStyle(Pressing())
    .grows(door.href, corner: 26)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([door.title, door.says].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
  }
}

/// What’s drawn on one. Drawn once, over 180 by 136, from its top corner on the right.
private struct FrontArt: View {
  let door: FrontDoors.Door

  var body: some View {
    ZStack(alignment: .topTrailing) {
      Color.clear
      switch door.art {
      case "race", "season": FrontHill(hasFlag: door.art == "race")
      case "routes": FrontWay(shape: door.shape ?? [])
      case "astra": FrontRoad()
      case "progress": bars
      case "friends": faces
      case "bikes": Image(systemName: "bicycle").font(.system(size: 54, weight: .regular)).foregroundStyle(Color.white.opacity(0.92)).padding(.top, 17).padding(.trailing, 17)
      default: EmptyView()
      }
    }
    .accessibilityHidden(true)
  }

  private var bars: some View {
    let all = door.bars?.isEmpty == false ? door.bars! : [0.3, 0.45, 0.4, 0.62, 0.78, 0.95]
    return HStack(alignment: .bottom, spacing: 6) {
      ForEach(all.indices, id: \.self) { i in
        RoundedRectangle(cornerRadius: 4, style: .continuous).fill(Color.white.opacity(0.42 + 0.52 * Double(i + 1) / Double(all.count))).frame(width: 11, height: max(5, 62 * CGFloat(all[i])))
      }
    }
    .frame(height: 62, alignment: .bottom)
    .padding(.top, 17)
    .padding(.trailing, 17)
  }

  @ViewBuilder private var faces: some View {
    if let all = door.faces, !all.isEmpty {
      HStack(spacing: -11) {
        ForEach(all.indices, id: \.self) { i in FaceView(all[i], size: 42).padding(2.5).background(Glow.hex(0x237080), in: Circle()) }
      }
      .padding(.top, 13)
      .padding(.trailing, 13)
    } else {
      Image(systemName: "person.2.fill").font(.system(size: 38)).foregroundStyle(Color.white.opacity(0.9)).padding(.top, 20).padding(.trailing, 17)
    }
  }
}

private struct FrontHill: View {
  let hasFlag: Bool

  var body: some View {
    Canvas { context, size in
      let w = size.width, k = w / 180
      func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * k, y: y) }
      var hill = Path()
      hill.move(to: at(0, 92))
      hill.addCurve(to: at(66, 64), control1: at(30, 88), control2: at(44, 62))
      hill.addCurve(to: at(114, 62), control1: at(88, 66), control2: at(96, 84))
      hill.addCurve(to: at(148, 32), control1: at(132, 40), control2: at(136, 26))
      hill.addCurve(to: at(182, 80), control1: at(160, 38), control2: at(172, 74))
      hill.addLine(to: CGPoint(x: w + 2, y: size.height))
      hill.addLine(to: CGPoint(x: 0, y: size.height))
      hill.closeSubpath()
      context.fill(hill, with: .color(Glow.hex(0x2a1636)))
      if hasFlag {
        let foot = at(148, 33)
        var flag = Path()
        flag.move(to: CGPoint(x: foot.x, y: 11))
        flag.addLine(to: CGPoint(x: foot.x + 17, y: 17))
        flag.addLine(to: CGPoint(x: foot.x, y: 23))
        flag.closeSubpath()
        var pole = Path()
        pole.move(to: foot)
        pole.addLine(to: CGPoint(x: foot.x, y: 11))
        context.fill(flag, with: .color(Glow.accent))
        context.stroke(pole, with: .color(Glow.accent), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
      }
    }
  }
}

private struct FrontWay: View {
  let shape: [Double]

  var body: some View {
    ZStack(alignment: .topTrailing) {
      ForEach([18, 32, 47, 63], id: \.self) { (r: Int) in
        let tall = CGFloat(r) * 2, wide = tall * 1.4
        Ellipse().stroke(Color.white.opacity(0.13), lineWidth: 1.5).frame(width: wide, height: tall).offset(x: wide / 2 - 60, y: 46 - tall / 2)
      }
      if shape.count >= 6 {
        ZStack {
          OutingWay(flat: shape).stroke(Glow.hex(0xffb765).opacity(0.22), style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
          OutingWay(flat: shape).stroke(Glow.hex(0xffb765), style: StrokeStyle(lineWidth: 3.2, lineCap: .round, lineJoin: .round))
        }
        .frame(width: 70, height: 70)
        .padding(.top, 12)
        .padding(.trailing, 25)
      }
    }
  }
}

/// The road ahead, at night.
private struct FrontRoad: View {
  var body: some View {
    Canvas { context, size in
      let x = size.width * 0.62, foot = size.height
      var road = Path()
      road.move(to: CGPoint(x: x - 6, y: 34))
      road.addLine(to: CGPoint(x: x + 6, y: 34))
      road.addLine(to: CGPoint(x: x + 44, y: foot))
      road.addLine(to: CGPoint(x: x - 44, y: foot))
      road.closeSubpath()
      context.fill(road, with: .color(Glow.hex(0x0a0d20)))
      var line = Path()
      line.move(to: CGPoint(x: x, y: 40))
      line.addLine(to: CGPoint(x: x, y: foot))
      context.stroke(line, with: .color(Glow.accent), style: StrokeStyle(lineWidth: 3, dash: [9, 9]))
      context.fill(Path(ellipseIn: CGRect(x: size.width - 47, y: 19, width: 18, height: 18)), with: .color(Color.white.opacity(0.92)))
    }
  }
}
