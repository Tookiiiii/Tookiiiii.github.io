import React, { useCallback, useEffect, useRef, useState } from "react";
import RenLiveCanvas, { type RenLiveCanvasHandle } from "./live/RenLiveCanvas";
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
  READ_NOTES_LINES,
  REN_SPRITES,
  type RenAnimKey,
  type RenMood,
  SHOCK_PURIFY_LINES,
  SHY_PEEK_LINES,
  SLEEP_NAP_LINES,
  SLEEPY_WHISPERS,
  SLEEPY_YAWN_LINES,
  STAFF_SPIN_LINES,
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
  const purityRef = useRef(purity);
  purityRef.current = purity;
  const [speech, setSpeech] = useState<string | null>(null);
  const [showInput, setShowInput] = useState(false);
  const [showTheater, setShowTheater] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [quoteContext, setQuoteContext] = useState<{
    selection: string;
    pageTitle: string;
  } | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isBubbleHovered, setIsBubbleHovered] = useState(false);
  const [isContainerHovered, setIsContainerHovered] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const liveCanvasRef = useRef<RenLiveCanvasHandle | null>(null);

  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    lastTs: number;
    moved: boolean;
  } | null>(null);
  const isHoveredRef = useRef(false);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechDurationRef = useRef<number>(4800);
  const wasBubbleHoveredRef = useRef<boolean>(false);
  const isBubbleHoveredRef = useRef<boolean>(false);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shadowChainRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delayedSpeakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const isDoppelRef = useRef(false);
  isDoppelRef.current = isDoppel;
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
    clearTimer(delayedSpeakTimerRef);
    setSpeech(text);
    const autoMs =
      durationMs ?? Math.max(4200, Math.min(11000, text.length * 105));
    speechDurationRef.current = autoMs;
    if (!isBubbleHoveredRef.current) {
      speechTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setSpeech(null);
      }, autoMs);
    }
  }, []);

  // Restore minimized preference, entrance, and gentle sequential idle preloader (1 sprite / 220ms -> zero hitch, zero blink!)
  useEffect(() => {
    isMountedRef.current = true;
    let startCollapsed = false;
    try {
      if (localStorage.getItem(STORAGE_COLLAPSED_KEY) === "1") {
        startCollapsed = true;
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

    if (!startCollapsed) {
      // Enter immediately on mount (no artificial 350ms blank wait)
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
    }

    return () => {
      isMountedRef.current = false;
      clearTimer(speechTimerRef);
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      clearTimer(overloadTimerRef);
      clearTimer(delayedSpeakTimerRef);
    };
  }, []);

  // Pause speech auto-hide while pointer hovers over speech bubble (never clobber speak()'s adaptive timer!)
  useEffect(() => {
    isBubbleHoveredRef.current = isBubbleHovered;
    if (isBubbleHovered) {
      wasBubbleHoveredRef.current = true;
      clearTimer(speechTimerRef);
    } else if (wasBubbleHoveredRef.current) {
      wasBubbleHoveredRef.current = false;
      if (speech) {
        clearTimer(speechTimerRef);
        const resumeMs = Math.max(3800, Math.min(speechDurationRef.current, 6500));
        speechTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) setSpeech(null);
        }, resumeMs);
      }
    }
  }, [isBubbleHovered]);

  // Reset hover flags whenever the speech bubble unmounts so future speak() calls auto-hide normally
  useEffect(() => {
    if (!speech) {
      isBubbleHoveredRef.current = false;
      wasBubbleHoveredRef.current = false;
      setIsBubbleHovered(false);
    }
  }, [speech]);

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
      purityRef.current = 0;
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
      purityRef.current = 100;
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

  const markActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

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
      const nextPurity = Math.max(0, purityRef.current - 20);
      purityRef.current = nextPurity;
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
      const nextP = Math.min(100, Math.max(35, purityRef.current + 35));
      purityRef.current = nextP;
      setPurity(nextP);
      playOneShot("pet_blush");
      speak("呼……被你轻轻摸了一下，阴影好像散开了一点 🍀", 4000);
      return;
    }

    if (anim === "sleep_nap") {
      const nextP = Math.min(100, purityRef.current + 10);
      purityRef.current = nextP;
      setPurity(nextP);
      playOneShot("stretch_refresh", isBgmPlayingRef.current ? "music_vibe" : "wait");
      speak(pickRandom(STRETCH_REFRESH_LINES), 4000);
      return;
    }

    const nextPetP = Math.min(100, purityRef.current + 10);
    purityRef.current = nextPetP;
    setPurity(nextPetP);
    const petRotation: { anim: RenAnimKey; lines: string[] }[] = [
      { anim: "pet_blush", lines: PET_BLUSH_LINES },
      { anim: "reaction", lines: PET_HOP_LINES },
      { anim: "twirl_happy", lines: TWIRL_HAPPY_LINES },
    ];
    const picked = petRotation[petIdxRef.current % petRotation.length];
    petIdxRef.current += 1;
    playOneShot(picked.anim);
    speak(pickRandom(picked.lines), 3800);
  };

  const dispatchChat = async (
    userMessage: string,
    action: "chat" | "clover" = "chat",
    overrideContext?: { selection?: string; pageTitle?: string }
  ) => {
    if (isThinking) return;
    markActivity();
    setShowTheater(false);

    const activeQuote =
      action === "chat"
        ? overrideContext?.selection
          ? {
              selection: overrideContext.selection,
              pageTitle: overrideContext.pageTitle || document.title,
            }
          : quoteContext
        : null;
    if (action === "chat" && quoteContext) {
      setQuoteContext(null);
    }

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
          setAnim("read_notes");
          setAnimNonce((n) => n + 1);
          speak("……嗯、让我翻翻笔记仔细确认一下哦……", 4500);
        }, 4200);
      }
    }

    const applyMoodResult = (replyText: string, mood: RenMood) => {
      clearTimer(overloadTimerRef);
      if (action === "clover") {
        if (isDoppelRef.current) {
          purifyFromDoppel();
          clearTimer(delayedSpeakTimerRef);
          delayedSpeakTimerRef.current = setTimeout(() => {
            delayedSpeakTimerRef.current = null;
            if (isMountedRef.current) speak(replyText);
          }, 1150);
          return;
        }
        const nextP = Math.min(100, purityRef.current + 30);
        purityRef.current = nextP;
        setPurity(nextP);
        speak(replyText);
        return;
      }

      if (mood === "shock") {
        if (isDoppelRef.current) {
          purifyFromDoppel();
          clearTimer(delayedSpeakTimerRef);
          delayedSpeakTimerRef.current = setTimeout(() => {
            delayedSpeakTimerRef.current = null;
            if (isMountedRef.current) speak(replyText);
          }, 1150);
        } else {
          triggerDizzySequence(replyText);
        }
        return;
      }

      if (isDoppelRef.current) {
        // Already in Doppel: never replay doppel_intro and never bypass shock/clover purification
        speak(replyText);
        return;
      }

      if (mood === "doppel" || hardPrompt) {
        triggerDoppelSequence(replyText);
        return;
      }
      if (mood === "battle" || isBattlePrompt(userMessage)) {
        const nextP = Math.max(20, purityRef.current - 4);
        purityRef.current = nextP;
        setPurity(nextP);
        const battlePool: RenAnimKey[] = ["attackv_full", "staff_spin"];
        const chosen = battlePool[battleIdxRef.current % battlePool.length];
        battleIdxRef.current += 1;
        playOneShot(chosen);
        speak(replyText);
        return;
      }
      if (isMusicPrompt(userMessage)) {
        const nextP = Math.min(100, purityRef.current + 8);
        purityRef.current = nextP;
        setPurity(nextP);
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
        const nextP = Math.min(100, purityRef.current + 10);
        purityRef.current = nextP;
        setPurity(nextP);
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
        const nextP = Math.min(100, purityRef.current + 8);
        purityRef.current = nextP;
        setPurity(nextP);
        const shyPool: RenAnimKey[] = ["shy_peek", "tea_sip", "pet_blush"];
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

      const nextPurity = Math.max(0, purityRef.current - 3);
      purityRef.current = nextPurity;
      setPurity(nextPurity);
      if (nextPurity <= 0) {
        triggerDoppelSequence(replyText);
      } else {
        if (/(笔记|教程|逆向|代码|ctf|pwn|密码|算法|内核|rop|加密|数学|工具|原理|学习|茶|休息)/i.test(userMessage)) {
          playOneShot(
            /(茶|休息|喝)/i.test(userMessage) ? "tea_sip" : "read_notes"
          );
        } else {
          setAnim(settleIdleOrStance());
        }
        speak(replyText);
      }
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
            ...(activeQuote?.selection
              ? {
                  selection: activeQuote.selection,
                  pageTitle: activeQuote.pageTitle,
                }
              : {}),
          },
        }),
      });

      if (res.status === 429) {
        applyMoodResult(
          "……慢、慢一点啦，我刚说完上一句还有点喘不过气呢，稍等几秒再问我好不好？",
          "shy"
        );
        return;
      }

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

  // Global ren:ask bridge (from article text selection popover & Ctrl+K palette)
  const dispatchChatRef = useRef(dispatchChat);
  dispatchChatRef.current = dispatchChat;
  useEffect(() => {
    const onAsk = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          prompt?: string;
          selection?: string;
          pageTitle?: string;
          autoSend?: boolean;
        }>
      ).detail;
      if (!detail) return;
      markActivity();
      setIsCollapsed(false);
      try {
        localStorage.setItem(STORAGE_COLLAPSED_KEY, "0");
      } catch {
        // ignore
      }
      const sel = (detail.selection || "").trim();
      const title = (detail.pageTitle || document.title || "").trim();
      if (detail.autoSend) {
        setShowInput(false);
        setShowTheater(false);
        setQuoteContext(null);
        void dispatchChatRef.current(
          detail.prompt || "请帮我通俗解释一下这段内容的核心原理",
          "chat",
          sel ? { selection: sel, pageTitle: title } : undefined
        );
      } else {
        setShowTheater(false);
        if (sel) {
          setQuoteContext({ selection: sel, pageTitle: title });
        }
        setInputValue(detail.prompt || "");
        setShowInput(true);
      }
    };
    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<{ reply?: string; mood?: RenMood }>).detail;
      if (!detail) return;
      markActivity();
      setIsCollapsed(false);
      try {
        localStorage.setItem(STORAGE_COLLAPSED_KEY, "0");
      } catch {
        // ignore
      }
      if (isDoppelRef.current) {
        speak(detail.reply || "……哇！太厉害啦，等净化完一定给你四叶草……🍀✨");
        return;
      }
      const nextP = Math.min(100, purityRef.current + 12);
      purityRef.current = nextP;
      setPurity(nextP);
      playOneShot("activate_cheer");
      speak(detail.reply || "……哇！太厉害啦，请收下这朵四叶草……🍀✨");
    };
    window.addEventListener("ren:ask", onAsk);
    window.addEventListener("ren:celebrate", onCelebrate);
    return () => {
      window.removeEventListener("ren:ask", onAsk);
      window.removeEventListener("ren:celebrate", onCelebrate);
    };
  }, [markActivity, playOneShot, speak]);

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
    if (isThinking) return;
    markActivity();
    setShowTheater(false);
    setShowInput(false);
    clearTimer(overloadTimerRef);
    clearTimer(delayedSpeakTimerRef);

    if (anim === "doppel_intro" || anim === "doppel_shock") return;
    if (isDoppelRef.current) {
      if (item.anim === "doppel_intro" || item.anim === "doppel_hover") {
        setAnim("doppel_hover");
        setAnimNonce((n) => n + 1);
        speak(pickRandom(DOPPEL_LINES), 6500);
        return;
      }
      speak("……灵魂宝石现在还黑漆漆的呢，先点右边 ✨ 净化我，再切换其他动作好不好？", 4200);
      return;
    }

    if (item.anim === "doppel_intro" || item.anim === "doppel_hover") {
      triggerDoppelSequence(undefined, false);
      return;
    }
    if (item.anim === "shadow_wait") {
      clearTimer(animTimerRef);
      clearTimer(shadowChainRef);
      purityRef.current = 20;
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
      star_wish: STAR_WISH_LINES,
      shy_peek: SHY_PEEK_LINES,
      twirl_happy: TWIRL_HAPPY_LINES,
      sleepy_yawn: SLEEPY_YAWN_LINES,
    };

    if (item.anim === "twirl_happy" || item.anim === "star_wish" || item.anim === "tea_sip") {
      const nextP = Math.min(100, purityRef.current + 10);
      purityRef.current = nextP;
      setPurity(nextP);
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
      if (isDoppelRef.current || purityRef.current <= 0) {
        clearTimer(animTimerRef);
        clearTimer(shadowChainRef);
        setAnim("doppel_hover");
        setAnimNonce((n) => n + 1);
        speak("……还在魔女化状态哦，点右边 ✨ 就能净化我……", 4500);
      } else {
        playOneShot("app");
        speak("……我回来啦，有什么需要随时叫我 🍀", 3600);
      }
      requestAnimationFrame(() => liveCanvasRef.current?.invalidateBounds());
    }
  };

  // Clamp dynamic drag position inside the viewport when window resizes
  useEffect(() => {
    const onResize = () => {
      const root = rootRef.current;
      if (!root) return;
      const minX = -(window.innerWidth - 140);
      const minY = -(window.innerHeight - 190);
      const cx = Math.round(Math.max(minX, Math.min(16, dragOffsetRef.current.x)));
      const cy = Math.round(Math.max(minY, Math.min(16, dragOffsetRef.current.y)));
      dragOffsetRef.current = { x: cx, y: cy };
      root.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      liveCanvasRef.current?.invalidateBounds();
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Sync dragged transform back onto root DOM after expanding from collapsed pill, and reset hover flags on collapse
  useEffect(() => {
    if (isCollapsed) {
      setIsContainerHovered(false);
      isHoveredRef.current = false;
      isBubbleHoveredRef.current = false;
      wasBubbleHoveredRef.current = false;
      setIsBubbleHovered(false);
      return;
    }
    const root = rootRef.current;
    if (!root) return;
    const minX = -(window.innerWidth - 140);
    const minY = -(window.innerHeight - 190);
    const cx = Math.round(Math.max(minX, Math.min(16, dragOffsetRef.current.x)));
    const cy = Math.round(Math.max(minY, Math.min(16, dragOffsetRef.current.y)));
    dragOffsetRef.current = { x: cx, y: cy };
    root.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    requestAnimationFrame(() => liveCanvasRef.current?.invalidateBounds());
  }, [isCollapsed]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: dragOffsetRef.current.x,
      originY: dragOffsetRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTs: performance.now(),
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    const root = rootRef.current;
    if (!st || st.pointerId !== e.pointerId || !root) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) >= 6) {
      st.moved = true;
    }
    if (!st.moved) return;

    const minX = -(window.innerWidth - 140);
    const minY = -(window.innerHeight - 190);
    const nx = Math.round(Math.max(minX, Math.min(16, st.originX + dx)));
    const ny = Math.round(Math.max(minY, Math.min(16, st.originY + dy)));
    dragOffsetRef.current = { x: nx, y: ny };
    root.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;

    const now = performance.now();
    const dtSec = Math.max(0.004, (now - st.lastTs) / 1000);
    const vx = (e.clientX - st.lastX) / dtSec;
    const vy = (e.clientY - st.lastY) / dtSec;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.lastTs = now;
    liveCanvasRef.current?.injectDragVelocity(vx, vy);
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (st.moved) {
      liveCanvasRef.current?.invalidateBounds();
    } else if (e.type === "pointerup") {
      handleRenClick();
    }
  };

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={() => toggleCollapsed(false)}
        className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom,0px))] right-2.5 sm:bottom-4 sm:right-3 z-[9999] flex items-center gap-1.5 rounded-full bg-[var(--bg-panel-solid)] px-3 py-1.5 text-xs font-medium text-[var(--accent-soft)] shadow-[var(--panel-accent-shadow)] border border-[var(--border-mid)] hover:border-[var(--border-bright)] transition-[border-color,color,background-color] cursor-pointer"
        title="叫回五十铃怜"
      >
        <span>🍀</span>
        <span>五十铃怜</span>
      </button>
    );
  }

  return (
    <div
      ref={rootRef}
      style={{ touchAction: "none", willChange: "transform" }}
      onMouseEnter={() => setIsContainerHovered(true)}
      onMouseLeave={() => setIsContainerHovered(false)}
      className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom,0px))] right-1 sm:right-3 sm:bottom-4 z-[9999] flex flex-col items-end select-none"
    >
      {/* Main row: [Left Speech Bubble/Input + Tight-Bounds Sprite Stage] + [Right Hover-Reveal Action Dock] */}
      <div className="relative flex items-end gap-2 max-sm:scale-[0.84] max-sm:origin-bottom-right">
        <div className="relative">
          {/* Speech Bubble: overhead on mobile (zero left overflow), snug left on desktop (lifts gently when input is open) */}
          {speech && (
            <div
              key={speech}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseEnter={() => setIsBubbleHovered(true)}
              onMouseLeave={() => setIsBubbleHovered(false)}
              className={`ren-pop-in absolute bottom-full right-0 mb-2 w-[min(248px,calc(100vw-1.5rem))] sm:right-full sm:mr-2 sm:mb-0 sm:w-[244px] rounded-lg border bg-[var(--bg-panel-solid)] text-[var(--text-main)] border-[var(--border-mid)] text-xs leading-relaxed break-words transition-colors shadow-[var(--panel-accent-shadow)] px-3.5 py-2.5 z-30 ${
                showInput ? "sm:bottom-[86px]" : "sm:bottom-[66px]"
              }`}
              style={{ pointerEvents: "auto" }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  isBubbleHoveredRef.current = false;
                  wasBubbleHoveredRef.current = false;
                  setIsBubbleHovered(false);
                  clearTimer(speechTimerRef);
                  setSpeech(null);
                }}
                aria-label="关闭气泡"
                className="float-right ml-1.5 -mt-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)] text-xs leading-none cursor-pointer"
              >
                ×
              </button>
              <p className="m-0 text-[12.5px] whitespace-pre-line">{speech}</p>
              <div className="sm:hidden absolute -bottom-[5px] right-10 w-2.5 h-2.5 rotate-45 border-b border-r bg-[var(--bg-panel-solid)] border-[var(--border-mid)]" />
              <div className="hidden sm:block absolute top-1/2 -right-[5px] -translate-y-1/2 w-2.5 h-2.5 rotate-45 border-t border-r bg-[var(--bg-panel-solid)] border-[var(--border-mid)]" />
            </div>
          )}

          {/* 60/120/300fps Live Skeletal Canvas Stage (tight hitbox, native Pointer Capture drag) */}
          <div
            ref={stageBoxRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerEnd}
            onPointerCancel={handleStagePointerEnd}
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
            {/* Static GPU-cached ground contact shadow (replaces costly per-frame canvas drop-shadow blur) */}
            {isDarkAura ? (
              <div
                className="pointer-events-none absolute left-1/2 bottom-1 -translate-x-1/2 w-28 h-5 rounded-full bg-[radial-gradient(closest-side,rgba(168,85,247,0.34),transparent)]"
                aria-hidden="true"
              />
            ) : (
              <div
                className="pointer-events-none absolute left-1/2 bottom-1.5 -translate-x-1/2 w-20 h-3.5 rounded-full bg-[radial-gradient(closest-side,rgba(12,38,28,0.22),transparent)]"
                aria-hidden="true"
              />
            )}

            <RenLiveCanvas
              ref={liveCanvasRef}
              anim={anim}
              animNonce={animNonce}
              containerRef={stageBoxRef}
            />
          </div>

          {/* Desktop Chat Input Bar anchored left of Ren's feet (never lifts sprite into TOC!) */}
          {showInput && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="ren-pop-in flex flex-col items-end gap-1.5 absolute right-full mr-2.5 bottom-0.5 w-[272px] z-30"
            >
              {quoteContext && (
                <div className="w-full flex items-center justify-between gap-2 px-2.5 py-1 rounded-md border border-[var(--border-mid)] bg-[var(--bg-panel-solid)] text-[11px] text-[var(--accent-soft)] shadow-sm">
                  <span className="truncate">
                    📑 引用：「{quoteContext.selection.slice(0, 26)}
                    {quoteContext.selection.length > 26 ? "…" : ""}」
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuoteContext(null)}
                    aria-label="清除引用"
                    className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-heading)] cursor-pointer leading-none"
                  >
                    ×
                  </button>
                </div>
              )}
              <form
                onSubmit={handleChatSubmit}
                className="p-1.5 rounded-full shadow-[var(--panel-accent-shadow)] flex items-center border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] w-full"
              >
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setShowInput(false);
                  }}
                  placeholder={quoteContext ? "想问怜关于这段的什么…" : "和怜说点什么…"}
                  className="bg-transparent border-none outline-none text-xs px-3 py-1 w-full text-[var(--text-main)] placeholder-[var(--text-muted)]"
                  disabled={isThinking}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={isThinking || !inputValue.trim()}
                  aria-label="发送消息"
                  className={`rounded-full px-2.5 py-1 ml-1 text-xs shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                    isThinking || !inputValue.trim()
                      ? "bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-50 cursor-not-allowed"
                      : "bg-[var(--accent)] hover:bg-[var(--accent-bright)] text-[var(--accent-btn-text)] font-semibold"
                  }`}
                >
                  发送
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right-Side Hover-Reveal Action Dock (hidden out of mobile flow when idle so Ren hugs right edge!) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`relative flex-col items-center gap-1.5 mb-2 z-20 transition-[opacity,transform] duration-200 ${
            showControls
              ? "flex opacity-100 translate-x-0 pointer-events-auto"
              : "hidden sm:flex opacity-0 -translate-x-2 pointer-events-none"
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
              disabled={isThinking}
              onClick={(e) => {
                e.stopPropagation();
                if (isThinking) return;
                markActivity();
                setShowInput(false);
                setShowTheater((v) => !v);
              }}
              className={`w-8 h-8 rounded-full shadow-sm hover:scale-105 active:scale-95 transition-all border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] hover:border-[var(--border-bright)] text-xs leading-none flex items-center justify-center cursor-pointer ${
                isThinking ? "opacity-50 cursor-not-allowed" : ""
              }`}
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

          {showTheater && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="ren-pop-in absolute right-0 bottom-full mb-2 w-[236px] rounded-lg p-1.5 shadow-[var(--panel-accent-shadow)] border bg-[var(--bg-panel-solid)] border-[var(--border-mid)] z-40"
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
