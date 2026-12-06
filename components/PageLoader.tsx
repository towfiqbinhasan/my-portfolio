"use client";
import { useEffect, useRef, useState } from "react";
import { usePublicPathname } from "@/lib/useSiteMode";
import { motion, AnimatePresence, useReducedMotion, animate } from "framer-motion";
import Image from "next/image";
import { useLinkPending } from "@/lib/useLinkPending";

const ease = [0.22, 1, 0.36, 1] as const;

export default function PageLoader() {
  const pathname = usePublicPathname();
  const reduce = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const [prevPath, setPrevPath] = useState(pathname);
  const [pending, setPending] = useLinkPending();
  const counter = useRef<HTMLSpanElement>(null);
  // First visit gets a longer count; later route changes stay snappy.
  const [duration, setDuration] = useState(1.3);

  // Route changed: show the loader again (state adjusted during render, per React docs).
  if (pathname !== prevPath) {
    setPrevPath(pathname);
    setPending(false);
    setLoading(true);
    setDuration(0.6);
  }

  // Clicked a link: restart the counter from 0 while the next page loads.
  useEffect(() => {
    if (pending && counter.current) counter.current.textContent = "0";
  }, [pending]);

  useEffect(() => {
    if (!loading) return;
    // Count 0 → 100%, then lift the curtain.
    const controls = animate(0, 100, {
      duration,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => {
        if (counter.current) counter.current.textContent = `${Math.round(v)}`;
      },
    });
    const timer = setTimeout(() => {
      setLoading(false);
      // Lets page intros (e.g. the hero headline) start as the curtain lifts.
      window.dispatchEvent(new Event("loader:done"));
    }, duration * 1000 + 150);

    return () => {
      controls.stop();
      clearTimeout(timer);
    };
  }, [loading, pathname, duration]);

  return (
    <AnimatePresence>
      {(loading || pending) && (
        <motion.div
          key="loader"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={
            reduce
              ? { opacity: 0, transition: { duration: 0.3 } }
              : { y: "-100%", transition: { duration: 0.85, ease: [0.76, 0, 0.24, 1] } }
          }
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#050b1a]"
        >
          {/* Ambient spotlight + grain, matching the hero */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 55% at 50% 45%, rgba(47,123,255,0.18), transparent 70%)",
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-overlay"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
            }}
          />

          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.06, opacity: 0, transition: { duration: 0.35, ease } }}
            transition={{ duration: 0.5, ease }}
            className="relative flex flex-col items-center"
          >
            <div className="relative flex h-40 w-40 items-center justify-center">
              {/* Breathing halo */}
              <motion.span
                aria-hidden
                animate={reduce ? undefined : { scale: [1, 1.18, 1], opacity: [0.35, 0.12, 0.35] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute h-32 w-32 rounded-full bg-sky-500/40 blur-2xl"
              />

              {/* Outer ring: slow, thin, dashed */}
              <motion.span
                aria-hidden
                animate={reduce ? undefined : { rotate: -360 }}
                transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                className="absolute h-40 w-40 rounded-full border border-dashed border-white/10"
              />

              {/* Conic sweep ring — the main spinner */}
              <motion.span
                aria-hidden
                animate={reduce ? undefined : { rotate: 360 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                className="absolute h-32 w-32 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 0deg, rgba(47,123,255,0.15) 140deg, #2f7bff 300deg, #4fc3ff 360deg)",
                  WebkitMask:
                    "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
                  mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
                }}
              />

              {/* Comet head riding the ring */}
              <motion.span
                aria-hidden
                animate={reduce ? undefined : { rotate: 360 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                className="absolute h-32 w-32"
              >
                <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 shadow-[0_0_14px_4px_rgba(79,195,255,0.8)]" />
              </motion.span>

              {/* Logo */}
              <motion.div
                animate={reduce ? undefined : { scale: [1, 1.05, 1] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="relative h-24 w-24 overflow-hidden rounded-full ring-1 ring-white/10 shadow-2xl shadow-sky-500/40"
              >
                <Image src="/logo.png" alt="Loading" fill sizes="96px" className="object-cover" priority />
              </motion.div>
            </div>

            {/* Determinate bar that fills over the loader's lifetime */}
            <div className="mt-8 h-px w-40 overflow-hidden rounded-full bg-white/10">
              <motion.span
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration, ease: [0.65, 0, 0.35, 1] }}
                className="block h-full w-full origin-left bg-gradient-to-r from-sky-400 to-cyan-400"
              />
            </div>

            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15, ease }}
              className="mt-4 text-[11px] uppercase tracking-[0.35em] text-neutral-500"
            >
              Towfiq Bin Hasan
            </motion.p>
          </motion.div>

          {/* Big percentage counter in the corner */}
          <p
            aria-live="polite"
            className="absolute bottom-6 right-6 font-[family-name:var(--font-heading)] text-[clamp(4rem,14vw,10rem)] leading-none text-white sm:bottom-10 sm:right-10"
          >
            <span ref={counter}>0</span>
            <span className="text-sky-500">%</span>
          </p>
          {/* Blue edge that trails the curtain as it lifts */}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-sky-500" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
