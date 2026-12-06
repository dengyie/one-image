// Checked awesome-ui v3.19.0 registry (284 components): only #219/#220/#235/#236 backdrops exist; custom WebGL shader backdrop.
import React, { useRef } from 'react'
import { useShaderBackdrop, type ShaderBackdropProps } from './use-shader-backdrop'

export type ObsidianMeshBackdropProps = ShaderBackdropProps

const OBSIDIAN_MESH_FRAG = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_pointer;
uniform float u_dark;

float hash21(vec2 p) {
  p = fract(p * vec2(419.2, 371.9));
  p += dot(p, p + 19.37);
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

float silkHeight(vec2 p, vec2 m, float t, float ptr) {
  float w1 = sin(p.x * 2.2 + cos(p.y * 1.7 + t * 0.45) * 1.45 + t * 0.25);
  float w2 = cos(p.y * 2.6 - sin(p.x * 2.1 - t * 0.38) * 1.35 - t * 0.22);
  float w3 = sin((p.x * 0.72 - p.y * 0.68) * 3.8 + w1 * 1.15);
  float n = noise2(p * 1.9 + vec2(t * 0.16, -t * 0.12)) - 0.5;
  vec2 rel = p - m;
  float ripple = exp(-dot(rel, rel) * 4.5) * (0.32 + 0.48 * ptr);
  return w1 * 0.46 + w2 * 0.38 + w3 * 0.24 + n * 0.22 + ripple;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
  float t = u_time * 0.48;

  // Compute 3D silk fold normal for rich sculpted dark valleys & metallic highlights
  float eps = 0.014;
  float h0 = silkHeight(p, m, t, u_pointer);
  float hx = silkHeight(p + vec2(eps, 0.0), m, t, u_pointer);
  float hy = silkHeight(p + vec2(0.0, eps), m, t, u_pointer);
  vec3 N = normalize(vec3((h0 - hx) / eps * 0.36, (h0 - hy) / eps * 0.36, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(0.55, 0.68, 0.52));
  vec3 L2 = normalize(vec3(-0.62, -0.45, 0.64));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float specGold = pow(max(dot(N, H1), 0.0), 22.0);
  float specEdge = pow(max(dot(N, H2), 0.0), 14.0);
  float foldRim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 1.85);
  float crestMask = smoothstep(-0.15, 0.85, h0);

  // Orbiting chromatic pockets warped along the silk surface normal
  vec2 pw = p + N.xy * 0.28;
  vec2 cGold = vec2(-0.48 + 0.22 * sin(t * 0.52), 0.28 + 0.16 * cos(t * 0.43));
  vec2 cEmerald = vec2(0.50 + 0.20 * cos(t * 0.46), -0.24 + 0.18 * sin(t * 0.55));
  vec2 cRose = vec2(0.22 + 0.25 * sin(t * 0.39 + 1.5), 0.34 + 0.16 * sin(t * 0.48));
  vec2 cIndigo = vec2(-0.30 + 0.22 * cos(t * 0.42 + 2.2), -0.34 + 0.18 * cos(t * 0.49));

  float kGold = exp(-dot(pw - cGold, pw - cGold) * 3.1);
  float kEmerald = exp(-dot(pw - cEmerald, pw - cEmerald) * 3.2);
  float kRose = exp(-dot(pw - cRose, pw - cRose) * 3.6);
  float kIndigo = exp(-dot(pw - cIndigo, pw - cIndigo) * 3.4);

  // Night luxury obsidian silk: deep void troughs + molten gold specular ridges + emerald/garnet accents
  vec3 nightObsidian = vec3(0.024, 0.024, 0.032);
  vec3 nightAccent = nightObsidian
                   + vec3(0.68, 0.36, 0.06) * kGold * (0.45 + 0.75 * crestMask)
                   + vec3(0.04, 0.44, 0.32) * kEmerald * (0.45 + 0.65 * crestMask)
                   + vec3(0.52, 0.10, 0.28) * kRose * 0.55
                   + vec3(0.12, 0.22, 0.56) * kIndigo * 0.50;
  vec3 nightCol = mix(nightObsidian, nightAccent, 0.38 + 0.62 * crestMask);
  nightCol += vec3(1.00, 0.80, 0.34) * specGold * (0.58 + 0.55 * kGold);
  nightCol += vec3(0.24, 0.92, 0.68) * specEdge * (0.34 + 0.45 * kEmerald);
  nightCol += vec3(0.96, 0.72, 0.30) * foldRim * 0.36;
  float nightVignette = smoothstep(1.38, 0.22, length(p * vec2(0.84, 1.0)));
  nightCol *= mix(0.62, 1.04, nightVignette);

  // Day champagne satin gallery: crisp alabaster folds + sunlit apricot-gold, sage, and rose silk ridges
  vec3 dayCream = vec3(0.965, 0.955, 0.933);
  vec3 dayTint = dayCream;
  dayTint = mix(dayTint, vec3(0.98, 0.80, 0.42), clamp(kGold * 0.72 * (0.5 + 0.5 * crestMask), 0.0, 0.72));
  dayTint = mix(dayTint, vec3(0.52, 0.88, 0.74), clamp(kEmerald * 0.64, 0.0, 0.62));
  dayTint = mix(dayTint, vec3(0.96, 0.68, 0.78), clamp(kRose * 0.56, 0.0, 0.54));
  dayTint = mix(dayTint, vec3(0.66, 0.80, 0.98), clamp(kIndigo * 0.54, 0.0, 0.52));
  dayTint = mix(dayTint, vec3(0.88, 0.84, 0.78), (1.0 - crestMask) * 0.18);
  dayTint += vec3(0.16, 0.14, 0.10) * specGold * 0.45;
  dayTint += vec3(0.08, 0.07, 0.05) * foldRim * 0.42;

  vec3 col = mix(dayTint, nightCol, u_dark);
  float dither = (hash21(gl_FragCoord.xy + fract(u_time) * 31.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`

export const ObsidianMeshBackdrop: React.FC<ObsidianMeshBackdropProps> = ({
  isDark,
  speed = 1.0,
  interactive = true,
  className = '',
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useShaderBackdrop(canvasRef, {
    fragmentShader: OBSIDIAN_MESH_FRAG,
    isDark,
    speed,
    interactive,
    initialTime: 18.0,
  })

  return (
    <canvas
      ref={canvasRef}
      data-backdrop="obsidian-mesh"
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none w-full h-full z-0 ${className}`}
      style={{
        background: isDark
          ? 'radial-gradient(ellipse at 25% 30%, #78350f 0%, #064e3b 48%, #07070a 100%)'
          : 'radial-gradient(ellipse at 25% 30%, #fef3c7 0%, #d1fae5 50%, #f6f4ef 100%)',
        ...style,
      }}
    />
  )
}

export default ObsidianMeshBackdrop
