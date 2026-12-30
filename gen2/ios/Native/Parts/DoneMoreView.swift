import SwiftUI

/// A part of the pages for what they’ve done, how it’s going and their numbers, drawn. `id` is the part’s, for what’s pressed.
struct DoneMoreView: View {
  let part: DoneMore
  let id: String

  var body: some View {
    switch part {
    case .outings(let p): OutingMonth(part: p)
    case .years(let p): DoneYears(part: p, id: id)
    case .efforts(let p): DoneEfforts(part: p, id: id)
    case .squares(let p): DoneSquares(part: p)
    case .hold(let p): DoneHold(part: p)
    case .smalls(let p): DoneSmalls(part: p)
    case .bands(let p): DoneBands(part: p, id: id)
    case .onward(let p): DoneOnward(part: p, stamp: 0)
    }
  }
}

/// More of what’s above. It asks for itself as it comes into sight, and can be pressed by someone who’s got to it another way.
struct DoneOnward: View {
  let part: OnwardBit
  /// Changes when more has come, as it may still be in sight then.
  let stamp: Int
  @State private var isSeen = false
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows

  private var isBusy: Bool { part.act.off == true }
  private var key: String { "\(stamp) \(isSeen && shows) \(isBusy)" }

  var body: some View {
    ZStack {
      if isBusy { ProgressView().accessibilityLabel("Getting more") } else {
        Button { native.press(part.act.id) } label: {
          Text(part.act.label).font(.body.weight(.semibold)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
      }
    }
    .frame(maxWidth: .infinity, minHeight: 60)
    .onAppear { isSeen = true }
    .onDisappear { isSeen = false }
    .task(id: key) {
      guard isSeen, shows, !isBusy else { return }
      // (a moment, or what’s just come would be told of before it’s laid out)
      try? await Task.sleep(nanoseconds: 120_000_000)
      if !Task.isCancelled { native.press(part.act.id) }
    }
  }
}
