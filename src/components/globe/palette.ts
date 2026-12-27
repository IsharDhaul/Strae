// The colours of the Earth itself, from the mock's globe. They belong to this one picture, like the
// colours in a photograph, so they are here and not with the app's tokens in constants/colors.ts.
// Red, green, blue, each from 0 to 255.

type Rgb = [number, number, number];

export const earth = {
  oceanNight: [16, 22, 30],
  oceanDay: [44, 70, 96],
  lowlandNight: [30, 38, 49],
  highlandNight: [62, 73, 88],
  lowlandDay: [84, 98, 108],
  highlandDay: [184, 180, 166],
  cityLights: [255, 233, 196],
  /** The air just inside the edge, and the glow just outside it */
  airNight: [70, 100, 130],
  airDay: [170, 202, 224],
  glowNight: [96, 132, 160],
  glowDay: [176, 206, 224],
} satisfies Record<string, Rgb>;

export const pins = {
  light: '#fff6e2',
  /** Fades out from the middle of a light */
  lightGlow: ['rgba(255, 238, 205, 0.55)', 'rgba(255, 238, 205, 0)'],
  labelShadow: 'rgba(8, 11, 15, 0.9)',
};

/** Written the way the shader wants it. */
export function shaderColour([red, green, blue]: Rgb): string {
  return `float3(${(red / 255).toFixed(4)}, ${(green / 255).toFixed(4)}, ${(blue / 255).toFixed(4)})`;
}
