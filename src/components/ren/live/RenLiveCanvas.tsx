/**
 * 60/120fps HiDPI Canvas stage for Ren Isuzu v5.2.
 * Renders 4x hybrid neural-SR skeletal rigs via WebGL2 (premultiplied trilinear mipmaps,
 * anisotropic filtering, and subtle alpha-safe AMD FidelityFX CAS sharpening) plus a stacked
 * HiDPI Canvas 2D vector VFX layer, with automatic fallback to pure Canvas 2D.
 * Tracks live DPR & browser/pinch zoom dynamically up to 5x supersampling.
 */

import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { RenAnimKey } from "../renConfig";
import { loadRig, type LoadedRig } from "./armatureEngine";
import {
  createCanvas2DSink,
  LIVE_CANVAS_H,
  LIVE_CANVAS_LEFT,
  LIVE_CANVAS_TOP,
  LIVE_CANVAS_W,
  RenLiveDirector,
  type RigBundle,
} from "./liveDirector";
import { RenWebGLRenderer } from "./webglRenderer";

export interface RenLiveCanvasHandle {
  injectDragVelocity: (vx: number, vy: number) => void;
  invalidateBounds: () => void;
}

interface RenLiveCanvasProps {
  anim: RenAnimKey;
  animNonce: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

function getEffectiveDpr(): number {
  const raw = (window.devicePixelRatio || 2) * (window.visualViewport?.scale ?? 1);
  return Math.min(5, Math.max(2, Math.round(raw * 4) / 4));
}

function syncCanvasSize(canvas: HTMLCanvasElement, dpr: number): { physW: number; physH: number } {
  const physW = Math.round(LIVE_CANVAS_W * dpr);
  const physH = Math.round(LIVE_CANVAS_H * dpr);
  if (canvas.width !== physW || canvas.height !== physH) {
    canvas.width = physW;
    canvas.height = physH;
  }
  return { physW, physH };
}

const RenLiveCanvas = React.forwardRef<RenLiveCanvasHandle, RenLiveCanvasProps>(
  function RenLiveCanvas({ anim, animNonce, containerRef }, ref) {
    const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const vfxCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const glRendererRef = useRef<RenWebGLRenderer | null>(null);
    const directorRef = useRef<RenLiveDirector | null>(null);
    const rigsRef = useRef<{ r: LoadedRig | null; s: LoadedRig | null; m: LoadedRig | null; d: LoadedRig | null }>({
      r: null,
      s: null,
      m: null,
      d: null,
    });
    const [ready, setReady] = useState(false);
    const [rendererMode, setRendererMode] = useState<"webgl2-cas" | "canvas2d">("webgl2-cas");
    const rendererModeRef = useRef<"webgl2-cas" | "canvas2d">("webgl2-cas");
    rendererModeRef.current = rendererMode;

    if (!directorRef.current) {
      directorRef.current = new RenLiveDirector();
    }

    const headCenterRef = useRef<{ x: number; y: number } | null>(null);
    const [reducedMotion, setReducedMotion] = useState(false);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => setReducedMotion(mq.matches);
      sync();
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", sync);
        return () => mq.removeEventListener("change", sync);
      }
      return undefined;
    }, []);

    const renderSingleStep = React.useCallback((dtSec: number) => {
      const rRig = rigsRef.current.r;
      const dir = directorRef.current;
      if (!rRig || !dir) return;

      const dpr = getEffectiveDpr();
      const bundle: RigBundle = {
        r: rRig,
        s: rigsRef.current.s,
        m: rigsRef.current.m,
        d: rigsRef.current.d,
      };

      if (rendererModeRef.current === "webgl2-cas") {
        const glCanvas = glCanvasRef.current;
        const vfxCanvas = vfxCanvasRef.current;
        const glRenderer = glRendererRef.current;
        if (glCanvas && vfxCanvas && glRenderer) {
          const { physW, physH } = syncCanvasSize(glCanvas, dpr);
          syncCanvasSize(vfxCanvas, dpr);
          const vfxCtx = vfxCanvas.getContext("2d");
          if (vfxCtx) {
            vfxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            vfxCtx.imageSmoothingEnabled = true;
            vfxCtx.imageSmoothingQuality = "high";
          }
          try {
            glRenderer.beginFrame(LIVE_CANVAS_W, LIVE_CANVAS_H, physW, physH);
            dir.stepAndRender(glRenderer, vfxCtx, bundle, dtSec, false);
            glRenderer.endFrame(physW, physH);
            return;
          } catch {
            // Fall through cleanly to Canvas 2D on unexpected WebGL runtime error
            glRenderer.dispose();
            glRendererRef.current = null;
            rendererModeRef.current = "canvas2d";
            setRendererMode("canvas2d");
          }
        }
      }

      const fbCanvas = fallbackCanvasRef.current;
      if (!fbCanvas) return;
      const fbCtx = fbCanvas.getContext("2d");
      if (!fbCtx) return;
      syncCanvasSize(fbCanvas, dpr);
      fbCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fbCtx.imageSmoothingEnabled = true;
      fbCtx.imageSmoothingQuality = "high";
      fbCtx.clearRect(0, 0, LIVE_CANVAS_W, LIVE_CANVAS_H);
      dir.stepAndRender(createCanvas2DSink(fbCtx), fbCtx, bundle, dtSec, false);
    }, []);

    const drawStaticFrame = React.useCallback(() => {
      renderSingleStep(0.016);
    }, [renderSingleStep]);

    const refreshHeadCenter = React.useCallback(() => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        headCenterRef.current = {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.34,
        };
      }
    }, [containerRef]);

    useImperativeHandle(
      ref,
      () => ({
        injectDragVelocity(vx: number, vy: number) {
          directorRef.current?.lifelike.injectDragImpulse(vx, vy);
        },
        invalidateBounds() {
          refreshHeadCenter();
        },
      }),
      [refreshHeadCenter]
    );

    // Initialize WebGL2 renderer (with instant graceful fallback to Canvas 2D if unavailable or lost)
    useEffect(() => {
      if (rendererMode !== "webgl2-cas") return undefined;
      const glCanvas = glCanvasRef.current;
      if (!glCanvas) return undefined;

      const dpr = getEffectiveDpr();
      syncCanvasSize(glCanvas, dpr);

      const renderer = RenWebGLRenderer.create(glCanvas);
      if (!renderer) {
        rendererModeRef.current = "canvas2d";
        setRendererMode("canvas2d");
        return undefined;
      }
      glRendererRef.current = renderer;

      const onContextLost = (e: Event) => {
        e.preventDefault();
        renderer.dispose();
        glRendererRef.current = null;
        rendererModeRef.current = "canvas2d";
        setRendererMode("canvas2d");
      };
      glCanvas.addEventListener("webglcontextlost", onContextLost, false);

      return () => {
        glCanvas.removeEventListener("webglcontextlost", onContextLost, false);
        renderer.dispose();
        if (glRendererRef.current === renderer) {
          glRendererRef.current = null;
        }
      };
    }, [rendererMode]);

    // Sync animation transitions into the real-time director (with 185ms skeletal crossfade)
    useEffect(() => {
      directorRef.current?.setAnimation(anim, true);
      if (reducedMotion) {
        drawStaticFrame();
      }
      if (anim === "shadow_wait" && !rigsRef.current.s) {
        loadRig("s").then((rig) => {
          rigsRef.current.s = rig;
          if (reducedMotion) drawStaticFrame();
        }).catch(() => {});
      } else if ((anim === "clover_blessing" || anim === "stretch_refresh" || anim === "star_wish") && !rigsRef.current.m) {
        loadRig("m").then((rig) => {
          rigsRef.current.m = rig;
          if (reducedMotion) drawStaticFrame();
        }).catch(() => {});
      } else if (anim.startsWith("doppel_") && !rigsRef.current.d) {
        loadRig("d").then((rig) => {
          rigsRef.current.d = rig;
          if (reducedMotion) drawStaticFrame();
        }).catch(() => {});
      }
    }, [anim, animNonce, reducedMotion, drawStaticFrame]);

    // Load core r rig immediately, then serially warm up m -> s -> d during browser idle time
    useEffect(() => {
      let alive = true;
      let bgTimer: ReturnType<typeof setTimeout> | null = null;
      let idleId: number | null = null;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };

      const scheduleIdle = (fn: () => void) => {
        if (typeof win.requestIdleCallback === "function") {
          idleId = win.requestIdleCallback(fn, { timeout: 2500 });
        } else {
          bgTimer = setTimeout(fn, 600);
        }
      };

      const warmupSerial = async () => {
        const order: Array<"m"> = ["m"];
        for (const id of order) {
          if (!alive) return;
          if (!rigsRef.current[id]) {
            try {
              const rig = await loadRig(id);
              if (alive) {
                rigsRef.current[id] = rig;
                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                  drawStaticFrame();
                }
              }
            } catch {
              // ignore optional rig warmup failure
            }
          }
          if (!alive) return;
          await new Promise<void>((resolve) => scheduleIdle(resolve));
        }
      };

      loadRig("r")
        .then((rRig) => {
          if (!alive) return;
          rigsRef.current.r = rRig;
          setReady(true);
          refreshHeadCenter();
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            drawStaticFrame();
          }
          bgTimer = setTimeout(() => {
            if (!alive) return;
            scheduleIdle(() => {
              void warmupSerial();
            });
          }, 1600);
        })
        .catch(() => {});

      return () => {
        alive = false;
        if (bgTimer) clearTimeout(bgTimer);
        if (idleId !== null && typeof win.cancelIdleCallback === "function") {
          win.cancelIdleCallback(idleId);
        }
      };
    }, [refreshHeadCenter, drawStaticFrame]);

    // Global gentle cursor Look-At tracking (zero layout reads during pointermove!)
    useEffect(() => {
      if (reducedMotion) {
        directorRef.current?.lifelike.setTargetLook(0, 0);
        return undefined;
      }
      refreshHeadCenter();
      const onMove = (e: PointerEvent) => {
        const dir = directorRef.current;
        if (!dir) return;
        let hc = headCenterRef.current;
        if (!hc) {
          refreshHeadCenter();
          hc = headCenterRef.current;
          if (!hc) return;
        }
        const nx = Math.tanh((e.clientX - hc.x) / 280);
        const ny = Math.tanh((e.clientY - hc.y) / 240);
        dir.lifelike.setTargetLook(nx, ny);
      };
      const onLeave = () => {
        directorRef.current?.lifelike.setTargetLook(0, 0);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("resize", refreshHeadCenter, { passive: true });
      document.addEventListener("mouseleave", onLeave);
      return () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("resize", refreshHeadCenter);
        document.removeEventListener("mouseleave", onLeave);
      };
    }, [refreshHeadCenter, reducedMotion]);

    // Re-render reduced-motion static frame on display zoom / viewport resize
    useEffect(() => {
      if (!reducedMotion) return undefined;
      const onZoomOrResize = () => drawStaticFrame();
      window.addEventListener("resize", onZoomOrResize, { passive: true });
      const vv = window.visualViewport;
      vv?.addEventListener("resize", onZoomOrResize, { passive: true });
      drawStaticFrame();
      return () => {
        window.removeEventListener("resize", onZoomOrResize);
        vv?.removeEventListener("resize", onZoomOrResize);
      };
    }, [reducedMotion, rendererMode, drawStaticFrame]);

    // Native 60/120fps HiDPI render loop with live dynamic DPR/zoom tracking
    useEffect(() => {
      if (reducedMotion) {
        drawStaticFrame();
        return undefined;
      }

      let rafId = 0;
      let lastTs = performance.now();
      let active = true;

      const shouldRun = () => active && !document.hidden && window.innerWidth >= 768;

      const stopLoop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const frame = (ts: number) => {
        rafId = 0;
        if (!shouldRun()) return;
        if (rigsRef.current.r && directorRef.current) {
          const dtSec = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
          lastTs = ts;
          renderSingleStep(dtSec);
        } else {
          lastTs = ts;
        }
        if (shouldRun()) {
          rafId = window.requestAnimationFrame(frame);
        }
      };

      const ensureLoop = () => {
        if (shouldRun() && !rafId) {
          lastTs = performance.now();
          rafId = window.requestAnimationFrame(frame);
        } else if (!shouldRun()) {
          stopLoop();
        }
      };

      ensureLoop();
      document.addEventListener("visibilitychange", ensureLoop);
      window.addEventListener("resize", ensureLoop, { passive: true });
      return () => {
        active = false;
        stopLoop();
        document.removeEventListener("visibilitychange", ensureLoop);
        window.removeEventListener("resize", ensureLoop);
      };
    }, [reducedMotion, rendererMode, renderSingleStep, drawStaticFrame]);

    const sharedStyle: React.CSSProperties = {
      width: LIVE_CANVAS_W,
      height: LIVE_CANVAS_H,
      left: LIVE_CANVAS_LEFT,
      top: LIVE_CANVAS_TOP,
      opacity: ready ? 1 : 0,
    };

    if (rendererMode === "canvas2d") {
      return (
        <canvas
          ref={fallbackCanvasRef}
          aria-label="五十铃怜看板娘"
          data-ren-engine="live-canvas-v5.2"
          data-ren-renderer="canvas2d"
          data-ren-anim={anim}
          data-ren-ready={ready ? "1" : "0"}
          style={sharedStyle}
          className="pointer-events-none absolute select-none transition-opacity duration-200"
        />
      );
    }

    return (
      <>
        <canvas
          ref={glCanvasRef}
          aria-label="五十铃怜看板娘"
          data-ren-engine="live-canvas-v5.2"
          data-ren-renderer="webgl2-cas"
          data-ren-anim={anim}
          data-ren-ready={ready ? "1" : "0"}
          style={sharedStyle}
          className="pointer-events-none absolute select-none transition-opacity duration-200"
        />
        <canvas
          ref={vfxCanvasRef}
          aria-hidden="true"
          style={sharedStyle}
          className="pointer-events-none absolute select-none transition-opacity duration-200"
        />
      </>
    );
  }
);

export default RenLiveCanvas;
