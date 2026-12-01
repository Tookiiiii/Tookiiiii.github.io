import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import {
  BATTLE_SLASH_LINES,
  CLOVER_LINES,
  DIZZY_LINES,
  DIZZY_LOCK_PROTEST_LINES,
  DOPPEL_INTRO_LINES,
  DOPPEL_LINES,
  getGreetingLine,
  getOfflineFallbackReply,
  IDLE_LOOK_LINES,
  IDLE_WHISPERS,
  isBattlePrompt,
  isHardOrDoppelPrompt,
  isMusicPrompt,
  isNightHours,
  MUSIC_VIBE_LINES,
  PEEK_WAVE_LINES,
  PET_BLUSH_LINES,
  PET_HOP_LINES,
  pickRandom,
  READ_NOTES_LINES,
  REN_SPRITES,
  type RenAnimKey,
  type RenMood,
  type RenSpriteMeta,
  SECONDARY_PRELOAD_KEYS,
  SHOCK_PURIFY_LINES,
  SHY_PEEK_LINES,
  SLEEP_NAP_LINES,
  SLEEPY_WHISPERS,
  SLEEPY_YAWN_LINES,
  STAFF_SPIN_LINES,
  STAGE_CROP_X,
  STAGE_CROP_Y,
  STAGE_LAYOUT_HEIGHT,
  STAGE_LAYOUT_WIDTH,
  STAR_WISH_LINES,
  STRETCH_REFRESH_LINES,
  TEA_SIP_LINES,
  THEATER_ACTIONS,
  THINKING_LINES,
  TWIRL_HAPPY_LINES,
} from "./renConfig";

const STORAGE_COLLAPSED_KEY = "ren_assistant_collapsed";

interface RenderSlot {
  sprite: RenSpriteMeta;
  nonce: number;
}

function SoulGemBadge({
  purity,
  isDoppel,
}: {
  purity: number;
  isDoppel: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, purity));
  const fillPct = clamped / 100;

  const topColor = isDoppel
    ? "#c084fc"
    : clamped > 60
      ? "#6ee7b7"
      : clamped > 25
        ? "#818cf8"
        : "#7e22ce";
  const bottomColor = isDoppel
    ? "#3b0764"
    : clamped > 60
      ? "#10b981"
      : clamped > 25
        ? "#4f46e5"
        : "#1e1b4b";

  return (
    <div
      className="relative flex items-center gap-1 rounded-full px-2 py-0.5 font-mono border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] shadow-sm select-none transition-colors"
      aria-label={`灵魂宝石清澈度 ${clamped}%`}
    >
      <svg
        viewBox="0 0 24 30"
        className={`w-3 h-3.5 ${isDoppel ? "animate-pulse" : ""}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ren-soul-gem-hud" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={topColor} />
            <stop offset="100%" stopColor={bottomColor} />
          </linearGradient>
          <clipPath id="ren-gem-clip-hud">
            <path d="M12 2 C17 8, 21 14, 21 19.5 A9 9 0 1 1 3 19.5 C3 14, 7 8, 12 2 Z" />
          </clipPath>
        </defs>
        <path
          d="M12 2 C17 8, 21 14, 21 19.5 A9 9 0 1 1 3 19.5 C3 14, 7 8, 12 2 Z"
          fill="#0f241c"
          fillOpacity="0.16"
          stroke={isDoppel ? "#a855f7" : "#10b981"}
          strokeWidth="1.5"
        />
        <g clipPath="url(#ren-gem-clip-hud)">
          <rect
            x="0"
            y={28 - 26 * fillPct}
            width="24"
            height={28}
            fill="url(#ren-soul-gem-hud)"
          />
          <ellipse
            cx="9"
            cy="14"
            rx="2.1"
            ry="4.2"
            transform="rotate(-18 9 14)"
            fill="#ffffff"
            fillOpacity="0.45"
          />
        </g>
      </svg>
      <span className="text-[10px] font-bold tabular-nums text-[var(--accent-soft)]">
        {clamped}%
      </span>
    </div>
  );
}

export default function RenAssistant() {
  const [anim, setAnim] = useState<RenAnimKey>("wait");
  const [animNonce, setAnimNonce] = useState(0);
  const [purity, setPurity] = useState(100);
  const [speech, setSpeech] = useState<string | null>(null);
  const [showInput, setShowInput] = useState(false);
  const [showTheater, setShowTheater] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [isBubbleHovered, setIsBubbleHovered] = useState(false);
  const [isContainerHovered, setIsContainerHovered] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Double-buffered sprite stage: keeps previous sprite visible until next WebP is 100% decoded -> ZERO blink!
  const [slots, setSlots] = useState<[RenderSlot, RenderSlot | null]>([
    { sprite: REN_SPRITES.wait, nonce: 0 },
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const activeSlotRef = useRef<0 | 1>(0);
  const swapSeqRef = useRef(0);

  const dragControls = useDragControls();
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const isHoveredRef = useRef(false);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shadowChainRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pokeTimesRef = useRef<number[]>([]);
  const dizzyLockedUntilRef = useRef<number>(0);
  const dizzyExtraClicksRef = useRef<number>(0);
  const petIdxRef = useRef<number>(0);
  const happyIdxRef = useRef<number>(0);
  const shyIdxRef = useRef<number>(0);
  const battleIdxRef = useRef<number>(0);
  const isBgmPlayingRef = useRef<boolean>(false);
  const lastActivityRef = useRef<number>(Date.now());
  const lastBgmLineRef = useRef<number>(0);
  const isMountedRef = useRef(true);

  const isDoppel =
    anim === "doppel_intro" || anim === "doppel_hover" || anim === "doppel_shock";
  const isDarkAura = isDoppel || anim === "shadow_wait";
  const showControls = isContainerHovered || showInput || showTheater || isDoppel;

  // Broadcast Ren Doppel / mood state so the global canvas & accent syncs to violet
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ren:mood", {
        detail: { isDoppel, isDarkAura, purity },
      })
    );
  }, [isDoppel, isDarkAura, purity]);

  // Zero-blink double-buffer sprite loader: decodes next WebP offscreen before flipping slot opacity!
  const targetSprite = useMemo(() => REN_SPRITES[anim], [anim]);
  useEffect(() => {
    const curSlot = slots[activeSlotRef.current];
    if (
      curSlot &&
      curSlot.sprite.key === targetSprite.key &&
      (targetSprite.loop || curSlot.nonce === animNonce)
    ) {
      return;
    }

    const mySeq = ++swapSeqRef.current;
    const nextSlotIdx: 0 | 1 = activeSlotRef.current === 0 ? 1 : 0;

    // Pre-decode the WebP into memory first so the newly mounted <img> paints frame 0 synchronously with zero gap
    const loader = new window.Image();
    loader.src = targetSprite.src;

    const commitSwap = () => {
      if (!isMountedRef.current || swapSeqRef.current !== mySeq) return;
      setSlots((prev) => {
        const copy: [RenderSlot, RenderSlot | null] = [prev[0], prev[1]];
        copy[nextSlotIdx] = { sprite: targetSprite, nonce: animNonce };
        return copy;
      });
      activeSlotRef.current = nextSlotIdx;
      setActiveSlot(nextSlotIdx);
    };

    if (typeof loader.decode === "function") {
      loader.decode().then(commitSwap).catch(commitSwap);
    } else if (loader.complete) {
      commitSwap();
    } else {
      loader.onload = commitSwap;
      loader.onerror = commitSwap;
    }
  }, [targetSprite, animNonce]);

  const clearTimer = (
    ref: React.RefObject<ReturnType<typeof setTimeout> | null>
  ) => {
    if (ref.current) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const baseIdleAnim = useCallback((): RenAnimKey => {
    if (isBgmPlayingRef.current) return "music_vibe";
    return isNightHours() ? "sleep_nap" : "wait";
  }, []);

  const settleIdleOrStance = useCallback((): RenAnimKey => {
    if (isBgmPlayingRef.current) return "music_vibe";
    return isHoveredRef.current ? "stance" : baseIdleAnim();
  }, [baseIdleAnim]);

  const speak = useCallback((text: string, durationMs?: number) => {
    clearTimer(speechTimerRef);
    setSpeech(text);
    const autoMs =
      durationMs ?? Math.max(4200, Math.min(11000, text.length * 105));
    speechTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setSpeech(null);
    }, autoMs);
  }, []);

  // Restore minimized preference, entrance, and gentle sequential idle preloader (1 sprite / 220ms -> zero hitch, zero blink!)
  useEffect(() => {
    isMountedRef.current = true;
    try {
      if (localStorage.getItem(STORAGE_COLLAPSED_KEY) === "1") {
        setIsCollapsed(true);
      }
    } catch {
      // ignore
    }

    try {
      const audio = document.getElementById("bgm-audio") as HTMLAudioElement | null;
      isBgmPlayingRef.current = Boolean(audio && !audio.paused);
    } catch {
      // ignore
    }

    const startTimer = setTimeout(() => {
      if (!isMountedRef.current) return;
      setAnim("app");
      setAnimNonce((n) => n + 1);
      setSpeech(getGreetingLine());
      speechTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setSpeech(null);
      }, 4800);
      animTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setAnim(
            isBgmPlayingRef.current
              ? "music_vibe"
              : isHoveredRef.current
                ? "stance"
                : isNightHours()
                  ? "sleep_nap"
                  : "wait"
          );
        }
      }, REN_SPRITES.app.durationMs);
    }, 350);

    // Gentle staggered warm-up queue: preloads 1 sprite every 220ms so interactions are instant without janking page load
    let preloadCancelled = false;
    let preloadTimer: ReturnType<typeof setTimeout> | null = null;
    const queue = [...SECONDARY_PRELOAD_KEYS];

    const pumpQueue = () => {
      if (preloadCancelled || !isMountedRef.current || queue.length === 0) return;
      const key = queue.shift()!;
      const img = new window.Image();
      img.decoding = "async";
      img.src = REN_SPRITES[key].src;
      const next = () => {
        if (!preloadCancelled && isMountedRef.current) {
          preloadTimer = setTimeout(pumpQueue, 220);
        }
      };
      img.onload = next;
      img.onerror = next;
    };

    preloadTimer = setTimeout(pumpQueue, 1200);

    return () => {
      isMountedRef.current = false;
      preloadCancelled = true;
      clearTimeout(startTimer);
      if (preloadTimer) clearTimeout(preloadTimer);
      clearTimer(speechTimerRef);
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      clearTimer(overloadTimerRef);
    };
  }, []);

  // Pause speech auto-hide while pointer hovers over speech bubble
  useEffect(() => {
    if (isBubbleHovered) {
      clearTimer(speechTimerRef);
    } else if (speech) {
      clearTimer(speechTimerRef);
      speechTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setSpeech(null);
      }, 3800);
    }
  }, [isBubbleHovered, speech]);

  const playOneShot = useCallback(
    (nextAnim: RenAnimKey, returnTo?: RenAnimKey) => {
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      setAnim(nextAnim);
      setAnimNonce((n) => n + 1);
      const meta = REN_SPRITES[nextAnim];
      if (!meta.loop) {
        animTimerRef.current = setTimeout(() => {
          if (!isMountedRef.current) return;
          setAnim(returnTo ?? settleIdleOrStance());
        }, meta.durationMs);
      }
    },
    [settleIdleOrStance]
  );

  // Continuous BGM groove dance: dances seamlessly while BGM plays, resumes after interruptions, stops when paused
  useEffect(() => {
    const onBgm = (e: Event) => {
      const detail = (e as CustomEvent<{ playing?: boolean }>).detail;
      const playing = Boolean(detail?.playing);
      isBgmPlayingRef.current = playing;

      if (playing) {
        if (
          !isThinking &&
          !isDoppel &&
          !isCollapsed &&
          anim !== "dizzy" &&
          Date.now() >= dizzyLockedUntilRef.current
        ) {
          clearTimer(animTimerRef);
          clearTimer(shadowChainRef);
          setAnim("music_vibe");
          const now = Date.now();
          if (now - lastBgmLineRef.current > 18000) {
            lastBgmLineRef.current = now;
            speak(pickRandom(MUSIC_VIBE_LINES), 4200);
          }
        }
      } else if (anim === "music_vibe" && !isThinking && !isDoppel) {
        clearTimer(animTimerRef);
        setAnim(
          isHoveredRef.current ? "stance" : isNightHours() ? "sleep_nap" : "wait"
        );
      }
    };
    window.addEventListener("bgm:state", onBgm);
    return () => window.removeEventListener("bgm:state", onBgm);
  }, [anim, isCollapsed, isDoppel, isThinking, speak]);

  const triggerDoppelSequence = useCallback(
    (customLine?: string, immediate = false) => {
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      dizzyLockedUntilRef.current = 0;
      dizzyExtraClicksRef.current = 0;
      pokeTimesRef.current = [];
      setPurity(0);

      if (immediate) {
        setAnim("doppel_hover");
        setAnimNonce((n) => n + 1);
        speak(customLine ?? pickRandom(DOPPEL_LINES), 7500);
        return;
      }

      setAnim("doppel_intro");
      setAnimNonce((n) => n + 1);
      speak(
        pickRandom(DOPPEL_INTRO_LINES),
        REN_SPRITES.doppel_intro.durationMs + 400
      );
      shadowChainRef.current = setTimeout(() => {
        if (!isMountedRef.current) return;
        setAnim("doppel_hover");
        setAnimNonce((n) => n + 1);
        speak(customLine ?? pickRandom(DOPPEL_LINES), 8000);
      }, REN_SPRITES.doppel_intro.durationMs);
    },
    [speak]
  );

  const triggerDizzySequence = useCallback(
    (line?: string) => {
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      dizzyExtraClicksRef.current = 0;
      dizzyLockedUntilRef.current = Date.now() + REN_SPRITES.dizzy.durationMs + 500;
      setAnim("dizzy");
      setAnimNonce((n) => n + 1);
      speak(line ?? pickRandom(DIZZY_LINES), REN_SPRITES.dizzy.durationMs + 700);
      animTimerRef.current = setTimeout(() => {
        if (!isMountedRef.current) return;
        dizzyLockedUntilRef.current = 0;
        dizzyExtraClicksRef.current = 0;
        setAnim(settleIdleOrStance());
      }, REN_SPRITES.dizzy.durationMs);
    },
    [settleIdleOrStance, speak]
  );

  const purifyFromDoppel = useCallback(() => {
    clearTimer(animTimerRef);
    clearTimer(shadowChainRef);
    setAnim("doppel_shock");
    setAnimNonce((n) => n + 1);
    speak(pickRandom(SHOCK_PURIFY_LINES), 4200);
    animTimerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setPurity(100);
      playOneShot("reaction");
    }, 1050);
  }, [playOneShot, speak]);

  // Idle micro-animations & late-night sleepy whispers
  useEffect(() => {
    const interval = setInterval(() => {
      if (
        isCollapsed ||
        speech ||
        showInput ||
        showTheater ||
        isThinking ||
        isDoppel ||
        isHoveredRef.current ||
        anim === "dizzy" ||
        Date.now() < dizzyLockedUntilRef.current
      ) {
        return;
      }

      const idleSec = (Date.now() - lastActivityRef.current) / 1000;
      if (isBgmPlayingRef.current || anim === "music_vibe") {
        return;
      }

      if ((idleSec > 135 || isNightHours()) && anim === "wait") {
        playOneShot("sleepy_yawn", "sleep_nap");
        speak(pickRandom(SLEEPY_YAWN_LINES), 4600);
        return;
      }

      const roll = Math.random();
      if (anim === "wait" && roll < 0.48) {
        const idlePool: { anim: RenAnimKey; lines: string[] }[] = [
          { anim: "idle_look", lines: IDLE_LOOK_LINES },
          { anim: "shy_peek", lines: SHY_PEEK_LINES },
          { anim: "twirl_happy", lines: TWIRL_HAPPY_LINES },
          { anim: "tea_sip", lines: TEA_SIP_LINES },
          { anim: "read_notes", lines: READ_NOTES_LINES },
          { anim: "stretch_refresh", lines: STRETCH_REFRESH_LINES },
          { anim: "star_wish", lines: STAR_WISH_LINES },
          ...(idleSec > 60
            ? [{ anim: "sleepy_yawn" as RenAnimKey, lines: SLEEPY_YAWN_LINES }]
            : []),
        ];
        const chosen = pickRandom(idlePool);
        playOneShot(chosen.anim);
        if (Math.random() < 0.65) {
          speak(pickRandom(chosen.lines), 4000);
        }
      } else if (roll > 0.72) {
        const line =
          anim === "sleep_nap" || isNightHours()
            ? pickRandom(SLEEPY_WHISPERS)
            : pickRandom(IDLE_WHISPERS);
        speak(line, 4800);
      }
    }, 18000);
    return () => clearInterval(interval);
  }, [
    anim,
    isCollapsed,
    isDoppel,
    isThinking,
    playOneShot,
    showInput,
    showTheater,
    speech,
    speak,
  ]);

  const markActivity = () => {
    lastActivityRef.current = Date.now();
  };

  const handleRenClick = () => {
    markActivity();
    setShowTheater(false);

    if (
      anim === "doppel_intro" ||
      anim === "doppel_shock" ||
      isThinking
    ) {
      return;
    }

    if (anim === "doppel_hover") {
      purifyFromDoppel();
      return;
    }

    if (anim === "dizzy" || Date.now() < dizzyLockedUntilRef.current) {
      dizzyExtraClicksRef.current += 1;
      if (dizzyExtraClicksRef.current >= 3) {
        triggerDoppelSequence(
          "……我都已经晕成这样了还一直戳……灵魂宝石真的撑不住了啦……！"
        );
      } else {
        speak(pickRandom(DIZZY_LOCK_PROTEST_LINES), 2600);
      }
      return;
    }

    const now = Date.now();
    pokeTimesRef.current = pokeTimesRef.current.filter((t) => now - t < 3200);
    pokeTimesRef.current.push(now);

    if (pokeTimesRef.current.length >= 4) {
      pokeTimesRef.current = [];
      const nextPurity = Math.max(0, purity - 20);
      setPurity(nextPurity);
      if (nextPurity <= 0) {
        triggerDoppelSequence(
          "……一直被戳个不停，灵魂宝石真的撑不住了啦……！"
        );
      } else {
        triggerDizzySequence();
      }
      return;
    }

    if (anim === "shadow_wait") {
      setPurity((p) => Math.min(100, Math.max(35, p + 35)));
      playOneShot("pet_blush");
      speak("呼……被你轻轻摸了一下，阴影好像散开了一点 🍀", 4000);
      return;
    }

    if (anim === "sleep_nap") {
      setPurity((p) => Math.min(100, p + 10));
      playOneShot("stretch_refresh", isBgmPlayingRef.current ? "music_vibe" : "wait");
      speak(pickRandom(STRETCH_REFRESH_LINES), 4000);
      return;
    }

    setPurity((p) => Math.min(100, p + 10));
    const petRotation: { anim: RenAnimKey; lines: string[] }[] = [
      { anim: "pet_blush", lines: PET_BLUSH_LINES },
      { anim: "peek_wave", lines: PEEK_WAVE_LINES },
      { anim: "reaction", lines: PET_HOP_LINES },
    ];
    const picked = petRotation[petIdxRef.current % petRotation.length];
    petIdxRef.current += 1;
    playOneShot(picked.anim);
    speak(pickRandom(picked.lines), 3800);
  };

  const dispatchChat = async (
    userMessage: string,
    action: "chat" | "clover" = "chat"
  ) => {
    if (isThinking) return;
    markActivity();
    setShowTheater(false);

    const night = isNightHours();
    const hardPrompt = action === "chat" && isHardOrDoppelPrompt(userMessage);

    setIsThinking(true);
    clearTimer(overloadTimerRef);

    if (action === "clover") {
      if (!isDoppel) {
        playOneShot("clover_blessing");
      }
      speak(pickRandom(CLOVER_LINES), 5200);
    } else {
      if (!isDoppel) {
        clearTimer(animTimerRef);
        setAnim("stance_con");
        setAnimNonce((n) => n + 1);
      }
      speak(pickRandom(THINKING_LINES), 9000);

      if (!isDoppel) {
        overloadTimerRef.current = setTimeout(() => {
          if (!isMountedRef.current) return;
          setAnim("shadow_wait");
          setAnimNonce((n) => n + 1);
          speak("……好复杂的问题，灵魂宝石开始变暗了……", 4000);
        }, 4200);
      }
    }

    const applyMoodResult = (replyText: string, mood: RenMood) => {
      clearTimer(overloadTimerRef);
      if (action === "clover") {
        if (isDoppel) {
          purifyFromDoppel();
          setTimeout(() => {
            if (isMountedRef.current) speak(replyText);
          }, 1150);
          return;
        }
        setPurity((p) => Math.min(100, p + 30));
        speak(replyText);
        return;
      }

      if (mood === "doppel" || hardPrompt) {
        triggerDoppelSequence(replyText);
        return;
      }
      if (mood === "shock") {
        if (isDoppel) {
          purifyFromDoppel();
        } else {
          triggerDizzySequence(replyText);
          return;
        }
        speak(replyText);
        return;
      }
      if (mood === "battle" || isBattlePrompt(userMessage)) {
        setPurity((p) => Math.max(20, p - 4));
        const battlePool: RenAnimKey[] = ["attackv_full", "staff_spin"];
        const chosen = battlePool[battleIdxRef.current % battlePool.length];
        battleIdxRef.current += 1;
        playOneShot(chosen);
        speak(replyText);
        return;
      }
      if (isMusicPrompt(userMessage)) {
        setPurity((p) => Math.min(100, p + 8));
        clearTimer(animTimerRef);
        setAnim("music_vibe");
        setAnimNonce((n) => n + 1);
        if (!isBgmPlayingRef.current) {
          animTimerRef.current = setTimeout(() => {
            if (isMountedRef.current && !isBgmPlayingRef.current) {
              setAnim(settleIdleOrStance());
            }
          }, REN_SPRITES.music_vibe.durationMs * 2);
        }
        speak(replyText);
        return;
      }
      if (mood === "happy") {
        setPurity((p) => Math.min(100, p + 10));
        const happyPool: RenAnimKey[] = [
          "twirl_happy",
          "star_wish",
          "stretch_refresh",
          "activate_cheer",
        ];
        const chosen = happyPool[happyIdxRef.current % happyPool.length];
        happyIdxRef.current += 1;
        playOneShot(chosen);
        speak(replyText);
        return;
      }
      if (mood === "shy") {
        setPurity((p) => Math.min(100, p + 8));
        const shyPool: RenAnimKey[] = ["shy_peek", "peek_wave", "tea_sip"];
        const chosen = shyPool[shyIdxRef.current % shyPool.length];
        shyIdxRef.current += 1;
        playOneShot(chosen);
        speak(replyText);
        return;
      }
      if (mood === "sleepy") {
        playOneShot("sleepy_yawn", "sleep_nap");
        speak(replyText);
        return;
      }

      setPurity((p) => {
        const next = Math.max(0, p - 8);
        if (next <= 0) {
          triggerDoppelSequence(replyText);
        } else {
          if (/(笔记|教程|逆向|代码|ctf|工具|原理|学习|茶|休息)/i.test(userMessage)) {
            playOneShot(
              /(茶|休息|喝)/i.test(userMessage) ? "tea_sip" : "read_notes"
            );
          } else {
            setAnim(settleIdleOrStance());
          }
          speak(replyText);
        }
        return next;
      });
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          context: {
            purity,
            isDoppel,
            isNight: night,
            action,
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      const reply: string = data.reply || "……嗯，我有在认真听哦。";
      const mood: RenMood = data.mood || "normal";
      applyMoodResult(reply, mood);
    } catch {
      if (action === "clover") {
        applyMoodResult(pickRandom(CLOVER_LINES), "happy");
      } else {
        const fallback = getOfflineFallbackReply(userMessage, night);
        applyMoodResult(fallback.reply, fallback.mood);
      }
    } finally {
      clearTimer(overloadTimerRef);
      if (isMountedRef.current) setIsThinking(false);
    }
  };

  const handleCloverOrPurify = (e: React.MouseEvent) => {
    e.stopPropagation();
    markActivity();
    setShowInput(false);
    setShowTheater(false);
    if (anim === "doppel_intro" || anim === "doppel_shock") return;
    if (isDoppel) {
      purifyFromDoppel();
      return;
    }
    void dispatchChat(
      "我刚刚送了你一朵四叶草，给你加油打气！今天有什么想对 Tooki 说的话吗？",
      "clover"
    );
  };

  const handleChatSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = inputValue.trim();
    if (!text || isThinking) return;
    setInputValue("");
    setShowInput(false);
    void dispatchChat(text, "chat");
  };

  const handleTheaterPick = (item: (typeof THEATER_ACTIONS)[number]) => {
    markActivity();
    setShowTheater(false);
    setShowInput(false);
    clearTimer(overloadTimerRef);

    if (item.anim === "doppel_intro" || item.anim === "doppel_hover") {
      triggerDoppelSequence(undefined, false);
      return;
    }
    if (item.anim === "shadow_wait") {
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      setPurity(20);
      setAnim("shadow_wait");
      setAnimNonce((n) => n + 1);
      speak("……感觉有一点阴沉……不过只要摸摸我就会好起来的。", 4800);
      return;
    }
    const lineMap: Partial<Record<RenAnimKey, string[]>> = {
      attackv_full: BATTLE_SLASH_LINES,
      music_vibe: MUSIC_VIBE_LINES,
      sleep_nap: SLEEP_NAP_LINES,
      staff_spin: STAFF_SPIN_LINES,
      tea_sip: TEA_SIP_LINES,
      stretch_refresh: STRETCH_REFRESH_LINES,
      read_notes: READ_NOTES_LINES,
      peek_wave: PEEK_WAVE_LINES,
      star_wish: STAR_WISH_LINES,
      shy_peek: SHY_PEEK_LINES,
      twirl_happy: TWIRL_HAPPY_LINES,
      sleepy_yawn: SLEEPY_YAWN_LINES,
    };

    if (item.anim === "twirl_happy" || item.anim === "star_wish" || item.anim === "tea_sip") {
      setPurity((p) => Math.min(100, p + 10));
    }
    if (item.anim === "activate_cheer") {
      playOneShot("activate_cheer");
      speak("嗯……希望这份小小的魔力能给 Tooki 带来好运 ✨", 3800);
      return;
    }
    playOneShot(item.anim);
    speak(pickRandom(lineMap[item.anim] ?? IDLE_LOOK_LINES), 4200);
  };

  const toggleCollapsed = (next: boolean) => {
    setIsCollapsed(next);
    try {
      localStorage.setItem(STORAGE_COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    if (!next) {
      markActivity();
      playOneShot("app");
      speak("……我回来啦，有什么需要随时叫我 🍀", 3600);
    }
  };

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={() => toggleCollapsed(false)}
        className="fixed bottom-4 right-4 z-[9999] flex items-center gap-1.5 rounded-full bg-[var(--bg-panel-solid)] px-3 py-1.5 text-xs font-medium text-[var(--accent-soft)] shadow-[var(--panel-accent-shadow)] border border-[var(--border-mid)] hover:border-[var(--border-bright)] transition-all cursor-pointer"
        title="叫回五十铃怜"
      >
        <span>🍀</span>
        <span>五十铃怜</span>
      </button>
    );
  }

  return (
    <motion.div
      drag
      dragControls={dragControls}
      dragListener={false}
      dragMomentum={false}
      dragConstraints={{ left: -600, right: 20, top: -400, bottom: 20 }}
      dragElastic={0.08}
      whileDrag={{ scale: 1.03, cursor: "grabbing" }}
      style={{ touchAction: "none" }}
      onMouseEnter={() => setIsContainerHovered(true)}
      onMouseLeave={() => setIsContainerHovered(false)}
      className="fixed bottom-4 right-3 z-[9999] flex flex-col items-end select-none"
    >
      {/* Main row: [Left Speech Bubble + Tight-Bounds Sprite Stage] + [Right Hover-Reveal Action Dock] */}
      <div className="relative flex items-end gap-2">
        <div className="relative">
          {/* Speech Bubble anchored snugly to Ren's LEFT */}
          <AnimatePresence>
            {speech && (
              <motion.div
                key={speech}
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96, transition: { duration: 0.16 } }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseEnter={() => setIsBubbleHovered(true)}
                onMouseLeave={() => setIsBubbleHovered(false)}
                className="absolute right-full mr-2 bottom-[66px] w-[236px] rounded-lg border bg-[var(--bg-panel-solid)] text-[var(--text-main)] border-[var(--border-mid)] text-xs leading-relaxed break-words transition-colors shadow-[var(--panel-accent-shadow)] px-3.5 py-2.5 z-30"
                style={{ pointerEvents: "auto" }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSpeech(null);
                  }}
                  aria-label="关闭气泡"
                  className="float-right ml-1.5 -mt-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)] text-xs leading-none cursor-pointer"
                >
                  ×
                </button>
                <p className="m-0 text-[12.5px]">{speech}</p>
                <div className="absolute top-1/2 -right-[5px] -translate-y-1/2 w-2.5 h-2.5 rotate-45 border-t border-r bg-[var(--bg-panel-solid)] border-[var(--border-mid)]" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Double-Buffered Zero-Blink Sprite Stage (tight hitbox, overflow-visible keeps 0-clip VFX) */}
          <div
            onPointerDown={(e) => {
              pointerStartRef.current = { x: e.clientX, y: e.clientY };
              dragControls.start(e);
            }}
            onPointerUp={(e) => {
              const start = pointerStartRef.current;
              pointerStartRef.current = null;
              if (!start) return;
              const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
              if (dist < 6) {
                handleRenClick();
              }
            }}
            onMouseEnter={() => {
              isHoveredRef.current = true;
              if (
                (anim === "wait" || anim === "idle_look") &&
                !isThinking &&
                !isBgmPlayingRef.current
              ) {
                clearTimer(animTimerRef);
                setAnim("stance");
              }
            }}
            onMouseLeave={() => {
              isHoveredRef.current = false;
              if (anim === "stance" && !isThinking) {
                setAnim(baseIdleAnim());
              }
            }}
            style={{ width: STAGE_LAYOUT_WIDTH, height: STAGE_LAYOUT_HEIGHT }}
            className="relative cursor-pointer active:cursor-grabbing overflow-visible"
          >
            {isDarkAura && (
              <div
                className="pointer-events-none absolute left-1/2 bottom-1 -translate-x-1/2 w-28 h-5 rounded-full bg-purple-500/30 blur-md"
                aria-hidden="true"
              />
            )}

            {slots.map((slot, idx) => {
              if (!slot) return null;
              const isCurrent = idx === activeSlot;
              return (
                <img
                  key={`slot-${idx}-${slot.sprite.key}-${slot.sprite.loop ? "loop" : slot.nonce}`}
                  src={slot.sprite.src}
                  alt={isCurrent ? "五十铃怜看板娘" : ""}
                  aria-hidden={!isCurrent}
                  width={slot.sprite.width}
                  height={slot.sprite.height}
                  decoding="sync"
                  draggable={false}
                  style={{
                    width: slot.sprite.width,
                    height: slot.sprite.height,
                    left: slot.sprite.offsetX + STAGE_CROP_X,
                    top: slot.sprite.offsetY + STAGE_CROP_Y,
                    maxWidth: "none",
                    opacity: isCurrent ? 1 : 0,
                    visibility: isCurrent ? "visible" : "hidden",
                  }}
                  className="pointer-events-none absolute select-none drop-shadow-[0_6px_14px_rgba(15,40,30,0.2)]"
                />
              );
            })}
          </div>
        </div>

        {/* Right-Side Hover-Reveal Action Dock (strictly separated from left Speech Bubble) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`relative flex flex-col items-center gap-1.5 mb-2 z-20 transition-all duration-200 ${
            showControls
              ? "opacity-100 translate-x-0 pointer-events-auto"
              : "opacity-0 -translate-x-2 pointer-events-none"
          }`}
        >
          <SoulGemBadge purity={purity} isDoppel={isDoppel} />

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                markActivity();
                setShowTheater(false);
                setShowInput((v) => !v);
              }}
              className="w-8 h-8 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-all border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] text-[var(--accent)] hover:border-[var(--border-bright)] flex items-center justify-center cursor-pointer"
              aria-label="和怜聊天"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
                <path
                  fillRule="evenodd"
                  d="M4.804 21.644A6.707 6.707 0 006 21.75a6.721 6.721 0 003.583-1.029c.774.182 1.584.279 2.417.279 5.322 0 9.75-3.97 9.75-9 0-5.03-4.428-9-9.75-9s-9.75 3.97-9.75 9c0 2.409 1.025 4.587 2.674 6.192.232.226.277.428.254.543a3.73 3.73 0 01-.814 1.686.75.75 0 00.44 1.223z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleCloverOrPurify}
              disabled={isThinking || anim === "doppel_intro" || anim === "doppel_shock"}
              className={`w-8 h-8 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-all border flex items-center justify-center cursor-pointer ${
                isDoppel
                  ? "bg-purple-600 text-white border-purple-400 animate-pulse"
                  : "bg-[var(--bg-panel-solid)] border-[var(--border-mid)] hover:border-[var(--border-bright)]"
              } ${isThinking ? "opacity-50 cursor-not-allowed" : ""}`}
              aria-label={isDoppel ? "净化灵魂宝石" : "递上四叶草"}
            >
              <span className="text-xs leading-none">{isDoppel ? "✨" : "🍀"}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                markActivity();
                setShowInput(false);
                setShowTheater((v) => !v);
              }}
              className="w-8 h-8 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-all border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] hover:border-[var(--border-bright)] text-xs leading-none flex items-center justify-center cursor-pointer"
              aria-label="形态小剧场"
            >
              🎭
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCollapsed(true);
              }}
              className="w-8 h-6 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-all border bg-[var(--bg-panel-solid)] border-[var(--border-dim)] hover:border-[var(--border-mid)] font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--accent)] flex items-center justify-center cursor-pointer"
              aria-label="暂时收起怜"
            >
              —
            </button>
          </div>

          <AnimatePresence>
            {showTheater && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 bottom-full mb-2 w-[236px] rounded-lg p-1.5 shadow-[var(--panel-accent-shadow)] border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] z-40"
              >
                <div className="grid grid-cols-2 gap-1">
                  {THEATER_ACTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTheaterPick(item)}
                      className={`w-full text-left px-2 py-1.5 rounded-md text-[11.5px] leading-tight whitespace-nowrap transition-colors cursor-pointer ${
                        anim === item.anim
                          ? "bg-[rgba(var(--accent-rgb),0.14)] text-[var(--accent-bright)] font-semibold"
                          : "hover:bg-[var(--bg-subtle)] text-[var(--text-main)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Chat Input Bar */}
      <AnimatePresence>
        {showInput && (
          <motion.form
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            onSubmit={handleChatSubmit}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="mt-1.5 p-1.5 rounded-full shadow-[var(--panel-accent-shadow)] flex items-center border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] w-60 z-30"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowInput(false);
              }}
              placeholder="和怜说点什么…"
              className="bg-transparent border-none outline-none text-xs px-3 py-1 w-full text-[var(--text-main)] placeholder-[var(--text-muted)]"
              disabled={isThinking}
              autoFocus
            />
            <button
              type="submit"
              disabled={isThinking || !inputValue.trim()}
              aria-label="发送消息"
              className={`rounded-full px-2.5 py-1 ml-1 text-[11px] flex items-center justify-center transition-colors cursor-pointer ${
                isThinking || !inputValue.trim()
                  ? "bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-50 cursor-not-allowed"
                  : "bg-[var(--accent)] hover:bg-[var(--accent-bright)] text-[var(--accent-btn-text)] font-semibold"
              }`}
            >
              发送
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
