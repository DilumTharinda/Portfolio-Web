import type { ReactNode } from "react";
import { motion, useScroll, useSpring, type Variants } from "framer-motion";

export const MODERN_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export type RevealVariant =
  | "fade-up"
  | "drop-down"
  | "slide-left"
  | "slide-right"
  | "blur-left"
  | "scale-up";

function getHiddenState(variant: RevealVariant) {
  switch (variant) {
    case "drop-down":
      return { opacity: 0, y: -48 };
    case "slide-left":
      return { opacity: 0, x: -84 };
    case "slide-right":
      return { opacity: 0, x: 84 };
    case "blur-left":
      return { opacity: 0, x: -72, filter: "blur(8px)" };
    case "scale-up":
      return { opacity: 0, y: 60, scale: 0.9 };
    case "fade-up":
    default:
      return { opacity: 0, y: 60 };
  }
}

function getVisibleState(variant: RevealVariant) {
  switch (variant) {
    case "blur-left":
      return { opacity: 1, x: 0, filter: "blur(0px)" };
    case "scale-up":
      return { opacity: 1, y: 0, scale: 1 };
    case "slide-left":
    case "slide-right":
      return { opacity: 1, x: 0 };
    case "drop-down":
    case "fade-up":
    default:
      return { opacity: 1, y: 0 };
  }
}

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-emerald-500/70 via-emerald-400 to-emerald-500"
    />
  );
}

interface ScrollRevealProps {
  children: ReactNode;
  variant?: RevealVariant;
  delay?: number;
  duration?: number;
  className?: string;
}

export function ScrollReveal({
  children,
  variant = "fade-up",
  delay = 0,
  duration = 0.95,
  className,
}: ScrollRevealProps) {
  return (
    <motion.div
      initial={getHiddenState(variant)}
      whileInView={getVisibleState(variant)}
      viewport={{ once: false, amount: 0.15, margin: "-40px 0px -40px 0px" }}
      transition={{ duration, delay, ease: MODERN_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerContainerProps {
  children: ReactNode;
  stagger?: number;
  delayChildren?: number;
  className?: string;
}

export function StaggerContainer({
  children,
  stagger = 0.14,
  delayChildren = 0.12,
  className,
}: StaggerContainerProps) {
  const containerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: stagger,
        delayChildren,
      },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: false, amount: 0.08, margin: "-40px 0px -40px 0px" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  variant?: RevealVariant;
  duration?: number;
  className?: string;
}

export function StaggerItem({
  children,
  variant = "fade-up",
  duration = 0.85,
  className,
}: StaggerItemProps) {
  const itemVariants: Variants = {
    hidden: getHiddenState(variant),
    visible: {
      ...getVisibleState(variant),
      transition: { duration, ease: MODERN_EASE },
    },
  };

  return (
    <motion.div variants={itemVariants} className={className}>
      {children}
    </motion.div>
  );
}
