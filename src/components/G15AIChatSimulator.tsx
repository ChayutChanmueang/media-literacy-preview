"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Button3D from "@/components/Button3D";
import FullscreenImageViewer from "@/components/FullscreenImageViewer";
import GameSolutionCard from "@/components/GameSolutionCard";
import GameIntro from "@/components/GameIntro";
import ITEMS from "@/data/g15-chat-items.json";
import OpeningTapGuard from "@/components/OpeningTapGuard";
import { pickItemsById, type GameRoundProps } from "@/lib/researchGames";

/**
 * G15 — ลองถาม AI (Generative AI chat simulator)
 *
 * Mock of a generic AI chatbot screen (no real brand). Player taps one of 3
 * suggested questions drawn from the pool; the "AI" thinks, then streams a
 * scripted answer that mirrors what a real assistant would say. The asked chip
 * is replaced by an unseen question so 3 choices stay on screen. After 3 asks a continue button
 * fills over READING_MS (paused while the player holds/scrolls the chat) and presses itself, or the
 * player taps it early; then the end page with a button back to the hub.
 * Dev-hub only, not wired into GameShell/lesson flow.
 */

type ChatImage = { src: string; alt: string };
// a mock SMS the player forwards to the AI (instead of a picture); link is made-up, shown as plain text
type ChatSms = { sender: string; body: string; link: string };

type ChatItem = {
  id: string;
  chip_label: string;
  question: string;
  image: ChatImage | null;
  sms?: ChatSms;
  thinking_steps: string[];
  answer: string[];
  takeaway_icon: string;
  takeaway_title: string;
  takeaway_text: string;
};

type Props = GameRoundProps & {
  /** How many questions the player asks before the game ends (default QUESTIONS_TO_ASK). */
  questionsToAsk?: number;
  onFinish: (stars: number) => void;
  logEvent: (event: string, payload?: Record<string, unknown>) => void;
  onExit?: () => void;
};

type Stage = "idle" | "thinking" | "streaming" | "reading" | "end";

type Inline = { text: string; bold: boolean };
type Block = { kind: "p" | "li"; parts: Inline[]; length: number };

const POOL = ITEMS as ChatItem[];

const THINKING_STEP_MS = 1300;
const STREAM_TICK_MS = 35;
const STREAM_CHARS_PER_TICK = 2;
const READING_MS = 15000;
// Scrolling has no "release" event — resume the reading timer this long after the last scroll.
const SCROLL_RESUME_MS = 1500;
const CHOICE_COUNT = 3;
const QUESTIONS_TO_ASK = 3;

// Fisher–Yates — sort(() => Math.random() - 0.5) is biased toward the original order.
const shuffle = <T,>(items: T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// Thai vowel/tone marks that sit on the previous consonant — never stop the
// stream right before one or it renders as a floating mark for a frame.
const THAI_COMBINING = /[ัิ-ฺ็-๎]/;

// "- " prefix = bullet, "**x**" = bold. Enough markup for the scripted answers.
const parseAnswer = (lines: string[]): Block[] =>
  lines.map((line) => {
    const kind = line.startsWith("- ") ? "li" : "p";
    const body = kind === "li" ? line.slice(2) : line;
    const parts = body
      .split("**")
      .map((text, i) => ({ text, bold: i % 2 === 1 }))
      .filter((part) => part.text.length > 0);
    return { kind, parts, length: parts.reduce((sum, p) => sum + p.text.length, 0) };
  });

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function G15AIChatSimulator(props: Props) {
  const [showHowTo, setShowHowTo] = useState(!props.skipIntro);

  // Intro panel like G16 — the chat mounts only after start so its scroll observers attach to the real DOM
  if (showHowTo) {
    return (
      <GameIntro
        containerClassName="bg-white gp-compact"
        title="ลองถาม เอไอ"
        objective="เลือกคำถามที่อยากรู้ แล้วดูว่า เอไอ ตอบอย่างไร เรียนรู้ว่า เอไอ ช่วยอะไรได้ และต้องระวังอะไรบ้าง"
        choices="เลือกถาม 3 เรื่อง"
        imageSrc="/assets/icons/g15-ask-ai.png"
        onStart={() => {
          setShowHowTo(false);
          props.logEvent("game_intro_start", { game_id: "G15" });
        }}
      />
    );
  }

  return <G15Chat {...props} />;
}

function G15Chat({ onFinish, logEvent, onExit, itemIds, skipIntro, gameNumber, questionsToAsk = QUESTIONS_TO_ASK }: Props) {
  const parsed = useMemo(
    () =>
      Object.fromEntries(
        POOL.map((item) => {
          const blocks = parseAnswer(item.answer);
          const flat = blocks.flatMap((b) => b.parts.map((p) => p.text)).join("");
          return [item.id, { blocks, flat }];
        })
      ) as Record<string, { blocks: Block[]; flat: string }>,
    []
  );

  // Whole pool shuffled once; the first CHOICE_COUNT fill the chips, the rest
  // wait in line to replace whichever chip the player taps. elderly_research_v1: only the topics in `itemIds`, unshuffled.
  const [queue] = useState<ChatItem[]>(() => (itemIds ? pickItemsById(POOL, itemIds) : shuffle(POOL)));
  const [choices, setChoices] = useState<ChatItem[]>(() => queue.slice(0, CHOICE_COUNT));
  const [asked, setAsked] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>("idle");
  const [thinkingStep, setThinkingStep] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [viewerImage, setViewerImage] = useState<ChatImage | null>(null);
  // Reading timer pauses while the player holds a finger down or scrolls —
  // slower readers get as long as they need without a pause button.
  const [holding, setHolding] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const readingPaused = holding || scrolling;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const startLogged = useRef(false);
  const readingLeft = useRef(READING_MS);
  const scrollIdleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoScroll = useRef(0);
  const nextInQueue = useRef(CHOICE_COUNT);
  // The tapped chip is swapped out only after the answer, so the list fading out still shows what was tapped
  const pendingSwap = useRef<string | null>(null);

  const currentId = asked[asked.length - 1] ?? null;
  const currentItem = POOL.find((item) => item.id === currentId) ?? null;

  useEffect(() => {
    // Ref guard: React StrictMode runs effects twice in dev (same pattern as GP1/GP2)
    if (startLogged.current) return;
    startLogged.current = true;
    logEvent("game_start", { game_id: "G15" });
  }, [logEvent]);

  // thinking → next thinking step → streaming
  useEffect(() => {
    if (stage !== "thinking" || !currentItem) return;
    const t = setTimeout(
      () => {
        if (thinkingStep < currentItem.thinking_steps.length - 1) {
          setThinkingStep((s) => s + 1);
        } else {
          setStage("streaming");
        }
      },
      prefersReducedMotion() ? 300 : THINKING_STEP_MS
    );
    return () => clearTimeout(t);
  }, [stage, thinkingStep, currentItem]);

  // streaming — reveal the answer a few characters at a time
  useEffect(() => {
    if (stage !== "streaming" || !currentId) return;
    const { flat } = parsed[currentId];

    const t = setTimeout(() => {
      if (revealed >= flat.length) {
        logEvent("answer_complete", { game_id: "G15", topic_id: currentId, order: asked.length });
        if (asked.length >= questionsToAsk) {
          logEvent("reading_start", { game_id: "G15", reading_ms: READING_MS });
          setStage("reading");
        } else {
          // Swap the tapped chip for the next unseen question, in the same slot so
          // the other chips don't jump around. Pool runs dry → the chip just drops.
          const askedId = pendingSwap.current;
          if (askedId) {
            pendingSwap.current = null;
            const replacement = queue[nextInQueue.current];
            if (replacement) nextInQueue.current += 1;
            setChoices((prev) =>
              prev.flatMap((c) => (c.id !== askedId ? [c] : replacement ? [replacement] : []))
            );
          }
          setStage("idle");
        }
        return;
      }
      if (prefersReducedMotion()) {
        setRevealed(flat.length);
        return;
      }
      let next = Math.min(flat.length, revealed + STREAM_CHARS_PER_TICK);
      while (next < flat.length && THAI_COMBINING.test(flat[next])) next++;
      setRevealed(next);
    }, STREAM_TICK_MS);
    return () => clearTimeout(t);
  }, [stage, revealed, currentId, parsed, asked.length, logEvent, queue, questionsToAsk]);

  // The continue button's auto-advance (Button3D) does the actual countdown; this only tracks the
  // time left for the pause/resume log — each pause banks the time already spent in readingLeft.
  useEffect(() => {
    if (stage !== "reading" || readingPaused) return;
    const startedAt = performance.now();
    return () => {
      readingLeft.current = Math.max(0, readingLeft.current - (performance.now() - startedAt));
    };
  }, [stage, readingPaused]);

  useEffect(() => {
    if (stage !== "reading") return;
    logEvent(readingPaused ? "reading_pause" : "reading_resume", {
      game_id: "G15",
      remaining_ms: Math.round(readingLeft.current),
    });
    // only log on pause/resume transitions, not the initial unpaused render
  }, [readingPaused]); // eslint-disable-line react-hooks/exhaustive-deps

  // release anywhere (even off the chat area) ends the hold
  useEffect(() => {
    if (!holding) return;
    const release = () => setHolding(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [holding]);

  useEffect(() => () => {
    if (scrollIdleTimer.current) clearTimeout(scrollIdleTimer.current);
  }, []);

  // keep the newest text in view unless the player scrolled up to re-read
  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottom.current) return;
    lastAutoScroll.current = performance.now();
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(scrollToBottom, [asked.length, stage, thinkingStep, revealed, scrollToBottom]);

  // The question panel grows/shrinks over PANEL_MS — follow every frame of it so the
  // answer rides up with the panel instead of sliding underneath it
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(scrollToBottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;

    // Our own auto-scroll also fires scroll events — only the player's count.
    if (stage !== "reading" || performance.now() - lastAutoScroll.current < 150) return;
    setScrolling(true);
    if (scrollIdleTimer.current) clearTimeout(scrollIdleTimer.current);
    scrollIdleTimer.current = setTimeout(() => setScrolling(false), SCROLL_RESUME_MS);
  };

  const handlePointerDown = () => {
    if (stage === "reading") setHolding(true);
  };

  // auto = the button's progress fill ran out; otherwise the player tapped it early
  const handleReadingDone = (auto: boolean) => {
    if (stage !== "reading") return;
    logEvent("reading_complete", { game_id: "G15", auto });
    setStage("end");
  };

  const handleAsk = (item: ChatItem) => {
    if (stage !== "idle") return;
    logEvent("question_select", { game_id: "G15", topic_id: item.id, order: asked.length + 1 });
    stickToBottom.current = true;
    pendingSwap.current = item.id;
    setAsked((prev) => [...prev, item.id]);
    setThinkingStep(0);
    setRevealed(0);
    setStage("thinking");
  };

  const handleExit = () => {
    logEvent("game_complete", { game_id: "G15", topics_asked: asked.length });
    if (onExit) onExit();
    else onFinish(3);
  };

  const closeViewer = useCallback(() => setViewerImage(null), []);

  // End page on the shared solution card (green banner + grey card, same as G16's answer page) with the
  // blue Button3D, so G15 ends like the other learning games instead of the old teal premium-card page
  if (stage === "end") {
    return (
      <div className="gp-compact flex min-h-0 flex-1 flex-col bg-white">
        <GameSolutionCard tone="correct" banner="ถามครบแล้ว" heading="สิ่งที่ได้เรียนรู้จาก เอไอ">
          <ul className="flex flex-col gp-gap-12">
            {asked.map((id) => {
              const item = POOL.find((i) => i.id === id);
              if (!item) return null;
              return (
                <Takeaway key={id} icon={item.takeaway_icon} title={item.takeaway_title}>
                  {item.takeaway_text}
                </Takeaway>
              );
            })}
          </ul>
        </GameSolutionCard>

        <div className="shrink-0 gp-px-24 gp-pb-action-bar gp-pt-22">
          <Button3D onClick={handleExit}>กดเพื่อไปต่อ</Button3D>
        </div>
      </div>
    );
  }

  // Figma 3076:13534 / 13563 / 13548 — gradient behind the question list, flat while the AI answers
  const showChoices = stage === "idle" && choices.length > 0;
  const gradientBg = showChoices || stage === "reading";
  return (
    <div className={`gp-compact relative isolate flex flex-col flex-1 min-h-0 bg-[#E8EAF3]`}>
      {skipIntro && <OpeningTapGuard />}
      {/* gradient as its own layer so it fades with the panel (a background-image can't transition) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-[#E8EAF3] from-50% to-[#B0E2F5] to-95% transition-opacity duration-[400ms] ease-out motion-reduce:transition-none ${
          gradientBg ? "opacity-100" : "opacity-0"
        }`}
      />
      {/* elderly_research_v1 (US-CF-55): same spot and style as G16 */}
      {gameNumber && <p className="shrink-0 gp-pt-20 text-center gp-type-button text-[#4B4B4B]">เกมที่ {gameNumber}</p>}

      {/* Header — generic chatbot name, no real brand. Figma caption is 18px; 20px here per the AGENT.md minimum. */}
      <p className={`shrink-0 ${gameNumber ? "gp-pt-12" : "gp-pt-40"} gp-pb-12 px-[24px] text-center gp-type-body`}>
        <span className="text-[#4B4B4B]">เอไอ ผู้ช่วยแอป</span> <span className="text-[#A5A5A5]">เอไอ (จำลอง)</span>
      </p>

      {/* Conversation */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        className="flex-1 min-h-0 overflow-y-auto px-[24px] gp-py-12"
      >
        <div className="flex flex-col gp-gap-20 min-h-full">
          {asked.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center gp-gap-20 flex-1 gp-py-20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/g15-ai-avatar-large.svg" alt="" aria-hidden="true" className="gp-size-104 shrink-0" />
              <div className="flex flex-col items-center gp-gap-8">
                <p className="gp-type-h3 text-black">
                  สวัสดีค่ะ
                  <br />
                  วันนี้อยากรู้อะไรคะ
                </p>
                {/* Figma 18px → 20px (AGENT.md minimum) */}
                <p className="gp-type-body text-[#595959]">แตะเลือกคำถามด้านล่างได้เลย</p>
              </div>
            </div>
          )}

          {asked.map((id) => {
            const item = POOL.find((i) => i.id === id)!;
            const isCurrent = id === currentId;
            const aiStage = isCurrent && (stage === "thinking" || stage === "streaming") ? stage : "done";
            return (
              <React.Fragment key={id}>
                <UserBubble item={item} onOpenImage={setViewerImage} />
                <AiMessage
                  blocks={parsed[id].blocks}
                  stage={aiStage}
                  revealed={aiStage === "streaming" ? revealed : Infinity}
                  thinkingLabel={item.thinking_steps[isCurrent ? thinkingStep : 0]}
                />
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Question choices — only between answers (Figma: hidden while the AI is answering) */}
      <SlidePanel open={showChoices}>
        <div className="px-[24px] gp-pt-20 gp-pb-action-bar flex flex-col gp-gap-12">
          <p className="text-center gp-type-button text-black">เลือกคำถาม 1 ข้อ</p>
          {choices.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleAsk(item)}
              className="flex w-full items-center justify-center gp-tap-min-h-60 px-[16px] gp-py-4 rounded-[20px] border-2 border-solid border-[#A5A5A5] bg-white text-center gp-type-button text-[#4B4B4B] cursor-pointer transition-colors active:bg-[#D9F1FA]"
            >
              {item.chip_label}
            </button>
          ))}
        </div>
      </SlidePanel>

      <SlidePanel open={stage === "reading"}>
        {/* Mounted only in "reading": the button's fill animation and auto-advance timer start on
            mount — mounted earlier (hidden) they would already be running. Holding/scrolling the chat
            pauses both; tapping the button goes on right away. */}
        {stage === "reading" && (
          <div className="px-[24px] gp-pt-20 gp-pb-action-bar flex flex-col gp-gap-12">
            <p className="text-center gp-type-button text-[#4B4B4B]" role="status">
              {readingPaused
                ? "หยุดเวลาไว้ให้แล้ว อ่านได้ตามสบายค่ะ"
                : "ถามครบแล้ว ค่อย ๆ อ่านคำตอบได้เลยค่ะ (แตะค้างหรือเลื่อนจอเพื่อหยุดเวลา)"}
            </p>
            <Button3D
              onClick={() => handleReadingDone(false)}
              autoAdvanceMs={READING_MS}
              onAutoAdvance={() => handleReadingDone(true)}
              autoAdvancePaused={readingPaused}
            >
              กดเพื่อไปต่อ
            </Button3D>
          </div>
        )}
      </SlidePanel>

      {viewerImage && (
        <FullscreenImageViewer src={viewerImage.src} alt={viewerImage.alt} caption={null} onClose={closeViewer} />
      )}
    </div>
  );
}

// Bottom panel that fades in + slides up while its height opens (pushing the chat up), and the
// reverse on close. Height animates via grid rows 0fr ↔ 1fr, so no measuring is needed.
function SlidePanel({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      inert={!open}
      className={`grid shrink-0 transition-[grid-template-rows] duration-[400ms] ease-out motion-reduce:transition-none ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={`transition-[opacity,translate] duration-[400ms] ease-out motion-reduce:transition-none ${
            open ? "opacity-100 translate-y-0" : "opacity-0 translate-y-[48px]"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function UserBubble({ item, onOpenImage }: { item: ChatItem; onOpenImage: (img: ChatImage) => void }) {
  return (
    <div className="flex flex-col items-end gap-2">
      {item.image && (
        <button
          onClick={() => onOpenImage(item.image!)}
          className="rounded-[20px] overflow-hidden border-2 border-[#D9D9D9] cursor-pointer max-w-[60%]"
          aria-label={`ดูรูปเต็มจอ: ${item.image.alt}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.image.src} alt={item.image.alt} className="block w-full gp-max-h-240 object-cover" />
        </button>
      )}
      {item.sms && (
        <div className="max-w-[85%] px-[20px] gp-py-16 rounded-[20px] border-2 border-solid border-[#D9D9D9] bg-[#F2F2F2] gp-type-body text-[#1a1a1a]">
          <p className="font-semibold text-[#595959]">ข้อความ SMS จำลอง</p>
          <p className="gp-mt-8 font-semibold">ผู้ส่ง: {item.sms.sender}</p>
          <p className="gp-mt-8">{item.sms.body}</p>
          <p className="gp-mt-8 break-all">
            <span className="underline text-[#0B5CAD]">{item.sms.link}</span>{" "}
            <span className="text-[#595959]">(ลิงก์สมมติ)</span>
          </p>
        </div>
      )}
      {/* Figma 3076:13565 — white pill, grey border */}
      <div className="max-w-[85%] px-[20px] gp-py-16 rounded-[40px] border-2 border-solid border-[#D9D9D9] bg-white gp-type-button text-[#595959]">
        {item.question}
      </div>
    </div>
  );
}

function AiMessage({
  blocks,
  stage,
  revealed,
  thinkingLabel,
}: {
  blocks: Block[];
  stage: "thinking" | "streaming" | "done";
  revealed: number;
  thinkingLabel: string;
}) {
  if (stage === "thinking") {
    return (
      <div className="flex items-center gap-[8px]">
        <AiAvatar pulsing />
        <span className="gp-type-body text-[#595959] motion-safe:animate-pulse">{thinkingLabel}</span>
      </div>
    );
  }

  // Walk the blocks, spending the "revealed" character budget in order.
  let budget = revealed;
  const visible: { kind: Block["kind"]; parts: Inline[] }[] = [];
  for (const block of blocks) {
    if (budget <= 0) break;
    const parts: Inline[] = [];
    for (const part of block.parts) {
      if (budget <= 0) break;
      parts.push({ ...part, text: part.text.slice(0, budget) });
      budget -= part.text.length;
    }
    visible.push({ kind: block.kind, parts });
  }

  // group consecutive bullets into one list
  const groups: { kind: Block["kind"]; items: Inline[][] }[] = [];
  for (const block of visible) {
    const last = groups[groups.length - 1];
    if (block.kind === "li" && last?.kind === "li") last.items.push(block.parts);
    else groups.push({ kind: block.kind, items: [block.parts] });
  }

  const renderParts = (parts: Inline[]) =>
    parts.map((part, i) => (part.bold ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>));

  // Figma 3076:13567 — 40px avatar, 8px gap, 20/30 body text
  return (
    <div className="flex items-start gap-[8px]">
      <AiAvatar />
      <div className="flex-1 min-w-0 flex flex-col gp-gap-8 gp-type-body text-[#4B4B4B]">
        {groups.map((group, gi) =>
          group.kind === "li" ? (
            <ul key={gi} className="list-disc pl-6 flex flex-col gap-1.5">
              {group.items.map((parts, li) => (
                <li key={li}>{renderParts(parts)}</li>
              ))}
            </ul>
          ) : (
            <p key={gi}>{renderParts(group.items[0])}</p>
          )
        )}
        {stage === "streaming" && (
          <span className="inline-block w-3 h-3 rounded-full bg-[#00A3E0] motion-safe:animate-pulse" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

function AiAvatar({ pulsing = false }: { pulsing?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/games/g15-ai-avatar.svg"
      alt=""
      aria-hidden="true"
      className={`size-[40px] shrink-0 ${pulsing ? "motion-safe:animate-spin" : ""}`}
      style={pulsing ? { animationDuration: "2.5s" } : undefined}
    />
  );
}

function Takeaway({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  // Row like G16's reason list on the solution card: tinted box, round badge (emoji instead of a number)
  return (
    <li className="flex gp-gap-10 rounded-[12px] bg-[#f0fdf4] gp-px-12 gp-py-12">
      <span
        aria-hidden="true"
        className="flex gp-size-40 shrink-0 items-center justify-center rounded-full bg-white gp-text-24 leading-none"
        data-type-exempt="icon emoji"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gp-gap-4">
        <strong className="gp-type-button text-[#4B4B4B]">{title}</strong>
        <span>{children}</span>
      </div>
    </li>
  );
}
