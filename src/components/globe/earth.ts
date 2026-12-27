// The Earth, as a small program the graphics chip runs for every pixel (a shader). It finds which
// spot on the ground the pixel shows, then mixes night with city lights, and day where the sun
// reaches. The sun stays put on the screen, so the crescent of dawn does too. From the mock's globe.

import { Skia } from '@shopify/react-native-skia';

import { earth, shaderColour } from './palette';

/** Pixels across and down. The shader needs them to look a place up. */
export const pictureSize = { ground: [2048, 1024], glow: [512, 256] };

const colour = Object.fromEntries(
  Object.entries(earth).map(([name, rgb]) => [name, shaderColour(rgb)]),
) as Record<keyof typeof earth, string>;

const source = `
uniform shader land;
uniform shader lights;
uniform shader cityGlow;
uniform float2 middle;
uniform float radius;
uniform float3 right;
uniform float3 up;
uniform float3 near;

const float PI = 3.14159265;
const float3 SUN = float3(0.5868, 0.4890, -0.6455);

half4 main(float2 at) {
  float2 q = (at - middle) / radius;
  q.y = -q.y;
  float d = length(q);

  // The glow outside the edge, strongest on the sun's side.
  float side = clamp(dot(q / max(d, 0.0001), normalize(SUN.xy)) * 0.5 + 0.5, 0.0, 1.0);
  float halo = exp(-max(d - 1.0, 0.0) * mix(34.0, 12.0, side)) * mix(0.10, 0.62, pow(side, 1.7));
  float3 haloColour = mix(${colour.glowNight}, ${colour.glowDay}, side);
  if (d >= 1.0) return half4(half3(haloColour * halo), half(halo));

  float z = sqrt(1.0 - d * d);
  float3 n = float3(q, z);
  float3 ground = n.x * right + n.y * up + n.z * near;
  float2 uv = float2(atan(ground.x, ground.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(ground.y, -1.0, 1.0)) / PI);

  float t = land.eval(uv * float2(${pictureSize.ground.join('.0, ')}.0)).r;
  float isLand = smoothstep(0.09, 0.19, t);
  float height = clamp((t - 0.22) / 0.78, 0.0, 1.0);
  float day = smoothstep(-0.06, 0.30, dot(n, SUN));

  float3 ocean = mix(${colour.oceanNight}, ${colour.oceanDay}, day);
  float3 landNight = mix(${colour.lowlandNight}, ${colour.highlandNight}, height);
  float3 landDay = mix(${colour.lowlandDay}, ${colour.highlandDay}, height);
  float3 c = mix(ocean, mix(landNight, landDay, day), isLand);

  float lit = lights.eval(uv * float2(${pictureSize.ground.join('.0, ')}.0)).r;
  float glow = cityGlow.eval(uv * float2(${pictureSize.glow.join('.0, ')}.0)).r * 1.6;
  c += ${colour.cityLights} * (pow(lit, 0.85) * 1.35 + glow * 0.6) * (1.0 - day);

  // Darker towards the edge, then a thin band of air on top.
  c *= mix(0.6, 1.0, pow(z, 0.45));
  c += mix(${colour.airNight}, ${colour.airDay}, day) * pow(1.0 - z, 3.2) * mix(0.34, 0.9, day);
  c = min(c, float3(1.0));

  float edge = smoothstep(1.0, 1.0 - 0.75 / radius, d);
  return half4(half3(mix(haloColour * halo, c, edge)), half(mix(halo, 1.0, edge)));
}`;

/** Null only if the shader has a mistake in it. */
export function makeEarth() {
  const earthEffect = Skia.RuntimeEffect.Make(source);
  if (!earthEffect) throw new Error('The globe shader did not compile');
  return earthEffect;
}
