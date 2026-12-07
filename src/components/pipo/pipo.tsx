"use client";

import * as React from "react";
import { motion, useReducedMotion, type TargetAndTransition, type Transition } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * PIPO — the app's piggy bank mascot.
 *
 * One SVG character, many states. Every page uses this component so PIPO
 * always looks exactly the same; only expression (mood) and motion (action)
 * change.
 */
export type PipoMood = "happy" | "excited" | "calm" | "concerned" | "worried";
export type PipoAction = "idle" | "wave" | "save" | "celebrate" | "loading" | "boop";

export interface PipoProps {
  mood?: PipoMood;
  action?: PipoAction;
  /** Change this number to replay a one-shot action (save / celebrate / boop). */
  playKey?: number;
  /** Holds a gold coin in the right hoof. */
  holdingCoin?: boolean;
  size?: number | string;
  className?: string;
  title?: string;
  /** Static render for tiny placements (no loops). */
  still?: boolean;
}

const C = {
  hoof: "#4A1F2A",
  hoofLine: "#2E1219",
  slot: "#A93A6E",
  nostril: "#C24F86",
  mouth: "#5A1A2E",
  tongue: "#F2779B",
  brow: "#5B2A35",
  pupil: "#24141B",
  earInner: "#F27AAE",
  cheek: "#FF5C93",
};

/** Per-instance prefix so gradient ids never collide (a hidden PIPO would break shared ids). */
const PidContext = React.createContext("pipo");

function Sparkle({ x, y, s = 1, delay = 0, color = "#FBBF24", play }: { x: number; y: number; s?: number; delay?: number; color?: string; play: number }) {
  return (
    <motion.path
      key={play}
      d="M0 -10 C1.5 -2 2 -1.5 10 0 C2 1.5 1.5 2 0 10 C-1.5 2 -2 1.5 -10 0 C-2 -1.5 -1.5 -2 0 -10 Z"
      fill={color}
      transform={`translate(${x} ${y}) scale(${s})`}
      initial={{ opacity: 0, scale: 0 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0, 1.1, 0.9, 0], rotate: [0, 45, 90] }}
      transition={{ duration: 1.1, delay, ease: "easeOut" }}
      style={{ originX: 0.5, originY: 0.5 }}
    />
  );
}

function Coin({ r = 20, tilt = 1 }: { r?: number; tilt?: number }) {
  const pid = React.useContext(PidContext);
  return (
    <g>
      <ellipse rx={r * tilt} ry={r} fill={`url(#${pid}-coin-edge)`} transform="translate(2.2 1.6)" />
      <ellipse rx={r * tilt} ry={r} fill={`url(#${pid}-coin)`} />
      <ellipse rx={r * tilt * 0.74} ry={r * 0.74} fill="none" stroke="#D99A06" strokeWidth={r * 0.08} opacity={0.75} />
      <text
        x={0}
        y={r * 0.36}
        textAnchor="middle"
        fontSize={r * 1.05}
        fontWeight={800}
        fill="#C68304"
        fontFamily="'Plus Jakarta Sans Variable', system-ui, sans-serif"
        transform={`scale(${tilt} 1)`}
      >
        ₱
      </text>
      <ellipse rx={r * tilt * 0.3} ry={r * 0.14} cx={-r * 0.35 * tilt} cy={-r * 0.55} fill="#FFFBEB" opacity={0.7} />
    </g>
  );
}

/** Arm drawn pointing up from its shoulder (0,0); rotation is applied by the parent. */
function ArmShape() {
  const pid = React.useContext(PidContext);
  return (
    <g>
      <rect x={-10} y={-44} width={20} height={52} rx={10} fill={`url(#${pid}-limb)`} />
      <rect x={-10.5} y={-46} width={21} height={17} rx={9} fill={C.hoof} />
      <path d="M-3.5 -45 L-3.5 -38 M3.5 -45 L3.5 -38" stroke={C.hoofLine} strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
    </g>
  );
}

function Leg({ x, back }: { x: number; back?: boolean }) {
  const pid = React.useContext(PidContext);
  const w = back ? 24 : 28;
  return (
    <g transform={`translate(${x - w / 2} 0)`} opacity={back ? 0.92 : 1}>
      <rect y={176} width={w} height={34} rx={11} fill={back ? "#DD6E9F" : `url(#${pid}-limb)`} />
      <rect y={198} width={w} height={20} rx={8} fill={back ? "#3A1620" : C.hoof} />
      <path d={`M${w / 2} 206 L${w / 2} 217`} stroke={C.hoofLine} strokeWidth={1.8} strokeLinecap="round" opacity={0.55} />
    </g>
  );
}

function Mouth({ mood }: { mood: PipoMood }) {
  const pid = React.useContext(PidContext);
  if (mood === "calm") {
    return <path d="M104 168 Q120 181 136 168" fill="none" stroke={C.mouth} strokeWidth={4.5} strokeLinecap="round" />;
  }
  if (mood === "concerned") {
    return <path d="M105 176 Q112.5 169 120 175 Q127.5 181 135 174" fill="none" stroke={C.mouth} strokeWidth={4.2} strokeLinecap="round" />;
  }
  if (mood === "worried") {
    return (
      <g>
        <ellipse cx={120} cy={177} rx={7.5} ry={8.5} fill={C.mouth} />
        <ellipse cx={120} cy={181} rx={4.5} ry={3} fill={C.tongue} />
      </g>
    );
  }
  const d =
    mood === "excited"
      ? "M95 162 Q120 170 145 162 Q143 199 120 200 Q97 199 95 162 Z"
      : "M100 165 Q120 171 140 165 Q138 190 120 191 Q102 190 100 165 Z";
  const id = `${pid}-${mood === "excited" ? "mouth-x" : "mouth-h"}`;
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={C.mouth} />
      <g clipPath={`url(#${id})`}>
        <ellipse cx={120} cy={mood === "excited" ? 200 : 191} rx={16} ry={10} fill={C.tongue} />
        <rect x={92} y={mood === "excited" ? 156 : 160} width={56} height={mood === "excited" ? 13 : 10.5} rx={4} fill="#FFFFFF" />
      </g>
    </g>
  );
}

function Brows({ mood }: { mood: PipoMood }) {
  const common = { fill: "none", stroke: C.brow, strokeWidth: 4, strokeLinecap: "round" as const };
  if (mood === "concerned" || mood === "worried") {
    return (
      <g>
        <path d="M77 86 Q89 82 101 77" {...common} />
        <path d="M139 77 Q151 82 163 86" {...common} />
      </g>
    );
  }
  const lift = mood === "excited" ? -5 : 0;
  return (
    <g transform={`translate(0 ${lift})`}>
      <path d="M78 84 Q90 77 101 82" {...common} />
      <path d="M139 82 Q150 77 162 84" {...common} />
    </g>
  );
}

function Eye({ cx, pupilDx, mood }: { cx: number; pupilDx: number; mood: PipoMood }) {
  if (mood === "excited") {
    // happy closed "^" eyes
    return <path d={`M${cx - 12} ${112} Q${cx} ${96} ${cx + 12} ${112}`} fill="none" stroke={C.pupil} strokeWidth={5} strokeLinecap="round" />;
  }
  const pupilY = mood === "concerned" || mood === "worried" ? 113 : 111;
  return (
    <g>
      <ellipse cx={cx} cy={108} rx={16} ry={18} fill="#FFFFFF" />
      <ellipse cx={cx} cy={108} rx={16} ry={18} fill="none" stroke="#E9B5CB" strokeWidth={1.2} />
      <circle cx={cx + pupilDx} cy={pupilY} r={11} fill={C.pupil} />
      <circle cx={cx + pupilDx + 4} cy={pupilY - 5} r={4.2} fill="#FFFFFF" />
      <circle cx={cx + pupilDx - 4} cy={pupilY + 4.5} r={1.8} fill="#FFFFFF" opacity={0.85} />
    </g>
  );
}

function PipoImpl({
  mood = "happy",
  action = "idle",
  playKey = 0,
  holdingCoin = false,
  size = 160,
  className,
  title = "PIPO the piggy bank",
  still = false,
}: PipoProps) {
  const pid = "pipo" + React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefersReduced = useReducedMotion();
  // Server HTML can't know the user's motion preference: render the still pose until mounted,
  // so server and first client render match (no hydration mismatch), then start animating.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const animated = mounted && !still && !prefersReduced;
  const [blink, setBlink] = React.useState(false);

  // Occasional natural blinking
  React.useEffect(() => {
    if (!animated || mood === "excited") return;
    let timeout: ReturnType<typeof setTimeout>;
    let close: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeout = setTimeout(() => {
        setBlink(true);
        close = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 140);
      }, 2400 + Math.random() * 3200);
    };
    schedule();
    return () => {
      clearTimeout(timeout);
      clearTimeout(close);
    };
  }, [animated, mood]);

  const effectiveMood: PipoMood = action === "celebrate" ? "excited" : action === "save" || action === "boop" ? (mood === "concerned" || mood === "worried" ? "happy" : mood === "calm" ? "happy" : mood) : mood;

  // ---- body motion -------------------------------------------------------
  let bodyAnim: TargetAndTransition = {};
  let bodyTransition: Transition = {};
  if (animated) {
    switch (action) {
      case "celebrate":
        bodyAnim = { y: [0, -30, 0, -18, 0, -8, 0], scaleY: [1, 1.04, 0.94, 1.03, 0.97, 1.01, 1] };
        bodyTransition = { duration: 1.5, ease: "easeOut" };
        break;
      case "save":
        bodyAnim = { y: [0, 0, 3, -10, 0], scaleY: [1, 1, 0.94, 1.04, 1] };
        bodyTransition = { duration: 1.4, times: [0, 0.45, 0.6, 0.8, 1], ease: "easeOut" };
        break;
      case "boop":
        bodyAnim = { y: [0, -14, 0], scaleY: [1, 1.05, 0.96, 1], rotate: [0, -4, 4, 0] };
        bodyTransition = { duration: 0.7, ease: "easeOut" };
        break;
      case "loading":
        bodyAnim = { y: [0, -10, 0] };
        bodyTransition = { duration: 0.9, repeat: Infinity, ease: "easeInOut" };
        break;
      default:
        bodyAnim =
          mood === "concerned" || mood === "worried"
            ? { y: [0, -2, 0], rotate: [-1.5, 1.5, -1.5] }
            : { y: [0, -5, 0] };
        bodyTransition = { duration: mood === "concerned" || mood === "worried" ? 3.6 : 2.6, repeat: Infinity, ease: "easeInOut" };
    }
  }

  // ---- arms -------------------------------------------------------------
  const leftRest = mood === "concerned" || mood === "worried" ? 158 : 160;
  let leftArm: TargetAndTransition = { rotate: action === "wave" ? -35 : leftRest };
  let leftArmT: Transition = { duration: 0.4 };
  let rightArm: TargetAndTransition = { rotate: holdingCoin ? -130 : 200 };
  let rightArmT: Transition = { duration: 0.4 };
  if (action === "celebrate") {
    leftArm = { rotate: animated ? [-30, -50, -30, -50, -30] : -30 };
    rightArm = { rotate: animated ? [30, 50, 30, 50, 30] : 30 };
    leftArmT = rightArmT = { duration: 1.4 };
  } else if (action === "wave" && animated) {
    leftArm = { rotate: [-35, -62, -35, -62, -35, -50, -35] };
    leftArmT = { duration: 1.8, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" };
  } else if (action === "save") {
    rightArm = { rotate: 200 };
    leftArm = { rotate: animated ? [leftRest, -30, -45, -30] : -30 };
    leftArmT = { duration: 1.2, delay: 0.5 };
  } else if (action === "boop" && animated) {
    leftArm = { rotate: [leftRest, -40, leftRest] };
    leftArmT = { duration: 0.7 };
  }

  const showHeldCoin = holdingCoin && action !== "save" && action !== "celebrate";

  return (
    <PidContext.Provider value={pid}>
    <svg
      viewBox="0 0 240 240"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={cn("select-none overflow-visible", className)}
    >
      <title>{title}</title>
      <defs>
        <radialGradient id={`${pid}-body`} cx="36%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFD6E7" />
          <stop offset="38%" stopColor="#F9A9CB" />
          <stop offset="78%" stopColor="#EF82B2" />
          <stop offset="100%" stopColor="#DC659C" />
        </radialGradient>
        <linearGradient id={`${pid}-limb`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7A2C6" />
          <stop offset="100%" stopColor="#E474A7" />
        </linearGradient>
        <radialGradient id={`${pid}-snout`} cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FFC4DC" />
          <stop offset="100%" stopColor="#EE88B7" />
        </radialGradient>
        <linearGradient id={`${pid}-ear`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F59BC2" />
          <stop offset="100%" stopColor="#E9789F" />
        </linearGradient>
        <radialGradient id={`${pid}-coin`} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFF3A3" />
          <stop offset="45%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#EAB308" />
        </radialGradient>
        <linearGradient id={`${pid}-coin-edge`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D99A06" />
          <stop offset="100%" stopColor="#A16207" />
        </linearGradient>
        <radialGradient id={`${pid}-shine`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ground shadow */}
      <motion.ellipse
        cx={120}
        cy={224}
        rx={64}
        ry={8}
        fill="#0F172A"
        opacity={0.12}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
        animate={animated && (action === "idle" || action === "wave") ? { scaleX: [1, 0.9, 1], opacity: [0.12, 0.09, 0.12] } : { scaleX: 1, opacity: 0.12 }}
        transition={animated && (action === "idle" || action === "wave") ? { duration: 2.6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
      />

      <motion.g
        key={action === "save" || action === "celebrate" || action === "boop" ? `${action}:${playKey}` : action}
        animate={bodyAnim}
        transition={bodyTransition}
        style={{ originX: 0.5, originY: 1 }}
      >
        {/* legs */}
        <Leg x={70} back />
        <Leg x={170} back />
        <Leg x={93} />
        <Leg x={147} />

        {/* ears */}
        <motion.g
          animate={animated ? { rotate: [0, -6, 0, 0, 0] } : undefined}
          transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          style={{ originX: 0.6, originY: 0.85 }}
        >
          <path d="M62 78 C52 52 52 28 64 14 C78 20 100 34 110 52 Z" fill={`url(#${pid}-ear)`} />
          <path d="M70 64 C65 47 65 34 70 25 C80 31 93 40 99 51 Z" fill={C.earInner} />
        </motion.g>
        <motion.g
          animate={animated ? { rotate: [0, 0, 0, 6, 0] } : undefined}
          transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          style={{ originX: 0.4, originY: 0.85 }}
        >
          <path d="M178 78 C188 52 188 28 176 14 C162 20 140 34 130 52 Z" fill={`url(#${pid}-ear)`} />
          <path d="M170 64 C175 47 175 34 170 25 C160 31 147 40 141 51 Z" fill={C.earInner} />
        </motion.g>

        {/* coin dropping into the slot (drawn behind the body so it disappears) */}
        {action === "save" && (
          <motion.g
            key={`drop-${playKey}`}
            initial={{ y: -30, opacity: 0, scaleX: 1 }}
            animate={animated ? { y: [-30, 4, 34, 46], opacity: [0, 1, 1, 0], scaleX: [1, 1, 0.35, 0.2] } : { opacity: 0 }}
            transition={{ duration: 0.9, times: [0, 0.35, 0.8, 1], ease: "easeIn" }}
          >
            <g transform="translate(120 22)">
              <Coin r={13} />
            </g>
          </motion.g>
        )}

        {/* body */}
        <motion.g
          animate={animated && action === "idle" ? { scaleX: [1, 1.012, 1], scaleY: [1, 1.018, 1] } : undefined}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ originX: 0.5, originY: 0.8 }}
        >
          <ellipse cx={120} cy={124} rx={82} ry={80} fill={`url(#${pid}-body)`} />
          {/* soft rim shading */}
          <ellipse cx={120} cy={124} rx={82} ry={80} fill="none" stroke="#D45B93" strokeOpacity={0.22} strokeWidth={2} />
          {/* coin slot */}
          <rect x={105} y={50} width={30} height={7} rx={3.5} fill={C.slot} />
          <path d="M107 59.5 L133 59.5" stroke="#FFD1E4" strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
          {/* highlights */}
          <ellipse cx={84} cy={78} rx={26} ry={12} fill={`url(#${pid}-shine)`} transform="rotate(-32 84 78)" />
          <circle cx={66} cy={102} r={5} fill="#FFFFFF" opacity={0.35} />
        </motion.g>

        {/* face */}
        <motion.g
          animate={animated && action === "idle" && mood !== "concerned" && mood !== "worried" ? { x: [0, 2, 0, -2, 0] } : undefined}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        >
          <Brows mood={effectiveMood} />
          <motion.g
            animate={{ scaleY: blink && effectiveMood !== "excited" ? 0.08 : 1 }}
            transition={{ duration: 0.08 }}
            style={{ originX: 0.5, originY: 0.5 }}
          >
            <Eye cx={90} pupilDx={3} mood={effectiveMood} />
            <Eye cx={150} pupilDx={-3} mood={effectiveMood} />
          </motion.g>
          <ellipse cx={70} cy={143} rx={12} ry={7} fill={C.cheek} opacity={effectiveMood === "concerned" || effectiveMood === "worried" ? 0.15 : 0.3} />
          <ellipse cx={170} cy={143} rx={12} ry={7} fill={C.cheek} opacity={effectiveMood === "concerned" || effectiveMood === "worried" ? 0.15 : 0.3} />
          {/* snout */}
          <ellipse cx={120} cy={140} rx={28} ry={20} fill={`url(#${pid}-snout)`} />
          <ellipse cx={120} cy={140} rx={28} ry={20} fill="none" stroke="#DE6FA2" strokeWidth={1.4} opacity={0.6} />
          <ellipse cx={110} cy={141} rx={4.8} ry={7} fill={C.nostril} />
          <ellipse cx={130} cy={141} rx={4.8} ry={7} fill={C.nostril} />
          <ellipse cx={113} cy={131} rx={7} ry={3} fill="#FFFFFF" opacity={0.45} />
          <Mouth mood={effectiveMood} />
          {(effectiveMood === "worried") && (
            <path d="M176 92 C179 98 182 102 179 106 C176 109 172 106 173 102 C173.6 99 175 96 176 92 Z" fill="#7DD3FC" opacity={0.9} />
          )}
        </motion.g>

        {/* right arm sits behind the coin it holds */}
        <g transform="translate(194 146)">
          <motion.g initial={false} animate={rightArm} transition={rightArmT} style={{ originX: 0.5, originY: 46 / 54 }}>
            <ArmShape />
          </motion.g>
        </g>
        {/* held coin (right hoof) */}
        {showHeldCoin && (
          <motion.g
            initial={false}
            animate={animated ? { rotate: [-4, 4, -4] } : undefined}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            style={{ originX: 0.5, originY: 0.5 }}
          >
            <g transform="translate(168 162) rotate(12)">
              <Coin r={21} tilt={0.88} />
            </g>
            {/* hoof gripping the coin */}
            <g transform="translate(176 181) rotate(-28)">
              <rect x={-11} y={-8} width={22} height={16} rx={8} fill={C.hoof} />
              <path d="M-3.5 -7 L-3.5 -1 M3.5 -7 L3.5 -1" stroke={C.hoofLine} strokeWidth={1.5} strokeLinecap="round" opacity={0.6} />
            </g>
          </motion.g>
        )}

        {/* arms */}
        <g transform="translate(46 138)">
          <motion.g initial={false} animate={leftArm} transition={leftArmT} style={{ originX: 0.5, originY: 46 / 54 }}>
            <ArmShape />
          </motion.g>
        </g>
      </motion.g>

      {/* loading: spinning coin above PIPO */}
      {action === "loading" && animated && (
        <motion.g animate={{ y: [0, -8, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}>
          <g transform="translate(120 18)">
            <motion.g animate={{ scaleX: [1, 0.15, 1] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}>
              <Coin r={12} />
            </motion.g>
          </g>
        </motion.g>
      )}

      {/* sparkles */}
      {animated && (action === "save" || action === "celebrate" || action === "boop") && (
        <g>
          <Sparkle play={playKey} x={46} y={58} delay={action === "save" ? 0.75 : 0.1} />
          <Sparkle play={playKey} x={200} y={52} s={0.8} delay={action === "save" ? 0.85 : 0.25} color="#34D399" />
          <Sparkle play={playKey} x={212} y={128} s={0.6} delay={action === "save" ? 0.95 : 0.4} />
          {action === "celebrate" && (
            <>
              <Sparkle play={playKey} x={26} y={130} s={0.7} delay={0.5} color="#F472B6" />
              <Sparkle play={playKey} x={120} y={6} s={0.9} delay={0.65} color="#34D399" />
              <Sparkle play={playKey} x={176} y={8} s={0.6} delay={0.9} />
              <Sparkle play={playKey} x={60} y={10} s={0.7} delay={1.0} color="#60A5FA" />
            </>
          )}
        </g>
      )}
    </svg>
    </PidContext.Provider>
  );
}

export const Pipo = React.memo(PipoImpl);
