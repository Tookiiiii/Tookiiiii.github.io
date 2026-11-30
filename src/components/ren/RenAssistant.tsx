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
  PET_BLUSH_LINES,
  PET_HOP_LINES,
  pickRandom,
  REN_SPRITES,
  type RenAnimKey,
  type RenMood,
  SHOCK_PURIFY_LINES,
  SHY_PEEK_LINES,
  SLEEPY_WHISPERS,
  SLEEPY_YAWN_LINES,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  THEATER_ACTIONS,
  THINKING_LINES,
  TWIRL_HAPPY_LINES,
} from "./renConfig";

const STORAGE_COLLAPSED_KEY = "ren_assistant_collapsed";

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
      className={`relative flex items-center gap-1.5 rounded px-2 py-0.5 font-mono border backdrop-blur-md select-none transition-colors ${
        isDoppel
          ? "bg-[#12081f]/92 border-purple-400/60 shadow-[0_0_12px_rgba(192,132,252,0.28)]"
          : "bg-[#060d09]/90 border-emerald-400/35 shadow-[0_0_10px_rgba(52,211,153,0.12)]"
      }`}
      title={`灵魂宝石清澈度：${clamped}%${isDoppel ? "（魔女化中）" : ""}`}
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
          fill="#030705"
          fillOpacity="0.6"
          stroke={isDoppel ? "#d8b4fe" : "#34d399"}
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
      <span
        className={`text-[10px] font-bold tabular-nums tracking-wider ${
          isDoppel ? "text-purple-200" : "text-emerald-200"
        }`}
      >
        {isDoppel ? `DPL ${clamped}%` : `GEM ${clamped}%`}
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
  const [isCollapsed, setIsCollapsed] = useState(false);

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
  const petToggleRef = useRef<boolean>(false);
  const happyToggleRef = useRef<boolean>(false);
  const shyToggleRef = useRef<boolean>(false);
  const lastActivityRef = useRef<number>(Date.now());
  const lastBgmReactRef = useRef<number>(0);
  const isMountedRef = useRef(true);

  const isDoppel =
    anim === "doppel_intro" || anim === "doppel_hover" || anim === "doppel_shock";
  const isDarkAura = isDoppel || anim === "shadow_wait";

  // Broadcast Ren Doppel / mood state so the global green-line canvas syncs to violet
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ren:mood", {
        detail: { isDoppel, isDarkAura, purity },
      })
    );
  }, [isDoppel, isDarkAura, purity]);

  const clearTimer = (
    ref: React.RefObject<ReturnType<typeof setTimeout> | null>
  ) => {
    if (ref.current) {
      clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const baseIdleAnim = useCallback((): RenAnimKey => {
    return isNightHours() ? "flatline" : "wait";
  }, []);

  const settleIdleOrStance = useCallback((): RenAnimKey => {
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

  // Restore minimized preference & schedule entrance + lazy preloading
  useEffect(() => {
    isMountedRef.current = true;
    try {
      if (localStorage.getItem(STORAGE_COLLAPSED_KEY) === "1") {
        setIsCollapsed(true);
      }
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
      }, 5200);
      animTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setAnim(
            isHoveredRef.current ? "stance" : isNightHours() ? "flatline" : "wait"
          );
        }
      }, REN_SPRITES.app.durationMs);
    }, 350);

    const preload = () => {
      // Only preload the 3 immediate hover/click sprites so we never stall main thread decoding 10MB at once
      (["stance", "pet_blush", "reaction"] as RenAnimKey[]).forEach((k) => {
        const img = new window.Image();
        img.decoding = "async";
        img.src = REN_SPRITES[k].src;
      });
    };
    const idleId =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? (
            window as unknown as {
              requestIdleCallback: (cb: () => void) => number;
            }
          ).requestIdleCallback(preload)
        : setTimeout(preload, 1200);

    return () => {
      isMountedRef.current = false;
      clearTimeout(startTimer);
      if (typeof window !== "undefined" && "cancelIdleCallback" in window) {
        (
          window as unknown as { cancelIdleCallback: (id: number) => void }
        ).cancelIdleCallback(idleId as number);
      } else {
        clearTimeout(idleId as unknown as ReturnType<typeof setTimeout>);
      }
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

  // Subtle BGM vibe reaction when user starts playing music
  useEffect(() => {
    const onBgm = (e: Event) => {
      const detail = (e as CustomEvent<{ playing?: boolean }>).detail;
      if (!detail?.playing) return;
      const now = Date.now();
      if (now - lastBgmReactRef.current < 45000) return;
      if (anim === "wait" && !isThinking && !isDoppel && !isCollapsed) {
        lastBgmReactRef.current = now;
        playOneShot("music_vibe");
        speak(pickRandom(MUSIC_VIBE_LINES), 4200);
      }
    };
    window.addEventListener("bgm:state", onBgm);
    return () => window.removeEventListener("bgm:state", onBgm);
  }, [anim, isCollapsed, isDoppel, isThinking, playOneShot, speak]);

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
      if ((idleSec > 135 || isNightHours()) && anim === "wait") {
        playOneShot("sleepy_yawn", "flatline");
        speak(pickRandom(SLEEPY_YAWN_LINES), 4600);
        return;
      }

      const roll = Math.random();
      if (anim === "wait" && roll < 0.45) {
        const idlePool: { anim: RenAnimKey; lines: string[] }[] = [
          { anim: "idle_look", lines: IDLE_LOOK_LINES },
          { anim: "shy_peek", lines: SHY_PEEK_LINES },
          { anim: "twirl_happy", lines: TWIRL_HAPPY_LINES },
          { anim: "music_vibe", lines: MUSIC_VIBE_LINES },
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
          anim === "flatline" || isNightHours()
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

    setPurity((p) => Math.min(100, p + 10));
    petToggleRef.current = !petToggleRef.current;
    if (petToggleRef.current) {
      playOneShot("pet_blush");
      speak(pickRandom(PET_BLUSH_LINES), 3800);
    } else {
      playOneShot("reaction");
      speak(pickRandom(PET_HOP_LINES), 3800);
    }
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
        playOneShot("attackv_full");
        speak(replyText);
        return;
      }
      if (isMusicPrompt(userMessage)) {
        setPurity((p) => Math.min(100, p + 8));
        playOneShot("music_vibe");
        speak(replyText);
        return;
      }
      if (mood === "happy") {
        setPurity((p) => Math.min(100, p + 10));
        happyToggleRef.current = !happyToggleRef.current;
        playOneShot(happyToggleRef.current ? "twirl_happy" : "activate_cheer");
        speak(replyText);
        return;
      }
      if (mood === "shy") {
        setPurity((p) => Math.min(100, p + 8));
        shyToggleRef.current = !shyToggleRef.current;
        playOneShot(shyToggleRef.current ? "shy_peek" : "pet_blush");
        speak(replyText);
        return;
      }
      if (mood === "sleepy") {
        playOneShot("sleepy_yawn", "flatline");
        speak(replyText);
        return;
      }

      setPurity((p) => {
        const next = Math.max(0, p - 8);
        if (next <= 0) {
          triggerDoppelSequence(replyText);
        } else {
          setAnim(settleIdleOrStance());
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
    if (item.anim === "attackv_full") {
      playOneShot("attackv_full");
      speak(pickRandom(BATTLE_SLASH_LINES), 4200);
      return;
    }
    if (item.anim === "activate_cheer") {
      playOneShot("activate_cheer");
      speak("嗯……希望这份小小的魔力能给 Tooki 带来好运 ✨", 3800);
      return;
    }
    if (item.anim === "music_vibe") {
      playOneShot("music_vibe");
      speak(pickRandom(MUSIC_VIBE_LINES), 4200);
      return;
    }
    if (item.anim === "shy_peek") {
      playOneShot("shy_peek");
      speak(pickRandom(SHY_PEEK_LINES), 4000);
      return;
    }
    if (item.anim === "twirl_happy") {
      setPurity((p) => Math.min(100, p + 10));
      playOneShot("twirl_happy");
      speak(pickRandom(TWIRL_HAPPY_LINES), 4000);
      return;
    }
    if (item.anim === "sleepy_yawn") {
      playOneShot("sleepy_yawn");
      speak(pickRandom(SLEEPY_YAWN_LINES), 4400);
      return;
    }
    playOneShot(item.anim);
    speak(pickRandom(IDLE_LOOK_LINES), 3600);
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

  const activeSprite = useMemo(() => REN_SPRITES[anim], [anim]);

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={() => toggleCollapsed(false)}
        className="fixed bottom-4 right-4 z-[9999] flex items-center gap-2 rounded-md bg-[#060d09]/92 px-3 py-2 font-mono text-xs font-semibold text-emerald-200 shadow-[0_6px_24px_rgba(0,0,0,0.6)] border border-emerald-400/40 backdrop-blur-md hover:border-emerald-300 hover:text-white transition-all cursor-pointer"
        title="叫回五十铃怜"
      >
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span>UNIT://REN 🍀</span>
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
      className="fixed bottom-6 right-6 z-[9999] flex flex-col items-end select-none"
    >
      {/* Speech Bubble — Black-Green / Doppel-Violet Terminal HUD */}
      <AnimatePresence>
        {speech && (
          <motion.div
            key={speech}
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.95, transition: { duration: 0.16 } }}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseEnter={() => setIsBubbleHovered(true)}
            onMouseLeave={() => setIsBubbleHovered(false)}
            className={`absolute right-[268px] bottom-[72px] w-[252px] rounded-md border text-xs leading-relaxed break-words transition-colors backdrop-blur-md shadow-[0_10px_32px_rgba(0,0,0,0.65)] ${
              isDarkAura
                ? "bg-[#11081d]/95 text-purple-100 border-purple-400/55 shadow-purple-950/60"
                : "bg-[#060e0a]/95 text-emerald-50 border-emerald-400/40 shadow-emerald-950/50"
            }`}
            style={{ pointerEvents: "auto" }}
          >
            <div
              className={`flex items-center justify-between px-3 py-1 border-b font-mono text-[10px] tracking-wider ${
                isDarkAura
                  ? "border-purple-400/30 text-purple-300 bg-purple-950/40"
                  : "border-emerald-400/20 text-emerald-400 bg-emerald-950/35"
              }`}
            >
              <span>{isDoppel ? "ALERT://RENATA_DOPPEL" : "UNIT://REN_ISUZU"}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSpeech(null);
                }}
                aria-label="关闭气泡"
                className="text-current opacity-70 hover:opacity-100 text-xs leading-none cursor-pointer px-1"
              >
                ×
              </button>
            </div>
            <p className="m-0 px-3 py-2.5 text-[12.5px]">{speech}</p>
            <div
              className={`absolute top-1/2 -right-[6px] -translate-y-1/2 w-2.5 h-2.5 rotate-45 border-t border-r ${
                isDarkAura
                  ? "bg-[#11081d]/95 border-purple-400/55"
                  : "bg-[#060e0a]/95 border-emerald-400/40"
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main row: Action Dock (left) + Sprite Stage (right) */}
      <div className="relative flex items-end gap-2">
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="relative flex flex-col items-end gap-1.5 mb-2 z-20"
        >
          <SoulGemBadge purity={purity} isDoppel={isDoppel} />

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                markActivity();
                setShowTheater(false);
                setShowInput((v) => !v);
              }}
              className={`p-2 rounded-md shadow-md hover:scale-105 active:scale-95 transition-all border flex items-center justify-center backdrop-blur-md cursor-pointer ${
                isDarkAura
                  ? "bg-[#11081d]/90 border-purple-400/45 text-purple-300 hover:border-purple-300"
                  : "bg-[#060d09]/90 border-emerald-400/35 text-emerald-300 hover:border-emerald-300"
              }`}
              title="和怜聊天"
              aria-label="和怜聊天"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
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
              className={`p-2 rounded-md shadow-md hover:scale-105 active:scale-95 transition-all border flex items-center justify-center backdrop-blur-md cursor-pointer ${
                isDoppel
                  ? "bg-purple-600/85 text-white border-purple-300 animate-pulse"
                  : "bg-[#060d09]/90 border-emerald-400/35 hover:border-emerald-300"
              } ${isThinking ? "opacity-50 cursor-not-allowed" : ""}`}
              title={isDoppel ? "净化灵魂宝石" : "递上四叶草"}
              aria-label={isDoppel ? "净化灵魂宝石" : "递上四叶草"}
            >
              <span className="text-sm leading-none">{isDoppel ? "✨" : "🍀"}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                markActivity();
                setShowInput(false);
                setShowTheater((v) => !v);
              }}
              className={`p-2 rounded-md shadow-md hover:scale-105 active:scale-95 transition-all border text-sm leading-none flex items-center justify-center backdrop-blur-md cursor-pointer ${
                isDarkAura
                  ? "bg-[#11081d]/90 border-purple-400/45 hover:border-purple-300"
                  : "bg-[#060d09]/90 border-emerald-400/35 hover:border-emerald-300"
              }`}
              title="形态小剧场"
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
              className="bg-[#060d09]/85 px-2 py-1 rounded-md shadow-sm hover:scale-105 active:scale-95 transition-all border border-emerald-400/25 hover:border-emerald-400/50 font-mono text-[10px] font-bold text-emerald-300/75 hover:text-emerald-200 flex items-center justify-center backdrop-blur-md cursor-pointer"
              title="暂时收起怜"
              aria-label="暂时收起怜"
            >
              —
            </button>
          </div>

          <AnimatePresence>
            {showTheater && (
              <motion.div
                initial={{ opacity: 0, x: 8, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 8, scale: 0.95 }}
                onClick={(e) => e.stopPropagation()}
                className={`absolute right-12 bottom-0 w-52 rounded-md p-2 shadow-2xl border backdrop-blur-md z-30 ${
                  isDarkAura
                    ? "bg-[#11081d]/95 border-purple-400/50"
                    : "bg-[#060e0a]/95 border-emerald-400/40"
                }`}
              >
                <div className="px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-emerald-400 border-b border-emerald-400/20 mb-1.5">
                  THEATER // 五十铃怜小剧场
                </div>
                <div className="flex flex-col gap-1">
                  {THEATER_ACTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTheaterPick(item)}
                      className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        anim === item.anim
                          ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-semibold"
                          : "hover:bg-emerald-500/10 text-emerald-50/90 border border-transparent"
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="font-mono text-[10px] text-emerald-300/60">
                        {item.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Fixed Foot-Anchored Sprite Stage (original crisp full-color WebP) */}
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
              (anim === "wait" || anim === "flatline" || anim === "idle_look") &&
              !isThinking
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
          style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT }}
          className="relative cursor-pointer active:cursor-grabbing overflow-visible"
          title={
            isDoppel
              ? "点击帮怜净化触电醒来 ⚡"
              : "摸摸怜的头 🍀（连戳4下会晕晕转圈哦）"
          }
        >
          {isDarkAura && (
            <div
              className="pointer-events-none absolute left-1/2 bottom-1 -translate-x-1/2 w-28 h-5 rounded-full bg-purple-500/45 blur-md"
              aria-hidden="true"
            />
          )}

          <img
            key={`${activeSprite.key}-${activeSprite.loop ? "loop" : animNonce}`}
            src={activeSprite.src}
            alt="五十铃怜看板娘"
            width={activeSprite.width}
            height={activeSprite.height}
            decoding="async"
            draggable={false}
            style={{
              width: activeSprite.width,
              height: activeSprite.height,
              left: activeSprite.offsetX,
              top: activeSprite.offsetY,
              maxWidth: "none",
            }}
            className="pointer-events-none absolute select-none drop-shadow-[0_6px_16px_rgba(0,0,0,0.55)]"
          />
        </div>
      </div>

      {/* Chat Input Bar — Terminal Prompt Style */}
      <AnimatePresence>
        {showInput && (
          <motion.form
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            onSubmit={handleChatSubmit}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`mt-1.5 p-1.5 rounded-md shadow-2xl flex items-center border w-64 backdrop-blur-md z-30 ${
              isDarkAura
                ? "bg-[#11081d]/95 border-purple-400/50"
                : "bg-[#060e0a]/95 border-emerald-400/40"
            }`}
          >
            <span className="font-mono text-xs text-emerald-400 pl-2 pr-1">&gt;_</span>
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowInput(false);
              }}
              placeholder="和怜聊聊（试试问难题…）"
              className="bg-transparent border-none outline-none text-xs px-1.5 py-1 w-full text-emerald-50 placeholder-emerald-300/40"
              disabled={isThinking}
              autoFocus
            />
            <button
              type="submit"
              disabled={isThinking || !inputValue.trim()}
              aria-label="发送消息"
              className={`rounded px-2 py-1 ml-1 font-mono text-[11px] flex items-center justify-center transition-colors cursor-pointer ${
                isThinking || !inputValue.trim()
                  ? "bg-emerald-950/60 text-emerald-300/35 cursor-not-allowed"
                  : isDarkAura
                    ? "bg-purple-500/80 hover:bg-purple-500 text-white"
                    : "bg-emerald-500/80 hover:bg-emerald-400 text-[#04100a] font-bold"
              }`}
            >
              TX
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
