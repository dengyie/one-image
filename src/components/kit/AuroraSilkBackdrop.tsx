// Checked awesome-ui v3.19.0 registry (284 components): only #219/#220/#235/#236 backdrops exist; custom WebGL shader backdrop.
import React, { useRef } from 'react'
import { useShaderBackdrop, type ShaderBackdropProps } from './use-shader-backdrop'

export type AuroraSilkBackdropProps = ShaderBackdropProps

const AURORA_SILK_FRAG = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_pointer;
uniform float u_dark;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * noise2(p);
    p = rot * p * 2.04 + vec2(13.7, 29.3);
    amp *= 0.5;
  }
  return v;
}

float silkCurtain(vec2 p, float t, float shift, float freq, float sharp) {
  float w1 = fbm(p * vec2(1.4, 0.9) + vec2(t * 0.14 + shift, -t * 0.10));
  float w2 = fbm(p * 2.2 + vec2(w1 * 2.4, t * 0.18 - shift));
  float coord = p.y * 0.95 - p.x * 0.52 + (w1 - 0.5) * 1.15 + (w2 - 0.5) * 0.52 + shift;
  float wave = cos(coord * freq);
  float core = pow(clamp(wave * 0.5 + 0.5, 0.0, 1.0), sharp);
  float shimmer = 0.78 + 0.22 * sin(p.x * 16.0 + w2 * 9.0 + t * 0.9);
  return core * shimmer;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);

  vec2 toMouse = p - m;
  float mDist = dot(toMouse, toMouse);
  float wind = exp(-mDist * 3.4) * (0.22 + 0.36 * u_pointer);
  vec2 pDeflect = p + vec2(-toMouse.y, toMouse.x) * wind * 0.22 + toMouse * wind * 0.08;
  float t = u_time * 0.52;

  float mist = fbm(pDeflect * 1.5 + vec2(t * 0.06, -t * 0.04));
  float c1 = silkCurtain(pDeflect, t, -0.35, 3.6, 5.5);
  float c2 = silkCurtain(pDeflect * vec2(1.06, 0.94), t * 1.12, 0.42, 4.3, 6.2);
  float c3 = silkCurtain(pDeflect * vec2(0.92, 1.08), t * 0.86, 1.15, 3.2, 4.8);
  float cursorGlow = exp(-mDist * 4.8) * (0.14 + 0.36 * u_pointer);

  // Fade ribbons gently under lower-center helper caption to preserve text readability
  float lowerMask = smoothstep(-0.48, -0.15, p.y) * 0.25 + 0.75;

  // Night palette: deep arctic obsidian + saturated aurora ribbons (soft-shoulder tone map prevents white blowout)
  vec3 nightSky = mix(vec3(0.018, 0.025, 0.056), vec3(0.032, 0.060, 0.115), mist);
  vec3 aurora = vec3(0.04, 0.88, 0.62) * c1 * 0.62
              + vec3(0.10, 0.72, 0.96) * c2 * 0.56
              + vec3(0.68, 0.32, 0.96) * c3 * 0.52
              + vec3(0.94, 0.44, 0.84) * pow(c1 * c2, 0.75) * 0.44
              + vec3(0.18, 0.90, 0.78) * cursorGlow * 0.26;
  aurora *= lowerMask;
  aurora = aurora / (1.0 + aurora * 0.48);
  vec3 nightCol = nightSky + aurora;
  float nightVignette = smoothstep(1.38, 0.22, length(p * vec2(0.82, 1.0)));
  nightCol *= mix(0.62, 1.03, nightVignette);

  // Day palette: luminous ivory-stone studio + sculptural opalescent silk folds
  vec3 dayPaper = mix(vec3(0.968, 0.960, 0.941), vec3(0.922, 0.948, 0.944), mist * 0.85);
  vec3 dayCol = dayPaper;
  dayCol = mix(dayCol, vec3(0.22, 0.82, 0.66), clamp(c1 * 0.44, 0.0, 0.52));
  dayCol = mix(dayCol, vec3(0.26, 0.68, 0.95), clamp(c2 * 0.42, 0.0, 0.48));
  dayCol = mix(dayCol, vec3(0.68, 0.44, 0.94), clamp(c3 * 0.38, 0.0, 0.44));
  dayCol = mix(dayCol, vec3(0.95, 0.56, 0.76), clamp(c1 * c2 * 0.65, 0.0, 0.38));
  dayCol += vec3(0.06, 0.08, 0.08) * cursorGlow * 0.32;

  vec3 col = mix(dayCol, nightCol, u_dark);
  float dither = (hash21(gl_FragCoord.xy + fract(u_time) * 19.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`

export const AuroraSilkBackdrop: React.FC<AuroraSilkBackdropProps> = ({
  isDark,
  speed = 1.0,
  interactive = true,
  className = '',
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useShaderBackdrop(canvasRef, {
    fragmentShader: AURORA_SILK_FRAG,
    isDark,
    speed,
    interactive,
    initialTime: 14.0,
  })

  return (
    <canvas
      ref={canvasRef}
      data-backdrop="aurora-silk"
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none w-full h-full z-0 ${className}`}
      style={{
        background: isDark
          ? 'radial-gradient(ellipse at 30% 45%, #064e3b 0%, #091326 48%, #040812 100%)'
          : 'radial-gradient(ellipse at 35% 40%, #d1fae5 0%, #ede9fe 48%, #f6f4ef 100%)',
        ...style,
      }}
    />
  )
}

export default AuroraSilkBackdrop
