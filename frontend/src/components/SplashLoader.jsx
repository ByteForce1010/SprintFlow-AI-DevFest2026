import React, { useEffect, useRef, useState } from 'react'

const MIN_DURATION_MS = 1700

export default function SplashLoader({ waitForReady = false, indeterminate = false, onDone }) {
  const [progress, setProgress] = useState(indeterminate ? 45 : 0)
  const [exiting, setExiting] = useState(false)
  const readyRef = useRef(!waitForReady)
  const doneCalledRef = useRef(false)

  useEffect(() => {
    readyRef.current = !waitForReady
  }, [waitForReady])

  useEffect(() => {
    if (indeterminate) return undefined

    let rafId = 0
    let holdTimeout = 0
    let exitTimeout = 0
    const startTime = performance.now()
    let completed = false

    const tick = (now) => {
      const elapsed = now - startTime
      const raw = Math.min(1, elapsed / MIN_DURATION_MS)
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - raw, 3)
      const cap = readyRef.current ? 100 : 92
      const next = Math.min(cap, eased * 100)
      setProgress(next)

      if (next >= 99.8 && readyRef.current) {
        if (!completed) {
          completed = true
          setProgress(100)
          holdTimeout = window.setTimeout(() => {
            setExiting(true)
            exitTimeout = window.setTimeout(() => {
              if (!doneCalledRef.current) {
                doneCalledRef.current = true
                onDone?.()
              }
            }, 480)
          }, 180)
        }
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(holdTimeout)
      window.clearTimeout(exitTimeout)
    }
  }, [indeterminate, onDone])

  const rounded = Math.round(progress)
  const statusLabel =
    rounded < 40
      ? 'Loading SprintFlow AI...'
      : rounded < 88
      ? 'Initializing workspace...'
      : rounded < 100
      ? 'Securing session...'
      : 'Ready'

  return (
    <div
      className={`fixed inset-0 z-[100] bg-[#000000] flex flex-col items-center justify-center px-5 sm:px-6 overflow-hidden transition-all duration-500 ${
        exiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading SprintFlow AI"
    >
      {/* Whisper-subtle ambient purple-indigo-blue aura */}
      <div
        className="pointer-events-none absolute w-[min(28rem,92vw)] h-[14rem] sm:h-[16rem] rounded-full bg-gradient-to-r from-[#A855F7]/15 via-[#6366F1]/12 to-[#3B82F6]/15 blur-3xl sf-logo-aura"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center sf-splash-reveal">
        {/* Centerpiece SprintFlow AI Logo */}
        <div className="flex items-center gap-2.5 sm:gap-4 select-none">
          <img
            src="/images/sprintflow-logo.svg"
            alt="SprintFlow AI emblem"
            className="w-10 h-10 sm:w-14 sm:h-14 object-contain drop-shadow-[0_0_20px_rgba(139,92,246,0.55)]"
          />
          <h1 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-6xl font-extrabold tracking-[-0.03em] leading-none">
            <span className="text-white">SprintFlow</span>{' '}
            <span className="bg-gradient-to-r from-[#A855F7] via-[#7C6BFF] to-[#3B82F6] bg-clip-text text-transparent">
              AI
            </span>
          </h1>
        </div>

        {/* Animated filling loading bar directly below the SprintFlow AI logo */}
        <div className="mt-7 sm:mt-8 w-[min(17rem,82vw)] sm:w-80">
          <div className="h-1.5 w-full rounded-full bg-white/[0.10] border border-white/[0.06] overflow-hidden relative">
            {indeterminate ? (
              <div className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-gradient-to-r from-[#A855F7] via-[#6366F1] to-[#38BDF8] shadow-[0_0_18px_rgba(139,92,246,0.85)] sf-bar-indeterminate" />
            ) : (
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#6366F1] to-[#38BDF8] shadow-[0_0_18px_rgba(139,92,246,0.85)] transition-[width] duration-75 ease-out overflow-hidden"
                style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
              >
                <div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent sf-bar-shimmer" />
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-sky-200 blur-[2px] opacity-90" />
              </div>
            )}
          </div>

          {!indeterminate && (
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span>{statusLabel}</span>
              <span className="tabular-nums font-medium text-slate-300">{rounded}%</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
