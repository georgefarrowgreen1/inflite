import SwiftUI

/// What they’ve done, a month at a time, each as the shape it made. Where the page is read off the web’s own, it’s laid out as any other is.
struct OutingsPage: View {
  private let paper: Paper
  private let laid: [OutingsLaid]
  private let isNamed: Bool

  init(_ paper: Paper) {
    self.paper = paper
    laid = OutingsLaid.of(paper.parts)
    isNamed = paper.parts.contains { $0.id == "find" }
  }

  var body: some View {
    if laid.contains(where: \.isTiles) {
      PageScroll(paper) {
        // (there may be hundreds, and only those that are seen are drawn)
        LazyVStack(spacing: CGFloat(TileSums.gap)) {
          ForEach(laid) { one in
            switch one.what {
            case .head(let title, let says): OutingHead(title: title, says: says)
            case .line(let line): OutingLineView(line: line, isNamed: isNamed)
            case .onward(let more): DoneOnward(part: more, stamp: laid.count)
            case .parts(let parts): VStack(spacing: Room.between) { PartsLaid(parts: parts) }
            }
          }
        }
        PaperParts(paper: paper, parts: [])
      }
    } else {
      PaperPage(paper)
    }
  }
}

/// The page, a line at a time.
private struct OutingsLaid: Identifiable {
  enum What { case head(String, String?), line(OutingLine), onward(OnwardBit), parts([Part]) }
  let id: String
  let what: What
  var isTiles: Bool { if case .line = what { return true } else { return false } }

  static func of(_ parts: [Part]) -> [OutingsLaid] {
    var all: [OutingsLaid] = [], others: [Part] = [], months = 0
    func settle() {
      if let first = others.first { all.append(OutingsLaid(id: "parts \(first.id)", what: .parts(others))) }
      others = []
    }
    for part in parts {
      if case .done(.outings(let month)) = part.what {
        settle()
        if let title = month.title { all.append(OutingsLaid(id: "head \(part.id)", what: .head(title, month.says))) }
        for (at, line) in OutingLine.of(month, turned: months % 2 == 1).enumerated() { all.append(OutingsLaid(id: "\(part.id) \(at)", what: .line(line))) }
        months += 1
      } else if case .done(.onward(let more)) = part.what {
        settle()
        all.append(OutingsLaid(id: part.id, what: .onward(more)))
      } else {
        others.append(part)
      }
    }
    settle()
    return all
  }
}
