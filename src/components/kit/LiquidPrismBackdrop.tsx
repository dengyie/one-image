// Checked awesome-ui v3.19.0 registry (284 components): only #219/#220/#235/#236 backdrops exist; custom WebGL shader backdrop.
import React, { useRef } from 'react'
import { useShaderBackdrop, type ShaderBackdropProps } from './use-shader-backdrop'

export type LiquidPrismBackdropProps = ShaderBackdropProps

const LIQUID_PRISM_FRAG = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_pointer;
uniform float u_dark;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec3 prismSpectrum(float x) {
  return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67)));
}

float glassHeight(vec2 p, vec2 m, float t, float ptr) {
  float h = 0.0;
  h += 0.38 * sin(p.x * 2.7 + sin(p.y * 1.9 + t * 0.52) * 1.35 + t * 0.38);
  h += 0.28 * cos(p.y * 3.1 - sin(p.x * 2.2 - t * 0.44) * 1.25 + t * 0.31);
  h += 0.18 * sin((p.x + p.y) * 4.4 + cos((p.x - p.y) * 2.6 + t * 0.65));
  h += 0.11 * sin(p.x * 7.2 - p.y * 5.6 + t * 0.85);

  vec2 d = p - m;
  float r = length(d);
  float dome = exp(-r * r * 5.2) * (0.42 + 0.55 * ptr);
  float ring = cos(r * 14.0 - t * 2.2) * exp(-r * r * 3.6) * (0.14 + 0.24 * ptr);
  return h + dome + ring;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
  float t = u_time * 0.62;

  float eps = 0.012;
  float h0 = glassHeight(p, m, t, u_pointer);
  float hx = glassHeight(p + vec2(eps, 0.0), m, t, u_pointer);
  float hy = glassHeight(p + vec2(0.0, eps), m, t, u_pointer);

  vec3 N = normalize(vec3((h0 - hx) / eps * 0.34, (h0 - hy) / eps * 0.34, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Chromatic dispersion across refracted surface normal
  float phaseBase = h0 * 0.42 + N.x * 0.48 + N.y * 0.36 + t * 0.06;
  float dispShift = length(N.xy) * 0.22;
  float rSpec = prismSpectrum(phaseBase - dispShift).r;
  float gSpec = prismSpectrum(phaseBase).g;
  float bSpec = prismSpectrum(phaseBase + dispShift).b;
  vec3 dispersed = vec3(rSpec, gSpec, bSpec);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);
  vec3 L1 = normalize(vec3(0.45, 0.62, 0.64));
  vec3 L2 = normalize(vec3(-0.62, -0.34, 0.70));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 34.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 20.0);
  float causticCrest = pow(clamp(1.0 - abs(sin(h0 * 3.1 + N.x * 2.2)), 0.0, 1.0), 6.0);

  // Night glass: dark obsidian mirror with luminous jewel prism caustics
  vec3 nightBase = vec3(0.022, 0.030, 0.056) + vec3(0.015, 0.045, 0.065) * clamp(h0 * 0.4 + 0.5, 0.0, 1.0);
  vec3 nightGlass = nightBase;
  nightGlass += dispersed * (0.28 + 0.65 * fresnel) * 0.76;
  nightGlass += dispersed * causticCrest * 0.48;
  nightGlass += vec3(0.84, 0.95, 1.0) * spec1 * 0.56;
  nightGlass += vec3(0.42, 0.90, 0.98) * spec2 * 0.26;
  float nightVignette = smoothstep(1.38, 0.25, length(p * vec2(0.85, 1.0)));
  nightGlass *= mix(0.68, 1.04, nightVignette);

  // Day crystal glass: luminous alabaster pearl with opalescent prism refractions
  vec3 dayBase = vec3(0.958, 0.952, 0.934);
  vec3 pastelPrism = mix(vec3(0.94, 0.95, 0.96), dispersed, 0.55);
  vec3 dayGlass = mix(dayBase, pastelPrism, 0.26 + 0.56 * fresnel);
  dayGlass = mix(dayGlass, dispersed * 0.92 + vec3(0.14), causticCrest * 0.34);
  dayGlass += vec3(1.0, 0.99, 0.97) * spec1 * 0.36;
  dayGlass += vec3(0.76, 0.92, 0.98) * spec2 * 0.14;

  vec3 col = mix(dayGlass, nightGlass, u_dark);
  float dither = (hash21(gl_FragCoord.xy + fract(u_time) * 13.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`

export const LiquidPrismBackdrop: React.FC<LiquidPrismBackdropProps> = ({
  isDark,
  speed = 1.0,
  interactive = true,
  className = '',
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useShaderBackdrop(canvasRef, {
    fragmentShader: LIQUID_PRISM_FRAG,
    isDark,
    speed,
    interactive,
    initialTime: 9.5,
  })

  return (
    <canvas
      ref={canvasRef}
      data-backdrop="liquid-prism"
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none w-full h-full z-0 ${className}`}
      style={{
        background: isDark
          ? 'linear-gradient(135deg, #070b14 0%, #102a43 45%, #3b1d5e 80%, #064e3b 100%)'
          : 'linear-gradient(135deg, #f6f4ef 0%, #e0f2fe 45%, #fce7f3 78%, #d1fae5 100%)',
        ...style,
      }}
    />
  )
}

export default LiquidPrismBackdrop
