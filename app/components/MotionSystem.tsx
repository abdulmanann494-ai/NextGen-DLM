"use client";

import { motion, MotionConfig } from "motion/react";
import type { CSSProperties, ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ duration: 0.42, ease }}>{children}</MotionConfig>;
}

export function AnimatedMain({ children }: { children: ReactNode }) {
  /* Route transitions used AnimatePresence's `wait` mode. In Chromium this can
     occasionally keep the outgoing main tree while the incoming Next route is
     streaming, leaving visitors with an empty page until a hard refresh. The
     content itself must always mount first; individual cards still animate. */
  return <main>{children}</main>;
}

export function Reveal({ children, className, delay = 0, style }: { children: ReactNode; className?: string; delay?: number; style?: CSSProperties }) {
  return (
    <motion.div className={className} style={style} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.58, delay, ease }}>
      {children}
    </motion.div>
  );
}

export function MotionCard({ children, className, style, delay = 0 }: { children: ReactNode; className?: string; style?: CSSProperties; delay?: number }) {
  return (
    <motion.div className={className} style={style} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay, ease }} whileHover={{ y: -6, scale: 1.01 }}>
      {children}
    </motion.div>
  );
}

export function MotionState({ children, stateKey, className }: { children: ReactNode; stateKey: string; className?: string }) {
  return (
    <motion.div key={stateKey} className={className} initial={{ opacity: 0, scale: 0.985, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.28, ease }}>
      {children}
    </motion.div>
  );
}

export const MotionButton = motion.button;
export const MotionSection = motion.section;
export const MotionDiv = motion.div;
