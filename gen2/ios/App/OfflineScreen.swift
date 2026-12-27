import SwiftUI

/// What’s shown when the page can’t be: a first opening with no connection, or a page that didn’t come.
struct OfflineScreen: View {
  let why: Web.Trouble
  let again: () -> Void

  private var title: String { why == .offline ? "No connection" : "InFlite didn’t open" }
  private var more: String {
    why == .offline ? "InFlite needs a connection the first time it’s opened." : "Something went wrong here. Wait a moment, then try again."
  }

  var body: some View {
    ZStack {
      Look.ground.ignoresSafeArea()
      ScrollView {
        VStack(spacing: Look.space4) {
          Image(systemName: why == .offline ? "wifi.slash" : "exclamationmark.circle")
            .font(Look.text(7))
            .foregroundStyle(Look.mut)
            .accessibilityHidden(true)
          Text(title)
            .font(Look.text(5).weight(.semibold))
            .foregroundStyle(Look.ink)
            .accessibilityAddTraits(.isHeader)
          Text(more)
            .font(Look.text(4))
            .foregroundStyle(Look.mut)
          Button(action: again) {
            Text("Try again")
              .font(Look.text(4).weight(.semibold))
              .foregroundStyle(Look.onLime)
              .padding(.horizontal, Look.space6)
              .frame(minHeight: Look.tap)
              .background(Look.lime, in: Capsule())
          }
          .buttonStyle(.plain)
          .padding(.top, Look.space2)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(Look.space6)
      }
      .defaultScrollAnchor(.center)
      .scrollBounceBehavior(.basedOnSize)
    }
  }
}
