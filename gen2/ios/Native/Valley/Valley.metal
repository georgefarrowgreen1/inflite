#include <metal_stdlib>
#include <metal_raytracing>
using namespace metal;

// The valley, drawn. What it writes is already as it’s shown on the screen, so nothing here is in or out of sRGB. A picture’s top is at 0,
// and depth runs from 1 (near) to 0 (far). Kilometres; north is -z.
//
// Whatever’s wide and soft (cloud, mist, the water’s swell) reads the noise with `ff` and `nf` and never through the sampler: that one blends in
// only 256 steps, and over hundreds of pixels the steps show as a woven pattern. For the same reason `fine` spreads the last rounding of a colour.
//
// Plain on purpose: every number’s a float, and every member of what Swift gives is four of them, so there’s no padding to get wrong.

// SceneSums.Uniforms, byte for byte (448).
struct ValleyIn {
  float4x4 vp;     // 0
  float4 eye;      // 64: where from; the lake’s level
  float4 sun;      // 80: towards the sun; the clock
  float4 sunc;     // 96: its colour; how bright the picture’s made
  float4 zen;      // 112: overhead; how much night
  float4 hor;      // 128: at the horizon; how much of the view’s height this is, from the top
  float4 glow;     // 144: round the sun; how much dusk
  float4 green;    // 160: the leaves; how far they’ve turned
  float4 air;      // 176: wind, how far the clouds have blown, the snow line, how much of the moon’s lit
  float4 land;     // 192: dry, flooded, leaves out, how many days
  float4 size;     // 208: pixels across, down; the moon’s lit side; how far up the climb is lit
  float4 fit;      // 224: how much of the mirrored picture was drawn on, across, down; how much of the traced shadow to use; and of the older mirrored picture
  float4 ahead;    // 240: and which way the sun is, east
  float4 across;   // 256: and south
  float4 above;    // 272: and whether the moon’s own face is drawn
  float4 wk[7];    // 288: each day’s cloud, mist, rain and snow
  float4 ed[2];    // 400: where each day ends, across
  float4 cast;     // 432: the clouds’ shadows: how dark; how far towards the sun for each km up, east and south; how soft
};

// Every texture, wherever it’s used: 0 which way the ground faces, 1 shadow, 2 the ground’s colour, 3 heights, 4 trees, 5 the mirrored
// picture, 6 grain, 7 traced shadow, 8 the mirrored picture of a moment before, 9 the clouds’ shadows.
constexpr sampler smooth_s(coord::normalized, address::clamp_to_edge, filter::linear, mip_filter::linear, max_anisotropy(8));
constexpr sampler flat_s(coord::normalized, address::clamp_to_edge, filter::linear);
constexpr sampler grain_s(coord::normalized, address::repeat, filter::linear);

// MARK: - Small things

// (smoothstep, but one that may also run from high to low, which Metal’s own doesn’t promise)
static inline float ramp(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}
static inline float hs(float2 p) {
  p = fract(p * float2(123.34f, 456.21f));
  p += dot(p, p + 45.32f);
  return fract(p.x * p.y);
}
static inline float ns(float2 p, texture2d<float> grain) {
  float2 i = floor(p);
  float2 f = fract(p);
  f = f * f * (3.0f - 2.0f * f);
  i = i - 256.0f * floor(i / 256.0f);
  return grain.sample(grain_s, (i + f + 0.5f) / 256.0f, level(0.0f)).r;
}
static inline float fb(float2 p, int n, texture2d<float> grain) {
  float a = 0.5f;
  float s = 0.0f;
  for (int i = 0; i < n; i++) {
    s += a * ns(p, grain);
    p = float2(1.6f * p.x - 1.2f * p.y, 1.2f * p.x + 1.6f * p.y);
    a *= 0.5f;
  }
  return s;
}
// The same for what’s seen large: the sky, the mist and the water. What a sampler finds between two grains it finds in 256 steps, and where
// one grain’s hundreds of pixels wide those are lines, one octave’s across the next’s: a weave over the whole sky. So the four are fetched as
// they are and gone between here, and by a curve whose bend’s smooth too, so that no grain’s own square can be made out.
static inline float nf(float2 p, texture2d<float> grain) {
  float2 i = floor(p);
  float2 f = p - i;
  f = f * f * f * (f * (f * 6.0f - 15.0f) + 10.0f);
  i = i - 256.0f * floor(i / 256.0f);
  float4 g = grain.gather(grain_s, (i + 1.0f) / 256.0f);
  float2 v = mix(float2(g.w, g.x), float2(g.z, g.y), f.x);
  return mix(v.x, v.y, f.y);
}
static inline float ff(float2 p, int n, texture2d<float> grain) {
  float a = 0.5f;
  float s = 0.0f;
  for (int i = 0; i < n; i++) {
    s += a * nf(p, grain);
    // (turned a little more than a right angle’s third each time, and never quite twice as fine, so that no two octaves’ squares lie the same way)
    p = float2(1.638f * p.x - 1.147f * p.y, 1.147f * p.x + 1.638f * p.y) + 3.7f;
    a *= 0.5f;
  }
  return s;
}
static inline float2 guv(float2 p) { return float2((p.x + 7.0f) / 14.0f, (0.9f - p.y) / 14.0f); }
static inline float high(texture2d<float> heights, float2 p) { return heights.sample(flat_s, guv(p), level(0.0f)).r * 3.0f - 0.09f; }

// Whose weather it is, that far across: cloud, mist, rain, snow.
static inline float4 weather(float x, constant ValleyIn& u) {
  if (u.land.w < 1.5f) return u.wk[0];
  for (int i = 0; i < 7; i++) {
    float end = i < 4 ? u.ed[0][i] : u.ed[1][i - 4];
    if (x < end) return u.wk[i];
  }
  return u.wk[6];
}
// What a grey sky does to a colour. (Under a low sun, or one just gone, less: even a whole lid of cloud’s violet then, and not the grey of midday.)
static inline float3 grey(float3 c, float k, constant ValleyIn& u) {
  k *= 1.0f - 0.55f * u.glow.w;
  float g = dot(c, float3(0.3f, 0.5f, 0.2f));
  return mix(c, float3(g * 0.79f, g * 0.92f, g * 1.31f) * mix(1.0f, 0.8f, k), k);
}
static inline float3 tone(float3 c, constant ValleyIn& u) {
  c *= u.sunc.w;
  c = max(c, float3(0.0f));
  float l = dot(c, float3(0.21f, 0.72f, 0.07f));
  c = max(mix(float3(l), c, 1.06f), float3(0.0f));
  c = (c * (2.51f * c + 0.03f)) / (c * (2.43f * c + 0.59f) + 0.14f);
  c = mix(c, float3(dot(c, float3(0.3f, 0.6f, 0.1f))), 0.06f);
  return pow(clamp(c, 0.0f, 1.0f), float3(1.0f / 2.2f));
}
// Half a step of the screen’s own 256, more or less, another at each pixel and even over any few of them: a slow sky has no bands in it.
static inline float3 fine(float3 c, float2 at) {
  return c + (fract(52.9829189f * fract(dot(floor(at), float2(0.06711056f, 0.00583715f)))) - 0.5f) / 255.0f;
}
// The mirrored picture keeps the light itself, squeezed into eight bits, for the water to use.
static inline float3 squeezed(float3 c) { return sqrt(clamp(c * 0.22f, 0.0f, 1.0f)); }

// MARK: - The low cloud

// The one field, for the sky and for the shadows it throws. `p` is a place on the cloud’s own plane, in km.
static inline float drifts(float2 p, constant ValleyIn& u, texture2d<float> grain) {
  float2 l = float2(0.79f * p.x + 0.61f * p.y, 0.79f * p.y - 0.61f * p.x);
  return ff(l * float2(0.52f, 0.95f) + float2(5.0f - u.air.y * 0.02f, 4.0f), 3, grain);
}
static inline float2 heaps(float2 p, float wa, constant ValleyIn& u) { return p * float2(0.30f, 0.46f) + float2(-u.air.y * 0.02f, 1.7f) + wa * 0.5f; }
static inline float least(float cloud, float gr, constant ValleyIn& u) {
  float night = u.zen.w;
  float up = night > 0.5f ? 0.0f : u.sun.y;
  return mix(0.60f, 0.16f, cloud) + 0.16f * (1.0f - gr) * (1.0f - ramp(0.10f, 0.40f, up) * (1.0f - night));
}

// MARK: - The sky and the air

// A star or none in a small square of the sky, each somewhere of its own in it, and how bright.
static inline float star(float2 g, float wide, float size, float few, float tm) {
  float2 i = floor(g);
  float h = hs(i);
  if (h < few) return 0.0f;
  float e = fract(h * 91.7f);
  float2 o = fract(g) - (0.3f + 0.4f * float2(fract(h * 311.0f), fract(h * 1733.0f)));
  o.x *= wide;
  float r = dot(o, o) / (size * size);
  return exp(-r * 2.2f) * (0.25f + 0.95f * e * e * e) * (0.86f + 0.14f * sin(tm * (0.9f + e * 2.0f) + e * 60.0f));
}
static float3 sky(float3 d, float4 w, constant ValleyIn& u, texture2d<float> grain) {
  float3 S = u.sun.xyz;
  float y = max(d.y, 0.0f);
  float gr = ramp(0.35f, 1.0f, w.x) * (1.0f - 0.35f * u.glow.w);
  float night = u.zen.w;
  float3 h = grey(u.hor.xyz, gr * 0.85f, u) * (1.0f - w.z * 0.30f);
  float3 z = mix(grey(u.zen.xyz, gr * 0.8f, u), h, gr * 0.6f) * (1.0f - w.z * 0.22f);
  float3 c = mix(h, z, 1.0f - exp(-y * 3.6f));
  float q = 1.0f - gr * 0.95f;
  // (once it’s the moon that lights the valley, what’s left of the day’s still where the sun went)
  float2 way = float2(u.ahead.w, u.across.w);
  float s = max(dot(d, night > 0.5f ? float3(way.x, 0.0f, way.y) : S), 0.0f);
  float s3 = s * s * s;
  c += u.glow.xyz * q * (s3 * 0.13f + pow(s, 10.0f) * 0.34f + pow(s, 64.0f) * 0.6f) * (1.0f - 0.8f * ramp(0.0f, 0.55f, y));
  // Dusk and first light: what the sun left along the bottom of the sky, gold going up into rose, and strongest where it went.
  float dusk = u.glow.w * (1.0f - gr * 0.8f);
  if (dusk > 0.005f) {
    float round = 0.45f + 0.55f * ramp(-0.4f, 1.0f, dot(d.xz, way));
    c += dusk * round * (u.glow.xyz * exp(-y * 9.0f) * 0.55f + float3(0.060f, 0.022f, 0.066f) * exp(-y * 4.2f));
  }
  float moon = 0.0f;
  if (night > 0.02f) {
    if (night > 0.5f) {
      float3 mr = normalize(cross(S, float3(0.0f, 1.0f, 0.0f)));
      float3 mu = cross(mr, S);
      float2 m = float2(dot(d, mr), dot(d, mu)) / 0.0165f;
      float r2 = dot(m, m);
      float ms = dot(d, S);
      if (ms > 0.0f && r2 < 1.0f) {
        float lit = ramp(-0.10f, 0.10f, m.x * u.size.z - (1.0f - 2.0f * u.air.w) * sqrt(max(0.0f, 1.0f - m.y * m.y)));
        moon = (0.055f + lit * (0.78f + 0.34f * nf(m * 1.9f + 4.0f, grain)) * (0.80f + 0.20f * sqrt(1.0f - r2))) * ramp(1.0f, 0.90f, r2) * u.above.w * ramp(0.97f, 0.66f, w.x) * ramp(0.50f, 0.68f, night);
      }
      // (its light in the air round it: close, and a wide faint one)
      ms = max(ms, 0.0f);
      c += u.sunc.xyz * (pow(ms, 1500.0f) * 0.42f * u.above.w + pow(ms, 160.0f) * 0.13f + pow(ms, 14.0f) * 0.05f) * u.air.w * (1.0f - gr * 0.55f);
    }
    float2 g = float2(atan2(d.x, -d.z), asin(clamp(d.y, -1.0f, 1.0f)));
    float wide = sqrt(max(0.0f, 1.0f - d.y * d.y));
    float st = star(g * 210.0f, wide, 0.115f, 0.86f, u.sun.w) * 0.55f + star(g * 74.0f + 17.0f, wide, 0.052f, 0.90f, u.sun.w) * 1.7f;
    c += st * q * q * ramp(0.25f, 0.95f, night) * ramp(0.02f, 0.22f, y) * float3(0.30f, 0.34f, 0.42f);
  } else {
    c += u.sunc.xyz * q * (ramp(0.99992f, 0.99997f, s) * 14.0f + pow(s, 900.0f) * 1.1f);
  }
  float veil = 0.0f;
  if (d.y > 0.004f) {
    float drift = u.air.y;
    float2 flat = float2(d.x, d.z) / (d.y + 0.07f);
    float2 p = float2(u.eye.x, u.eye.z) + flat * 2.4f;
    float far = exp(-dot(flat, flat) * 0.012f) * ramp(0.004f, 0.07f, d.y);
    float3 lit = u.sunc.xyz * mix(0.21f, 0.34f, night) * (1.0f - gr * 0.86f) * (1.0f - 0.35f * u.glow.w) + h * 0.72f + u.glow.xyz * (s3 * 0.32f + 0.10f + 0.10f * dusk) * (1.0f - gr);
    // (a lid with the sun low under it is dark, and lit from beneath along where it’s gone)
    float up = night > 0.5f ? 0.0f : S.y;
    float even = (1.0f - ramp(0.02f, 0.26f, up)) * (1.0f - night);
    lit = mix(lit, grey(lit, 1.0f, u) * (1.0f - 0.42f * max(even, u.glow.w)) + u.glow.xyz * even * (0.045f + 0.16f * s3) * exp(-y * 3.0f), gr);
    // High and thin: long streaks across the wind, in drifts.
    float2 l = float2(0.79f * p.x + 0.61f * p.y, 0.79f * p.y - 0.61f * p.x);
    float wa = drifts(p, u, grain);
    float ci = gr > 0.98f ? 0.0f : ff(l * float2(0.50f, 3.60f) + float2(wa * 1.2f - drift * 0.018f, 9.0f + wa * 2.4f), 5, grain);
    ci = ramp(0.36f, 0.72f, ci + (wa - 0.5f) * 0.35f) * ramp(0.32f, 0.60f, wa) * ramp(0.0f, 0.30f, w.x) * (1.0f - gr);
    c = mix(c, lit * 1.04f, ci * far * mix(0.86f, 0.55f, night));
    veil = ci * far * 0.5f;
    // Low and whole: heaps by day, a lid when it’s grey, and next to none in a clear night or evening.
    float2 a = heaps(p, wa, u);
    float n = ff(a, 6, grain);
    float n2 = ff(a + float2(S.x, S.z) * 0.12f, 3, grain) + 0.031f;
    float cv = least(w.x, gr, u);
    // (in the evening the lid’s open along the bottom, where the light comes from)
    float k = ramp(cv, cv + mix(0.10f, 0.22f, gr), n) * mix(1.0f, ramp(0.10f, 0.42f, y + (wa - 0.5f) * 0.25f), u.glow.w * 0.85f);
    float li = clamp(0.62f + (n - n2) * mix(3.4f, 5.0f, gr) + gr * (wa - 0.44f) * 1.6f, 0.0f, 1.0f);
    float3 dk = mix(z, h, 0.55f) * mix(0.95f, 0.58f, gr);
    c = mix(c, mix(dk, lit, li * (1.0f - 0.45f * ramp(0.5f, 0.95f, n) * (0.5f + gr * 0.5f))), k * far * 0.94f);
    veil = max(veil, k * far * 0.93f);
  }
  return c + moon * float3(0.42f, 0.43f, 0.42f) * (1.0f - veil);
}
// The sky with the mist that lies along the bottom of it.
static float3 overhead(float3 d, float4 w, constant ValleyIn& u, texture2d<float> grain) {
  float3 c = sky(float3(d.x, abs(d.y), d.z), w, u, grain);
  float e = max(d.y, 0.0f);
  return mix(c, grey(u.hor.xyz, ramp(0.35f, 1.0f, w.x) * 0.85f, u) * 0.97f, clamp(w.y * 1.25f * exp(-e * mix(16.0f, 3.5f, w.y)), 0.0f, 0.97f));
}
// What the air between does to a colour: haze, then the mist that lies on the water. `eye` is where it’s seen from.
static float3 air(float3 c, float3 p, float4 w, float3 eye, constant ValleyIn& u, texture2d<float> grain) {
  float3 v = p - eye;
  float t = max(length(v), 0.00001f);
  v /= t;
  float lvl = u.eye.w;
  float y0 = max(eye.y - lvl, 0.0f);
  float y1 = max(p.y - lvl, 0.0f);
  float dy = y1 - y0;
  float H = 1.4f;
  float thin = abs(dy) < 0.001f ? exp(-y0 / H) : H * (exp(-y0 / H) - exp(-y1 / H)) / dy;
  float tau = t * (0.024f + 0.05f * w.x * w.x + 0.16f * w.z + 0.13f * w.w) * thin;
  float s = max(dot(v, u.sun.xyz), 0.0f);
  float3 h = grey(u.hor.xyz, ramp(0.35f, 1.0f, w.x) * 0.85f, u) * (1.0f - w.z * 0.30f);
  float3 hc = mix(h, u.zen.xyz, 0.16f) + u.glow.xyz * pow(s, 6.0f) * 0.3f * (1.0f - w.x);
  // (blue by day; under a low sun as red as its light)
  float red = (1.0f - ramp(0.02f, 0.24f, u.sun.y)) * (1.0f - w.x) * max(0.0f, 1.0f - 2.0f * u.zen.w);
  c = mix(hc * mix(float3(0.80f, 0.96f, 1.14f), float3(1.06f, 0.74f, 0.62f), red) * (1.0f - 0.45f * u.glow.w * (1.0f - w.y)), c, exp(-tau));
  float M = 0.035f + 0.16f * w.y;
  float low = abs(dy) < 0.0005f ? exp(-y0 / M) : M * (exp(-y0 / M) - exp(-y1 / M)) / dy;
  float m = w.y * w.y * 14.0f * t * low;
  if (m > 0.0001f) m *= 0.25f + 1.5f * ff(float2(p.x, p.z) * float2(1.6f, 2.6f) + float2(u.sun.w * 0.012f, 0.0f), 4, grain);
  return mix(c, h * 0.96f + u.sunc.xyz * 0.05f, 1.0f - exp(-m));
}
// How much of the sun gets past the clouds to a place, 1 where there’s none in its way.
static inline float past(float2 p, constant ValleyIn& u, texture2d<float> clouds) {
  return u.cast.x < 0.002f ? 1.0f : clouds.sample(flat_s, guv(p), level(0.0f)).r;
}
// And past the mountains.
static inline float rocks(float2 p, constant ValleyIn& u, texture2d<float> shadow, texture2d<float> traced) {
  float a = shadow.sample(flat_s, guv(p), level(0.0f)).r;
  if (u.fit.z < 0.002f) return a;
  return mix(a, traced.sample(flat_s, guv(p), level(0.0f)).r, u.fit.z);
}
static inline float shade(float2 p, constant ValleyIn& u, texture2d<float> shadow, texture2d<float> traced, texture2d<float> clouds) {
  return rocks(p, u, shadow, traced) * past(p, u, clouds);
}

// MARK: - The ground

struct GroundOut {
  float4 at [[position]];
  float3 p;
};

vertex GroundOut valley_ground_v(uint id [[vertex_id]], constant ValleyIn& u [[buffer(0)]], constant int2& square [[buffer(1)]],
                                 texture2d<float> heights [[texture(3)]]) {
  int v = int(id);
  int2 q = int2(0, 0);
  float d = 0.0f;
  if (v < 4225) {
    q = int2(v % 65, v / 65);
  } else {
    int e = (v - 4225) / 65;
    int k = (v - 4225) % 65;
    if (e == 0) q = int2(k, 0);
    else if (e == 1) q = int2(k, 64);
    else if (e == 2) q = int2(0, k);
    else q = int2(64, k);
    d = 0.05f;
  }
  int2 t = square * 64 + q;
  int2 to = clamp(t, int2(0, 0), int2(1023, 1023));
  float h = heights.read(uint2(uint(to.x), uint(to.y)), 0).r * 3.0f - 0.09f;
  GroundOut o;
  o.p = float3(-7.0f + (float(t.x) + 0.5f) / 1024.0f * 14.0f, h - d, 0.9f - (float(t.y) + 0.5f) / 1024.0f * 14.0f);
  o.at = u.vp * float4(o.p, 1.0f);
  return o;
}

// The ground’s light at a place, seen from `eye`. `nm` and `tint` are what its two pictures say there.
static float3 ground(float3 p, float3 eye, float4 w, float4 nm, float3 tint, constant ValleyIn& u, texture2d<float> shadow, texture2d<float> traced,
                     texture2d<float> grain, texture2d<float> clouds) {
  float3 S = u.sun.xyz;
  float lvl = u.eye.w;
  float2 xz = float2(p.x, p.z);
  float t = distance(p, eye);
  float3 n = float3(nm.r * 2.0f - 1.0f, 0.0f, nm.g * 2.0f - 1.0f);
  n.y = sqrt(max(1.0f - dot(n, n), 0.02f));
  float fo = nm.a;
  float dt = exp(-t * 0.55f);
  float dn = exp(-t * 2.6f);
  float2 q = xz * 34.0f + p.y * float2(9.0f, 17.0f);
  float a = fb(q, 5, grain);
  float b = fb(q + float2(0.35f, 0.0f), 5, grain);
  float c2 = fb(q + float2(0.0f, 0.35f), 5, grain);
  n = normalize(n + float3(a - b, 0.0f, a - c2) * (1.3f * dt + 0.25f) * (1.0f - n.y * 0.35f));
  float f1 = fb(xz * 420.0f, 3, grain);
  float3 c = tint * tint;
  c *= (0.45f + 1.15f * a) * mix(1.0f, 0.62f + 0.78f * f1, dn);
  float tr = fo * (1.0f - exp(-t * 0.9f));
  float sp = ns(xz * 95.0f + p.y * 60.0f, grain);
  c *= mix(1.0f, 0.35f + 1.3f * sp, tr * 0.8f);
  n = normalize(n + float3(sp - 0.5f, 0.0f, ns(float2(p.z, p.x) * 95.0f, grain) - 0.5f) * tr * 1.1f);
  float dry = u.land.x;
  float flood = u.land.y;
  float gold = u.green.w;
  float veg = ramp(0.0f, 0.03f, c.g - c.r * 0.72f) * ramp(1.4f, 0.5f, p.y);
  c = mix(c, c * mix(float3(1.0f), float3(2.1f, 1.15f, 0.55f), gold), veg * 0.8f);
  c = mix(c, float3(dot(c, float3(0.45f))) * float3(1.9f, 1.45f, 0.75f), dry * veg * 0.85f);
  c *= mix(1.0f, 0.62f, flood * ramp(0.10f, 0.0f, p.y));
  float bed = ramp(0.004f, -0.004f, p.y - 0.0015f);
  c = mix(c, float3(0.20f, 0.175f, 0.135f) * (0.55f + 0.9f * a) * (0.7f + 0.5f * f1), max(bed, ramp(0.0045f, 0.0005f, p.y) * 0.8f));
  c *= mix(1.0f, 0.45f, ramp(0.0035f, 0.0f, p.y - lvl));
  float snl = u.air.z;
  float wh = max(ramp(0.2f, 0.6f, w.w), ramp(snl - 0.10f, snl + 0.16f, p.y + (a - 0.5f) * 0.3f));
  c = mix(c, float3(0.74f, 0.78f, 0.84f), wh * mix(ramp(0.56f, 0.86f, n.y + a * 0.5f - 0.25f), ramp(0.42f, 0.80f, n.y + a * 0.35f - 0.18f), ramp(0.2f, 0.6f, w.w)) * (1.0f - fo * 0.45f) * ramp(0.0f, 0.004f, p.y - lvl));
  c *= 1.0f - w.z * 0.28f;
  float gr = ramp(0.35f, 1.0f, w.x);
  float sh = shade(xz, u, shadow, traced, clouds);
  float l = max(dot(n, S), 0.0f);
  float3 am = mix(grey(u.hor.xyz, gr * 0.8f, u), grey(u.zen.xyz, gr * 0.8f, u), 0.5f) * (0.62f + 0.5f * n.y) * (1.0f - 0.38f * u.glow.w * (1.0f - gr)) * mix(0.55f, 1.0f, nm.b);
  float3 k = c * (u.sunc.xyz * l * sh * (1.0f - gr * 0.93f) * 0.95f + am * (1.0f + gr * 0.35f) + u.hor.xyz * 0.03f);
  return air(k, p, w, eye, u, grain);
}

fragment float4 valley_ground_f(GroundOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> facing [[texture(0)]],
                                texture2d<float> shadow [[texture(1)]], texture2d<float> colour [[texture(2)]], texture2d<float> grain [[texture(6)]],
                                texture2d<float> traced [[texture(7)]], texture2d<float> clouds [[texture(9)]]) {
  float2 g = guv(float2(in.p.x, in.p.z));
  float4 nm = facing.sample(smooth_s, g);
  float3 tint = colour.sample(smooth_s, g).rgb;
  float3 c = ground(in.p, u.eye.xyz, weather(in.at.x / u.size.x, u), nm, tint, u, shadow, traced, grain, clouds);
  return float4(fine(tone(c, u), in.at.xy), 1.0f);
}
// The same, in the mirrored picture: only what stands out of the water. What it leaves in alpha is nothing, so the water can tell the trees.
fragment float4 valley_ground_mirror_f(GroundOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> facing [[texture(0)]],
                                       texture2d<float> shadow [[texture(1)]], texture2d<float> colour [[texture(2)]], texture2d<float> grain [[texture(6)]],
                                       texture2d<float> traced [[texture(7)]], texture2d<float> clouds [[texture(9)]]) {
  float2 g = guv(float2(in.p.x, in.p.z));
  float4 nm = facing.sample(smooth_s, g);
  float3 tint = colour.sample(smooth_s, g).rgb;
  // (and a little of the bank under it, so no sky shows between the two)
  if (in.p.y < u.eye.w - 0.0015f) discard_fragment();
  float3 c = ground(in.p, u.eye.xyz, weather(in.at.x / u.size.x, u), nm, tint, u, shadow, traced, grain, clouds);
  return float4(fine(squeezed(c), in.at.xy), 0.0f);
}

// MARK: - The trees

struct TreeOut {
  float4 at [[position]];
  float3 p;
  float3 tint;
  float3 nr;
  float2 uv;
  float ao;
  float sha;
  float kd;
  float rn;
};

vertex TreeOut valley_tree_v(uint id [[vertex_id]], uint which [[instance_id]], constant ValleyIn& u [[buffer(0)]], const device float4* trees [[buffer(1)]],
                             texture2d<float> shadow [[texture(1)]], texture2d<float> traced [[texture(7)]], texture2d<float> clouds [[texture(9)]]) {
  float4 a = trees[which * 2u];
  float4 b = trees[which * 2u + 1u];
  uint i = id % 6u;
  float2 q = float2(0.0f, 1.0f);
  if (i == 0u || i == 3u) q = float2(0.0f, 0.0f);
  else if (i == 1u) q = float2(1.0f, 0.0f);
  else if (i == 2u || i == 4u) q = float2(1.0f, 1.0f);
  float3 v = u.eye.xyz - a.xyz;
  float d = max(length(v), 0.00001f);
  v /= d;
  float3 r = normalize(float3(v.z, 0.0f, -v.x));
  float3 up = normalize(float3(0.0f, 1.0f, 0.0f) * max(1.0f - abs(v.y) * 0.6f, 0.3f) - v * v.y * 0.6f * float3(1.0f, 0.0f, 1.0f));
  float s = a.w;
  float3 p = a.xyz + r * (q.x - 0.5f) * s * 0.40f * b.y + up * q.y * s;
  p += r * sin(u.sun.w * (1.1f + b.z) + b.z * 40.0f) * q.y * q.y * s * 0.028f * u.air.x;
  float k = b.x;
  TreeOut o;
  o.p = p;
  o.uv = float2((k + (b.w > 0.5f ? 1.0f - q.x : q.x)) / 6.0f, 1.0f - q.y);
  o.kd = k + 0.5f;
  o.rn = b.z;
  o.tint = float3(0.62f + 0.8f * b.z, 0.72f + 0.55f * fract(b.z * 7.3f), 0.7f + 0.5f * fract(b.z * 3.7f));
  o.nr = normalize(r * (q.x - 0.5f) * 2.2f + float3(0.0f, 0.5f, 0.0f) + v * 0.55f);
  o.ao = mix(0.38f, 1.08f, q.y);
  o.sha = shade(float2(a.x, a.z), u, shadow, traced, clouds);
  o.at = u.vp * float4(p, 1.0f);
  return o;
}

// A tree’s light, and how solid it is there (under 0.08 it isn’t).
static float4 tree(TreeOut in, constant ValleyIn& u, texture2d<float> atlas, texture2d<float> grain) {
  float2 gx = dfdx(in.uv);
  float2 gy = dfdy(in.uv);
  float4 t = atlas.sample(smooth_s, in.uv, gradient2d(gx, gy));
  float2 dx = gx * float2(768.0f, 256.0f);
  float2 dy = gy * float2(768.0f, 256.0f);
  float mip = max(0.0f, 0.5f * log2(max(max(dot(dx, dx), dot(dy, dy)), 0.000001f)));
  float a = t.a * (1.0f + mip * 0.30f);
  float gold = u.green.w;
  float leaf = u.land.z;
  float rn = in.rn;
  float3 own = t.rgb * t.rgb * in.tint * float3(0.46f, 0.40f, 0.40f);
  if (in.kd > 4.0f) {
    float4 bb = atlas.sample(smooth_s, in.uv + float2(1.0f / 6.0f, 0.0f), gradient2d(gx, gy));
    float lf = clamp(leaf * 1.25f - 0.25f * rn, 0.0f, 1.0f);
    float on = ramp(lf + 0.08f, lf - 0.08f, ns(in.uv * float2(330.0f, 70.0f) + rn * 50.0f, grain) * 0.8f + 0.1f) * step(0.02f, lf);
    float ba = bb.a * (1.0f + mip * 0.5f);
    float3 L = u.green.xyz * mix(float3(1.0f), float3(1.15f, 0.62f, 0.55f), step(0.62f, rn) * gold) * (0.7f + 0.6f * fract(rn * 5.0f)) * t.rgb * t.rgb * 1.35f;
    float la = t.a * (1.0f + mip * 0.3f) * on;
    own = mix(bb.rgb * bb.rgb * 0.42f, L, clamp(la * 1.4f, 0.0f, 1.0f));
    a = max(la, ba * 0.8f);
  } else if (in.kd > 3.0f) {
    own = mix(own, float3(0.62f, 0.36f, 0.07f) * t.g * t.g * 1.9f, gold * 0.92f);
    a *= mix(1.0f, 0.62f, step(leaf, 0.12f) * 0.9f);
  }
  a = clamp((a - 0.42f) / max(fwidth(a), 0.06f) + 0.5f, 0.0f, 1.0f);
  float4 w = weather(in.at.x / u.size.x, u);
  float gr = ramp(0.35f, 1.0f, w.x);
  float snl = u.air.z;
  float3 c = mix(own, float3(dot(own, float3(0.4f))) * float3(1.25f, 1.0f, 0.55f), u.land.x * 0.45f);
  c = mix(c, float3(0.70f, 0.75f, 0.82f), max(ramp(0.2f, 0.6f, w.w), ramp(snl - 0.05f, snl + 0.2f, in.p.y)) * ramp(0.22f, 0.6f, t.g * 1.1f + 0.12f) * 0.72f);
  c *= 1.0f - w.z * 0.25f;
  float3 S = u.sun.xyz;
  float3 n = normalize(in.nr);
  float l = max(dot(n, S) * 0.7f + 0.3f, 0.0f) * 0.8f;
  float back = pow(max(dot(normalize(in.p - u.eye.xyz), S), 0.0f), 6.0f) * 0.5f;
  float3 am = mix(grey(u.hor.xyz, gr * 0.8f, u), grey(u.zen.xyz, gr * 0.8f, u), 0.45f) * 0.95f * (1.0f - 0.38f * u.glow.w * (1.0f - gr));
  float3 k = c * in.ao * (u.sunc.xyz * (l + back) * in.sha * (1.0f - gr * 0.93f) + am * (1.0f + gr * 0.3f));
  return float4(air(k, in.p, w, u.eye.xyz, u, grain), a);
}
fragment float4 valley_tree_f(TreeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> atlas [[texture(4)]],
                              texture2d<float> grain [[texture(6)]]) {
  float4 c = tree(in, u, atlas, grain);
  if (c.a < 0.08f) discard_fragment();
  return float4(tone(c.rgb, u), c.a);
}
fragment float4 valley_tree_mirror_f(TreeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> atlas [[texture(4)]],
                                     texture2d<float> grain [[texture(6)]]) {
  float4 c = tree(in, u, atlas, grain);
  if (c.a < 0.08f || in.p.y < u.eye.w) discard_fragment();
  return float4(squeezed(c.rgb), c.a);
}

// MARK: - The sky, drawn last behind it all

struct WholeOut {
  float4 at [[position]];
  float2 q;
};
// One triangle that covers the picture. `q` is -1 to 1, up and to the right.
vertex WholeOut valley_whole_v(uint id [[vertex_id]]) {
  WholeOut o;
  o.q = float2(id == 1u ? 3.0f : -1.0f, id == 2u ? 3.0f : -1.0f);
  o.at = float4(o.q, 0.0f, 1.0f);
  return o;
}
fragment float4 valley_sky_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> grain [[texture(6)]]) {
  float3 d = normalize(u.ahead.xyz + u.across.xyz * in.q.x + u.above.xyz * in.q.y);
  return float4(fine(tone(overhead(d, weather(in.at.x / u.size.x, u), u, grain), u), in.at.xy), 1.0f);
}
fragment float4 valley_sky_mirror_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> grain [[texture(6)]]) {
  float3 d = normalize(u.ahead.xyz + u.across.xyz * in.q.x + u.above.xyz * in.q.y);
  return float4(fine(squeezed(overhead(d, weather(in.at.x / u.size.x, u), u, grain)), in.at.xy), 0.0f);
}

// MARK: - The lake

struct WaterOut {
  float4 at [[position]];
  float3 p;
};
vertex WaterOut valley_water_v(uint id [[vertex_id]], constant ValleyIn& u [[buffer(0)]]) {
  float2 q = float2(float(id % 2u), float(id / 2u));
  WaterOut o;
  o.p = float3(mix(-6.9f, 6.9f, q.x), u.eye.w, mix(0.9f, -13.0f, q.y));
  o.at = u.vp * float4(o.p, 1.0f);
  return o;
}

// How the water lies at a place.
struct Lie {
  float3 v;     // the way it’s looked along
  float t;      // how far off
  float dp;     // how deep
  float3 n;     // which way it faces
  float2 s;     // where in the mirrored picture it looks, 0 to 1, up from the bottom
  float glint;  // how much of the sun’s or the moon’s own light it throws at the eye
};
static Lie lie(float3 p, float2 at, float4 w, constant ValleyIn& u, texture2d<float> heights, texture2d<float> grain) {
  Lie o;
  float tm = u.sun.w;
  float wind = u.air.x;
  float2 xz = float2(p.x, p.z);
  float3 v = p - u.eye.xyz;
  float t = max(length(v), 0.00001f);
  v /= t;
  float wi = (0.30f + 1.5f * wind + 0.5f * w.z) * (0.35f + 0.9f * ramp(0.35f, 0.7f, ff(xz * float2(1.3f, 3.2f) + tm * 0.01f, 3, grain)));
  float fd = 1.0f / (1.0f + t * 2.2f);
  float2 a = xz * float2(26.0f, 75.0f);
  float2 b = xz * float2(170.0f, 330.0f);
  float n1 = nf(a + float2(tm * 0.10f, tm * 0.22f), grain) - 0.5f;
  float n2 = nf(float2(1.6f * a.x + 0.5f * a.y, 1.7f * a.y - 0.4f * a.x) + float2(9.0f - tm * 0.12f, tm * 0.19f), grain) - 0.5f;
  float n3 = nf(b + float2(tm * 0.5f, -tm * 0.4f), grain) - 0.5f;
  float n4 = nf(float2(1.2f * b.x - 0.3f * b.y, 1.3f * b.y + 0.4f * b.x) + float2(-tm * 0.4f, tm * 0.6f), grain) - 0.5f;
  float2 r = float2((n1 + n2 * 0.7f) * 0.75f + (n3 + n4) * 0.9f * fd, (n2 + n1 * 0.5f) * 0.75f + (n4 - n3) * 0.9f * fd) * wi;
  float2 e = xz * float2(900.0f, 2100.0f);
  float n5 = nf(e + float2(tm * 0.9f, -tm * 0.7f), grain) + nf(float2(1.8f * e.x + 0.4f * e.y, 1.9f * e.y - 0.5f * e.x) + float2(-tm * 0.8f, tm * 1.2f), grain) - 1.0f;
  r += float2(n5 * 0.8f, n5) * exp(-t * 14.0f) * wi * 1.4f;
  // A low sun’s or the moon’s path over it: straight under it, wider the rougher it is, and broken up by the ripples.
  float2 to = u.sun.xz / max(length(u.sun.xz), 0.001f);
  float aside = v.x * to.y - v.z * to.x;
  float rough = 0.05f + 0.10f * wind;
  o.glint = exp(-aside * aside / (rough * rough)) * step(0.0f, dot(v.xz, to)) * ramp(0.02f, 0.62f, (n1 + n2) * 0.45f + (n3 + n4) * 0.8f + n5 * 0.5f * exp(-t * 14.0f) + 0.12f);
  float2 s = float2(at.x / u.size.x, 1.0f - at.y / u.size.y);
  float2 still = s;
  float gz = clamp(-v.y, 0.0f, 1.0f);
  // (how far it’s thrown is a part of the whole view’s height, which a strip has less of)
  s += float2(r.x * 0.012f, (r.y * (0.020f + 0.06f * gz) + abs(r.y) * 0.022f * (0.4f + wind)) / max(u.hor.w, 0.01f));
  o.v = v;
  o.t = t;
  o.dp = u.eye.w - high(heights, xz);
  o.n = normalize(float3(r.x * 0.05f, 1.0f, r.y * 0.09f));
  s = clamp(s, 0.002f, 0.998f);
  // Near the far shore a ripple can look past where the water ends, to under the land, where the mirrored picture has only bright sky. It
  // looks less far, then, and at last straight.
  float over = u.eye.y - u.eye.w;
  for (int i = 0; i < 3; i++) {
    float2 q = s * 2.0f - 1.0f;
    float3 d = u.ahead.xyz + u.across.xyz * q.x + u.above.xyz * q.y;
    float2 to = float2(u.eye.x, u.eye.z) + float2(d.x, d.z) * (over / max(-d.y, 0.00001f));
    if (d.y < -0.00001f && high(heights, to) < u.eye.w - 0.001f) break;
    s = i == 2 ? still : mix(still, s, 0.4f);
  }
  o.s = s;
  return o;
}
// The lake’s light, given what it mirrors and how much of the sun the clouds let past to it, and how much of it covers the ground at its edge.
static float4 lake(float3 p, Lie l, float3 rf, float3 shone, float sun, float2 at, float4 w, constant ValleyIn& u, texture2d<float> grain) {
  float flood = u.land.y;
  float f = 0.02f + 0.98f * pow(1.0f - clamp(dot(-l.v, l.n), 0.0f, 1.0f), 5.0f);
  f = clamp(f * 1.05f + 0.015f, 0.0f, 1.0f);
  float gr = ramp(0.35f, 1.0f, w.x);
  float3 li = u.sunc.xyz * max(u.sun.y, 0.0f) * mix(1.0f, sun, 0.6f) * (1.0f - gr * 0.9f) + mix(u.hor.xyz, u.zen.xyz, 0.5f);
  float3 shallow = float3(0.024f, 0.088f, 0.130f) * mix(float3(1.0f), float3(2.4f, 1.25f, 0.65f), flood);
  float3 middle = float3(0.006f, 0.027f, 0.050f) * mix(float3(1.0f), float3(9.0f, 1.9f, 0.65f), flood);
  float3 deep = mix(shallow, middle, ramp(0.0f, 0.022f, l.dp)) * li * 0.62f;
  deep = mix(float3(0.17f, 0.16f, 0.12f) * li * 0.6f, deep, ramp(-0.0005f, 0.006f, l.dp));
  float3 c = mix(deep, rf, f) + shone;
  if (w.z > 0.05f) {
    float2 q = float2(p.x, p.z) * 900.0f;
    c += w.z * 0.05f * u.hor.xyz * step(0.93f, hs(floor(q) + floor(u.sun.w * 7.0f))) * exp(-l.t * 9.0f) * ramp(0.03f, 0.08f, l.t);
  }
  return float4(fine(tone(air(c, p, w, u.eye.xyz, u, grain), u), at), ramp(-0.0002f, 0.0010f, l.dp));
}
// The sun’s or the moon’s light off the water: as strong as the light is, less through cloud, and none where a mountain’s in its way.
static inline float3 shining(float3 p, Lie l, float4 w, constant ValleyIn& u, texture2d<float> shadow, texture2d<float> traced) {
  float low = ramp(0.62f, 0.12f, u.sun.y);
  if (l.glint * low < 0.004f) return float3(0.0f);
  float much = mix(0.16f, 1.15f * u.air.w, step(0.5f, u.zen.w));
  return u.sunc.xyz * l.glint * low * much * (1.0f - 0.94f * ramp(0.35f, 1.0f, w.x)) * rocks(float2(p.x, p.z), u, shadow, traced);
}
// (while nothing in it changes there are two of it, a moment apart, and this goes from the one to the other)
static inline float4 mirrored(float2 s, constant ValleyIn& u, texture2d<float> mirror, texture2d<float> older) {
  float2 g = float2(s.x, 1.0f - s.y) * u.fit.xy;
  float4 c = mirror.sample(flat_s, g, level(0.0f));
  if (u.fit.w < 0.002f) return c;
  return mix(c, older.sample(flat_s, g, level(0.0f)), u.fit.w);
}
fragment float4 valley_water_f(WaterOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> heights [[texture(3)]],
                               texture2d<float> mirror [[texture(5)]], texture2d<float> grain [[texture(6)]], texture2d<float> shadow [[texture(1)]],
                               texture2d<float> traced [[texture(7)]], texture2d<float> older [[texture(8)]], texture2d<float> clouds [[texture(9)]]) {
  float sun = past(float2(in.p.x, in.p.z), u, clouds);
  float4 w = weather(in.at.x / u.size.x, u);
  Lie l = lie(in.p, in.at.xy, w, u, heights, grain);
  float3 rf = mirrored(l.s, u, mirror, older).rgb;
  return lake(in.p, l, rf * rf / 0.22f, shining(in.p, l, w, u, shadow, traced) * sun, sun, in.at.xy, w, u, grain);
}

// The same water, with a ray sent from it to see what it really mirrors: the ground and the sky, exactly, from where the water is. The ray
// leaves the way the mirrored picture would have been looked at, so the trees, which are only in that, sit in it where they should.
fragment float4 valley_water_rays_f(WaterOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], raytracing::primitive_acceleration_structure rock [[buffer(2)]],
                                    texture2d<float> facing [[texture(0)]], texture2d<float> shadow [[texture(1)]], texture2d<float> colour [[texture(2)]],
                                    texture2d<float> heights [[texture(3)]], texture2d<float> mirror [[texture(5)]], texture2d<float> grain [[texture(6)]],
                                    texture2d<float> traced [[texture(7)]], texture2d<float> older [[texture(8)]], texture2d<float> clouds [[texture(9)]]) {
  float sun = past(float2(in.p.x, in.p.z), u, clouds);
  float4 w = weather(in.at.x / u.size.x, u);
  Lie l = lie(in.p, in.at.xy, w, u, heights, grain);
  float4 flat = mirrored(l.s, u, mirror, older);
  float3 rf = flat.rgb * flat.rgb / 0.22f;
  float trees = clamp(flat.a * 1.4f, 0.0f, 1.0f);
  if (trees < 0.98f && l.dp > -0.0002f) {
    float2 q = l.s * 2.0f - 1.0f;
    float3 d = u.ahead.xyz + u.across.xyz * q.x + u.above.xyz * q.y;
    d = normalize(float3(d.x, max(-d.y, 0.0005f), d.z));
    float3 from = in.p + float3(0.0f, 0.0003f, 0.0f);
    raytracing::ray r(from, d, 0.0005f, 30.0f);
    raytracing::intersector<raytracing::triangle_data> find;
    find.assume_geometry_type(raytracing::geometry_type::triangle);
    find.force_opacity(raytracing::forced_opacity::opaque);
    auto hit = find.intersect(r, rock);
    // (the air’s as thick as it is all the way from the eye, down to the water and up again: from the eye’s own place under it)
    float3 eye = float3(u.eye.x, 2.0f * u.eye.w - u.eye.y, u.eye.z);
    float3 c;
    if (hit.type == raytracing::intersection_type::none) {
      c = overhead(d, w, u, grain);
    } else {
      float3 p = from + d * hit.distance;
      float2 g = guv(float2(p.x, p.z));
      c = ground(p, eye, w, facing.sample(smooth_s, g, level(0.0f)), colour.sample(smooth_s, g, level(0.0f)).rgb, u, shadow, traced, grain, clouds);
    }
    rf = mix(clamp(c, 0.0f, 1.0f / 0.22f), rf, trees);
  }
  return lake(in.p, l, rf, shining(in.p, l, w, u, shadow, traced) * sun, sun, in.at.xy, w, u, grain);
}

// MARK: - Shadows, over the whole ground from above

// Walks towards the sun over the heights. As soft as how nearly it’s blocked.
fragment float4 valley_shadow_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> heights [[texture(3)]]) {
  float2 g = in.at.xy / u.size.xy;
  float3 p = float3(-7.0f + g.x * 14.0f, 0.0f, 0.9f - g.y * 14.0f);
  p.y = max(high(heights, float2(p.x, p.z)), u.eye.w) + 0.006f;
  float s = 1.0f;
  float t = 0.02f;
  float3 L = normalize(float3(u.sun.x, max(u.sun.y, 0.035f), u.sun.z));
  for (int i = 0; i < 56; i++) {
    float3 r = p + L * t;
    if (r.y > 2.7f) break;
    s = min(s, (r.y - high(heights, float2(r.x, r.z))) / t * 17.0f + 0.5f);
    if (s <= 0.0f) break;
    t += 0.016f + t * 0.075f;
  }
  return float4(clamp(s, 0.0f, 1.0f));
}
// What the clouds let past, over the whole ground from above. Four octaves of the sky’s six, as no finer edge is thrown so far; what the
// other two would have come to is added.
fragment float4 valley_clouds_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], texture2d<float> heights [[texture(3)]],
                                texture2d<float> grain [[texture(6)]]) {
  float2 xz = float2(7.0f * in.q.x, 7.0f * in.q.y - 6.1f);
  float2 p = xz + u.cast.yz * max(2.4f - max(high(heights, xz), u.eye.w), 0.35f);
  float wa = drifts(p, u, grain);
  float n = ff(heaps(p, wa, u), 4, grain) + 0.0234f;
  float cloud = u.wk[0].x;
  float from = max(least(cloud, ramp(0.35f, 1.0f, cloud), u), 0.46f);
  return float4(1.0f - u.cast.x * ramp(from, from + u.cast.w, n));
}
// One ray a time to somewhere on a sun a little larger than the real one. The app adds these up while the light’s still, and changes over
// to them once there are enough. `turn` is which time this is.
fragment float4 valley_shadow_rays_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], constant float4& turn [[buffer(1)]],
                                     raytracing::primitive_acceleration_structure rock [[buffer(2)]], texture2d<float> heights [[texture(3)]]) {
  float2 cell = floor(in.at.xy);
  float a = hs(cell + turn.x * 7.13f);
  float b = hs(float2(cell.y, cell.x) + turn.x * 3.71f + 11.0f);
  float2 g = (cell + float2(a, b)) / u.size.xy;
  float3 p = float3(-7.0f + g.x * 14.0f, 0.0f, 0.9f - g.y * 14.0f);
  p.y = max(high(heights, float2(p.x, p.z)), u.eye.w) + 0.006f;
  float3 L = normalize(float3(u.sun.x, max(u.sun.y, 0.035f), u.sun.z));
  float3 side = normalize(cross(L, float3(0.0f, 1.0f, 0.0f)));
  float3 over = cross(side, L);
  // (the turns go evenly round and out, and each place starts them somewhere else)
  float round = 6.2831853f * fract(turn.x * 0.61803399f + a);
  float out = 0.022f * sqrt(fract(turn.x * 0.38196601f * 1.7f + b));
  float3 d = normalize(L + side * (cos(round) * out) + over * (sin(round) * out));
  raytracing::ray r(p, d, 0.004f, 20.0f);
  raytracing::intersector<raytracing::triangle_data> find;
  find.assume_geometry_type(raytracing::geometry_type::triangle);
  find.force_opacity(raytracing::forced_opacity::opaque);
  find.accept_any_intersection(true);
  auto hit = find.intersect(r, rock);
  return float4(hit.type == raytracing::intersection_type::none ? 1.0f : 0.0f);
}

// MARK: - Rain and snow, in front of it all

// `much`: how much of it shows, in its first.
fragment float4 valley_fall_f(WholeOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]], constant float4& much [[buffer(1)]]) {
  float2 s = float2(in.q.x * 0.5f + 0.5f, 0.5f - in.q.y * 0.5f);
  float4 w = weather(s.x, u);
  float tm = u.sun.w;
  // (a strip’s as much of the view as it is, so what falls is the same size)
  float r = u.size.x / (u.size.y / max(u.hor.w, 0.01f));
  s.y *= u.hor.w;
  float c = 0.0f;
  float b = 0.0f;
  if (w.z > 0.01f) {
    for (int i = 0; i < 3; i++) {
      float n = float(i);
      // (each column falls at a pace of its own, so no two drops keep in step and no row of them shows)
      float x = (s.x * r + s.y * 0.05f) * (74.0f + 64.0f * n);
      float own = hs(float2(floor(x), 3.0f + n * 7.0f));
      float y = s.y * (3.4f + n * 1.7f + own * 1.6f) - tm * (3.4f + n * 0.8f + own * 1.3f) + own * 37.0f;
      float h = hs(float2(floor(x) + n * 13.0f, floor(y)));
      float in_ = fract(y);
      b += w.z * (0.17f - 0.035f * n) * step(0.66f, h) * (0.45f + 0.55f * fract(h * 57.0f)) * ramp(0.42f, 0.0f, abs(fract(x) - 0.5f)) * ramp(0.35f, 0.96f, in_) * ramp(1.0f, 0.985f, in_);
    }
  }
  if (w.w > 0.01f) {
    for (int i = 0; i < 4; i++) {
      float n = float(i);
      float z = 11.0f + 9.0f * n;
      float2 k = float2(s.x * r, s.y) * z * 1.5f + float2(sin(tm * 0.5f + n * 2.0f) * 0.5f, -tm * (0.7f + 0.25f * n));
      float h = hs(floor(k) + n * 3.0f);
      c = max(c, w.w * 0.85f * step(0.70f, h) * ramp(0.17f, 0.03f, length(fract(k) - 0.5f + (float2(h, fract(h * 9.0f)) - 0.5f) * 0.6f)));
    }
  }
  float a = max(c, min(b, 0.5f)) * much.x;
  return float4(mix(u.hor.xyz, float3(1.0f), 0.5f) * a * mix(1.0f, 0.45f, u.zen.w), a);
}

// MARK: - The climb

struct WayOut {
  float4 at [[position]];
  float3 p;
  float d;
  float side;
};
vertex WayOut valley_way_v(uint id [[vertex_id]], constant ValleyIn& u [[buffer(0)]], const device float4* way [[buffer(1)]]) {
  float4 a = way[id];
  WayOut o;
  o.p = a.xyz;
  o.d = a.w;
  o.side = id % 2u == 0u ? -3.0f : 3.0f;
  o.at = u.vp * float4(a.xyz, 1.0f);
  // (a little nearer than it is, so the ground it lies along doesn’t cut into it)
  o.at.z += 0.0003f * o.at.w;
  return o;
}
fragment float4 valley_way_f(WayOut in [[stage_in]], constant ValleyIn& u [[buffer(0)]]) {
  float edge = max(fwidth(in.side), 0.0001f);
  if (in.d > u.size.w) discard_fragment();
  float4 w = weather(in.at.x / u.size.x, u);
  float m = clamp(w.y * 1.3f, 0.0f, 1.0f) * ramp(0.55f, 0.0f, in.p.y - u.eye.w);
  float far = abs(in.side);
  float core = clamp((1.0f - far) / edge + 0.5f, 0.0f, 1.0f);
  float halo = 1.0f - clamp((far - 1.0f) / 2.0f, 0.0f, 1.0f);
  float3 c = mix(mix(float3(0.984f, 0.863f, 0.333f), float3(0.945f, 0.480f, 0.330f), clamp(in.d * 1.1f, 0.0f, 1.0f)), tone(u.hor.xyz, u), m * 0.75f);
  return float4(c, max(core, halo * halo * 0.55f * (1.0f - m)));
}

// MARK: - Down to the screen’s own size

fragment float4 valley_show_f(WholeOut in [[stage_in]], constant float4& to [[buffer(0)]], texture2d<float> picture [[texture(0)]]) {
  // `to`: how much of the picture was drawn on, across and down; then how far off its four looks are, in the same.
  float2 g = float2(in.q.x * 0.5f + 0.5f, 0.5f - in.q.y * 0.5f) * to.xy;
  float2 most = to.xy - 0.5f / float2(float(picture.get_width()), float(picture.get_height()));
  float3 c = picture.sample(flat_s, min(g + to.zw, most), level(0.0f)).rgb;
  c += picture.sample(flat_s, min(g - to.zw, most), level(0.0f)).rgb;
  c += picture.sample(flat_s, min(g + float2(to.z, -to.w), most), level(0.0f)).rgb;
  c += picture.sample(flat_s, min(g + float2(-to.z, to.w), most), level(0.0f)).rgb;
  return float4(c * 0.25f, 1.0f);
}
