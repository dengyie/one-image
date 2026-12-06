// Checked awesome-ui v3.19.0 registry (284 components): only #219/#220/#235/#236 backdrops exist; custom WebGL shader backdrop.
import React, { useRef } from 'react'
import { useShaderBackdrop, type ShaderBackdropProps } from './use-shader-backdrop'

export type NebulaFlowBackdropProps = ShaderBackdropProps

const NEBULA_FLOW_FRAG = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_pointer;
uniform float u_dark;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 a = fract(p.xyx * vec3(123.34, 234.34, 345.65));
  a += dot(a, a + 34.45);
  return fract(vec2(a.x * a.y, a.y * a.z));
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
    p = rot * p * 2.03 + vec2(9.2, 5.7);
    amp *= 0.5;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  float weight = 1.0;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);
    n = n * n * weight;
    weight = clamp(n * 1.7, 0.0, 1.0);
    v += n * amp;
    p = rot * p * 2.15 + vec2(4.3, 11.1);
    amp *= 0.5;
  }
  return v;
}

float starLayer(vec2 uv, float scale, float t) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  vec2 rnd = hash22(id);
  vec2 pos = (rnd - 0.5) * 0.68;
  float d = length(gv - pos);
  float twinkle = 0.62 + 0.38 * sin(t * (1.8 + rnd.x * 2.4) + rnd.y * 6.2831);
  float core = smoothstep(0.085, 0.0, d) * twinkle;
  float flareX = exp(-abs(gv.y - pos.y) * 44.0) * exp(-abs(gv.x - pos.x) * 14.0);
  float flareY = exp(-abs(gv.x - pos.x) * 44.0) * exp(-abs(gv.y - pos.y) * 14.0);
  float brightMask = step(0.84, rnd.x);
  return core * (0.45 + 0.85 * rnd.y) + (flareX + flareY) * 0.36 * brightMask * twinkle;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
  float t = u_time * 0.36;

  // Gravitational vortex deflection around cursor
  vec2 rel = p - m;
  float distSq = dot(rel, rel);
  float vortex = exp(-distSq * 3.6) * (0.45 + 0.68 * u_pointer);
  float ang = vortex * 1.15;
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 pFlow = m + mat2(cs, -sn, sn, cs) * rel;

  vec2 q = vec2(
    fbm(pFlow * 1.45 + vec2(t * 0.18, -t * 0.12)),
    fbm(pFlow * 1.45 + vec2(5.2 - t * 0.14, 1.3 + t * 0.15))
  );
  float cloud = fbm(pFlow * 1.7 + q * 1.85);
  float filaments = ridgedFbm(pFlow * 2.05 + q * 1.55 + vec2(t * 0.1, 0.0));
  float secondaryFil = ridgedFbm(pFlow * 2.9 - q * 1.2 + vec2(0.0, -t * 0.14));

  float stars = starLayer(pFlow + vec2(t * 0.015, 0.0), 7.5, u_time * 0.9) * 0.85
              + starLayer(pFlow * 1.3 - vec2(0.0, t * 0.02), 14.0, u_time * 1.1) * 0.55;

  // Night cosmic nebula: obsidian space + indigo cloud + cyan/magenta filaments + starlight
  vec3 nightBg = vec3(0.015, 0.022, 0.052);
  vec3 nCloud = mix(vec3(0.05, 0.10, 0.24), vec3(0.20, 0.08, 0.36), clamp(q.x * 1.2, 0.0, 1.0));
  vec3 nightCol = mix(nightBg, nCloud, smoothstep(0.22, 0.84, cloud) * 0.72);
  nightCol += vec3(0.12, 0.82, 0.96) * pow(filaments, 1.75) * 0.74;
  nightCol += vec3(0.76, 0.36, 0.98) * pow(secondaryFil, 2.0) * 0.62;
  nightCol += vec3(0.95, 0.56, 0.32) * pow(filaments * secondaryFil, 1.5) * 0.42;
  nightCol += vec3(0.45, 0.92, 1.0) * vortex * 0.18;
  nightCol += vec3(0.92, 0.96, 1.0) * stars * 0.88;
  float nightVignette = smoothstep(1.36, 0.25, length(p * vec2(0.84, 1.0)));
  nightCol *= mix(0.66, 1.04, nightVignette);

  // Day celestial watercolor ink: warm sunlit ivory + azure/teal/amethyst filaments + warm gold dust
  vec3 dayPaper = mix(vec3(0.965, 0.957, 0.937), vec3(0.915, 0.938, 0.965), smoothstep(0.25, 0.85, cloud) * 0.75);
  vec3 dayCol = dayPaper;
  dayCol = mix(dayCol, vec3(0.20, 0.66, 0.88), clamp(pow(filaments, 1.65) * 0.58, 0.0, 0.62));
  dayCol = mix(dayCol, vec3(0.58, 0.38, 0.88), clamp(pow(secondaryFil, 1.85) * 0.48, 0.0, 0.52));
  dayCol = mix(dayCol, vec3(0.14, 0.74, 0.64), clamp(filaments * secondaryFil * 0.72, 0.0, 0.48));
  dayCol += vec3(0.98, 0.84, 0.52) * stars * 0.22;

  vec3 col = mix(dayCol, nightCol, u_dark);
  float dither = (hash21(gl_FragCoord.xy + fract(u_time) * 23.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`

export const NebulaFlowBackdrop: React.FC<NebulaFlowBackdropProps> = ({
  isDark,
  speed = 1.0,
  interactive = true,
  className = '',
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useShaderBackdrop(canvasRef, {
    fragmentShader: NEBULA_FLOW_FRAG,
    isDark,
    speed,
    interactive,
    initialTime: 22.0,
  })

  return (
    <canvas
      ref={canvasRef}
      data-backdrop="nebula-flow"
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none w-full h-full z-0 ${className}`}
      style={{
        background: isDark
          ? 'radial-gradient(ellipse at 55% 40%, #1e1b4b 0%, #09152b 48%, #04060d 100%)'
          : 'radial-gradient(ellipse at 55% 40%, #dbeafe 0%, #ede9fe 48%, #f6f4ef 100%)',
        ...style,
      }}
    />
  )
}

export default NebulaFlowBackdrop
