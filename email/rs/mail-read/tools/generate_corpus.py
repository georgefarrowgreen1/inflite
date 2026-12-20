"""Writes corpus/generated/*.eml: edge cases for the differential test (tests/mail-read-diff.test.cjs) and seeds for the
fuzzers. Python for its codecs (shift_jis, iso-2022-jp, koi8-r, big5 and the rest, which Node can't encode).
Deterministic: the same files every run. From email/rs/mail-read: python3 -I tools/generate_corpus.py"""

import base64
import os
import quopri

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "corpus", "generated")
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    os.remove(os.path.join(OUT, f))

CRLF = b"\r\n"


def msg(headers, body=b"", nl=CRLF):
    head = nl.join(h if isinstance(h, bytes) else h.encode() for h in headers)
    body = body if isinstance(body, bytes) else body.encode()
    return head + nl + nl + body


def save(name, data):
    with open(os.path.join(OUT, name + ".eml"), "wb") as f:
        f.write(data)


BASE = ["From: Ann Example <ann@example.com>", "To: george@inflite.ai", "Date: Tue, 1 Jul 2003 10:52:37 +0200",
        "Message-ID: <base@example.com>"]


def simple(name, extra, body="Hello there.\r\n", base=BASE):
    save(name, msg(base + extra, body))


def word_b(charset, text):
    return "=?%s?B?%s?=" % (charset, base64.b64encode(text.encode(charset)).decode())


def word_q(charset, text):
    raw = text.encode(charset)
    out = "".join(chr(b) if (48 <= b <= 57 or 65 <= b <= 90 or 97 <= b <= 122) else ("_" if b == 32 else "=%02X" % b) for b in raw)
    return "=?%s?Q?%s?=" % (charset, out)


# --- RFC 2047 encoded words in several charsets ---------------------------------------------------------------------
samples = {
    "utf-8": "Grüße aus München — 東京 😀",
    "iso-8859-1": "Café crème à la française",
    "windows-1252": "“Smart quotes” – and € euro",
    "iso-8859-15": "Prix: 10 € ŠŽ",
    "iso-8859-2": "Zażółć gęślą jaźń",
    "koi8-r": "Привет, мир",
    "windows-1251": "Здравствуйте",
    "shift_jis": "こんにちは世界",
    "euc-jp": "日本語のテスト",
    "iso-2022-jp": "会議のお知らせ",
    "gb2312": "你好世界",
    "gbk": "测试邮件",
    "big5": "繁體中文測試",
    "euc-kr": "안녕하세요",
    "iso-8859-7": "Καλημέρα",
    "iso-8859-8": "שלום עולם",
}
for cs, text in samples.items():
    simple("rfc2047-b-" + cs, ["Subject: " + word_b(cs, text), "Cc: " + word_b(cs, text[:6]) + " <cc@example.com>"])
    if cs not in ("iso-2022-jp",):
        simple("rfc2047-q-" + cs, ["Subject: " + word_q(cs, text)])
# (a multi-byte character split across two words; words with and without white space between; one with an unknown
# charset; one never closed; lower-case b and q; an encoded word inside a quoted name)
snow = "☃".encode()
simple("rfc2047-split-char", ["Subject: =?utf-8?B?%s?= =?utf-8?B?%s?=" % (base64.b64encode(snow[:1]).decode(), base64.b64encode(snow[1:]).decode())])
simple("rfc2047-adjacent", ["Subject: =?utf-8?q?a?=   =?utf-8?q?b?= c  =?utf-8?q?d?=\r\n =?utf-8?q?e?="])
simple("rfc2047-unknown-charset", ["Subject: =?x-unknown?Q?caf=E9?= plain"])
simple("rfc2047-unclosed", ["Subject: =?utf-8?Q?never_closed and more"])
simple("rfc2047-lowercase", ["Subject: =?utf-8?b?" + base64.b64encode("lower b".encode()).decode() + "?= =?utf-8?q?lower_q?="])
simple("rfc2047-in-quoted-name", ['From: "=?utf-8?Q?J=C3=BCrgen?= Smith" <jurgen@example.com>', "To: a@example.com"], base=[])
simple("rfc2047-language-tag", ["Subject: =?utf-8*en?Q?tagged?="])
simple("header-8bit-utf8", ["Subject: Raw UTF-8 subject: naïve façade ✓", "From: Zoë <zoe@example.com>"], base=["To: x@example.com"])
simple("header-8bit-latin1", [b"Subject: Raw latin1 caf\xe9", b"From: Ren\xe9 <rene@example.com>"], base=["To: x@example.com"])
simple("subject-whitespace", ["Subject: lots    of\t\tspace   \r\n   and folding"])

# --- bodies ----------------------------------------------------------------------------------------------------------
qp_text = "Ligne avec é et un très long texte qui dépasse soixante-seize caractères pour forcer une coupure douce.\nSecond = line\n"
simple("body-qp-utf8", ["Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: quoted-printable"],
       quopri.encodestring(qp_text.encode()).replace(b"\n", b"\r\n"))
simple("body-qp-latin1", ["Content-Type: text/plain; charset=iso-8859-1", "Content-Transfer-Encoding: quoted-printable"],
       quopri.encodestring(qp_text.encode("latin-1")).replace(b"\n", b"\r\n"))
simple("body-qp-invalid", ["Content-Type: text/plain", "Content-Transfer-Encoding: quoted-printable"],
       "bad =ZZ escape, =4 short, trailing soft = \r\nbreak=\r\nend =3D equals=\r\n")
b64 = base64.encodebytes("Base64 body with ünïcödé\nand two lines\n".encode()).replace(b"\n", b"\r\n")
simple("body-base64", ["Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64"], b64)
simple("body-base64-oneline", ["Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64"],
       base64.b64encode("no line breaks at all ".encode() * 20) + b"\r\n")
simple("body-base64-junk", ["Content-Type: text/plain", "Content-Transfer-Encoding: base64"], "SGVsbG8*gd29y!bGQ=\r\nISE=\r\n")
simple("body-base64-nopad", ["Content-Type: text/plain", "Content-Transfer-Encoding: BASE64"], "SGVsbG8gd29ybGQ\r\n")
simple("body-8bit-latin1", ["Content-Type: text/plain; charset=ISO-8859-1", "Content-Transfer-Encoding: 8bit"],
       "Caf\xe9 cr\xe8me \x93quoted\x94\r\n".encode("latin-1"))
simple("body-utf8-bom", ["Content-Type: text/plain; charset=utf-8"], b"\xef\xbb\xbfBOM first\r\n")
simple("body-shift-jis", ["Content-Type: text/plain; charset=shift_jis", "Content-Transfer-Encoding: 8bit"], "日本語の本文です。\r\n".encode("shift_jis"))
simple("body-iso-2022-jp", ["Content-Type: text/plain; charset=iso-2022-jp", "Content-Transfer-Encoding: 7bit"], "日本語の本文です。\r\n".encode("iso-2022-jp"))
simple("body-unknown-charset", ["Content-Type: text/plain; charset=x-bogus"], "plain \xe9\r\n".encode("latin-1"))
simple("body-utf16", ["Content-Type: text/plain; charset=utf-16", "Content-Transfer-Encoding: base64"],
       base64.encodebytes("UTF-16 body ✓".encode("utf-16")).replace(b"\n", b"\r\n"))
simple("body-flowed", ["Content-Type: text/plain; charset=utf-8; format=flowed"],
       "This is a long line that has been \r\nsoft-broken by the sender \r\nand ends here.\r\n>quoted \r\n>more\r\n-- \r\nsig\r\n")
simple("body-flowed-delsp", ["Content-Type: text/plain; format=flowed; delsp=yes"], "Delsp words split acr \r\noss lines.\r\n")
simple("body-lf-only", ["Content-Type: text/plain"], "Line one\nLine two\n", base=[b.replace("\r", "") for b in BASE])
save("body-lf-only-all", msg([b.encode() for b in BASE] + [b"Subject: LF only"], b"Body with LF\nonly\n", nl=b"\n"))
simple("body-cr-mixed", ["Content-Type: text/plain"], b"a\r\rb\rc\r\n\r\nd")
simple("body-nul", ["Subject: nul\x00in subject", "Content-Type: text/plain"], b"body\x00with\x00nuls\r\n")
simple("body-empty", ["Subject: empty body"], b"")
simple("body-no-newline-at-end", ["Subject: no final newline"], b"no newline")
save("empty-message", b"")
save("only-newlines", b"\r\n\r\n\r\n")
save("headers-only", b"Subject: only headers\r\nFrom: a@example.com")
save("garbage-binary", bytes(range(256)) * 4)

# --- quoted replies, for the snippet ----------------------------------------------------------------------------------
simple("snippet-on-wrote", ["Subject: Re: plans"], "Sounds good!\r\n\r\nOn Mon, 1 Jul 2003 at 10:00, Ann <ann@example.com> wrote:\r\n> Shall we?\r\n")
simple("snippet-quote-first", ["Subject: Re: plans"], "> quoted first\r\nreply after\r\n> more\r\nend\r\n")
simple("snippet-original-message", ["Subject: Fw"], "See below\r\n\r\n-----Original Message-----\r\nFrom: someone\r\n")
simple("snippet-wrote-first", ["Subject: Re"], "On Tue, Bob wrote:\r\n> hi\r\nmy reply\r\n")
simple("snippet-emoji-cut", ["Subject: emoji"], ("x" * 239) + "😀 and more\r\n")
html_only = lambda name, html, extra=(): save(name, msg(BASE + ["Subject: html only", "Content-Type: text/html; charset=utf-8"] + list(extra), html))
html_only("html-unclosed-tags", "<div>Hello <b>world</b><p>para<br>next<span class='x'")
html_only("html-unclosed-style", "<style>body{color:red}<p>Never closed style</p>")
html_only("html-head-and-script", "<html><head><title>T</title><style>.a{}</style></head><body><script>var x='<p>'</script><p>Visible &amp; &lt;ok&gt; &nbsp;text&#39;s &quot;q&quot;</p></body></html>")
html_only("html-blockquote", "<p>New text</p><blockquote>Old quoted text</blockquote>")
html_only("html-gmail-quote", "<div dir=ltr>Reply here</div><div class=\"gmail_quote\">On ... wrote:<br>old</div>")
html_only("html-outlook-quote", "<div>Top</div><div id=\"divRplyFwdMsg\" dir=ltr>From: x</div>")
html_only("html-many-lt", "a < b < c " * 500 + "<p>end")
html_only("html-entities", "<p>&copy; &COPY; &amp &ampx; &#x263A; &#X41; &#9731; &#55296; &#99999999999; &frac12; &notit;</p>")
html_only("html-comments-and-links", "<!-- hidden --><p>See <a href=\"https://example.com/x?y=1\">the link</a> and <a href='mailto:a@b'>mail</a></p><ul><li> one<li>two</ul><hr><table><tr><td>cell</td></tr></table>")
html_only("html-long-for-snippet", "<p>" + "word " * 30000 + "</p>")
html_only("html-pre-tag", "<pre>preformatted\ntext</pre><PRE>upper</PRE>")

# --- structure --------------------------------------------------------------------------------------------------------
def multipart(name, ctype, parts, boundary="b1", extra=(), preamble="", epilogue=""):
    body = (preamble + "\r\n" if preamble else "")
    for p in parts:
        body += "--%s\r\n%s\r\n" % (boundary, p)
    body += "--%s--\r\n%s" % (boundary, epilogue)
    save(name, msg(BASE + ["Subject: " + name, "MIME-Version: 1.0", 'Content-Type: %s; boundary="%s"' % (ctype, boundary)] + list(extra), body))


def part(headers, body):
    return "\r\n".join(headers) + "\r\n\r\n" + body


alt = 'Content-Type: multipart/alternative; boundary="b2"\r\n\r\n--b2\r\nContent-Type: text/plain\r\n\r\nPlain version\r\n--b2\r\nContent-Type: text/html\r\n\r\n<p>HTML version</p>\r\n--b2--\r\n'
png = base64.encodebytes(b"\x89PNG\r\n\x1a\n" + bytes(range(64))).decode().replace("\n", "\r\n")
multipart("nested-mixed-alt-related", "multipart/mixed", [
    alt,
    part(["Content-Type: multipart/related; boundary=\"b3\""],
         "--b3\r\nContent-Type: text/html\r\n\r\n<p>Related <img src=cid:img1></p>\r\n--b3\r\nContent-Type: image/png\r\nContent-ID: <img1@example.com>\r\nContent-Disposition: inline\r\nContent-Transfer-Encoding: base64\r\n\r\n" + png + "--b3--"),
    part(["Content-Type: application/pdf; name=\"report.pdf\"", "Content-Disposition: attachment; filename=\"report.pdf\"", "Content-Transfer-Encoding: base64"], png),
])
multipart("alternative-text-only-in-mixed", "multipart/mixed", [part(["Content-Type: text/plain"], "first text"), part(["Content-Type: text/html"], "<b>then html</b>")])
multipart("preamble-epilogue", "multipart/mixed", [part(["Content-Type: text/plain"], "inside")], preamble="This is the preamble", epilogue="the epilogue\r\n")
multipart("attachments-2231", "multipart/mixed", [
    part(["Content-Type: text/plain"], "see files"),
    part(["Content-Type: application/octet-stream", "Content-Disposition: attachment; filename*=utf-8''%E2%98%95%20coffee.txt"], "a"),
    part(["Content-Type: application/octet-stream", "Content-Disposition: attachment; filename*0=\"long \"; filename*1=\"name.txt\""], "b"),
    part(["Content-Type: application/octet-stream; name=\"=?utf-8?Q?caf=C3=A9.txt?=\""], "c"),
    part(["Content-Type: text/plain; name=only-name.txt"], "text with a name, no disposition"),
    part(["Content-Type: text/plain", "Content-Disposition: attachment"], "text as attachment"),
    part(["Content-Type: application/octet-stream", "Content-Disposition: attachment; filename=\"\""], ""),
    part(["Content-Type: image/gif", "Content-Disposition: inline"], "GIF89a"),
    part(["Content-Type: text/csv", "Content-Disposition: attachment; filename=data.csv"], "a,b\r\n1,2\r\n"),
])
multipart("many-attachments", "multipart/mixed", [part(["Content-Type: text/plain"], "35 files")] + [
    part(["Content-Type: application/octet-stream", "Content-Disposition: attachment; filename=f%02d.bin" % i], "x" * i) for i in range(35)])
cal = "BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nSUMMARY:Meeting\r\nDTSTART:20030701T100000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n\r\n\r\n"
multipart("calendar-invite", "multipart/mixed", [
    part(["Content-Type: text/plain"], "Invite"),
    part(["Content-Type: text/calendar; charset=utf-8; method=request"], cal),
    part(["Content-Type: application/ics; name=invite.ics", "Content-Disposition: attachment; filename=invite.ics", "Content-Transfer-Encoding: base64"],
         base64.encodebytes(cal.encode()).decode().replace("\n", "\r\n")),
])
fwd = "From: Bob <bob@example.com>\r\nTo: Ann <ann@example.com>, Team: c@example.com, d@example.com;\r\nCc: e@example.com\r\nSubject: The original\r\nDate: Mon, 30 Jun 2003 09:00:00 +0000\r\n\r\nOriginal body\r\n"
fwd_html = "From: Bob <bob@example.com>\r\nSubject: HTML original\r\nDate: Mon, 30 Jun 2003 09:00:00 +0000\r\nContent-Type: text/html\r\n\r\n<p>Original <b>html</b></p>\r\n"
multipart("forward-inline-rfc822", "multipart/mixed", [part(["Content-Type: text/plain"], "FYI"), part(["Content-Type: message/rfc822"], fwd)])
multipart("forward-inline-rfc822-html", "multipart/mixed", [part(["Content-Type: text/html"], "<p>FYI</p>"), part(["Content-Type: message/rfc822"], fwd_html)])
multipart("forward-rfc822-attachment", "multipart/mixed", [part(["Content-Type: text/plain"], "attached"), part(["Content-Type: message/rfc822", "Content-Disposition: attachment; filename=orig.eml"], fwd)])
multipart("forward-rfc822-base64", "multipart/mixed", [part(["Content-Type: text/plain"], "encoded fwd"),
                                                       part(["Content-Type: message/rfc822", "Content-Transfer-Encoding: base64"], base64.encodebytes(fwd.encode()).decode().replace("\n", "\r\n"))])
multipart("forward-rfc822-no-date", "multipart/mixed", [part(["Content-Type: text/plain"], "FYI"), part(["Content-Type: message/rfc822"], "From: c@example.com\r\nSubject: undated\r\n\r\nbody\r\n")])
multipart("forward-rfc822-bad-date", "multipart/mixed", [part(["Content-Type: text/plain"], "FYI"), part(["Content-Type: message/rfc822"], "From: c@example.com\r\nSubject: bad date\r\nDate: not a date at all\r\n\r\nbody\r\n")])
multipart("forward-rfc822-long-subject", "multipart/mixed", [part(["Content-Type: text/plain"], "FYI"), part(["Content-Type: message/rfc822"], "From: Somebody With A Long Name <c@example.com>\r\nSubject: " + "folding words " * 12 + "\r\nTo: " + ", ".join("p%d@example.com" % i for i in range(12)) + "\r\n\r\nbody\r\n")])
digest_parts = ["\r\n" + fwd, "\r\nFrom: x@example.com\r\nSubject: second in digest\r\n\r\nsecond\r\n"]
body = "".join("--d1\r\n%s" % p for p in digest_parts) + "--d1--\r\n"
save("digest", msg(BASE + ["Subject: digest", 'Content-Type: multipart/digest; boundary="d1"'], body))
multipart("delivery-report", "multipart/report", [part(["Content-Type: text/plain"], "Could not deliver"),
                                                    part(["Content-Type: message/delivery-status"], "Reporting-MTA: dns; mx.example.com\r\n\r\nFinal-Recipient: rfc822; x@example.com\r\nAction: failed\r\n"),
                                                    part(["Content-Type: message/rfc822"], fwd)], extra=["Auto-Submitted: auto-replied"])
deep = "Content-Type: text/plain\r\n\r\ndeepest\r\n"
for i in range(300):
    deep = 'Content-Type: multipart/mixed; boundary="n%d"\r\n\r\n--n%d\r\n%s\r\n--n%d--\r\n' % (i, i, deep, i)
save("deep-nesting-300", msg(BASE + ["Subject: deep"], "") + deep.encode())
deep = "Content-Type: text/plain\r\n\r\ndeepest\r\n"
for i in range(40):
    deep = 'Content-Type: multipart/mixed; boundary="n%d"\r\n\r\n--n%d\r\n%s\r\n--n%d--\r\n' % (i, i, deep, i)
save("deep-nesting-40", msg(BASE + ["Subject: deep 40"], "") + deep.encode())
inner = "From: z@example.com\r\nSubject: level 0\r\n\r\ninnermost\r\n"
for i in range(1, 13):
    inner = "From: z%d@example.com\r\nSubject: level %d\r\nContent-Type: message/rfc822\r\n\r\n%s" % (i, i, inner)
save("rfc822-nested-12", msg(BASE + ["Subject: nested 12", "Content-Type: message/rfc822"], inner))

# --- truncated and malformed MIME -------------------------------------------------------------------------------------
multi = msg(BASE + ["Subject: truncated", 'Content-Type: multipart/mixed; boundary="t1"'],
            "--t1\r\nContent-Type: text/plain\r\n\r\nfirst part\r\n--t1\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n" + png + "--t1--\r\n")
save("truncated-no-close", multi[: multi.rindex(b"--t1--")])
save("truncated-mid-base64", multi[: multi.index(b"--t1--") - 30])
save("truncated-mid-part-headers", multi[: multi.index(b"Content-Transfer-Encoding")])
save("truncated-mid-headers", multi[:40])
save("boundary-never-appears", msg(BASE + ["Subject: x", 'Content-Type: multipart/mixed; boundary="nope"'], "just text\r\n--other\r\n"))
save("boundary-missing-param", msg(BASE + ["Subject: x", "Content-Type: multipart/mixed"], "--b\r\nContent-Type: text/plain\r\n\r\nx\r\n--b--\r\n"))
save("boundary-with-spaces", msg(BASE + ["Subject: x", 'Content-Type: multipart/mixed; boundary="a b c"'], "--a b c\r\nContent-Type: text/plain\r\n\r\nspaced\r\n--a b c--  \r\n"))
save("ctype-comments-case", msg(BASE + ["Subject: x", "Content-Type: TEXT/HTML (comment); CHARSET=\"UTF-8\" (another)"], "<p>Upper</p>"))
save("ctype-no-subtype", msg(BASE + ["Subject: x", "Content-Type: text"], "no subtype"))
save("ctype-empty", msg(BASE + ["Subject: x", "Content-Type:"], "empty type"))
save("ctype-garbage", msg(BASE + ["Subject: x", "Content-Type: ;;;=;"], "garbage type"))
save("ctype-duplicate", msg(BASE + ["Subject: x", "Content-Type: text/html", "Content-Type: text/plain"], "<b>which?</b>"))
save("cte-unknown", msg(BASE + ["Subject: x", "Content-Transfer-Encoding: x-uuencode"], "begin 644 x\r\n"))
save("cte-x-base64", msg(BASE + ["Subject: x", "Content-Transfer-Encoding: x-base64"], "SGVsbG8=\r\n"))
save("header-no-colon", b"Subject: has a line without colon\r\nthis line has no colon\r\nFrom: a@example.com\r\n\r\nbody\r\n")
save("header-space-before-colon", b"Subject : spaced colon\r\nFrom : a@example.com\r\n\r\nbody\r\n")
save("header-folded-first", b" folded first line\r\nSubject: x\r\n\r\nbody\r\n")
save("crlf-only-cr", b"Subject: CR only\rFrom: a@example.com\r\rbody\r")

# --- addresses --------------------------------------------------------------------------------------------------------
simple("from-missing", ["Subject: no from"], base=["To: george@inflite.ai"])
simple("from-name-only", ["From: Just A Name", "Subject: x"], base=["To: george@inflite.ai"])
simple("from-group", ["From: Senders: a@example.com, b@example.com;", "Subject: x"], base=["To: george@inflite.ai"])
simple("from-empty-group", ["From: undisclosed-recipients:;", "Subject: x"], base=["To: george@inflite.ai"])
simple("from-empty", ["From:", "Subject: x"], base=["To: george@inflite.ai"])
simple("from-duplicate", ["From: first@example.com", "From: second@example.com", "Subject: x"], base=["To: george@inflite.ai"])
simple("from-comment", ["From: Art Vandelay <art@vandelay.com> (Vandelay Industries)", "Subject: x"], base=["To: g@inflite.ai"])
simple("from-noreply", ["From: Service <no-reply@service.example>", "Subject: x"], base=["To: g@inflite.ai"])
simple("from-quoted-local", ['From: "odd, name" <"quoted local"@example.com>', "Subject: x"], base=["To: g@inflite.ai"])
simple("from-no-brackets-name", ["From: ann@example.com (Ann)", "Subject: x"], base=["To: g@inflite.ai"])
simple("from-bare-angle", ["From: <>", "Subject: x"], base=["To: g@inflite.ai"])
simple("from-long-name", ["From: " + ("N" * 199) + "😀 rest <long@example.com>", "Subject: x"], base=["To: g@inflite.ai"])
simple("to-groups", ["To: Team: a@example.com, B <b@example.com>;, c@example.com, Empty:;", "Cc: x@example.com, y@example.com", "Subject: x"], base=["From: s@example.com"])
simple("to-duplicate-headers", ["To: one@example.com", "To: two@example.com, three@example.com", "Subject: x"], base=["From: s@example.com"])
simple("to-malformed", ["To: a@, @b, <c@d, e@f>, \"unterminated, g@h", "Subject: x"], base=["From: s@example.com"])
simple("reply-to", ["Reply-To: Replies <replies@example.com>, other@example.com", "Subject: x"])
simple("to-huge-under-limit", ["To: " + ", ".join("person%04d@example.com" % i for i in range(1500)), "Subject: big To"], base=["From: s@example.com"])
simple("to-huge-over-limit", ["To: " + ", ".join("person%05d@example.com" % i for i in range(4000)), "Subject: too big To"], base=["From: s@example.com"])
pad = 65536 - len("Subject: x\r\nX-Pad: ") - 2
save("headers-exactly-64k", ("Subject: x\r\nX-Pad: " + "p" * (65536 - len("Subject: x") - len("X-Pad: "))).encode() + b"\r\n\r\nbody\r\n")
save("headers-64k-plus-one", ("Subject: x\r\nX-Pad: " + "p" * (65537 - len("Subject: x") - len("X-Pad: "))).encode() + b"\r\n\r\nbody\r\n")
save("part-headers-over-64k", msg(BASE + ["Subject: x", 'Content-Type: multipart/mixed; boundary="h1"'],
                                  "--h1\r\nContent-Type: text/plain\r\nX-Pad: " + "q" * 70000 + "\r\n\r\nbody\r\n--h1--\r\n"))

# --- bulk signs, IDs and dates ----------------------------------------------------------------------------------------
simple("bulk-list-unsubscribe", ["Subject: news", "List-Unsubscribe: <https://example.com/u?x=1>,\r\n <mailto:unsub@example.com?subject=unsubscribe>", "List-Unsubscribe-Post: List-Unsubscribe=One-Click"])
simple("bulk-unsub-no-link", ["Subject: news", "List-Unsubscribe: http://insecure.example.com/u"])
simple("bulk-list-id", ["Subject: list", "List-Id: Some list <list.example.com>"])
simple("bulk-precedence", ["Subject: bulk", "Precedence:  Bulk "])
simple("bulk-auto-submitted-no", ["Subject: auto no", "Auto-Submitted: No"])
simple("bulk-auto-submitted", ["Subject: auto", "Auto-Submitted: auto-generated"])
simple("bulk-feedback-id", ["Subject: fb", "Feedback-ID: 123:campaign:esp"])
simple("bulk-empty-first", ["Subject: two", "List-Id:", "List-Id: <second.example.com>"])
simple("auth-results", ["Subject: auth", "Authentication-Results: mx.inflite.ai;\r\n dmarc=pass header.from=example.com", "Authentication-Results: other; dmarc=fail"])
simple("ids-messy", ["Subject: ids", "In-Reply-To: <a@example.com> <b@example.com>", "References: <r1@example.com>\r\n <r2@example.com>   <r3@example.com>"], base=["From: s@example.com", "Message-ID:  <with space@example.com> (comment)"])
simple("ids-no-brackets", ["Subject: ids", "Message-ID: bare@example.com", "In-Reply-To: also-bare@example.com"], base=["From: s@example.com"])
simple("ids-empty", ["Subject: ids", "Message-ID: <>", "References:"], base=["From: s@example.com"])
simple("ids-duplicate", ["Subject: ids", "Message-ID: <first@example.com>", "Message-ID: <second@example.com>"], base=["From: s@example.com"])
simple("subject-duplicate", ["Subject: first", "Subject: second"])
simple("subject-long-emoji-cut", ["Subject: " + "s" * 997 + "😀 tail"])
dates = {
    "date-rfc5322": "Tue, 1 Jul 2003 10:52:37 +0200",
    "date-no-dow": "1 Jul 2003 10:52:37 -0700",
    "date-two-digit-year": "Tue, 1 Jul 03 10:52:37 GMT",
    "date-two-digit-year-99": "Thu, 1 Jul 99 10:52:37 GMT",
    "date-named-zone": "Tue, 1 Jul 2003 10:52:37 PDT",
    "date-ut": "Tue, 1 Jul 2003 10:52:37 UT",
    "date-military": "Tue, 1 Jul 2003 10:52:37 Z",
    "date-comment": "Tue, 1 Jul 2003 10:52:37 +0000 (UTC)",
    "date-no-zone": "Tue, 1 Jul 2003 10:52:37",
    "date-no-seconds": "Tue, 1 Jul 2003 10:52 +0100",
    "date-iso": "2003-07-01T10:52:37Z",
    "date-invalid": "yesterday at noon",
    "date-far-future": "Sat, 1 Jan 2050 00:00:00 +0000",
    "date-feb-30": "Sun, 30 Feb 2003 10:00:00 +0000",
    "date-wrong-dow": "Fri, 1 Jul 2003 10:52:37 +0200",
    "date-lowercase": "tue, 1 jul 2003 10:52:37 +0200",
    "date-extra-spaces": "Tue,  1   Jul   2003   10:52:37   +0200",
    "date-asctime": "Tue Jul  1 10:52:37 2003",
    "date-year-1900": "Mon, 1 Jan 1900 00:00:00 +0000",
    "date-zone-odd": "Tue, 1 Jul 2003 10:52:37 +0530",
    "date-hour-24": "Tue, 1 Jul 2003 24:00:00 +0000",
    "date-empty": "",
}
for name, d in dates.items():
    simple(name, ["Subject: " + name], base=["From: s@example.com", "Date: " + d])
simple("date-duplicate", ["Subject: two dates", "Date: Wed, 2 Jul 2003 10:00:00 +0000"])
print(len(os.listdir(OUT)), "messages")
