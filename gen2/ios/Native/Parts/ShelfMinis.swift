import SwiftUI
import UIKit

/// The small picture of one of Library’s seven, out of the pages themselves and by the same sums as the large ones. All grey where there’s nothing to draw, so that no place in the bar ever moves.
struct ShelfMini: View, Equatable {
  let id: ShelfId
  let pages: ShelfPages
  /// It’s set out in 38 by 36: .74 in the bar (.8 for All), and 1.04 in a row.
  var scale: CGFloat?
  @Environment(\.colorScheme) private var scheme
  @Environment(Native.self) private var native

  nonisolated static func == (a: ShelfMini, b: ShelfMini) -> Bool { a.id == b.id && a.scale == b.scale && a.pages == b.pages }

  /// (asked for here and not as it’s drawn, so that it’s drawn again once one of them has come)
  private var pictures: [String: UIImage] {
    let keys: [String?] = id == .mail ? pages.mail?.faces.map(\.face.pic) ?? [] : id == .files ? pages.files?.items.prefix(2).map(\.pic) ?? [] : []
    return Dictionary(keys.compactMap { key in key.flatMap { key in native.picture(key).map { (key, $0) } } }, uniquingKeysWith: { a, _ in a })
  }

  /// What’s drawn may go this far past its 38 by 36: the end of a trip’s line, and today’s dot.
  private static let over: CGFloat = 2

  var body: some View {
    let scale = scale ?? (id == .all ? 0.8 : 0.74), scheme = scheme, id = id, pages = pages, pictures = pictures
    Canvas { context, _ in
      var paint = context
      paint.scaleBy(x: scale, y: scale)
      paint.translateBy(x: Self.over, y: Self.over)
      let mini = ShelfMiniDraw(scheme: scheme, pictures: pictures)
      switch id {
      case .all: mini.lines(&paint, pages.all)
      case .mail: mini.faces(&paint, pages.mail)
      case .money: mini.month(&paint, pages.money)
      case .files: mini.files(&paint, pages.files)
      case .notes: mini.note(&paint, pages.notes)
      case .lists: mini.ring(&paint, pages.lists?.its)
      case .trips: mini.road(&paint, pages.trips)
      }
    }
    .frame(width: (38 + Self.over * 2) * scale, height: (36 + Self.over * 2) * scale)
    .padding(-Self.over * scale)
    .accessibilityHidden(true)
  }
}

/// Each of them. What cuts round a shape is cleared and not painted, so it’s right on glass, on the bar’s own light place and on the page.
@MainActor private struct ShelfMiniDraw {
  let scheme: ColorScheme
  let pictures: [String: UIImage]
  private typealias Spot = FitsSums.Spot

  private func ink(_ hard: Double) -> GraphicsContext.Shading { .color(FitsInk.of(hard, scheme)) }
  private var ghost: GraphicsContext.Shading { .color(FitsInk.ghost) }
  private func bar(_ x: Double, _ y: Double, _ wide: Double, _ tall: Double, _ round: Double) -> Path {
    Path(roundedRect: CGRect(x: x, y: y, width: wide, height: tall), cornerRadius: CGFloat(min(round, tall / 2, wide / 2)), style: .continuous)
  }
  private func disc(_ x: Double, _ y: Double, _ round: Double) -> Path { Path(ellipseIn: CGRect(x: x - round, y: y - round, width: round * 2, height: round * 2)) }
  /// Whatever of this layer is there goes.
  private func clear(_ layer: GraphicsContext, _ path: Path) {
    var its = layer
    its.blendMode = .destinationOut
    its.fill(path, with: .color(Color.black))
  }

  // MARK: All

  /// Its first is orange where something wants doing.
  func lines(_ paint: inout GraphicsContext, _ all: ShelfAll?) {
    for (n, wide) in [24.0, 24, 15].enumerated() {
      var its = paint
      its.opacity = all != nil && n > 0 ? 0.45 : 1
      its.fill(bar(7, 8 + Double(n) * 8, wide, 5, 2.5), with: all == nil ? ghost : n == 0 && all?.lit == true ? ink(0.84) : .style(Ink.main))
    }
  }

  // MARK: Mail

  /// Whoever’s waiting, and the next two behind them. Grey while there’s nothing new.
  func faces(_ paint: inout GraphicsContext, _ mail: ShelfMail?) {
    let all: [ShelfMail.One]? = mail.flatMap { $0.quiet == nil && !$0.faces.isEmpty ? Array($0.faces.prefix(3)) : nil }
    let small = all.map { max(0, $0.count - 1) } ?? 2, x = small == 0 ? 19.0 : 14.2
    paint.drawLayer { layer in
      for n in 0..<small { face(layer, all?[n + 1], 30, small == 1 ? 18 : n == 0 ? 9.2 : 26.8, 8.1, isNamed: false) }
      if small > 0 { clear(layer, disc(x, 18, 16.4)) }
      face(layer, all?.first, x, 18, 14.2, isNamed: true)
    }
  }
  private func face(_ paint: GraphicsContext, _ one: ShelfMail.One?, _ x: Double, _ y: Double, _ round: Double, isNamed: Bool) {
    let path = disc(x, y, round)
    guard let one else { return paint.fill(path, with: ghost) }
    if let picture = one.face.pic.flatMap({ pictures[$0] }) {
      return image(paint, picture, in: CGRect(x: x - round, y: y - round, width: round * 2, height: round * 2), path, up: 1, eye: 0.5)
    }
    paint.fill(path, with: .style(Glow.face(one.face.id)))
    guard isNamed, let letter = one.name.first else { return }
    paint.draw(Text(String(letter).uppercased()).font(.system(size: CGFloat(round * 1.05), weight: .bold)).foregroundStyle(Color.white), at: CGPoint(x: x, y: y))
  }

  /// A picture as much larger than its place as `up`, with what’s `eye` of the way down it in the middle.
  private func image(_ paint: GraphicsContext, _ picture: UIImage, in place: CGRect, _ path: Path, up: CGFloat, eye: CGFloat) {
    guard picture.size.width > 0, picture.size.height > 0 else { return }
    let by = max(place.width / picture.size.width, place.height / picture.size.height) * up, wide = picture.size.width * by, tall = picture.size.height * by
    let down = min(0, max(place.height - tall, place.height / 2 - tall * eye))
    var its = paint
    its.clip(to: path)
    its.draw(Image(uiImage: picture), in: CGRect(x: place.midX - wide / 2, y: place.minY + down, width: wide, height: tall))
  }

  // MARK: Money

  /// The month as far as today, and the next bill’s ring.
  func month(_ paint: inout GraphicsContext, _ money: ShelfMoney?) {
    let green = GraphicsContext.Shading.color(RoomInk.money), stroke = StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round)
    guard let money, money.hasLine else {
      var flat = Path()
      flat.move(to: CGPoint(x: 1.8, y: 18))
      flat.addLine(to: CGPoint(x: 36.2, y: 18))
      paint.stroke(flat, with: ghost, style: stroke)
      if money != nil { paint.fill(disc(24, 18, 4), with: green) }
      return
    }
    let today = Double(money.days.count - 1) / Double(max(1, money.long - 1))
    let its = ShelfSpots.month(parts: money.days.map(\.part), long: money.long, last: money.last, bill: ShelfSpots.next(money.bills, today: today))
    guard let first = its.line.first, let now = its.line.last else { return }
    let line = FitsArc.line(its.line)
    var under = line
    under.addLine(to: CGPoint(x: now.x, y: 35))
    under.addLine(to: CGPoint(x: first.x, y: 35))
    under.closeSubpath()
    let shade = Gradient(colors: [RoomInk.money.opacity(scheme == .dark ? 0.55 : 0.5), RoomInk.money.opacity(0)]), top = its.line.map(\.y).min() ?? 3
    paint.fill(under, with: .linearGradient(shade, startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: 35)))
    paint.stroke(line, with: green, style: stroke)
    paint.fill(disc(now.x, now.y, 4), with: green)
    if let bill = its.bill { ring(paint, bill, 2.9, 2.3, .color(RoomInk.ring)) }
  }
  /// (what’s in it is cleared by whoever has a layer to clear it in. Here nothing’s under it)
  private func ring(_ paint: GraphicsContext, _ at: Spot, _ round: Double, _ thick: CGFloat, _ ink: GraphicsContext.Shading) { paint.stroke(disc(at.x, at.y, round), with: ink, lineWidth: thick) }

  // MARK: Files

  /// The newest, and the edge of the one after it.
  func files(_ paint: inout GraphicsContext, _ files: ShelfFiles?) {
    guard let files, let first = files.items.first else {
      paint.fill(bar(0.5, 0.4, 32, 35, 7.4), with: ghost)
      paint.fill(bar(34.3, 6, 3.7, 24, 1.8), with: ghost)
      return
    }
    paint.drawLayer { layer in
      if files.items.count > 1 {
        file(layer, files.items[1], CGRect(x: 28, y: 4.5, width: 10, height: 27), 4.5, up: 1)
        clear(layer, bar(-2, -1.6, 36.4, 39.2, 9.4))
      }
      file(layer, first, CGRect(x: 0, y: 0.4, width: 32.4, height: 35.1), 7.4, up: 1.35)
    }
  }
  private func file(_ paint: GraphicsContext, _ item: ShelfFiles.Item, _ place: CGRect, _ round: Double, up: CGFloat) {
    let path = Path(roundedRect: place, cornerRadius: CGFloat(round), style: .continuous)
    // (the sky’s in its upper half, as it’s so small)
    if let picture = item.pic.flatMap({ pictures[$0] }) { return image(paint, picture, in: place, path, up: up, eye: 0.36) }
    paint.fill(path, with: item.sort == .picture && item.pic != nil ? ghost : ink(item.sort == .paper ? 0.04 : 0.33))
  }

  // MARK: Notes

  /// Its own words, as long as they are.
  func note(_ paint: inout GraphicsContext, _ notes: ShelfNotes?) {
    let one = notes?.items.first, isShut = one == nil || one?.shut == true
    let name = Array(repeating: 7.0 * 1.95, count: 2), words = Array(repeating: 5.0 * 2.05, count: 3)
    let rows = isShut ? [name, words, words] : ShelfLines.marks(name: one?.title ?? "", words: one?.words ?? ""), tops = [4.8, 15.8, 25.4]
    for (n, row) in rows.enumerated() where n < tops.count {
      var x = 0.0
      for wide in row {
        paint.fill(bar(x + 0.5, tops[n], wide, n == 0 ? 6.9 : 5.4, 2.7), with: isShut ? ghost : ink(n == 0 ? 0.54 : 0.05 + 0.32 * x / 38))
        x += wide + 3
      }
    }
  }

  // MARK: Lists

  /// Its share, or closed with a tick once it’s done.
  func ring(_ paint: inout GraphicsContext, _ list: ShelfLists.One?) {
    let part = list.map { $0.of > 0 ? RoomsSums.within(Double($0.done) / Double($0.of)) : 0 } ?? 0
    ShelfArc.draw(&paint, part, centre: CGPoint(x: 19, y: 18), round: 13, thick: 6.8, scheme: scheme)
    guard list?.isDone == true else { return }
    var tick = Path()
    tick.move(to: CGPoint(x: 14.2, y: 18.6))
    tick.addLine(to: CGPoint(x: 17.5, y: 21.9))
    tick.addLine(to: CGPoint(x: 23.8, y: 14.7))
    paint.stroke(tick, with: ink(0.92), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
  }

  // MARK: Trips

  /// The same turns as the large one; and under way, how far they’ve come.
  func road(_ paint: inout GraphicsContext, _ trip: ShelfTrips?) {
    let isGot = trip?.stops.isEmpty == false, way = ShelfLines.way(sides: trip?.stops.map(\.side) ?? [], gaps: trip?.stops.map(\.gap) ?? [], end: trip?.end)
    // (with nothing at all it’s a trip there and back)
    let all = trip == nil ? [Spot(7, 4.5), Spot(31, 14), Spot(31, 22.5), Spot(7, 32)] : ShelfLines.road(way)
    guard let first = all.first, let last = all.last else { return }
    let line = path(all), top = CGPoint(x: 0, y: first.y), foot = CGPoint(x: 0, y: last.y)
    let stops = [0, 0.33, 0.6, 0.8, 1].map { Gradient.Stop(color: FitsInk.of($0, scheme), location: CGFloat($0)) }
    let ink: GraphicsContext.Shading = trip == nil ? ghost : .linearGradient(Gradient(stops: stops), startPoint: top, endPoint: foot)
    let start: GraphicsContext.Shading = trip == nil ? ghost : self.ink(0), end: GraphicsContext.Shading = trip == nil ? ghost : self.ink(1)
    let now = isGot ? trip?.now.flatMap { ShelfSpots.now(way, after: $0.after, part: $0.part) } : nil
    @MainActor func whole(_ layer: GraphicsContext, ends: [(Spot, GraphicsContext.Shading)]) {
      layer.stroke(line, with: ink, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
      for (at, hue) in ends {
        clear(layer, disc(at.x, at.y, 4))
        ring(layer, at, 3.3, 2.5, hue)
      }
    }
    guard let now else { return paint.drawLayer { whole($0, ends: [(first, start), (last, end)]) } }
    // What’s still to come is faint, and what’s behind them isn’t
    var faint = paint
    faint.opacity = 0.28
    faint.drawLayer { layer in
      whole(layer, ends: [(first, start), (last, end)])
      clear(layer, Path(CGRect(x: -4, y: -4, width: 46, height: now.y + 4)))
    }
    paint.drawLayer { layer in
      layer.drawLayer { gone in
        gone.clip(to: Path(CGRect(x: -4, y: -4, width: 46, height: now.y + 4)))
        whole(gone, ends: [(first, start)])
      }
      clear(layer, disc(now.x, now.y, 5))
      layer.fill(disc(now.x, now.y, 5), with: self.ink((now.y - first.y) / max(1, last.y - first.y)))
      clear(layer, disc(now.x, now.y, 2))
    }
  }
  private func path(_ all: [Spot]) -> Path {
    var path = Path(), was: Spot?
    for to in all {
      let end = CGPoint(x: to.x, y: to.y)
      if let was {
        if was.x == to.x { path.addLine(to: end) } else {
          let reach = (to.y - was.y) * ShelfLines.Way.bend
          path.addCurve(to: end, control1: CGPoint(x: was.x, y: was.y + reach), control2: CGPoint(x: to.x, y: to.y - reach))
        }
      } else { path.move(to: end) }
      was = to
    }
    return path
  }
}
