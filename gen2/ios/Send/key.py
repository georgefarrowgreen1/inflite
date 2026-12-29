"""Writes the App Store Connect key in APP_STORE_KEY to the file named, as Apple's tools read it. Pasted on a phone it can lose its
first and last lines or its line breaks, or have its dashes made long: all that's put right. Nothing of the key is ever printed."""
import os, re, subprocess, sys, textwrap

def tidy(text: str) -> str:
    text = re.sub(r"[\u2010-\u2015\u2212]", "-", text.replace("\\n", "\n"))
    inside = re.sub(r"-*\s*(BEGIN|END)\s+PRIVATE\s+KEY\s*-*", "", text, flags=re.I)
    inside = re.sub(r"[\s\u200b\u200e\u200f\ufeff\"'\u201c\u201d]", "", inside)
    return "-----BEGIN PRIVATE KEY-----\n" + "\n".join(textwrap.wrap(inside, 64)) + "\n-----END PRIVATE KEY-----\n"

def wrong(text: str, key: str) -> str:
    inside = "".join(key.split("\n")[1:-2])
    if text.lstrip().startswith("{\\rtf"): return "it's a styled document, not plain text"
    if re.search(r"AuthKey_|\.p8|\.txt", text): return "it has the file's name in it, not what's inside the file"
    if re.search(r"[^A-Za-z0-9+/=]", inside): return "it has something in it that a key never has"
    if len(inside) < 190: return f"it's too short: {len(inside)} characters between its first and last lines, where there should be about 200"
    if len(inside) > 230: return f"it's too long: {len(inside)} characters between its first and last lines, where there should be about 200"
    return "a letter or more in it isn't as Apple gave it"

if __name__ == "__main__":
    text, to = os.environ.get("APP_STORE_KEY", ""), sys.argv[1]
    key = tidy(text)
    with open(os.open(to, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f: f.write(key)
    if subprocess.run(["openssl", "pkey", "-in", to, "-noout"], capture_output=True).returncode:
        os.remove(to)
        print(f"::error::APP_STORE_KEY isn't a key Apple's tools can read: {wrong(text, key)}. Put it in again, whole.")
        sys.exit(1)
