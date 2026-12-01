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

    useImperativeHandle(
      ref,
      () => ({
        injectDragVelocity(vx: number, vy: number) {
          directorRef.current?.lifelike.injectDragImpulse(vx, vy);
        },
      }),
      []
    );

    // Sync animation transitions into the real-time director (with 185ms skeletal crossfade)
    useEffect(() => {
      directorRef.current?.setAnimation(anim, true);
      // Prioritize on-demand loading if user triggers special form before idle preload completes
      if (anim === "shadow_wait" && !rigsRef.current.s) {
        loadRig("s").then((rig) => { rigsRef.current.s = rig; }).catch(() => {});
      } else if ((anim === "clover_blessing" || anim === "stretch_refresh" || anim === "star_wish") && !rigsRef.current.m) {
        loadRig("m").then((rig) => { rigsRef.current.m = rig; }).catch(() => {});
      } else if (anim.startsWith("doppel_") && !rigsRef.current.d) {
        loadRig("d").then((rig) => { rigsRef.current.d = rig; }).catch(() => {});
      }
    }, [anim, animNonce]);

    // Load core r rig immediately (~1.22MB), then lazily warm up m/s/d in background
    useEffect(() => {
      let alive = true;
      let bgTimer: ReturnType<typeof setTimeout> | null = null;

      loadRig("r")
        .then((rRig) => {
          if (!alive) return;
          rigsRef.current.r = rRig;
          setReady(true);
          bgTimer = setTimeout(() => {
            if (!alive) return;
            loadRig("m").then((rig) => { if (alive) rigsRef.current.m = rig; }).catch(() => {});
            loadRig("s").then((rig) => { if (alive) rigsRef.current.s = rig; }).catch(() => {});
            loadRig("d").then((rig) => { if (alive) rigsRef.current.d = rig; }).catch(() => {});
          }, 250);
        })
        .catch(() => {});

      return () => {
        alive = false;
        if (bgTimer) clearTimeout(bgTimer);
      };
    }, []);

    // Global gentle cursor Look-At tracking
    useEffect(() => {
      const onMove = (e: PointerEvent) => {
        const el = containerRef.current;
        const dir = directorRef.current;
        if (!el || !dir) return;
        const rect = el.getBoundingClientRect();
        // Head center lies near horizontal center, upper third of the tight 120x172 box
        const headX = rect.left + rect.width * 0.5;
        const headY = rect.top + rect.height * 0.34;
        const nx = Math.tanh((e.clientX - headX) / 280);
        const ny = Math.tanh((e.clientY - headY) / 240);
        dir.lifelike.setTargetLook(nx, ny);
      };
      const onLeave = () => {
        directorRef.current?.lifelike.setTargetLook(0, 0);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("mouseleave", onLeave);
      return () => {
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("mouseleave", onLeave);
      };
    }, [containerRef]);

    // Native 60/120fps HiDPI render loop
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Render at minimum 2x supersampling even on 1x displays for razor-sharp anime line art
      const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
      canvas.width = Math.round(LIVE_CANVAS_W * dpr);
      canvas.height = Math.round(LIVE_CANVAS_H * dpr);

      let rafId = 0;
      let lastTs = performance.now();

      const frame = (ts: number) => {
        rafId = window.requestAnimationFrame(frame);
        if (document.hidden) {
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
    }, []);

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
        className="pointer-events-none absolute select-none transition-opacity duration-200 drop-shadow-[0_6px_14px_rgba(15,40,30,0.2)]"
      />
    );
  }
);

export default RenLiveCanvas;
