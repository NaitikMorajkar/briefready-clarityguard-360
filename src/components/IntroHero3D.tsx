import { useEffect, useRef } from 'react';
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { ArrowDown, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';

interface IntroHero3DProps {
  onSkipToWorkspace?: () => void;
}

export function IntroHero3D({ onSkipToWorkspace }: IntroHero3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const lastVideoUpdateRef = useRef<number>(0);
  const VIDEO_UPDATE_THROTTLE_MS = 16;

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  // Direct 1:1 mapping — animation advances exactly as fast as the user scrolls.
  // No spring smoothing, no lag, no artificial delay.
  const heroOverlayOpacity = useTransform(scrollYProgress, [0, 0.14], [1, 0]);
  const heroOverlayY = useTransform(scrollYProgress, [0, 0.14], [0, -24]);
  const progressWidth = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  // Scroll-scrubbed video: video.currentTime follows scroll progress directly.
  // Throttled to ~60fps to avoid over-seeking on very fast scrolls while keeping
  // the response immediate and proportional to scroll speed.
  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (shouldReduceMotion) return;
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      return;
    }

    const now = performance.now();
    if (now - lastVideoUpdateRef.current < VIDEO_UPDATE_THROTTLE_MS) {
      return;
    }
    lastVideoUpdateRef.current = now;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = requestAnimationFrame(() => {
      const targetTime = Math.min(
        Math.max(latest * video.duration, 0),
        video.duration
      );
      if (Math.abs(video.currentTime - targetTime) > 0.01) {
        video.currentTime = targetTime;
      }
    });
  });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleSkip = () => {
    if (onSkipToWorkspace) {
      onSkipToWorkspace();
      return;
    }
    const el = containerRef.current;
    if (el) {
      window.scrollTo({
        top: el.offsetTop + el.offsetHeight,
        behavior: 'smooth',
      });
    }
  };

  if (shouldReduceMotion) {
    return (
      <section
        aria-label="BriefReady Introduction"
        className="relative overflow-hidden border-b border-slate-800/80 bg-[#060B16] px-6 py-12 text-slate-100"
      >
        <div className="mx-auto max-w-5xl">
          <video
            src="/video.mp4"
            muted
            playsInline
            preload="metadata"
            className="w-full rounded-2xl border border-slate-800 shadow-2xl"
          />
        </div>
      </section>
    );
  }

  return (
    <section
      ref={containerRef}
      aria-label="BriefReady Scroll Video Introduction"
      className="relative h-[350vh] w-full bg-[#060B16] text-slate-100"
    >
      <div className="sticky top-0 flex h-screen w-full flex-col items-center justify-center overflow-hidden">
        {/* Scroll-scrubbed Video: currentTime follows scroll progress directly */}
        <video
          ref={videoRef}
          src="/video.mp4"
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-cover"
        />

        {/* Subtle Top & Bottom Gradient Overlays */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#060B16]/80 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#060B16]/90 to-transparent"
        />

        {/* Top Bar: Brand & Skip */}
        <div className="absolute top-5 left-0 right-0 z-20 mx-auto flex max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-2 rounded-full border border-teal-500/30 bg-[#0E1729]/75 px-3.5 py-1.5 text-xs font-semibold tracking-widest text-teal-300 uppercase backdrop-blur-md shadow-[0_0_20px_rgba(20,184,166,0.15)]">
            <ShieldCheck className="h-4 w-4 text-teal-400" />
            <span>BriefReady · ClarityGuard 360</span>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0E1729]/80 px-4 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md hover:border-teal-400/60 hover:text-white transition-all shadow-lg"
          >
            <span>Skip Intro</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Premium Opening Hero Overlay (fades out as user scrolls) */}
        <motion.div
          style={{ opacity: heroOverlayOpacity, y: heroOverlayY }}
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-6 text-center"
        >
          <div className="pointer-events-auto max-w-3xl space-y-5 rounded-3xl border border-white/10 bg-[#060B16]/55 p-8 sm:p-10 backdrop-blur-xl shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1 text-xs font-semibold text-teal-300">
              <Sparkles className="h-3.5 w-3.5 text-teal-400" />
              <span>AI-Powered Requirements Intelligence</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.12]">
              Turn Ambiguous Client Requests into{' '}
              <span className="bg-gradient-to-r from-teal-300 via-teal-400 to-amber-300 bg-clip-text text-transparent">
                Sign-Off Ready Briefs
              </span>
            </h1>
            <p className="mx-auto max-w-xl text-sm text-slate-300 sm:text-base leading-relaxed">
              Scroll to watch ClarityGuard 360 extract verbatim evidence, detect hidden gaps &amp; conflicts, and enforce scope boundaries.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSkip}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-teal-500 px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_25px_rgba(20,184,166,0.4)] hover:from-teal-300 hover:to-teal-400 transition-all"
              >
                <span>Launch Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* Bottom Scroll Progress Bar */}
        <div className="absolute bottom-8 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
          <span className="text-[11px] font-medium tracking-widest text-slate-300/80 uppercase">
            Scroll to explore
          </span>
          <div className="h-1 w-48 overflow-hidden rounded-full bg-slate-800/90">
            <motion.div
              style={{ width: progressWidth }}
              className="h-full bg-gradient-to-r from-teal-400 to-amber-400"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
