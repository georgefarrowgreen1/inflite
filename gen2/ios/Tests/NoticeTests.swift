import XCTest

final class NoticeTests: XCTestCase {
  // The keys and the message in RFC 8291, section 5 and appendix A.
  private let keys = NoticeKeys(
    privateKey: OpenNotice.bytes("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94")!,
    publicKey: OpenNotice.bytes("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")!,
    auth: OpenNotice.bytes("BTBZMqHH6r4Tts7J_aSIgg")!)
  private let example = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
  // The same keys, and a notification locked by services/live/src/push.ts.
  private let ours = "eopckxxazp_JBqp1RF-TFgAAEABBBOdotgozORkB8yLxFbRnMCFZaqqZJE15QYP-3PDvNbbV5ngJoxnkdgECfuHF00VsfhsaIqFnXRXSBTx_VgXyUre6wYTcAhd-pEyKyqxJ9mjzcUzulEalsL5DGyEqWMbAQ81FkoQCDvZhEQLT2Kx3-9FAe5pijsbYkI9ktGuZEOWh1w4_KNbE82g9wIbw0NwW63yf8B8PWxJtaqjTSh64mXq3ng7KMEDgnWA"

  func testTheStandardsOwnExampleOpens() throws {
    let words = try OpenNotice.words(OpenNotice.bytes(example)!, keys: keys)
    XCTAssertEqual(String(decoding: words, as: UTF8.self), "When I grow up, I want to be a watermelon")
  }

  func testOneOfOursOpens() throws {
    XCTAssertEqual(
      try OpenNotice.open(OpenNotice.bytes(ours)!, keys: keys),
      Notice(title: "Dentist", body: "At 14:00. Leave at 13:35.", url: "/item/itm_1", tag: "itm_1"))
  }

  /// Where it is comes with when to leave, and which chat with what was said there. One that’s not as expected is only left out.
  func testWhatAnOlderInFliteDoesntSay() throws {
    func read(_ text: String) throws -> Notice { try JSONDecoder().decode(Notice.self, from: Data(text.utf8)) }
    XCTAssertEqual(try read(#"{"title":"Time to set off for Dentist","body":"It starts at 14:00, Leeds.","url":"/item/itm_1","tag":"itm_1:leave","place":"Leeds"}"#).place, "Leeds")
    XCTAssertEqual(try read(#"{"title":"Priya","body":"Sent you a message","url":"/people/chat/cht_1","tag":"cht_1","chat":"cht_1"}"#).chat, "cht_1")
    XCTAssertEqual(try read(#"{"title":"Dentist","place":{"name":"Leeds"}}"#), Notice(title: "Dentist", body: nil, url: nil, tag: nil))
  }

  func testWhatIsntANoticeIsRefused() {
    XCTAssertThrowsError(try OpenNotice.open(OpenNotice.bytes(example)!, keys: keys), "words that aren’t a notification")
  }

  func testOnlyThesePhonesKeysOpenIt() {
    let other = NoticeKeys(privateKey: keys.privateKey, publicKey: keys.publicKey, auth: Data(repeating: 7, count: 16))
    XCTAssertThrowsError(try OpenNotice.words(OpenNotice.bytes(example)!, keys: other))
  }

  func testAnythingChangedOrCutShortIsRefused() {
    let whole = OpenNotice.bytes(example)!
    for at in [3, 30, 90, whole.count - 1] {
      var changed = [UInt8](whole)
      changed[at] ^= 1
      XCTAssertThrowsError(try OpenNotice.words(Data(changed), keys: keys), "byte \(at)")
    }
    for length in [0, 5, 21, 60, 86, 100, whole.count - 1] {
      XCTAssertThrowsError(try OpenNotice.words(whole.prefix(length), keys: keys), "\(length) bytes")
    }
  }
}
