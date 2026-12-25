/**
 * 60/120fps HiDPI Canvas stage for Ren Isuzu v5.
 * Renders lossless 2x skeletal rigs with cursor Look-At, spring hair/ribbon physics,
 * drag-velocity impulses, and automatic tab-visibility pause.
 */

import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { RenAnimKey } from "../renConfig";
import { loadRig, type LoadedRig } from "./armatureEngine";
import {
  LIVE_CANVAS_H,
  LIVE_CANVAS_LEFT,
  LIVE_CANVAS_TOP,
  LIVE_CANVAS_W,
  RenLiveDirector,
  type RigBundle,
} from "./liveDirector";

export interface RenLiveCanvasHandle {
  injectDragVelocity: (vx: number, vy: number) => void;
  invalidateBounds: () => void;
}

interface RenLiveCanvasProps {
  anim: RenAnimKey;
  animNonce: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const RenLiveCanvas = React.forwardRef<RenLiveCanvasHandle, RenLiveCanvasProps>(
  function RenLiveCanvas({ anim, animNonce, containerRef }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const directorRef = useRef<RenLiveDirector | null>(null);
    const rigsRef = useRef<{ r: LoadedRig | null; s: LoadedRig | null; m: LoadedRig | null; d: LoadedRig | null }>({
      r: null,
      s: null,
      m: null,
      d: null,
    });
    const [ready, setReady] = useState(false);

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

    const drawStaticFrame = React.useCallback(() => {
      const canvas = canvasRef.current;
      const rRig = rigsRef.current.r;
      const dir = directorRef.current;
      if (!canvas || !rRig || !dir) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
      const targetW = Math.round(LIVE_CANVAS_W * dpr);
      const targetH = Math.round(LIVE_CANVAS_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      dir.stepAndRender(
        ctx,
        {
          r: rRig,
          s: rigsRef.current.s,
          m: rigsRef.current.m,
          d: rigsRef.current.d,
        },
        0.016
      );
    }, []);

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

    // Sync animation transitions into the real-time director (with 185ms skeletal crossfade)
    useEffect(() => {
      directorRef.current?.setAnimation(anim, true);
      if (reducedMotion) {
        drawStaticFrame();
      }
      // Prioritize on-demand loading if user triggers special form before idle preload completes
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
        const order: Array<"m" | "s" | "d"> = ["m", "s", "d"];
        for (const id of order) {
          if (!alive) return;
          if (!rigsRef.current[id]) {
            try {
              const rig = await loadRig(id);
              if (alive) {
                rigsRef.current[id] = rig;
                if (reducedMotion) drawStaticFrame();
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
          if (reducedMotion) drawStaticFrame();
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
    }, [refreshHeadCenter, reducedMotion, drawStaticFrame]);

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

    // Native 60/120fps HiDPI render loop (paused to single static frame under prefers-reduced-motion)
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Render at minimum 2x supersampling even on 1x displays for razor-sharp anime line art
      const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
      canvas.width = Math.round(LIVE_CANVAS_W * dpr);
      canvas.height = Math.round(LIVE_CANVAS_H * dpr);

      if (reducedMotion) {
        drawStaticFrame();
        return undefined;
      }

      let rafId = 0;
      let lastTs = performance.now();

      const frame = (ts: number) => {
        rafId = window.requestAnimationFrame(frame);
        if (document.hidden || window.innerWidth < 768) {
          lastTs = ts;
          return;
        }
        const rRig = rigsRef.current.r;
        const dir = directorRef.current;
        if (!rRig || !dir) {
          lastTs = ts;
          return;
        }
        const dtSec = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
        lastTs = ts;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        const bundle: RigBundle = {
          r: rRig,
          s: rigsRef.current.s,
          m: rigsRef.current.m,
          d: rigsRef.current.d,
        };
        dir.stepAndRender(ctx, bundle, dtSec);
      };

      rafId = window.requestAnimationFrame(frame);
      return () => window.cancelAnimationFrame(rafId);
    }, [reducedMotion, drawStaticFrame]);

    return (
      <canvas
        ref={canvasRef}
        aria-label="五十铃怜看板娘"
        data-ren-engine="live-canvas-v5"
        data-ren-anim={anim}
        data-ren-ready={ready ? "1" : "0"}
        style={{
          width: LIVE_CANVAS_W,
          height: LIVE_CANVAS_H,
          left: LIVE_CANVAS_LEFT,
          top: LIVE_CANVAS_TOP,
          opacity: ready ? 1 : 0,
        }}
        className="pointer-events-none absolute select-none transition-opacity duration-200"
      />
    );
  }
);

export default RenLiveCanvas;
