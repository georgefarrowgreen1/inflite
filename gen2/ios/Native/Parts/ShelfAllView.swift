import SwiftUI

/// What wants doing, and a line of each: the month, the newest files, a note, a list, a trip, and what’s kept at the top.
struct ShelfAllView: View {
  private let page: ShelfPiece<ShelfAll>
  private let pages: ShelfPages
  private let go: (ShelfId) -> Void
  @Environment(Native.self) private var native
  @Environment(FitsHand.self) private var hand: FitsHand?

  init(_ page: ShelfPiece<ShelfAll>, pages: ShelfPages, go: @escaping (ShelfId) -> Void) {
    self.page = page
    self.pages = pages
    self.go = go
  }

  var body: some View {
    whole.shelfDraws(.all)
  }

  @ViewBuilder private var whole: some View {
    if case .none(let none) = page.state { first(none) } else {
      ShelfLaid(page, hasRows: page.got.map { !$0.lines.isEmpty || !$0.top.isEmpty } ?? false) { ghost } inside: { got in
        says(got)
        if let acts = got.acts, !acts.isEmpty { ShelfActs(acts: acts).padding(.top, 16) }
        if let money = got.money { month(money).padding(.top, got.text == nil ? 16 : 18) } else if case .money(let its)? = pages[.money], case .waits = its.state { monthGhost.padding(.top, got.text == nil ? 16 : 18) }
        if let files = got.files, let items = pages.files?.items, !items.isEmpty { covers(files, items).padding(.top, 14) }
        lines(got.lines).padding(.top, 12)
        if !got.top.isEmpty {
          if !got.lines.isEmpty { ShelfRule() }
          ShelfPins(top: got.top)
        }
      }
    }
  }

  // MARK: What wants doing

  /// (nothing’s said until it can be said truthfully, and its room’s kept: nothing under it moves as it comes)
  @ViewBuilder private func says(_ got: ShelfAll) -> some View {
    if let title = got.head {
      let under = [got.text, got.then].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "\n")
      FitsSay(title: title, text: under)
    } else { FitsSay(title: " ").hidden().accessibilityHidden(true) }
  }

  // MARK: Money

  /// The month, which is Money’s own line smaller: a press anywhere on it goes there.
  private func month(_ money: ShelfAll.Money) -> some View {
    VStack(spacing: 0) {
      ShelfHead("Money", says: ["Money", [money.value, money.unit].compactMap { $0 }.joined(separator: " ")].joined(separator: ", "), does: { go(.money) }) {
        // (“Hidden” is a word and no figure)
        if let unit = money.unit { ShelfFig(value: money.value, unit: unit) } else { ShelfAside(text: money.value) }
      }
      if let its = pages.money, its.hasLine {
        Button { go(.money) } label: {
          GeometryReader { room in small(its, its.line(wide: Double(room.size.width), isSmall: true)) }
            .frame(height: CGFloat(ShelfSpots.small))
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.99))
        .padding(.horizontal, -Room.side)
        // (its heading says it, and goes to the same place)
        .accessibilityHidden(true)
      }
    }
  }
  /// Before it’s known, and as this page was kept, which has nothing of money in it: the way to it, with its line in grey as it is on its own page. What’s under it is where it’ll be when it comes.
  private var monthGhost: some View {
    VStack(spacing: 0) {
      ShelfHead("Money", says: "Money, not here yet", does: { go(.money) }) { EmptyView() }
      flat.accessibilityHidden(true)
    }
  }
  private var flat: some View { Capsule().fill(FitsInk.ghost).frame(height: 4).frame(maxWidth: .infinity, minHeight: CGFloat(ShelfSpots.small)).padding(.horizontal, -Room.side) }
  private func small(_ money: ShelfMoney, _ sums: PurseSums) -> some View {
    ZStack {
      ShelfMonthShade(sums: sums)
      ShelfMonthLine(sums: sums, bills: money.bills, isSmall: true)
    }
    .frame(height: CGFloat(ShelfSpots.small + ShelfSpots.lift))
    .offset(y: -CGFloat(ShelfSpots.lift))
  }

  // MARK: Files

  private func covers(_ files: ShelfAll.Files, _ items: [ShelfFiles.Item]) -> some View {
    VStack(spacing: 2) {
      ShelfHead("Files", says: "Files, \(files.end)", does: { go(.files) }) { ShelfAside(text: files.end) }
      // (three to the width there is, however many there are of them)
      HStack(spacing: 9) {
        ForEach(0..<3, id: \.self) { n in
          if n < items.count { cover(items[n]) } else { Color.clear.frame(height: 96).accessibilityHidden(true) }
        }
      }
      .padding(.horizontal, FitsRoom.side)
    }
  }
  private func cover(_ item: ShelfFiles.Item) -> some View {
    Button { native.open(item.href) } label: {
      ShelfCover(item: item, pad: 13)
        .frame(maxWidth: .infinity, minHeight: 96, maxHeight: 96)
        .clipShape(RoundedRectangle(cornerRadius: 15, style: .continuous))
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows(item.href, corner: 15)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([item.title, item.when ?? "", item.is ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
  }

  // MARK: The others

  /// A note, a list and a trip, each with its own small picture.
  private func lines(_ all: [ShelfAll.Line]) -> some View {
    VStack(spacing: 0) {
      ForEach(all) { line in
        if line.id != all.first?.id { ShelfRule() }
        let figure = [line.value, line.unit].compactMap { $0 }.joined(separator: " ")
        ShelfRow(line.title, text: line.text, says: [line.title, line.text, figure].filter { !$0.isEmpty }.joined(separator: ", "), tall: 64, does: { go(line.to) }) {
          ShelfMini(id: line.to, pages: pages, scale: 1.04)
        } end: {
          if let value = line.value { ShelfFig(value: value, unit: line.unit) }
        }
      }
    }
  }

  // MARK: The first day, and before it’s known

  /// Nothing’s kept yet: that, and under it all the others in their own grey, each of which opens.
  private func first(_ none: FitsNone) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let hand, hand.wide < 360 { Text(page.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side).padding(.bottom, 8) }
      if !page.now.isEmpty { FitsUnder(page.now).padding(.bottom, 18) }
      FitsSay(title: none.title, text: none.text)
      if let acts = none.acts, !acts.isEmpty { ShelfActs(acts: acts).padding(.top, 16) }
      let others = ShelfId.allCases.filter { $0 != .all && pages[$0] != nil }
      VStack(spacing: 0) {
        ForEach(others, id: \.self) { id in
          if id != others.first { ShelfRule() }
          let label = pages[id]?.label ?? id.label, says = pages[id].map { $0.title == label ? "" : $0.title } ?? ""
          ShelfRow(label, text: says, says: [label, says].filter { !$0.isEmpty }.joined(separator: ", "), tall: 64, does: { go(id) }) { ShelfMini(id: id, pages: pages, scale: 1.04) } end: { EmptyView() }
        }
      }
      .padding(.top, 14)
      ShelfDoors(doors: page.doors)
    }
    .environment(\.actsAreFlat, true)
  }
  /// The month and three files, with nothing in them.
  private var ghost: some View {
    VStack(spacing: 0) {
      Capsule().fill(FitsInk.ghost).frame(height: 4).frame(maxWidth: .infinity, minHeight: 100).padding(.horizontal, -Room.side)
      HStack(spacing: 9) { ForEach(0..<3, id: \.self) { _ in RoundedRectangle(cornerRadius: 15, style: .continuous).fill(FitsInk.ghost).frame(height: 96) } }.padding(.horizontal, FitsRoom.side)
    }
  }
}

/// Words at the end of a heading.
private struct ShelfAside: View {
  let text: String
  var body: some View { Text(text).font(.callout.weight(.medium)).foregroundStyle(Ink.soft).lineLimit(1) }
}

// MARK: - Kept at the top

/// Their names on one line, which slides where they’re too long for it, and only then keeps a swipe for itself. In the largest words they’re a row each.
private struct ShelfPins: View {
  let top: [ShelfAll.Top]
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      VStack(spacing: 0) {
        ForEach(top) { one in
          if one.id != top.first?.id { ShelfRule() }
          ShelfRow(one.title, isSealed: one.sealed == true, says: aloud(one), does: { native.open(one.href) }) { EmptyView() } end: { EmptyView() }.grows(one.href, corner: 14)
        }
      }
    } else {
      ViewThatFits(in: .horizontal) {
        line.padding(.horizontal, FitsRoom.side)
        ScrollView(.horizontal) { line.padding(.horizontal, Room.side + FitsRoom.side) }
          .scrollIndicators(.hidden)
          .fitsKeeps("pins")
          .padding(.horizontal, -Room.side)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Kept at the top")
    }
  }

  private var line: some View {
    HStack(spacing: 12) {
      Image(systemName: "pin").font(.system(size: 18, weight: .medium)).foregroundStyle(Ink.soft).frame(width: 20).accessibilityHidden(true)
      HStack(spacing: 0) { ForEach(top) { name($0, isLast: $0.id == top.last?.id) } }
    }
    .frame(height: 64)
  }
  /// (what’s between two of them belongs to both, so that each is as wide as a finger)
  private func name(_ one: ShelfAll.Top, isLast: Bool) -> some View {
    Button { native.open(one.href) } label: {
      HStack(spacing: 5) {
        Text(one.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main).lineLimit(1)
        if one.sealed == true { Glyph("lock", size: 16).foregroundStyle(Ink.soft) }
      }
      .fixedSize()
      .padding(.trailing, isLast ? 0 : 22)
      .frame(minWidth: Look.tap, minHeight: 64, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .grows(one.href, corner: 14)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(aloud(one))
    .accessibilityAddTraits(.isButton)
  }
  private func aloud(_ one: ShelfAll.Top) -> String { one.sealed == true ? "\(one.title), sealed" : one.title }
}
