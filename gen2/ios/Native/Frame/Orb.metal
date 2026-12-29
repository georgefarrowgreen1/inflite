// The orb, alive: packages/ui/src/orb-live.ts, which says how it moves and why, put into Metal line for line. Change that one first, then this.
#include <metal_stdlib>
using namespace metal;

static float orbHash(float2 q) { q = fract(q * float2(123.34f, 456.21f)); q += dot(q, q + 45.32f); return fract(q.x * q.y); }
static float orbNoise(float2 q) {
  float2 i = floor(q), f = fract(q);
  f = f * f * f * (f * (f * 6.0f - 15.0f) + 10.0f);
  return mix(mix(orbHash(i), orbHash(i + float2(1, 0)), f.x), mix(orbHash(i + float2(0, 1)), orbHash(i + float2(1, 1)), f.x), f.y) * 2.0f - 1.0f;
}
static float2 orbFlow(float2 q, float s) { return float2(orbNoise(q + float2(s, 3.7f)), orbNoise(q + float2(11.3f, -s))); }
static float orbWave(float x, float s) { return 0.6f * sin(x) + 0.4f * sin(x * 1.618f + s); }
static float orbBreath(float s) { s = fract(s / 5.6f); return s < 0.34f ? smoothstep(0.0f, 0.34f, s) : 1.0f - smoothstep(0.36f, 0.88f, s); }

/// room: how wide what it's drawn on is, in points, which is 1.3 times the orb. scale: pixels in a point. t: seconds it's been awake, and none while it rests.
/// c: its six colours, three numbers each.
[[ stitchable ]] half4 askOrb(float2 at, half4 was, float room, float scale, float t, device const float *c, int count) {
  if (count < 18) return half4(0.0h);
  float2 p = float2(at.x / room * 2.0f - 1.0f, 1.0f - at.y / room * 2.0f) * 1.3f;
  float px = 2.6f / (room * scale);
  // the skin follows the breath a little after what's in it
  float air = orbBreath(t), skin = orbBreath(max(t - 0.22f, 0.0f)), a = atan2(p.y, p.x), r = length(p), wake = smoothstep(0.0f, 2.5f, t);
  float asleep = 1.0f + 0.015f * cos(4.0f * a - 1.74f) + 0.005f * cos(3.0f * a + 2.93f);
  float awake = 0.958f + 0.02f * cos(2.0f * a + 1.57f + orbWave(t * 0.31f, 1.0f)) + 0.017f * cos(3.0f * a + 0.6f + 1.3f * orbWave(t * 0.23f, 2.0f))
    + 0.014f * sin(4.0f * a - t * 0.37f + orbWave(t * 0.4f, 0.0f)) + 0.007f * sin(5.0f * a + t * 0.53f)
    + 0.013f * orbNoise(float2(cos(a), sin(a)) * 1.4f + t * 0.21f) + 0.046f * skin + 0.012f * air * cos(2.0f * a - t * 0.19f);
  float d = r / mix(asleep, awake, wake);
  // what's in it: six pigments, each on a way of its own, in something that's never quite still
  float2 q = p / (1.0f + 0.05f * air);
  q += wake * 0.27f * orbFlow(q * 1.25f, t * 0.13f) + wake * 0.08f * orbFlow(q * 2.4f + 4.0f, t * 0.19f);
  float turn = wake * (0.9f * orbWave(t * 0.093f, 0.0f) + 0.35f * orbWave(t * 0.21f, 2.0f) - 0.36f) + 0.9f * wake * sin(t * 0.17f) * (r - 0.5f);
  float3 col = float3(0.0f);
  float sum = 0.0f;
  for (int i = 0; i < 6; i++) {
    float k = float(i), b = 3.6652f + k * 1.0472f + turn + wake * 0.3f * orbWave(t * (0.19f + 0.031f * k), k * 2.1f);
    float m = 0.66f + wake * 0.2f * orbWave(t * (0.27f - 0.017f * k), k * 1.7f);
    float2 e = q - float2(sin(b), cos(b)) * m;
    float w = exp(-dot(e, e) * (4.9f + wake * 1.1f * orbWave(t * 0.33f, k * 1.3f)));
    col += pow(float3(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]), 2.2f) * w;
    sum += w;
  }
  col /= sum;
  // (a grain too fine to see, so that no step shows between one shade and the next)
  float cover = 1.0f - smoothstep(1.0f - px * 1.2f, 1.0f + px * 1.2f, d);
  col = pow(clamp(col, 0.0f, 1.0f), 1.0f / 2.2f) + (orbHash(at * scale) - 0.5f) / 255.0f;
  return half4(half3(col * cover), half(cover));
}
