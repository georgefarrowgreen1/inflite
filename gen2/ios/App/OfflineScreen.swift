import SwiftUI

/// What’s shown when the page can’t be: with no connection and nothing kept, as at a first opening, or when a page didn’t come.
struct OfflineScreen: View {
  let why: Web.Trouble
  /// It’s what’s on the screen, with none of the app’s own pages over it: then the clock’s white, as the sky’s deep.
  var isSeen = false
  let again: () -> Void

  private var title: String { why == .offline ? "No connection" : "InFlite didn’t open" }
  private var more: String {
    why == .offline ? "InFlite needs a connection to open here. It’ll open by itself when there is one." : "Something went wrong here. Wait a moment, then try again."
  }

  @State private var sky = HourSky.at(Date())

  var body: some View {
    ZStack {
      SkyPicture(sky: sky).ignoresSafeArea()
      ScrollView {
        VStack(spacing: Look.space3) {
          Image(systemName: why == .offline ? "wifi.slash" : "exclamationmark.circle")
            .font(Look.text(6).weight(.semibold))
            .foregroundStyle(OnSky.accent)
            .padding(.bottom, Look.space1)
            .accessibilityHidden(true)
          Text(title)
            .font(Look.text(5).bold())
            .foregroundStyle(OnSky.words)
            .accessibilityAddTraits(.isHeader)
          Text(more)
            .font(Look.text(4))
            .foregroundStyle(OnSky.quiet)
          Button(action: again) {
            Text("Try again")
              .font(Look.text(4).weight(.semibold))
              .foregroundStyle(OnSky.onAccent)
              .padding(.horizontal, Look.space6)
              .padding(.vertical, Look.space2)
              .frame(minHeight: 50)
              .background(OnSky.accent, in: RoundedRectangle(cornerRadius: 25, style: .continuous))
          }
          .buttonStyle(Pressing())
          .padding(.top, Look.space2)
        }
        .multilineTextAlignment(.center)
        .padding(Look.space6)
        .frame(maxWidth: 420)
        .skyGlass(30)
        .padding(Look.space5)
        .frame(maxWidth: .infinity)
      }
      .defaultScrollAnchor(.center)
      .scrollBounceBehavior(.basedOnSize)
    }
    .environment(\.colorScheme, .dark)
    .task(id: isSeen) {
      guard isSeen else { return }
      StatusWords.shared.use(white: true, by: "offline")
      // (once more, when the opening screen has faded and taken its own word back)
      try? await Task.sleep(nanoseconds: 500_000_000)
      if !Task.isCancelled { StatusWords.shared.use(white: true, by: "offline") }
    }
    .onDisappear { if isSeen { StatusWords.shared.use(white: false, by: "offline") } }
  }
}
