"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ duration: 0.42, ease }}>{children}</MotionConfig>;
}

export function AnimatedMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.main key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease }}>
        {children}
      </motion.main>
    </AnimatePresence>
  );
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
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={stateKey} className={className} initial={{ opacity: 0, scale: 0.985, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.99, y: -6 }} transition={{ duration: 0.28, ease }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export const MotionButton = motion.button;
export const MotionSection = motion.section;
export const MotionDiv = motion.div;
