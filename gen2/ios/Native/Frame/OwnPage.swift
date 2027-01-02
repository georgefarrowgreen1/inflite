import SwiftUI

/// Which page draws a paper, by its path.
struct OwnPage: View, Equatable {
  let paper: Paper

  /// The ones that are laid over the whole valley are laid out the usual way without it.
  private var isOver: Bool { paper.look == .full }

  var body: some View {
    // (a rebuilt page is laid out by what’s on it, whatever its path is)
    if paper.ask != nil { AskOnePage(paper) } else if paper.long != nil { ListPage(paper) } else if paper.isDeep { DeepPage(paper) } else { byPath }
  }

  @ViewBuilder private var byPath: some View {
    switch paper.at {
    case "/": if isOver { TodayPage(paper) } else { PaperPage(paper) }
    case "/week": WeekPage(paper)
    case "/weather": if isOver && paper.isSky { SkyPage(paper) } else if isOver { WeatherPage(paper) } else { PaperPage(paper) }
    case "/ask": AskPage(paper)
    case "/astra", "/astra/ride": AstraPage(paper)
    default: OwnPageMore(paper: paper)
    }
  }
}

/// (in two, as one switch over them all is slow for the compiler to make sense of)
private struct OwnPageMore: View {
  let paper: Paper

  var body: some View {
    switch paper.at {
    case "/fitness": FitnessPage(paper)
    case "/fitness/season": SeasonPage(paper)
    case "/fitness/routes": RoutesPage(paper)
    case "/people": PeoplePage(paper)
    case "/library": LibraryPage(paper)
    case "/mail": MailPage(paper)
    case "/money": MoneyPage(paper)
    case "/settings": SettingsPage(paper)
    default: OwnPageOfFit(paper: paper)
    }
  }
}

/// The rest of Fitness.
private struct OwnPageOfFit: View {
  let paper: Paper
  private var one: String { paper.at.hasPrefix("/fitness/") && paper.at.split(separator: "/").count == 3 ? String(paper.at.split(separator: "/")[1]) : "" }

  var body: some View {
    switch paper.at {
    case "/fitness/plan": FitPlanPage(paper)
    case "/fitness/workouts": WorkoutsPage(paper)
    case "/fitness/activities": OutingsPage(paper)
    case "/fitness/progress": ProgressPage(paper)
    case "/fitness/numbers": NumbersPage(paper)
    case "/fitness/races": RacesPage(paper)
    case "/fitness/gear": GearPage(paper)
    case "/fitness/friends": FriendsPage(paper)
    case "/fitness/routes/new": PlannerPage(paper)
    default:
      if one == "workouts", NativePaths.isMade(paper.at) { WorkoutPage(paper) } else if one == "races" { RacePage(paper) } else if one == "gear" { GearPage(paper) } else { OwnPageOfRest(paper: paper) }
    }
  }
}

/// Writing, investments, Library’s inner pages, the rain map, about a chat and the first time.
private struct OwnPageOfRest: View {
  let paper: Paper

  var body: some View {
    switch paper.at {
    case "/mail/new": WriteMailPage(paper)
    case "/money/company": CompanyPage(paper)
    case "/search": FindPage(paper)
    case "/bin": BinPage(paper)
    case "/weather/map": RainPage(paper)
    case "/welcome": WelcomePage(paper)
    default:
      if paper.at.hasPrefix("/money/held/") { HoldingPage(paper) } else if paper.at.hasPrefix("/file/") { FilePage(paper) } else if paper.at.hasPrefix("/space/") { SpacePage(paper) } else if paper.at.hasSuffix("/about"), paper.at.hasPrefix("/people/") { AboutChatPage(paper) } else { OwnPageOfLast(paper: paper) }
    }
  }
}

/// Astra’s inner pages, Ask’s and Settings’.
private struct OwnPageOfLast: View {
  let paper: Paper

  var body: some View {
    switch paper.at {
    case "/astra/garage": GaragePage(paper)
    case "/astra/events": EventsPage(paper)
    case "/astra/times": TimesPage(paper)
    case "/astra/phone": SecondPage(paper)
    case "/settings/jobs": JobsPage(paper)
    case "/settings/likes": LikesPage(paper)
    case "/settings/connections": ConnectionsPage(paper)
    case "/settings/recovery": SigningPage(paper)
    case "/settings/storage": StoragePage(paper)
    case "/settings/look", "/settings/lock": LookPage(paper)
    default:
      if paper.at.hasPrefix("/astra/event/") { EventPage(paper) } else if paper.at.hasPrefix("/settings/jobs/") { JobPage(paper) } else if paper.at.hasPrefix("/ask/checked/") { CheckedPage(paper) } else { OwnPageOfOne(paper: paper) }
    }
  }
}

/// A page about one thing: a route, a chat.
private struct OwnPageOfOne: View {
  let paper: Paper

  var body: some View {
    if paper.at.hasPrefix("/day/") {
      TodayPage(paper)
    } else if paper.at.hasPrefix("/week/") {
      WeekPage(paper)
    } else if paper.at.hasPrefix("/fitness/routes/"), NativePaths.isMade(paper.at) {
      RoutePage(paper)
    } else if NativePaths.isChat(paper.at) {
      ChatPage(paper)
    } else {
      OwnPageOfThing(paper: paper)
    }
  }
}

/// The pages that came with the app built from the ground up, and then whatever’s read off the web’s.
private struct OwnPageOfThing: View {
  let paper: Paper
  /// The first part of its path, where there’s one more after it.
  private var kind: String {
    let bits = paper.at.split(separator: "/")
    return bits.count == 2 ? String(bits[0]) : bits.count == 3 && bits[1] == "activities" ? "activity" : ""
  }

  var body: some View {
    if paper.at == NativePaths.record, paper.ride != nil { OutPage(paper) } else if paper.at == "/month" || kind == "month" { MonthPage(paper) } else if paper.at == "/fitness/heart" { HeartPage(paper) } else {
      switch kind {
      case "item": PlanPage(paper)
      case "people": PersonPage(paper)
      case "note", "list": NotePage(paper)
      case "trip": TripPage(paper)
      case "mail": LetterPage(paper)
      case "activity": ActivityPage(paper)
      default: PaperPage(paper)
      }
    }
  }
}

/// A page that’s on its way.
struct ComingPage: View {
  @State private var isSlow = false

  var body: some View {
    ProgressView()
      .controlSize(.large)
      .tint(Ink.soft)
      .opacity(isSlow ? 1 : 0)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .accessibilityLabel("Opening")
      .task {
        // (most come at once: nothing flashes up for those)
        try? await Task.sleep(nanoseconds: 350_000_000)
        withAnimation { isSlow = true }
      }
  }
}
