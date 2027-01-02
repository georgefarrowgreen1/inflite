import Foundation

/// Recording a ride, a run or a walk: everything on its page, as the web page works it out each second (app/src/native/record-paper.ts). The page here
/// (Native/Ride) only sets it out, and says what’s pressed.
struct OutPart: Decodable, Equatable {
  enum State: String, Decodable { case ready, on, paused, over, cut, finished, kept }
  enum Tone: String, Decodable { case heart, power }
  enum Face: String, Decodable { case session, climb, road, figures }

  struct Fig: Decodable, Equatable, Identifiable {
    var id: String
    var value: String
    var unit: String
    var said: String
    var tone: Tone?
    /// How hard that is, 1 to 5.
    var zone: Int?
  }
  /// A part of a session: how long and how hard it is, 0 to 1.
  struct Bit: Decodable, Equatable {
    var wide: Double
    var high: Double
    var hard: Bool?
  }
  struct Sign: Decodable, Equatable, Identifiable {
    var id: String
    var glyph: String
    var text: String
    var waits: Bool?
    var press: String?
  }
  struct Note: Decodable, Equatable {
    var text: String
    var bad: Bool?
    var acts: [Act]?
  }
  struct Me: Decodable, Equatable {
    var at: ChartPart.Spot
    var near: Double
    var course: Double?
  }
  struct Land: Decodable, Equatable {
    var way: String?
    var along: Double?
    var been: String?
    var back: String?
    var me: Me?
    var north: Bool?
  }
  struct Mark: Decodable, Equatable {
    var at: Double
    var text: String
  }
  struct Hills: Decodable, Equatable {
    var heights: [Double]
    var far: Double
    var along: Double
    var shows: Double
    var top: Mark?
  }
  struct Pill: Decodable, Equatable {
    var text: String
    var then: String?
    var glyph: String?
    var turn: String?
    var soon: Bool?
    var now: Bool?
    var said: String?
  }
  struct Climb: Decodable, Equatable {
    var title: String
    var value: String
    var unit: String
    var detail: String
    var heights: [Double]
    var along: Double
    /// Metres from its foot to its top.
    var long: Double
    var grade: String
    var steep: Mark?
    var cells: [Fig]
  }
  struct Session: Decodable, Equatable {
    var title: String
    var left: String
    var says: String
    var low: Double?
    var high: Double?
    var now: Double?
    var cells: [Fig]
    var bits: [Bit]
    var at: Double
    var next: String
  }
  struct All: Decodable, Equatable {
    var main: Fig
    var detail: String?
    var pair: [Fig]
    var cells: [Fig]
  }
  struct Sport: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String
  }
  struct Sports: Decodable, Equatable {
    var on: String
    var items: [Sport]
  }
  struct Route: Decodable, Equatable {
    var title: String
    var detail: String?
    var cells: [Fig]?
    var press: String
  }
  struct Plan: Decodable, Equatable {
    var title: String
    var detail: String
    var press: String
    var bits: [Bit]
  }
  struct Turn: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String
    var on: Bool
  }
  struct Sensor: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var value: String?
    var glyph: String
    var tone: Tone?
    var act: Act?
  }
  struct Lap: Decodable, Equatable {
    var value: String
    var label: String
    var part: Double
    var best: Bool?
  }
  struct More: Decodable, Equatable {
    var turns: [Turn]
    var sensors: [Sensor]
    var add: Act?
    var adding: String?
    /// For one that’s to be added.
    var looking: Bool?
    var laps: [Lap]
    var says: String?
  }
  struct Felt: Decodable, Equatable {
    var on: Int?
    var words: [String]
  }

  /// A ride indoors, in place of everything that’s to do with a road (app/src/native/inside-paper.ts). `tone` is easy, rest, mid or hard, and one it doesn’t know is taken for mid as it’s drawn.
  struct Inside: Decodable, Equatable {
    struct Bit: Decodable, Equatable {
      var wide: Double
      var high: Double
      var tone: String
    }
    /// Where what’s asked is along a bar, and where they are, 0 to 1.
    struct Bar: Decodable, Equatable {
      var from: Double
      var to: Double
      var now: Double?
    }
    struct Turns: Decodable, Equatable {
      var less: Act
      /// Not there for somebody who’s ill or hurt.
      var more: Act?
      var says: String
    }
    var title: String
    var tone: String
    var left: String?
    var main: Fig
    var aim: String?
    var bar: Bar?
    var figures: [Fig]
    var bits: [Bit]
    var at: Double
    /// What they’ve given, evenly through the whole of it, with nothing where nothing was heard.
    var line: [Double?]?
    var says: String?
    var turns: Turns?
  }

  var state: State
  var one: String
  var told: String?
  var note: Note?
  var land: Land?
  var hills: Hills?
  var pill: Pill?
  var faces: [Face]?
  var main: Fig?
  var side: [Fig]?
  var cells: [Fig]?
  var detail: String?
  var climb: Climb?
  var session: Session?
  var all: All?
  var sports: Sports?
  var route: Route?
  var plan: Plan?
  var signs: [Sign]?
  var more: More?
  var dim: Bool?
  var title: String?
  var says: String?
  var drawn: String?
  var felt: Felt?
  var acts: [Act]
  var busy: Bool?
  var inside: Inside?
  /// Indoors: the same ride in Astra, on a screen that’s further away.
  var tv: Act?

  func act(_ id: String) -> Act? { acts.first { $0.id == id } }
  /// Only the faces there’s something for.
  var shown: [Face] {
    let has = (faces ?? []).filter { face in
      switch face {
      case .session: session != nil
      case .climb: climb != nil
      case .road: main != nil
      case .figures: all != nil
      }
    }
    return has.isEmpty ? [.road] : has
  }
}
