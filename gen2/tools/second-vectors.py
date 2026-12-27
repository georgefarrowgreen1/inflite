#!/usr/bin/env python3
"""Fixed examples of the second lock, made from packages/crypto/docs/keys.md alone and with OpenSSL's ML-KEM, so that packages/crypto is checked against something it had no part in.
It takes `cryptography` 47 or later (pip install cryptography), and writes packages/crypto/test/second-vectors.json. Every key is worked out from a word, so nothing here is anybody's."""
import base64, hashlib, json, pathlib, struct
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, mlkem
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
made = lambda word, n: hashlib.shake_256(('inflite second ' + word).encode()).digest(n)
ctx = lambda *a: b''.join(struct.pack('>I', len(str(x).encode())) + str(x).encode() for x in a)
hkdf = lambda ikm, salt, info, n=32: HKDF(hashes.SHA256(), n, salt, info).derive(ikm)
sha = lambda b: hashlib.sha256(b).digest()
def lock(word, ikm, salt, c, plain): iv = made(word + ' iv', 12); return iv, AESGCM(hkdf(ikm, salt, c)).encrypt(iv, plain, c)
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
def p256(word): return ec.derive_private_key(int.from_bytes(made(word, 48), 'big') % (N - 1) + 1, ec.SECP256R1())
half = lambda k: k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
def jwk(k): n = k.private_numbers(); f = lambda i: b64(i.to_bytes(32, 'big')); return dict(kty='EC', crv='P-256', x=f(n.public_numbers.x), y=f(n.public_numbers.y), d=f(n.private_value))
ecdh = lambda a, b: a.exchange(ec.ECDH(), b.public_key())
def second(word): s = made(word, 64); return s, mlkem.MLKEM768PrivateKey.from_seed_bytes(s)
def encaps(k): secret, ct = k.public_key().encapsulate(); assert len(secret) == 32 and len(ct) == 1088; return secret, ct

every = []
for i in range(4):
    s, k = second(f'{i}'); secret, ct = encaps(k); bent = bytearray(ct); bent[7] ^= 1
    every.append(dict(seed=b64(s), pub=b64(k.public_key().public_bytes_raw()), ct=b64(ct), secret=b64(secret), bent=b64(k.decapsulate(bytes(bent)))))

ak, there, once, (s, k) = made('ak', 32), p256('there'), p256('once'), second('there')
secret, ct = encaps(k); salt = half(once) + ct
iv, box = lock('wrap', ecdh(once, there) + secret, sha(salt), ctx('inflite2/wrap', 'inflite2/p256+mlkem768/1', 'device', 'dev_1', 3, b64(half(there))), ak)
wrap = dict(ak=b64(ak), jwk=jwk(there), key=b64(half(there)), seed=b64(s), wrap=dict(id='wrp_AAAAAAAAAAAAAAAAAAAA', kind='device', alg='inflite2/p256+mlkem768/1', salt=b64(salt), iv=b64(iv), box=b64(box), epoch=3, **{'for': 'dev_1'}))

ada, tom, (adas, _), (toms, tomk) = p256('ada'), p256('tom'), second('ada'), second('tom')
A, B = b64(half(ada)), b64(half(tom))
def body(word, parts, what):
    raw = json.dumps({**what, 'z': ''}, separators=(',', ':')).encode(); raw = raw[:-2] + b' ' * (1024 - len(raw)) + raw[-2:]; key = made(word, 32); iv, box = lock(word, key, bytes(32), ctx('inflite2/chat/1', 'body', *parts, A), raw); return key, iv + box
def to_self(word, parts, key, sealed): salt = made(word + ' salt', 16); iv, box = lock(word + ' self', ecdh(ada, ada) + hkdf(adas, bytes(32), ctx('inflite2/self/1')), salt, ctx('inflite2/chat/2', 'wrap', *parts, A, A, b64(sha(sealed)), 'self'), key); return bytes([3]) + salt + iv + box
parts = ('said', 'cht_1', 'msg_1', 0); key, sealed = body('said', parts, dict(v=1, t='Eight at the bridge')); secret, ct = encaps(tomk); salt = made('tom salt', 16)
iv, box = lock('tom', ecdh(ada, tom) + secret, salt, ctx('inflite2/chat/2', 'wrap', *parts, A, B, b64(sha(sealed)), b64(sha(ct))), key)
said = dict(at=dict(kind='said', chat='cht_1', id='msg_1', n=0), says='Eight at the bridge', body=b64(sealed), ada=dict(jwk=jwk(ada), key=A, seed=b64(adas), wrap=b64(to_self('said', parts, key, sealed))), tom=dict(jwk=jwk(tom), key=B, seed=b64(toms), wrap=b64(bytes([2]) + ct + salt + iv + box)))
parts = ('kept', 'me', 'draft:cht_1', 5); key, sealed = body('draft', parts, dict(v=1, t='Bring a')); draft = dict(name='draft:cht_1', version=5, says='Bring a', box=b64(to_self('draft', parts, key, sealed) + sealed))

to = pathlib.Path(__file__).resolve().parent.parent / 'packages/crypto/test/second-vectors.json'
to.write_text(json.dumps(dict(by='tools/second-vectors.py', all=every, wrap=wrap, said=said, draft=draft), indent=1, ensure_ascii=False) + '\n'); print(to.name, to.stat().st_size)
