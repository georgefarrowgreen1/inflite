import SwiftUI

/// What’s left of the month, large; the month as a line to slide a finger along; where it went, and what’s to pay. And what can be gone into from there, one at a time: a colour of the strip, a cost that’s tried, and the year.
struct ShelfMoneyView: View {
  private let page: ShelfPiece<ShelfMoney>
  private let toTop: () -> Void
  @State private var showing = ShelfShowing.month
  /// How often it’s been turned over by two fingers, for the one tick there is at each.
  @State private var turns = 0
  @Environment(Native.self) private var native
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.accessibilityReduceMotion) private var still

  /// `toTop`: brings the picture back into sight, where a row under it has changed it.
  init(_ page: ShelfPiece<ShelfMoney>, toTop: @escaping () -> Void = {}) {
    self.page = page
    self.toTop = toTop
  }

  var body: some View {
    let its = showing.there(in: page.got?.more)
    ShelfLaid(page, hasRows: hasRows(its)) {
      Capsule().fill(FitsInk.ghost).frame(height: 5).frame(maxWidth: .infinity, minHeight: 120).padding(.horizontal, -Room.side)
    } inside: { got in
      top(got, its)
      if its != .year, let spent = got.spent { strip(got, spent, its).padding(.top, 28).transition(.inPlace) }
      ZStack(alignment: .topLeading) { under(got, its) }
    }
    .shelfDraws(.money)
    .sensoryFeedback(.selection, trigger: turns)
    .onChange(of: page.got) { was, now in
      let to = showing.kept(from: was?.more, in: now?.more)
      if to != showing { showing = to }
    }
    // (they’ve turned to another: it’s the month again when they come back. What’s opened from here isn’t that, and closes into the row it opened from)
    .onChange(of: hand?.open) { _, now in if now != ShelfId.money.rawValue { leaves() } }
    #if DEBUG
      .onAppear { shows() }
    #endif
  }

  private func leaves() {
    if showing != .month { showing = .month }
    if hand?.isPinched == true { hand?.isPinched = false }
  }

  /// One thing at a time. `isFar`: it was chosen further down than the picture that’s changed.
  private func goes(_ to: ShelfShowing, isFar: Bool = false) {
    withAnimation(still ? .easeOut(duration: 0.2) : Animation.small) { showing = to }
    if isFar { toTop() }
  }
  private func turnsOver(isFar: Bool = false) {
    guard let got = page.got, let year = got.more?.year else { return }
    let to = showing.there(in: got.more).turned
    goes(to, isFar: isFar)
    AccessibilityNotification.Announcement(to == .year ? year.about : got.about).post()
  }

  // MARK: The figure and its picture

  private func top(_ got: ShelfMoney, _ its: ShelfShowing) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      figure(got, its)
      // (one fades into the other, where it is)
      ZStack(alignment: .topLeading) { picture(got, its) }
    }
    .contentShape(Rectangle())
    .gesture(
      YearPinch(isOn: got.more?.year != nil, holds: { on in hand?.isPinched = on }) {
        turns += 1
        turnsOver()
      })
    // (locked, or gone, with two fingers still on it: nobody would say that they’ve been lifted, and the page would never scroll again)
    .onDisappear { if hand?.isPinched == true { hand?.isPinched = false } }
  }

  @ViewBuilder private func figure(_ got: ShelfMoney, _ its: ShelfShowing) -> some View {
    if got.more?.year == nil { ShelfBig(value: value(got, its)) } else {
      ShelfBig(value: value(got, its)).accessibilityAction(named: its == .year ? "Back to the month" : "The whole year") { turnsOver() }
    }
  }
  private func value(_ got: ShelfMoney, _ its: ShelfShowing) -> String {
    switch its {
    case .month: return got.value
    case .sort(let id): return got.more?.sorts?.first { $0.id == id }?.value ?? got.value
    case .trying(let step, _): return got.more?.try?.costs[step].day ?? got.value
    case .year: return got.more?.year?.value ?? got.value
    }
  }

  /// (the month and a cost are one picture, so that it’s the line itself that bends)
  @ViewBuilder private func picture(_ got: ShelfMoney, _ its: ShelfShowing) -> some View {
    switch its {
    case .month, .trying: ShelfMonth(money: got, showing: its, goes: { goes($0) }, pulls: { showing = $0 }).transition(.opacity)
    case .sort(let id):
      if let sort = got.more?.sorts?.first(where: { $0.id == id }) { ShelfSortLine(sort: sort, long: got.long, back: { goes(.month) }).id(id).transition(.opacity) }
    case .year: if let year = got.more?.year { ShelfYearBars(year: year).transition(.opacity) }
    }
  }

  // MARK: Where it went

  private func strip(_ got: ShelfMoney, _ spent: [ShelfMoney.Spent], _ its: ShelfShowing) -> some View {
    let sorts = got.more?.sorts, hasInks = spent.contains { $0.ink != nil }
    let parts = spent.indices.map { n in
      ShelfStrip.Part(id: spent[n].id, label: spent[n].label, value: spent[n].value, part: spent[n].part, ink: hasInks ? spent[n].ink : ShelfStrip.rank(n, id: spent[n].id), says: sorts?.first { $0.id == spent[n].id }?.says)
    }
    var chosen: String?
    if case .sort(let id) = its { chosen = id }
    return ShelfStrip(all: parts, chosen: chosen, pressed: sorts == nil ? nil : { goes(its.pressed($0)) })
  }

  // MARK: What’s under it

  /// (its last thing is a row, so the next has a line over it)
  private func hasRows(_ its: ShelfShowing) -> Bool {
    guard let got = page.got else { return false }
    switch its {
    case .month: return !got.bills.isEmpty || got.more?.try != nil || got.more?.year != nil || got.more?.rows?.isEmpty == false
    case .sort, .year: return true
    case .trying: return false
    }
  }

  @ViewBuilder private func under(_ got: ShelfMoney, _ its: ShelfShowing) -> some View {
    switch its {
    case .month: month(got).transition(.inPlace)
    case .sort(let id): if let sort = got.more?.sorts?.first(where: { $0.id == id }) { ShelfSortRows(sort: sort).padding(.top, 18).id(id).transition(.inPlace) }
    case .trying(let step, _):
      if let its = got.more?.try { ShelfTrySays(its: its, step: step, back: { goes(.month, isFar: true) }).padding(.top, got.spent == nil ? 24 : 26).transition(.inPlace) }
    case .year: if let year = got.more?.year { ShelfYearRows(year: year, back: { turnsOver(isFar: true) }).padding(.top, 22).transition(.inPlace) }
    }
  }

  private func month(_ got: ShelfMoney) -> some View {
    let offer = got.more?.offer, isBare = got.bills.isEmpty, isFirst = isBare && offer == nil
    return VStack(alignment: .leading, spacing: 0) {
      bills(got.bills).padding(.top, isBare ? 0 : got.spent == nil ? 22 : 18)
      if let offer { ShelfAsked(offer: offer).padding(.top, 24).padding(.bottom, 20) }
      quiet(got, isFirst: isFirst).padding(.top, isFirst ? 16 : 0)
    }
  }

  private func bills(_ all: [RoomPurse.Bill]) -> some View {
    VStack(spacing: 0) {
      ForEach(all) { bill in
        if bill.id != all.first?.id { ShelfRule() }
        ShelfDue(bill: bill)
      }
    }
  }

  /// What’s used now and then, after what’s to pay.
  private func quiet(_ got: ShelfMoney, isFirst: Bool) -> some View {
    let tries = got.more?.try, year = got.more?.year, rows = got.more?.rows ?? []
    return VStack(spacing: 0) {
      if let tries {
        if !isFirst { ShelfRule() }
        ShelfRow(tries.act, text: "See what it leaves you a day", says: "\(tries.act), see what it leaves you a day", does: { goes(.trying(step: tries.from, day: nil), isFar: true) }) { EmptyView() } end: { ShelfArrow() }
      }
      if let year {
        if !isFirst || tries != nil { ShelfRule() }
        ShelfRow(year.row.title, text: year.row.text, says: "\(year.row.title), \(year.row.text)", does: { turnsOver(isFar: true) }) { EmptyView() } end: { ShelfArrow() }
      }
      ForEach(rows) { row in
        if !isFirst || tries != nil || year != nil || row.id != rows.first?.id { ShelfRule() }
        ShelfQuiet(row: row)
      }
    }
  }

  #if DEBUG
    /// `-IFShow sort:food`, `try` or `year`: what it opens on, for its own picture.
    private func shows() {
      guard let to = UserDefaults.standard.string(forKey: "IFShow"), let more = page.got?.more else { return }
      var its = ShelfShowing.month
      if to == "year" { its = .year }
      if to == "try", let tries = more.try { its = .trying(step: tries.from, day: nil) }
      if to.hasPrefix("sort:") { its = .sort(String(to.dropFirst(5))) }
      showing = its.there(in: more)
    }
  #endif
}

/// What InFlite offers or asks, and its one or two buttons.
struct ShelfAsked: View {
  let offer: ShelfOffer

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      ShelfSays(title: offer.text, text: offer.then)
      ShelfActs(acts: offer.acts)
    }
  }
}
/// A line or two that are to be read, and then what follows from them. (Smaller than `FitsSay`, as there’s a figure on the page already)
struct ShelfSays: View {
  let title: String
  var text: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(title).font(.title3.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
      if let text, !text.isEmpty { Text(text).font(.body).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// A quiet row: it opens something, or does something, or only says how things are.
private struct ShelfQuiet: View {
  let row: ShelfPurse.Row
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  private var says: String { [row.title, row.amount, row.text].compactMap { $0 }.joined(separator: ", ") }

  var body: some View {
    if let href = row.href {
      pressed { native.open(href) }.grows(href, corner: 14)
    } else if let act = row.act {
      pressed { native.press(act) }
    } else {
      VStack(alignment: .leading, spacing: 1) {
        Text(row.title).font(.body.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main)
        Text(row.text).font(.subheadline).foregroundStyle(Ink.soft)
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(says)
    }
  }
  private func pressed(_ does: @escaping () -> Void) -> some View {
    ShelfRow(row.title, text: row.text, says: says, does: does) {
      EmptyView()
    } end: {
      if let amount = row.amount { ShelfCash(text: amount) } else { ShelfArrow() }
    }
  }
}

// MARK: - The month

/// The line, with glass that’s slid along it, and over it what that day was. The large figure never changes for that: it’s what’s left now. Let go, it rests a moment and goes back to today.
/// With a cost tried, the picture’s drawn in and its dotted line goes down to what that would leave; a finger across is the day it’s on.
private struct ShelfMonth: View {
  let money: ShelfMoney
  /// The month, or a cost.
  let showing: ShelfShowing
  let goes: (ShelfShowing) -> Void
  /// The same, a step at a time under a finger.
  let pulls: (ShelfShowing) -> Void
  /// The day or the bill the glass is on. Nil: today, and nothing’s asked.
  @State private var held: PurseSums.Spot?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  /// What was being tried as the line was taken hold of.
  @State private var pull: ShelfPull?
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 19
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.accessibilityReduceMotion) private var still

  /// A cost that’s tried, where one is.
  private var tried: ShelfTried? {
    guard case .trying(let step, let day) = showing, let its = money.more?.try, its.costs.indices.contains(step) else { return nil }
    return ShelfTried(its: its, step: step, day: day)
  }

  var body: some View {
    let tried = tried
    VStack(alignment: .leading, spacing: 13) {
      words(tried)
      if money.hasLine { picture(tried) }
      if let tried {
        ShelfStepper(tried: tried, hasDays: money.hasLine) { on in steps(tried, on) }.padding(.top, 3).transition(.inPlace)
      }
    }
    .sensoryFeedback(.selection, trigger: held) { _, _ in isHeld }
    // (a tick for each step of a pull, and for each day)
    .sensoryFeedback(.selection, trigger: showing) { _, _ in pull != nil || isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { goBack() } }
    .onChange(of: shows) { _, now in if !now { held = nil } }
    .onChange(of: money) { was, now in
      held = nil
      if let its = pull { pull = its.kept(from: was.more, in: now.more) }
    }
    .onAppear { if FitsHand.isHeldForItsPicture, money.hasLine, tried == nil { held = .day(min(5, money.days.count - 1)) } }
  }

  // MARK: What it says

  private func words(_ tried: ShelfTried?) -> some View {
    ZStack(alignment: .topLeading) {
      // (as much room as the longest of them takes, so that nothing under it moves with a finger)
      ForEach(Array(longest.enumerated()), id: \.offset) { ShelfWas(its: $1) }.hidden().accessibilityHidden(true)
      if tried == nil, let its = held.flatMap({ told($0) }) { ShelfWas(its: its) } else {
        Text(tried?.cost.says ?? money.says).font(.system(size: size, weight: .semibold)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 24, alignment: .topLeading)
    .padding(.horizontal, FitsRoom.side)
  }
  /// (three of them, as the one with the most letters isn’t always the widest)
  private var longest: [ShelfTold] {
    guard money.hasLine else { return [] }
    let all = money.days.indices.compactMap { told(.day($0)) } + money.bills.indices.filter { money.bills[$0].at != nil }.compactMap { told(.bill($0)) }
    return Array(all.sorted { $0.what.count + $0.when.count > $1.what.count + $1.when.count }.prefix(3))
  }

  private func told(_ spot: PurseSums.Spot) -> ShelfTold? {
    switch spot {
    case .day(let n): return money.days.indices.contains(n) ? ShelfTold(what: money.days[n].value, when: money.days[n].label) : nil
    case .bill(let n): return money.bills.indices.contains(n) ? ShelfTold(what: "\(money.bills[n].title) \(money.bills[n].amount)", when: money.bills[n].when) : nil
    }
  }

  // MARK: The line

  private func picture(_ tried: ShelfTried?) -> some View {
    let tall = FitsSums.tall(ShelfSpots.large, room: hand?.tall ?? 700, isLow: high == .compact)
    return GeometryReader { room in laid(money.line(wide: Double(room.size.width), isSmall: false, tall: tall), tried, wide: Double(room.size.width), tall: tall) }
      .frame(height: CGFloat(tall))
      .fitsKeeps("money")
      .padding(.horizontal, -Room.side)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(tried == nil ? "The month so far" : "The day it’s on")
      .accessibilityValue(tried.map(\.when) ?? told(held ?? .day(money.days.count - 1)).map { "\($0.when), \($0.what)" } ?? "")
      .accessibilityAdjustableAction { way in
        switch way {
        case .increment: adjusts(tried, on: true)
        case .decrement: adjusts(tried, on: false)
        @unknown default: break
        }
      }
  }
  private func adjusts(_ tried: ShelfTried?, on: Bool) {
    if let tried {
      pulls(.trying(step: tried.step, day: ShelfTrySums.day(from: tried.day, on: on, count: tried.its.days.count)))
    } else {
      // (it stays where they’ve put it: they’re listening to it)
      held = ShelfSpots.step(from: held, on: on, money.line(wide: 390, isSmall: false))
    }
  }

  private func laid(_ sums: PurseSums, _ tried: ShelfTried?, wide: Double, tall: Double) -> some View {
    let at = held.map { place($0, sums) } ?? sums.x(sums.today)
    return ZStack(alignment: .topLeading) {
      // (under the line and its dots, which stay sharp)
      ShelfSlideGlass(wide: wide, tall: CGFloat(tall), isHeld: isHeld || FitsHand.isHeldForItsPicture, x: at)
        .opacity(isDrawn && tried == nil ? 1 : 0)
        .allowsHitTesting(false)
      drawn(sums, tried, tall: tall)
      ShelfSlideDot(sums: sums, x: at, ink: RoomInk.money).opacity(isDrawn && tried == nil ? 1 : 0).allowsHitTesting(false)
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        isHeld = true
        slides(Double(x), sums, tried)
      } else {
        isHeld = false
        if tried == nil { rest.begins(0.9) }
      }
    })
    .modifier(CostPulled(isOn: money.more?.try != nil, takes: { takes($0, sums, tried, tall: tall) }, moved: { by, x in pulled(by, Double(x), sums) }, ended: { pull = nil }))
    .onTapGesture(coordinateSpace: .local) { spot in
      let x = Double(spot.x)
      if let tried {
        // (behind today is the month they came from)
        if x < sums.x(sums.today) - 12 { goesOn(.month) } else { goesOn(.trying(step: tried.step, day: ShelfTrySums.day(x, sums, count: tried.its.days.count))) }
      } else {
        slides(x, sums, nil)
        rest.begins(2.4)
      }
    }
  }
  /// (with Reduce Motion nothing bends: the one fades to the other)
  private func drawn(_ sums: PurseSums, _ tried: ShelfTried?, tall: Double) -> some View {
    let count = tried?.its.days.count ?? 0
    return ShelfMonthBent(
      sums: sums, bills: money.bills, tall: tall, isShort: tried?.cost.is.isShort == true, by: tried == nil ? 0 : 1, end: tried?.cost.end ?? sums.last ?? 0, x: tried.map { ShelfTrySums.across($0.day, sums, count: count) } ?? sums.x(part: 1)
    )
    .id(still && tried != nil)
    .transition(.opacity)
  }

  private func place(_ spot: PurseSums.Spot, _ sums: PurseSums) -> Double {
    switch spot {
    case .day(let n): return sums.x(min(n, sums.today))
    case .bill(let n): return sums.bills.indices.contains(n) ? sums.bills[n].map { sums.x(part: $0) } ?? sums.x(sums.today) : sums.x(sums.today)
    }
  }

  private func slides(_ x: Double, _ sums: PurseSums, _ tried: ShelfTried?) {
    if let tried {
      goesOn(.trying(step: tried.step, day: ShelfTrySums.day(x, sums, count: tried.its.days.count)))
      return
    }
    guard var now = sums.near(x) else { return }
    // (where what’s ahead isn’t known there’s no line to be on past today)
    if case .bill = now, !sums.goesOn { now = .day(sums.today) }
    guard now != held else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { held = now }
  }
  private func goBack() { withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.82)) { held = nil } }

  // MARK: A cost

  /// A step or a day further on, straight under the finger.
  private func goesOn(_ to: ShelfShowing) {
    guard to != showing else { return }
    let isOver = (to == .month) != (showing == .month)
    withAnimation(still ? (isOver ? .easeOut(duration: 0.2) : nil) : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { pulls(to) }
  }
  private func steps(_ tried: ShelfTried, _ on: Bool) {
    goesOn(.trying(step: ShelfTrySums.beside(tried.step, on: on, count: tried.its.costs.count), day: tried.day))
  }

  /// Whether a finger that went down there has hold of the line: as it’s drawn, straight or bent.
  private func takes(_ at: CGPoint, _ sums: PurseSums, _ tried: ShelfTried?, tall: Double) -> Bool {
    var line = ShelfTrySums.straight(sums)
    if let tried, !line.isEmpty {
      let bent = ShelfTrySums.bent(ShelfTrySums.drawn(sums, tall: tall, by: 1), end: tried.cost.end, x: ShelfTrySums.across(tried.day, sums, count: tried.its.days.count))
      line = [bent.today, bent.cost, bent.end]
    }
    return ShelfTrySums.takes(.init(Double(at.x), Double(at.y)), line: line, read: hand?.read ?? 0)
  }
  private func pulled(_ by: CGSize, _ x: Double, _ sums: PurseSums) {
    guard let its = money.more?.try else { return }
    var now = pull ?? ShelfPull(step: nil, day: nil)
    if pull == nil {
      if case .trying(let step, let day) = showing { now = ShelfPull(step: step, day: day) }
      held = nil
      pull = now
    }
    guard let step = ShelfTrySums.step(from: now.step, down: Double(by.height), count: its.costs.count) else {
      goesOn(.month)
      return
    }
    // (only down is no day in particular: it’s one once they’ve gone to a side as well)
    if !now.isAcross, abs(by.width) > 16 {
      now.isAcross = true
      pull = now
    }
    goesOn(.trying(step: step, day: now.isAcross ? ShelfTrySums.day(x, sums, count: its.days.count) : now.day))
  }
}

/// What went out, and when that was.
struct ShelfTold: Equatable {
  var what: String
  var when: String
}
/// The two beside each other, or one under the other where they’re too long for that.
struct ShelfWas: View {
  let its: ShelfTold

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 8) { words }.lineLimit(1)
      VStack(alignment: .leading, spacing: 1) { words }
    }
    // (there’s always room kept for it, so in the largest words it’s two lines and not five: the line’s next to what’s left)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
  @ViewBuilder private var words: some View {
    Text(its.what).font(.body.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main)
    Text(its.when).font(.body).tracking(-0.1).monospacedDigit().foregroundStyle(Ink.soft)
  }
}

extension ShelfMoney {
  /// Its line, set out edge to edge. (Money’s own and All’s)
  func line(wide: Double, isSmall: Bool, tall: Double = ShelfSpots.large) -> PurseSums {
    ShelfSpots.line(parts: days.map(\.part), long: long, bills: bills.map(\.at), last: last, zero: zero, wide: wide, isSmall: isSmall, tall: tall)
  }
}

/// What’s under the line, going from its colour to nothing at its foot.
struct ShelfMonthShade: View {
  let sums: PurseSums
  var ink: Color = RoomInk.money
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let top = ink.opacity(scheme == .dark ? 0.46 : 0.42)
    PurseLine(sums: sums, isShade: true)
      .fill(LinearGradient(colors: [top, ink.opacity(0)], startPoint: .top, endPoint: .bottom))
      .opacity(isDrawn ? 1 : 0)
  }
}

/// The month as far as today; and dotted from there to what there’ll be at its end, with a ring for each bill that’s on the way.
struct ShelfMonthLine: View {
  let sums: PurseSums
  let bills: [RoomPurse.Bill]
  /// (the one on All, whose dots are smaller)
  let isSmall: Bool
  /// How much of what’s ahead shows: none of it, where a cost is tried in its place.
  var ahead: Double = 1
  @Environment(\.fitsDrawn) private var isDrawn

  private var by: CGFloat { isSmall ? 0.8 : 1 }

  var body: some View {
    let now = CGPoint(x: CGFloat(sums.x(sums.today)), y: CGFloat(sums.y(sums.parts.last ?? 0))), dot = 17 * by
    ZStack(alignment: .topLeading) {
      Color.clear
      if let zero = sums.zero { Rectangle().fill(Ink.line).frame(height: 1).offset(y: CGFloat(sums.y(zero))) }
      PurseLine(sums: sums, isShade: false)
        .trim(from: 0, to: isDrawn ? 1 : 0)
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: isSmall ? 4 : 5, lineCap: .round, lineJoin: .round))
      way(now).opacity(isDrawn ? ahead : 0)
      Circle().fill(RoomInk.money).frame(width: dot, height: dot).position(now).opacity(isDrawn ? 1 : 0)
    }
    .allowsHitTesting(false)
  }

  @ViewBuilder private func way(_ now: CGPoint) -> some View {
    if sums.goesOn, let last = sums.last {
      let end = CGPoint(x: CGFloat(sums.x(part: 1)), y: CGFloat(sums.y(last)))
      if end.x - now.x > 20 {
        Path { path in
          path.move(to: CGPoint(x: now.x + 14, y: now.y + (end.y - now.y) * 14 / (end.x - now.x)))
          path.addLine(to: end)
        }
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 8]))
      }
      ForEach(bills) { bill in
        if let at = bill.at { ring.position(x: CGFloat(sums.x(part: at)), y: CGFloat(sums.y(sums.ahead(at)))) }
      }
    }
  }
  /// (6.5 to the middle of its line)
  private var ring: some View {
    Circle().fill(Room.ground).overlay { Circle().strokeBorder(RoomInk.ring, lineWidth: 3.6 * by) }.frame(width: 16.6 * by, height: 16.6 * by)
  }
}

/// The glass that’s slid along a line, drawn in from the edge at either end, so that all of it is seen.
struct ShelfSlideGlass: View, Animatable {
  let wide: Double
  let tall: CGFloat
  let isHeld: Bool
  var x: Double
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      // (from 8 over it to 6 past its foot)
      Color.clear.frame(width: 46, height: tall + 14).lens(23, held: isHeld).position(x: CGFloat(min(max(x, 25), wide - 25)), y: tall / 2 - 1)
    }
  }
}
/// The dot on the line where the glass is, which goes along its bends. Past today there’s a ring for whatever it’s on, and no dot.
struct ShelfSlideDot: View, Animatable {
  let sums: PurseSums
  var x: Double
  let ink: Color
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      if x <= sums.x(sums.today) { Circle().fill(ink).frame(width: 17, height: 17).position(x: CGFloat(x), y: CGFloat(ShelfSpots.height(sums, at: x))) }
    }
  }
}

// MARK: - What’s to pay

/// A bill. (As `ShelfRow`, with when it’s due in red once that’s gone)
private struct ShelfDue: View {
  let bill: RoomPurse.Bill
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let isLarge = type.isAccessibilitySize, across = isLarge ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) : AnyLayout(HStackLayout(spacing: 10))
    Button { native.open(bill.href) } label: {
      HStack(spacing: 14) {
        if !isLarge { ShelfHoop().frame(width: 44, height: 44) }
        across {
          VStack(alignment: .leading, spacing: 1) {
            Text(bill.title).font(.body.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main)
            when
          }
          .lineLimit(isLarge ? 4 : 1)
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, alignment: .leading)
          ShelfCash(text: bill.amount)
        }
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(bill.href, corner: 14)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([bill.title, bill.amount, bill.when].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
  }

  @ViewBuilder private var when: some View {
    if bill.late == true { Text(bill.when).font(.subheadline).foregroundStyle(Look.bad) } else { Text(bill.when).font(.subheadline).foregroundStyle(Ink.soft) }
  }
}
