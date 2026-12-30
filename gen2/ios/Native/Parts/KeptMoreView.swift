import SwiftUI

/// A part of the pages for finding things, a file, a space and the bin, drawn. `id` is the part’s, for what’s pressed.
struct KeptMoreView: View {
  let part: KeptMore
  let id: String

  var body: some View {
    switch part {
    case .find(let p): KeptFind(part: p, id: id)
    case .best(let p): KeptBest(part: p)
    case .sorts(let p): KeptSorts(part: p, id: id)
    case .found(let p): KeptFound(part: p)
    case .leaf(let p): KeptLeaf(part: p)
    case .within(let p): KeptWithin(part: p)
    case .gone(let p): KeptGone(part: p)
    }
  }
}
