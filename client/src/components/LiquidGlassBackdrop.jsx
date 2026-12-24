import React, { useEffect, useRef } from 'react';

const VERT_SHADER = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

// Flowing organic orange, silver, and pearl-white (or obsidian/silver/orange in dark mode) WebGL liquid shader
const FRAG_SHADER = `
  precision mediump float;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_dark;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 1.9 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res.xy;
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

    vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
    float distMouse = length(p - m);
    float pointerRipple = exp(-distMouse * 2.8) * 0.14;

    float t = u_time * 0.18;
    vec2 q = vec2(fbm(p * 1.6 + vec2(t, -t * 0.6)), fbm(p * 1.6 + vec2(-t * 0.5, t * 0.9)));
    vec2 r = vec2(fbm(p * 2.1 + 1.4 * q + vec2(1.7, 9.2) + t * 0.4 + pointerRipple), fbm(p * 2.1 + 1.4 * q + vec2(8.3, 2.8) - t * 0.35));
    float f = fbm(p * 1.55 + r * 1.15);

    // Silk-smooth flowing diagonal liquid ribbon bands (~68% pearl/silver, ~32% sculpted orange waves)
    float ribbon1 = smoothstep(0.52, 0.92, sin((p.x * 1.85 + p.y * 1.15 + r.x * 2.0 + t * 0.6)) * 0.5 + 0.5);
    float ribbon2 = smoothstep(0.38, 0.82, cos((p.x * 1.35 - p.y * 1.75 + r.y * 1.9 - t * 0.45)) * 0.5 + 0.5);
    float caustic = pow(smoothstep(0.48, 0.92, f), 2.2);

    vec3 pearl = mix(vec3(0.986, 0.988, 0.994), vec3(0.905, 0.922, 0.955), smoothstep(0.15, 0.85, f));
    vec3 silver = vec3(0.835, 0.86, 0.91);
    vec3 vibrantOrange = vec3(0.918, 0.345, 0.047); // #ea580c
    vec3 warmAmber = vec3(0.985, 0.62, 0.33);

    vec3 lightCol = mix(pearl, silver, ribbon2 * 0.54);
    lightCol = mix(lightCol, warmAmber, ribbon1 * 0.46);
    lightCol = mix(lightCol, vibrantOrange, smoothstep(0.62, 0.96, ribbon1 * 0.82 + caustic * 0.28) * 0.72);
    lightCol += vec3(1.0, 0.995, 0.985) * pow(caustic, 1.4) * 0.2;
    lightCol += vec3(1.0, 0.92, 0.84) * pointerRipple * 0.72;

    // Dark mode obsidian titanium + liquid silver + warm glowing orange glass waves
    vec3 obsidian = mix(vec3(0.042, 0.048, 0.072), vec3(0.115, 0.13, 0.175), smoothstep(0.2, 0.85, f));
    vec3 darkSilver = vec3(0.30, 0.33, 0.41);
    vec3 darkCol = mix(obsidian, darkSilver, ribbon2 * 0.42);
    darkCol = mix(darkCol, vibrantOrange * 0.92, ribbon1 * 0.52);
    darkCol = mix(darkCol, warmAmber, smoothstep(0.64, 0.98, ribbon1 + caustic * 0.38) * 0.46);
    darkCol += vec3(1.0, 0.58, 0.28) * pointerRipple * 0.65;

    vec3 finalCol = mix(lightCol, darkCol, u_dark);
    gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
  }
`;

const INTERACTIVE_SELECTOR = [
  '.stic-card',
  '.dashboard-hero-card',
  '.dashboard-treasury-card',
  '.dashboard-op-card',
  '.dashboard-dept-card',
  '.dashboard-quick-btn',
  '.home-hero-shell',
  '.home-achievement-card',
  '.home-event-card',
  '.home-outcome-card',
  '.home-spotlight-card',
  '.home-bottom-handoff',
  '.showcase-carousel-shell',
  '.showcase-carousel-card',
  '.split-login-card',
  '.top-header',
  '.modal-card',
  '.btn-primary',
  '.stic-ai-chat-panel'
].join(',');

/**
 * Apple iOS 26 Liquid Glass Backdrop:
 * 1) Real-time WebGL flowing orange, silver & pearl-white liquid wallpaper
 * 2) Hidden SVG optical refraction displacement filter (#ios26-liquid-refract)
 * 3) Live mouse specular tracking (--gx, --gy on glass elements + shader u_mouse)
 */
export default function LiquidGlassBackdrop({ theme = 'light' }) {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0.5, y: 0.45, targetX: 0.5, targetY: 0.45 });
  const themeRef = useRef(theme);
  themeRef.current = theme;

  // Global lightweight pointer specular reflection tracker
  useEffect(() => {
    let rafId = null;
    let lastEvent = null;

    const flushPointer = () => {
      rafId = null;
      if (!lastEvent) return;
      const e = lastEvent;
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      mouseRef.current.targetX = e.clientX / vw;
      mouseRef.current.targetY = 1.0 - e.clientY / vh;

      const card = e.target?.closest?.(INTERACTIVE_SELECTOR);
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--gx', `${Math.round(e.clientX - rect.left)}px`);
        card.style.setProperty('--gy', `${Math.round(e.clientY - rect.top)}px`);
      }
    };

    const onPointerMove = (e) => {
      lastEvent = e;
      if (!rafId) rafId = requestAnimationFrame(flushPointer);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // WebGL Fluid Shader Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });
    if (!gl) return undefined;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vs || !fs) return undefined;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return undefined;

    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const locPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const locRes = gl.getUniformLocation(prog, 'u_res');
    const locTime = gl.getUniformLocation(prog, 'u_time');
    const locMouse = gl.getUniformLocation(prog, 'u_mouse');
    const locDark = gl.getUniformLocation(prog, 'u_dark');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr * 0.65));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr * 0.65));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frameId = null;

    const drawSingle = (now) => {
      const m = mouseRef.current;
      m.x += (m.targetX - m.x) * 0.08;
      m.y += (m.targetY - m.y) * 0.08;

      gl.uniform2f(locRes, canvas.width, canvas.height);
      gl.uniform1f(locTime, reduceMotion ? 2.4 : (now - start) / 1000);
      gl.uniform2f(locMouse, m.x, m.y);
      gl.uniform1f(locDark, themeRef.current === 'dark' ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const renderFrame = (now) => {
      const isPaused = document.documentElement.getAttribute('data-static-backdrop') === 'true';
      drawSingle(now);

      if (!reduceMotion && !isPaused) {
        frameId = requestAnimationFrame(renderFrame);
      } else {
        frameId = null;
      }
    };

    frameId = requestAnimationFrame(renderFrame);

    // Watch attribute so pausing/resuming backdrop (e.g., while editing A4 documents) is seamless
    const mo = new MutationObserver(() => {
      const isPaused = document.documentElement.getAttribute('data-static-backdrop') === 'true';
      if (isPaused) {
        drawSingle(performance.now());
      } else if (!reduceMotion && !frameId) {
        frameId = requestAnimationFrame(renderFrame);
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-static-backdrop', 'data-theme'] });

    return () => {
      mo.disconnect();
      window.removeEventListener('resize', resize);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div className="liquid-glass-backdrop" aria-hidden="true">
      {/* SVG Fallback + Optical Lens Refraction Displacement Filter */}
      <svg className="liquid-refract-defs" width="0" height="0" aria-hidden="true">
        <defs>
          <filter id="ios26-liquid-refract" x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.014 0.019" numOctaves="2" seed="11" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2.6" result="smoothNoise" />
            <feDisplacementMap in="SourceGraphic" in2="smoothNoise" scale="16" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {/* CSS/SVG Fallback Gradient Wallpaper */}
      <div className="liquid-fallback-wallpaper" />

      {/* Real-time WebGL Abstract Orange, Silver & Pearl-White Liquid Wallpaper */}
      <canvas ref={canvasRef} className="liquid-webgl-canvas" />
    </div>
  );
}
