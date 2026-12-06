import { useEffect, useRef } from 'react'

export interface ShaderBackdropProps {
  /** Whether Night darkroom theme is active (`false` = Daylight studio). */
  isDark: boolean
  /** Time speed multiplier, default 1.0. */
  speed?: number
  /** Whether the shader responds smoothly to pointer movement. */
  interactive?: boolean
  className?: string
  style?: React.CSSProperties
}

export interface UseShaderBackdropOptions {
  fragmentShader: string
  isDark: boolean
  speed?: number
  interactive?: boolean
  initialTime?: number
  resolutionScale?: number
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

/**
 * Shared WebGL1 fullscreen GLSL fragment backdrop driver with smooth Day/Night
 * theme interpolation (`u_dark`), damped pointer tracking (`u_mouse`, `u_pointer`),
 * context-loss recovery, reduced-motion support, and clean disposal.
 */
export function useShaderBackdrop(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  {
    fragmentShader,
    isDark,
    speed = 1.0,
    interactive = true,
    initialTime = 12.0,
    resolutionScale = 0.75,
  }: UseShaderBackdropOptions,
): void {
  const isDarkRef = useRef(isDark)
  const triggerRedrawRef = useRef<(() => void) | null>(null)
  isDarkRef.current = isDark

  useEffect(() => {
    triggerRedrawRef.current?.()
  }, [isDark])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    })
    if (!gl) return

    let disposed = false
    let contextLost = false
    let prog: WebGLProgram | null = null
    let vs: WebGLShader | null = null
    let fs: WebGLShader | null = null
    let buf: WebGLBuffer | null = null

    let uRes: WebGLUniformLocation | null = null
    let uTime: WebGLUniformLocation | null = null
    let uMouse: WebGLUniformLocation | null = null
    let uPointer: WebGLUniformLocation | null = null
    let uDark: WebGLUniformLocation | null = null

    let raf = 0
    let simTime = initialTime
    let darkMix = isDarkRef.current ? 1.0 : 0.0
    let lastNow = performance.now()
    let hasPointer = false
    let pointerMix = 0.0
    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 }

    const reducedQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : { matches: false }

    const compile = (type: number, src: string): WebGLShader | null => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error'
        console.error('[ShaderBackdrop]', info)
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const cleanupGpu = () => {
      if (buf) {
        gl.deleteBuffer(buf)
        buf = null
      }
      if (prog) {
        if (vs) gl.deleteShader(vs)
        if (fs) gl.deleteShader(fs)
        gl.deleteProgram(prog)
        prog = null
      }
      vs = null
      fs = null
    }

    const resize = () => {
      if (!canvas || !gl || contextLost) return
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
      const scale = Math.min(dpr, 2) * resolutionScale
      const w = Math.max(1, Math.round(window.innerWidth * scale))
      const h = Math.max(1, Math.round(window.innerHeight * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    const initPipeline = (): boolean => {
      cleanupGpu()
      vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER)
      fs = compile(gl.FRAGMENT_SHADER, fragmentShader)
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs)
        if (fs) gl.deleteShader(fs)
        vs = null
        fs = null
        return false
      }

      prog = gl.createProgram()
      if (!prog) return false
      gl.attachShader(prog, vs)
      gl.attachShader(prog, fs)
      gl.linkProgram(prog)

      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog) || 'Unknown program link error'
        console.error('[ShaderBackdrop]', info)
        cleanupGpu()
        return false
      }

      gl.useProgram(prog)
      buf = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)

      const aPos = gl.getAttribLocation(prog, 'a_pos')
      gl.enableVertexAttribArray(aPos)
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

      uRes = gl.getUniformLocation(prog, 'u_res')
      uTime = gl.getUniformLocation(prog, 'u_time')
      uMouse = gl.getUniformLocation(prog, 'u_mouse')
      uPointer = gl.getUniformLocation(prog, 'u_pointer')
      uDark = gl.getUniformLocation(prog, 'u_dark')

      resize()
      return true
    }

    const drawFrame = (instantTheme: boolean) => {
      if (disposed || contextLost || !prog) return
      const targetDark = isDarkRef.current ? 1.0 : 0.0
      if (instantTheme) {
        darkMix = targetDark
      } else {
        darkMix += (targetDark - darkMix) * 0.1
        if (Math.abs(targetDark - darkMix) < 0.002) darkMix = targetDark
      }

      if (!hasPointer) {
        mouse.tx = 0.5 + 0.14 * Math.sin(simTime * 0.28)
        mouse.ty = 0.5 + 0.11 * Math.cos(simTime * 0.21)
      }
      mouse.x += (mouse.tx - mouse.x) * 0.06
      mouse.y += (mouse.ty - mouse.y) * 0.06

      const targetPtr = hasPointer && interactive ? 1.0 : 0.0
      pointerMix += (targetPtr - pointerMix) * 0.08

      gl.useProgram(prog)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, simTime)
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.uniform1f(uPointer, pointerMix)
      gl.uniform1f(uDark, darkMix)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    const loop = (now: number) => {
      if (disposed || contextLost) return
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000))
      lastNow = now
      simTime += dt * speed
      drawFrame(false)
    }

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }

    const startLoop = () => {
      stopLoop()
      if (disposed || contextLost || !prog) return
      lastNow = performance.now()
      if (reducedQuery.matches) {
        drawFrame(true)
      } else {
        raf = requestAnimationFrame(loop)
      }
    }

    triggerRedrawRef.current = () => {
      if (reducedQuery.matches) {
        drawFrame(true)
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      mouse.tx = Math.min(1, Math.max(0, e.clientX / w))
      mouse.ty = Math.min(1, Math.max(0, 1 - e.clientY / h))
      if (!hasPointer) {
        mouse.x = mouse.tx
        mouse.y = mouse.ty
      }
      hasPointer = true
    }

    const onPointerLeave = () => {
      hasPointer = false
    }

    const onResize = () => {
      resize()
      if (reducedQuery.matches) drawFrame(true)
    }

    const onVisibility = () => {
      if (document.hidden) stopLoop()
      else startLoop()
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      contextLost = true
      stopLoop()
    }

    const onContextRestored = () => {
      contextLost = false
      if (initPipeline()) {
        startLoop()
      }
    }

    if (!initPipeline()) {
      return
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)

    startLoop()

    return () => {
      disposed = true
      triggerRedrawRef.current = null
      stopLoop()
      window.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      cleanupGpu()
    }
  }, [canvasRef, fragmentShader, speed, interactive, initialTime, resolutionScale])
}
