import React, { useEffect, useRef, useState } from "react";
import geologyUrl from "./planet-surface.webp";
import { planetVertex, planetFragment } from "./planetMaterial.js";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const wrap = (angle) => angle % (Math.PI * 2);
const regions = {
  system: [-.33, .48],
  agents: [.38, .33],
  output: [-.23, -.36],
};

// Map the chosen point on the visible hemisphere into the texture's coordinate
// system once, then the shader tracks that landmark through subsequent rotation.
function landmark([x, y], yaw, pitch) {
  const z = Math.sqrt(1 - x*x - y*y);
  const tx = x*Math.cos(.24) + y*Math.sin(.24);
  const ty = -x*Math.sin(.24) + y*Math.cos(.24);
  const tz = ty*Math.sin(pitch) + z*Math.cos(pitch);
  return [
    tx*Math.cos(yaw) - tz*Math.sin(yaw),
    ty*Math.cos(pitch) - z*Math.sin(pitch),
    tx*Math.sin(yaw) + tz*Math.cos(yaw),
  ];
}

function createRenderer(gl) {
  const shaders = [];
  const program = gl.createProgram();
  let buffer, texture;
  const dispose = () => {
    gl.deleteBuffer(buffer || null);
    gl.deleteTexture(texture || null);
    gl.deleteProgram(program);
    shaders.forEach(shader => gl.deleteShader(shader));
  };
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, planetVertex], [gl.FRAGMENT_SHADER, planetFragment]]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const vertex = gl.getAttribLocation(program, "vertex");
    gl.enableVertexAttribArray(vertex);
    gl.vertexAttribPointer(vertex, 2, gl.FLOAT, false, 0, 0);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const resolution = gl.getUniformLocation(program, "resolution");
    const rotation = gl.getUniformLocation(program, "rotation");
    const look = gl.getUniformLocation(program, "look");
    const focus = gl.getUniformLocation(program, "focus");
    const pulse = gl.getUniformLocation(program, "pulse");
    return {
      dispose,
      load(image) {
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
      },
      draw(width, height, yaw, pitch, eyeX, eyeY, point, strength, phase) {
        gl.viewport(0, 0, width, height);
        gl.uniform2f(resolution, width, height);
        gl.uniform2f(rotation, yaw, pitch);
        gl.uniform2f(look, eyeX, eyeY);
        gl.uniform4f(focus, ...point, strength);
        gl.uniform1f(pulse, phase);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

// The status callout follows a point on the rotating body. When it crosses the
// horizon the projected anchor settles at the limb and stays visible to readers.
function publishPin(style, radius, yaw, pitch, eyeX, eyeY) {
  const x = .36 * Math.cos(yaw) + .925 * Math.sin(yaw);
  const z = -.36 * Math.sin(yaw) + .925 * Math.cos(yaw);
  const y = -.19 * Math.cos(pitch) + z * Math.sin(pitch);
  const cx = Math.cos(.24), sx = Math.sin(.24);
  const limit = z < 0 ? 1.2 : 1;
  const px = clamp((x * cx - y * sx) * limit, -.65, .65) + eyeX * .035;
  const py = clamp((-x * sx - y * cx) * limit, -.53, .53) - eyeY * .035;
  style.setProperty("--planet-pin-x", (px * radius).toFixed(2) + "px");
  style.setProperty("--planet-pin-y", (py * radius).toFixed(2) + "px");
}

export function HomePlanet({ paused = false, focusRegion = null }) {
  const canvasRef = useRef(null);
  const settings = useRef({ paused, focusRegion });
  const wake = useRef(null);
  const [renderer, setRenderer] = useState("loading");

  useEffect(() => {
    settings.current = { paused, focusRegion };
    wake.current?.();
  }, [paused, focusRegion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const shell = canvas.closest(".home-mode") || canvas.parentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl", {
      alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false,
    });
    if (!gl) { setRenderer("fallback"); return; }
    let gpu, ready = false, disposed = false, visible = true;
    let frame = 0, lastFrame = 0;
    let yaw = 0, pitch = -.03, speedX = 0, speedY = 0;
    let lookX = 0, lookY = 0, targetX = 0, targetY = 0;
    let grab = null, radius = 1;
    let activeRegion = null, focusPoint = [0, 0, 1], intensity = 0, phase = 0;
    let biasYaw = 0, biasPitch = 0;
    const automatic = () => !settings.current.paused && !motion.matches;
    const schedule = () => {
      if (!frame && ready && visible && !document.hidden) frame = requestAnimationFrame(render);
    };
    const resetMotion = () => {
      if (!automatic()) { targetX = lookX; targetY = lookY; speedX = speedY = 0; }
      lastFrame = 0;
      schedule();
    };
    wake.current = resetMotion;
    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const density = Math.min(window.devicePixelRatio || 1, 1.6, 1500 / Math.max(w, h, 1));
      canvas.width = Math.max(1, Math.round(w * density));
      canvas.height = Math.max(1, Math.round(h * density));
      radius = Math.min(w, h) * .38;
      schedule();
    };
    function render(now) {
      frame = 0;
      if (!ready || !visible || document.hidden) return;
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
      lastFrame = now;
      if (automatic()) {
        const follow = 1 - Math.exp(-5 * dt);
        lookX += (targetX - lookX) * follow;
        lookY += (targetY - lookY) * follow;
        if (!grab) {
          yaw = wrap(yaw + (.055 + speedX) * dt);
          pitch = clamp(pitch + speedY * dt, -1.22, 1.22);
          speedX *= Math.exp(-3 * dt);
          speedY *= Math.exp(-3 * dt);
        }
      }
      const region = settings.current.focusRegion;
      const target = regions[region];
      if (activeRegion !== region) {
        if (target) focusPoint = landmark(target, yaw + lookX*.115 + biasYaw, pitch - lookY*.10 + biasPitch);
        activeRegion = region;
        phase = 0;
      }
      if (automatic()) {
        const ease = 1 - Math.exp(-5.5 * dt);
        biasYaw += ((target?.[0] || 0) * -.32 - biasYaw) * ease;
        biasPitch += ((target?.[1] || 0) * -.20 - biasPitch) * ease;
        intensity += ((target ? 1 : 0) - intensity) * ease;
        if (target) phase = (phase + dt * .33) % 1;
      } else {
        intensity = target ? 1 : 0;
      }
      const viewYaw = yaw + lookX * .115 + biasYaw, viewPitch = pitch - lookY * .10 + biasPitch;
      gpu.draw(canvas.width, canvas.height, viewYaw, viewPitch, lookX, lookY,
        focusPoint, intensity, .5 - .5*Math.cos(phase*2*Math.PI));
      shell.style.setProperty("--planet-look-x", lookX.toFixed(4));
      shell.style.setProperty("--planet-look-y", (-lookY).toFixed(4));
      publishPin(shell.style, radius, viewYaw, viewPitch, lookX, lookY);
      if (automatic()) schedule();
    }
    const look = event => {
      if (!automatic() || event.pointerType === "touch") return;
      const rect = shell.getBoundingClientRect();
      targetX = clamp(2 * (event.clientX - rect.left) / rect.width - 1, -1, 1);
      targetY = clamp(1 - 2 * (event.clientY - rect.top) / rect.height, -1, 1);
      schedule();
    };
    const leave = () => { targetX = targetY = 0; };
    const down = event => {
      if (!ready || !event.isPrimary || event.button !== 0) return;
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
      speedX = speedY = 0;
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.dragging = "true";
    };
    const drag = event => {
      if (grab?.id !== event.pointerId) return;
      const sensitivity = 1.28 / Math.max(radius, 80);
      const dx = (event.clientX - grab.x) * sensitivity;
      const dy = -(event.clientY - grab.y) * sensitivity;
      yaw = wrap(yaw + dx);
      pitch = clamp(pitch + dy, -1.22, 1.22);
      const seconds = Math.max((event.timeStamp - grab.at) / 1000, .012);
      speedX = clamp(dx / seconds, -3.5, 3.5);
      speedY = clamp(dy / seconds, -2.5, 2.5);
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
      schedule();
    };
    const up = event => {
      if (grab?.id !== event.pointerId) return;
      if (event.timeStamp - grab.at > 100 || event.type === "pointercancel") speedX = speedY = 0;
      grab = null;
      delete canvas.dataset.dragging;
      schedule();
    };
    const key = event => {
      const step = .18;
      switch (event.key) {
        case "ArrowLeft": yaw -= step; break;
        case "ArrowRight": yaw += step; break;
        case "ArrowUp": pitch = clamp(pitch + step, -1.22, 1.22); break;
        case "ArrowDown": pitch = clamp(pitch - step, -1.22, 1.22); break;
        case "Home": yaw = 0; pitch = -.03; break;
        default: return;
      }
      speedX = speedY = 0;
      event.preventDefault();
      schedule();
    };
    const stop = () => { cancelAnimationFrame(frame); frame = lastFrame = 0; };
    const onVisibility = () => { if (document.hidden) stop(); else schedule(); };
    const image = new Image();
    const initialize = () => {
      try {
        gpu = createRenderer(gl);
        if (image.complete && image.naturalWidth) {
          gpu.load(image);
          resize();
          ready = true;
          render(performance.now());
          setRenderer("webgl");
        }
      } catch {
        ready = false;
        setRenderer("fallback");
      }
    };
    image.onload = initialize;
    image.onerror = () => setRenderer("fallback");
    image.src = geologyUrl;
    const lost = event => {
      event.preventDefault();
      stop(); ready = false; gpu = null;
      if (!disposed) setRenderer("fallback");
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule(); else stop();
    });
    intersection.observe(canvas);
    const subscriptions = [
      [canvas,"webglcontextlost",lost], [canvas,"webglcontextrestored",initialize],
      [shell,"pointermove",look], [shell,"pointerleave",leave],
      [canvas,"pointerdown",down], [canvas,"pointermove",drag], [canvas,"pointerup",up],
      [canvas,"pointercancel",up], [canvas,"lostpointercapture",up], [canvas,"keydown",key],
      [document,"visibilitychange",onVisibility], [motion,"change",resetMotion],
    ];
    subscriptions.forEach(([target, name, handler]) => target.addEventListener(name, handler));
    return () => {
      disposed = true;
      stop();
      image.onload = image.onerror = null;
      wake.current = null;
      observer.disconnect();
      intersection.disconnect();
      subscriptions.forEach(([target, name, handler]) => target.removeEventListener(name, handler));
      ["--planet-look-x","--planet-look-y","--planet-pin-x","--planet-pin-y"].forEach(key => shell.style.removeProperty(key));
      gpu?.dispose();
      // A strict-mode effect replay keeps its canvas. A genuine route change
      // detaches it and can release the browser's finite WebGL context slot.
      queueMicrotask(() => {
        if (!canvas.isConnected && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
      });
    };
  }, []);

  return <canvas ref={canvasRef} className="home-planet" data-renderer={renderer}
    tabIndex={renderer === "webgl" ? 0 : -1} aria-hidden={renderer !== "webgl"}
    role="group" aria-label="행성 회전. 드래그하거나 방향키로 돌리고 Home 키로 처음 위치로 돌아갑니다." />;
}
