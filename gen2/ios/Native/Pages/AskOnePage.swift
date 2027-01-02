import SwiftUI

/// One question, and nothing else: how far along they are at the top, the question large, its answer in the middle and Back and Next where a thumb is. Setting up a plan, adding a race and every other form that’s more than two answers long
/// is these, one after another. What’s answered is told at once, so nothing’s lost if they close it.
struct AskOnePage: View {
  private let paper: Paper
  /// How much of the screen there is between what’s at the top and Back and Next.
  @State private var room: Double?

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let ask = paper.ask {
      let others = paper.parts.filter { $0.id != ask.id }
      DeepScroll(at: paper.at, look: paper.look) {
        VStack(alignment: .leading, spacing: 22) {
          AskOneView(part: ask.its, id: ask.id)
          if !others.isEmpty { FitsUnder(others) }
          if paper.hasMore { NewerLine().padding(.horizontal, FitsRoom.side) }
        }
        .padding(.top, 10)
      }
      .scrollBounceBehavior(.basedOnSize)
      .onScrollGeometryChange(for: Double.self) { Double($0.containerSize.height - $0.contentInsets.top - $0.contentInsets.bottom).rounded() } action: { _, now in room = now }
      .environment(\.askRoom, room)
      .safeAreaInset(edge: .bottom, spacing: 0) { AskOneFoot(ask: ask.its) }
      .environment(\.focusOn, paper.focus)
    }
  }
}

extension EnvironmentValues {
  /// What a question and its answer have of the screen, with nothing scrolled. Nil: it’s a part of some other page.
  @Entry var askRoom: Double? = nil
}

/// Back is small and Next is gold. What skips it is in words over them.
private struct AskOneFoot: View {
  let ask: AskOnePart
  @Environment(\.dynamicTypeSize) private var type
  @Environment(Native.self) private var native

  var body: some View {
    VStack(spacing: 4) {
      if let skip = ask.skip {
        Button { native.press(skip) } label: { Text(skip.label).font(.body.weight(.semibold)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle()) }
          .buttonStyle(Pressing())
          .disabled(skip.off == true)
      }
      let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 9)) : AnyLayout(HStackLayout(spacing: 10))
      laid {
        if let back = ask.back { ActButton(back).frame(maxWidth: type.isAccessibilitySize ? .infinity : isShort(back) ? 124 : .infinity) }
        ActButton(ask.next)
      }
    }
    .padding(.horizontal, Room.side + FitsRoom.side)
    .padding(.top, 10)
    .padding(.bottom, 10)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .background {
      LinearGradient(stops: [.init(color: Room.ground.opacity(0), location: 0), .init(color: Room.ground.opacity(0.94), location: 0.3), .init(color: Room.ground, location: 1)], startPoint: .top, endPoint: .bottom)
        .padding(.top, -14)
        .ignoresSafeArea(edges: .bottom)
        .allowsHitTesting(false)
    }
  }
  private func isShort(_ act: Act) -> Bool { act.label.count < 8 }
}

/// The question and its answer, without what’s round them.
struct AskOneView: View {
  let part: AskOnePart
  let id: String
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 48
  /// How tall the question is, and what’s said under its answer: never less than two lines, so that what’s being pulled doesn’t move as the words get longer.
  @State private var head: CGFloat = 0
  @State private var said: CGFloat = 0
  @ScaledMetric(relativeTo: .body) private var lines: CGFloat = 44
  @Environment(\.accessibilityReduceMotion) private var still

  @Environment(\.askRoom) private var room

  /// (a long question is smaller, and so is any on a phone that’s short or on its side, so that what answers it is still on the screen)
  private var large: CGFloat { min(part.title.count > 24 || LensSums.isShort(room) ? size * 0.7 : size, 76) }

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      VStack(alignment: .leading, spacing: 8) {
        Text(part.title).font(.system(size: large, weight: .bold)).tracking(large > 40 ? -1.9 : -1.2).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
        if let text = part.text { Text(text).font(.body).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
      if let making = part.making { AskMaking(making: making) } else {
        // (10 over it all, 18 between each, and 18 at the page’s foot)
        AskOneAnswer(part: part, id: id, besides: Double(head + max(lines, said)) + 64)
        if let sum = part.sum { Text(sum).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { said = $0 }.padding(.horizontal, FitsRoom.side).contentTransition(still ? .identity : .opacity) }
      }
    }
    .id(part.title)
    .transition(.opacity)
    .animation(still ? nil : .easeInOut(duration: 0.22), value: part.title)
  }
}

private struct AskOneAnswer: View {
  let part: AskOnePart
  let id: String
  /// How tall all that’s over it and under it is.
  let besides: Double

  var body: some View {
    switch part.answer {
    case .days(let its): AskDays(its: its, id: id, besides: besides)
    case .wheel(let its): AskWheel(its: its, id: id)
    case .choice(let its): AskChoice(its: its, id: id)
    case .date(let its): AskDate(its: its, id: id)
    case .find(let its): AskFind(its: its, id: id)
    case .hills(let its): LensChart(its, id: id)
    case .words(let its): ReadPartView(part: Part(id: id, .input(InputPart(label: its.label, kind: its.long == true ? "long" : "text", value: its.value, holds: its.holds, most: its.most))))
    }
  }
}

private struct AskMaking: View {
  let making: AskOnePart.Making

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if let part = making.part { ProgressView(value: RoomsSums.within(part)).tint(Glow.gold).accessibilityLabel("How far it’s got") } else { ProgressView().controlSize(.large) }
      Text(making.text).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .padding(.top, 12)
  }
}

// MARK: - A week to pull up

/// Seven bars, each pulled up or down by a finger to how long there is that day, and what the week comes to.
private struct AskDays: View {
  let its: AskOnePart.Days
  let id: String
  let besides: Double
  /// What’s under a finger, or has just been told, until the page says the same.
  @State private var mine: [Int]?
  @State private var held: Held?
  @State private var last: Int?
  @State private var spot = SunSpot()
  @State private var wide: CGFloat = 0
  @Environment(\.pageShows) private var shows
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.askRoom) private var room
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 50
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 14

  /// The day a finger has hold of, how far over the foot it took it, and the week as it was.
  private struct Held: Equatable {
    var i: Int
    var up: Double
    var was: [Int]
  }

  private var said: [Int] { its.items.map(\.n) }
  private var now: [Int] { mine ?? said }
  private var most: Int { its.steps.count - 1 }
  /// As tall as leaves what the week comes to in sight over Back and Next: its own names and the week’s figure are under it.
  private var tall: CGFloat {
    if high == .compact { return 190 }
    let usual = min(330, (Screen.window?.bounds.height ?? 800) * 0.35), under = Self.around + 20 + min(size, 72) * 1.2
    return CGFloat(LensSums.days(within: room, besides: besides + Double(under), usual: Double(usual)))
  }
  /// What’s said over the tallest there can be, and the days’ names.
  private static let around: CGFloat = 86
  /// The one that’s in hand, or the longest.
  private var near: Int? { held?.i ?? last ?? now.indices.max { now[$0] < now[$1] }.flatMap { now[$0] > 0 ? $0 : nil } }

  var body: some View {
    let all = now, total = all.reduce(0, +), week = its.sums.indices.contains(total) ? its.sums[total] : ""
    VStack(alignment: .leading, spacing: 20) {
      GeometryReader { room in bars(all, room.size.width) }
        .frame(height: tall + Self.around)
        .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { now in
          spot.origin = now.origin
          wide = now.width
        }
      HStack(alignment: .firstTextBaseline, spacing: 7) {
        Text.close(week, by: -1.8).font(.system(size: min(size, 72), weight: .bold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(still ? .identity : .numericText()).animation(still ? nil : Animation.small, value: week)
        Text(its.unit).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .combine)
    }
    .sensoryFeedback(.selection, trigger: all)
    .onChange(of: said) { _, now in if held == nil, now == mine { mine = nil } }
    .onChange(of: shows) { _, now in if !now, held != nil { ended(false) } }
    .task(id: held == nil ? mine : nil) {
      // (if the page never says so, it’s back to what it does say)
      guard held == nil, mine != nil else { return }
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private func bars(_ all: [Int], _ wide: CGFloat) -> some View {
    let each = wide / CGFloat(max(1, all.count))
    return HStack(alignment: .bottom, spacing: 0) {
      ForEach(its.items.indices, id: \.self) { i in
        let n = all.indices.contains(i) ? all[i] : 0
        AskDayBar(name: its.items[i].short, n: n, says: its.steps[min(n, most)], tall: n == 0 ? 0 : max(16, tall * CGFloat(n) / CGFloat(most)), wide: min(40, each - 12), isOn: i == near && n > 0, isHeld: i == held?.i, small: min(small, 20))
          .frame(width: each)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(its.items[i].name)
          .accessibilityValue(its.steps[min(n, most)])
          .accessibilityAdjustableAction { way in
            switch way {
            case .increment: put(i, n + 1)
            case .decrement: put(i, n - 1)
            @unknown default: break
            }
            tell()
          }
      }
    }
    .frame(maxHeight: .infinity, alignment: .bottom)
    .contentShape(Rectangle())
    .onTapGesture { place in
      // (pressed over its foot, a day’s made that tall. On its name, nothing: that’d be a way to lose it)
      guard let i = day(place.x), foot - place.y >= 10 else { return }
      last = i
      put(i, LensSums.steps(up: Double(foot - place.y), tall: Double(tall), most: most))
      tell()
    }
    .gesture(HandPull(wants: { from, isAcross in shows && !isAcross && takes(from) != nil }, began: { from, _ in held = takes(from) }, moved: { _, by in pulls(by) }, ended: { ended($0) }))
  }
  /// Where the bars stand, from the top of their picture.
  private var foot: CGFloat { tall + 50 }
  private func day(_ x: CGFloat) -> Int? {
    guard !its.items.isEmpty, wide > 0, x >= 0, x < wide else { return nil }
    return min(its.items.count - 1, Int(x / (wide / CGFloat(its.items.count))))
  }
  /// What a finger has hold of there. Anywhere but on a bar and its foot, it’s the page’s: this is most of a phone that’s on its side, and the page would never scroll.
  private func takes(_ from: CGPoint) -> Held? {
    let all = now, up = Double(foot - (from.y - spot.origin.y))
    guard let i = day(from.x - spot.origin.x), all.indices.contains(i), LensSums.holds(all[i], up: up, tall: Double(tall), most: most) else { return nil }
    return Held(i: i, up: up, was: all)
  }
  private func pulls(_ by: CGSize) {
    guard let held, held.was.indices.contains(held.i) else { return }
    put(held.i, LensSums.pulled(held.was[held.i], up: held.up, by: Double(-by.height), tall: Double(tall), most: most))
  }
  /// (one that’s taken away, by a call or the page going, was never let go of: the week’s as it was)
  private func ended(_ isLet: Bool) {
    guard let was = held else { return }
    last = was.i
    held = nil
    if isLet { tell() } else { withAnimation(still ? nil : Animation.small) { mine = was.was == said ? nil : was.was } }
  }
  private func put(_ i: Int, _ n: Int) {
    var all = now
    guard all.indices.contains(i), all[i] != min(most, max(0, n)) else { return }
    all[i] = min(most, max(0, n))
    withAnimation(still ? nil : .interactiveSpring(response: 0.2, dampingFraction: 0.8)) { mine = all }
  }
  private func tell() {
    guard let mine, mine != said else { return }
    native.press(id, value: LensSums.week(its.items.map(\.id), mine))
  }
}

private struct AskDayBar: View {
  let name: String
  let n: Int
  let says: String
  let tall: CGFloat
  let wide: CGFloat
  let isOn: Bool
  let isHeld: Bool
  let small: CGFloat
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(spacing: CGFloat(LensSums.gap)) {
      if n > 0 { Text(says).font(.system(size: isOn ? small + 8 : small, weight: isOn ? .bold : .semibold)).monospacedDigit().foregroundStyle(isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft)).lineLimit(1).fixedSize().frame(width: wide).padding(.bottom, CGFloat(LensSums.clear(isOn))) }
      if n == 0 { Circle().fill(FitsInk.ghost).frame(width: 12, height: 12) } else {
        ZStack(alignment: .top) {
          if isOn { Color.clear.frame(width: wide + 20, height: CGFloat(LensSums.handle)).lens(28, held: isHeld).offset(y: -CGFloat(LensSums.over)) }
          RoundedRectangle(cornerRadius: min(15, tall / 2), style: .continuous).fill(LensInk.of(1, scheme, lit: isOn ? 1 : 0)).frame(width: wide, height: tall)
        }
        .frame(height: tall, alignment: .top)
      }
      Text(name).font(.system(size: small + 2, weight: isOn ? .bold : .semibold)).foregroundStyle(isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft)).frame(height: 30, alignment: .bottom)
    }
  }
}

// MARK: - The other answers

/// What’s just been chosen stays as it is until the page says the same. What comes back first may be from before it, and would have a wheel turn back by itself; if the page never does say so, it’s as the page has it after all.
private struct AskSettles<Said: Equatable>: ViewModifier {
  let said: Said
  let mine: Said?
  let clears: () -> Void

  func body(content: Content) -> some View {
    content
      .onChange(of: said) { _, now in if now == mine { clears() } }
      .task(id: mine) {
        guard mine != nil else { return }
        try? await Task.sleep(nanoseconds: 5_000_000_000)
        if !Task.isCancelled { clears() }
      }
  }
}

private struct AskWheel: View {
  let its: AskOnePart.Wheel
  let id: String
  @State private var mine: String?
  @Environment(Native.self) private var native

  var body: some View {
    Picker(its.unit ?? "How much", selection: Binding(get: { mine ?? its.on }, set: { pick($0) })) {
      ForEach(its.items) { item in Text(item.label).font(.title2.weight(.semibold)).tag(item.id) }
    }
    .pickerStyle(.wheel)
    .labelsHidden()
    .frame(maxWidth: .infinity, minHeight: 210)
    .modifier(AskSettles(said: its.on, mine: mine, clears: { mine = nil }))
  }
  private func pick(_ now: String) {
    guard now != (mine ?? its.on) else { return }
    mine = now
    native.press(id, value: now)
  }
}

private struct AskChoice: View {
  let its: AskOnePart.Choice
  let id: String
  @State private var mine: [String]?
  @Environment(Native.self) private var native

  var body: some View {
    let on = mine ?? its.on
    VStack(spacing: 0) {
      ForEach(its.items) { item in
        if item.id != its.items.first?.id { RowLine(lead: 0) }
        row(item, isOn: on.contains(item.id))
      }
    }
    .padding(.horizontal, FitsRoom.side - Room.card)
    .sensoryFeedback(.selection, trigger: on)
    .modifier(AskSettles(said: Set(its.on), mine: mine.map { Set($0) }, clears: { mine = nil }))
  }
  private func row(_ item: AskOnePart.Choice.Item, isOn: Bool) -> some View {
    Button { pick(item.id, was: isOn) } label: {
      HStack(spacing: 14) {
        if let glyph = item.glyph { Glyph(glyph, size: 22).foregroundStyle(Ink.main).frame(width: 30) }
        VStack(alignment: .leading, spacing: 2) {
          Text(item.title).font(.title3.weight(.semibold)).foregroundStyle(Ink.main)
          if let text = item.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        if let end = item.end { Text(end).font(.body).monospacedDigit().foregroundStyle(Ink.soft) }
        ChosenMark(on: isOn)
      }
      .padding(.vertical, 12)
      .padding(.horizontal, Room.card)
      .frame(minHeight: 64)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  /// (one that’s the only answer stays as it is when it’s pressed again)
  private func pick(_ one: String, was isOn: Bool) {
    let on = mine ?? its.on
    if its.many == true { mine = isOn ? on.filter { $0 != one } : on + [one] } else {
      guard !isOn else { return }
      mine = [one]
    }
    native.press(id, value: one)
  }
}

private struct AskDate: View {
  let its: AskOnePart.When
  let id: String
  @State private var mine: String?
  /// The day the calendar opens on when none’s been said. It’s ringed as if it had been, and pressing it there tells nothing, so it’s a row of its own as well.
  @State private var first: String?
  @Environment(Native.self) private var native

  private var now: String { mine ?? its.value }
  private var date: Date { WrittenDate.read(now, "date") ?? its.least.flatMap { WrittenDate.read($0, "date") } ?? Date() }
  private var range: ClosedRange<Date> {
    let from = its.least.flatMap { WrittenDate.read($0, "date") } ?? .distantPast, to = its.most.flatMap { WrittenDate.read($0, "date") } ?? .distantFuture
    return from...max(from, to)
  }

  var body: some View {
    VStack(spacing: 8) {
      if let first, its.quick?.contains(where: { $0.value == first }) != true { quick(AskOnePart.When.Quick(value: first, label: said(first), end: nil)) }
      ForEach(its.quick ?? [], id: \.value) { one in quick(one) }
      DatePicker("The day", selection: Binding(get: { date }, set: { pick(WrittenDate.write($0, "date")) }), in: range, displayedComponents: .date)
        .datePickerStyle(.graphical)
        .labelsHidden()
        .tint(Glow.gold)
        .environment(\.locale, Locale(identifier: "en_GB"))
    }
    .onAppear { if its.value.isEmpty, first == nil { first = WrittenDate.write(date, "date") } }
    .sensoryFeedback(.selection, trigger: now)
    .modifier(AskSettles(said: its.value, mine: mine, clears: { mine = nil }))
  }
  private func said(_ day: String) -> String {
    guard let date = WrittenDate.read(day, "date") else { return day }
    return Calendar.current.isDateInToday(date) ? "Today" : date.formatted(Date.FormatStyle(locale: Locale(identifier: "en_GB")).weekday(.wide).day().month(.wide))
  }
  private func quick(_ one: AskOnePart.When.Quick) -> some View {
    let isOn = one.value == now
    return Button { pick(one.value) } label: {
      HStack(spacing: 12) {
        Text(one.label).font(.body.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
        if let end = one.end { Text(end).font(.body).foregroundStyle(Ink.soft) }
        ChosenMark(on: isOn)
      }
      .padding(.horizontal, FitsRoom.side)
      .frame(minHeight: 50)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  private func pick(_ now: String) {
    guard now != self.now else { return }
    mine = now
    native.press(id, value: now)
  }
}

private struct AskFind: View {
  let its: AskOnePart.Find
  let id: String

  /// An address of their own is typed as it’s to be: no capital, and no word put right.
  private var box: InputPart { its.makes == true ? InputPart(label: its.label, kind: "text", value: its.value, keys: "email") : InputPart(label: its.label, kind: "search", value: its.value, holds: its.label) }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ReadPartView(part: Part(id: id, .input(box)))
      if its.rows.isEmpty {
        if let none = its.none { Text(none).font(.body).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side) }
      } else { VStack(spacing: 0) { ListRows(part: ListPart(rows: its.rows)) }.padding(.horizontal, FitsRoom.side - Room.card) }
    }
  }
}
