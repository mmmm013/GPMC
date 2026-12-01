'use client'

import { useEffect, useMemo, useState } from 'react'
import { Suspense } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'

type RouteTarget = {
  href: string
  label: string
}

// A K-KUT short code is 4-10 alphanumeric chars with no hyphens.
const isShortCode = (id: string): boolean => /^[a-z0-9]{4,10}$/i.test(id)

type OpenMode = 'kkut' | 'mkut' | 'romance'

const isRomanceSkin = (id: string, querySkin: string | null): boolean => {
  if (querySkin === 'romance' || querySkin === 'love' || querySkin === 'rom') return true
  const normalized = id.toLowerCase()
  return (
    normalized.startsWith('love-') ||
    normalized.startsWith('rom-') ||
    normalized.startsWith('vday-') ||
    normalized.startsWith('heart-')
  )
}
const isMiniKutSignal = (id: string, queryMk: string | null): boolean => {
  if (queryMk === '1' || queryMk === 'true' || queryMk === 'mkut') return true
  const normalized = id.toLowerCase()
  return (
    normalized.startsWith('mk-') ||
    normalized.startsWith('mkut-') ||
    normalized.startsWith('m-kut-') ||
    normalized.startsWith('mini-')
  )
}

const resolveRoute = (kutId: string): RouteTarget => {
  const rawParts = kutId.split('-').filter(Boolean)
  const parts = [...rawParts]

  // Strip legacy wrappers from older shared links.
  if (parts[0] === 'jlr' || parts[0] === 'charm' || parts[0] === 'locket') {
    parts.shift()
  }

  // Support mKUT wrappers while preserving existing type routing.
  if (parts[0] === 'mk' || parts[0] === 'mkut' || (parts[0] === 'm' && parts[1] === 'kut')) {
    parts.shift()
    if ((parts[0] as string) === 'kut') parts.shift()
  }

  if (parts.length < 2) {
    return { href: '/', label: 'HOME' }
  }

  const type = parts[0]
  const itemId = parts.slice(1, -1).join('-')

  switch (type) {
    case 'sti':
      return { href: `/gift/songs?track=${itemId}`, label: 'SONG' }
    case 'bti':
      return { href: `/gift/behind?track=${itemId}`, label: 'STORY' }
    case 'fp':
      return { href: `/gift/playlists?playlist=${itemId}`, label: 'PLAYLIST' }
    default:
      return { href: '/', label: 'HOME' }
  }
}

function KUTRedirectContent() {
  const routeParams = useParams<{ id: string }>()
  const id = routeParams?.id ?? ''
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isNavigating, setIsNavigating] = useState(false)
  const [resolvedTarget, setResolvedTarget] = useState<RouteTarget | null>(null)

  const mode = useMemo<OpenMode>(() => {
    if (isRomanceSkin(id, searchParams.get('skin'))) return 'romance'
    if (isMiniKutSignal(id, searchParams.get('mk'))) return 'mkut'
    return 'kkut'
  }, [id, searchParams])

  // --- Resolve destination (async for K-KUT short codes) ---
  useEffect(() => {
    if (!id) {
      setResolvedTarget({ href: '/', label: 'HOME' })
      return
    }

    // 1. Canonical mKUT ID → mKUT player
    if (id.toLowerCase().startsWith('mkut-')) {
      setResolvedTarget({ href: `/mkut/${id}`, label: 'MINI PLAYER' })
      return
    }

    // 2. K-KUT short code → look up in DB via API
    if (isShortCode(id)) {
      fetch(`/api/k/resolve/${encodeURIComponent(id)}`)
        .then(async r => {
          if (!r.ok) throw new Error('not found')
          return r.json()
        })
        .then((data: { destination: string; item_type: string }) => {
          const labels: Record<string, string> = { STI: 'STI', BTI: 'BTI', FP: 'Featured Playlist' }
          setResolvedTarget({ href: data.destination, label: labels[data.item_type] ?? 'HOME' })
        })
        .catch(() => {
          setResolvedTarget({ href: '/', label: 'HOME' })
        })
      return
    }

    // 3. Semantic IDs (sti-…, bti-…, fp-…) — synchronous resolve
    setResolvedTarget(resolveRoute(id))
  }, [id])

  // --- Navigate once target is resolved + delay expires ---
  useEffect(() => {
    if (!resolvedTarget) return
    const delayMs = mode === 'mkut' ? 1100 : mode === 'romance' ? 1900 : 1650
    const timer = window.setTimeout(() => {
      setIsNavigating(true)
      router.push(resolvedTarget.href)
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [resolvedTarget, mode, router])

  if (mode === 'romance') {
    return (
      <div className="rom-shell min-h-screen flex items-center justify-center px-6">
        <div className="rom-card max-w-sm w-full rounded-3xl p-8 text-center">
          <div className="hearts-wrap" aria-hidden="true">
            <span className="heart heart-a">♥</span>
            <span className="heart heart-b">♥</span>
            <span className="heart heart-c">♥</span>
          </div>

          <p className="mt-4 text-[10px] tracking-[0.45em] font-semibold text-[#e8a0b0] uppercase">G Putnam Music</p>
          <h1 className="mt-2 text-2xl font-black text-[#fff0f3] tracking-tight">
            {isNavigating ? 'Delivering your gift…' : 'Made with Love'}
          </h1>
          <p className="mt-3 text-sm text-[#f5c6d0] italic">A song that says what words cannot.</p>
          <p className="mt-5 text-[10px] uppercase tracking-[0.3em] text-[#f0a0b5]">
            {isNavigating ? `Entering ${resolvedTarget?.label ?? '…'}` : 'Opening your moment'}
          </p>
        </div>

        <style jsx>{`
          .rom-shell {
            background:
              radial-gradient(800px 400px at 50% -10%, rgba(220, 80, 110, 0.28), transparent 60%),
              linear-gradient(155deg, #1a0810 0%, #2d0a18 50%, #1a0508 100%);
          }
          .rom-card {
            background: rgba(22, 6, 12, 0.82);
            border: 1px solid rgba(230, 120, 150, 0.3);
            box-shadow: 0 24px 64px rgba(180, 20, 60, 0.35), inset 0 1px 0 rgba(255, 180, 200, 0.1);
          }
          .hearts-wrap {
            display: flex;
            justify-content: center;
            align-items: flex-end;
            gap: 14px;
            height: 64px;
          }
          .heart {
            font-size: 2rem;
            color: #e8607a;
            text-shadow: 0 0 12px rgba(232, 96, 122, 0.7);
            animation: heart-float 2s ease-in-out infinite;
          }
          .heart-a {
            font-size: 1.5rem;
            animation-delay: 0s;
            color: #d64060;
          }
          .heart-b {
            font-size: 2.4rem;
            animation-delay: 0.25s;
            color: #f07090;
          }
          .heart-c {
            font-size: 1.7rem;
            animation-delay: 0.5s;
            color: #e04868;
          }
          @keyframes heart-float {
            0%,
            100% {
              transform: translateY(0px) scale(1);
              opacity: 0.85;
            }
            50% {
              transform: translateY(-10px) scale(1.08);
              opacity: 1;
            }
          }
        `}</style>
      </div>
    )
  }

  if (mode === 'mkut') {
    return (
      <div className="mkut-shell min-h-screen flex items-center justify-center px-6">
        <div className="mkut-card max-w-md w-full rounded-2xl p-6 text-center">
          <div className="orbits" aria-hidden="true">
            <span className="planet planet-a" />
            <span className="planet planet-b" />
            <span className="planet planet-c" />
          </div>
          <div className="leaf-wrap" aria-hidden="true">
            <span className="leaf leaf-a" />
            <span className="leaf leaf-b" />
            <span className="leaf leaf-c" />
          </div>
          <p className="text-xs tracking-[0.35em] font-bold text-[#1f4d3a] uppercase">mKUT</p>
          <h1 className="mt-2 text-2xl font-black text-[#1d2d4a] uppercase tracking-tight">Mini Moment</h1>
          <p className="mt-3 text-sm text-[#28445f]">Universe spark. Nature breath. Opening now.</p>
          <p className="mt-5 text-[11px] uppercase tracking-[0.25em] text-[#2b5a46]">
            {isNavigating ? `Entering ${resolvedTarget?.label ?? '…'}` : 'Preparing stream'}
          </p>
        </div>

        <style jsx>{`
          .mkut-shell {
            background:
              radial-gradient(1200px 500px at 50% -10%, rgba(73, 129, 194, 0.35), transparent 60%),
              linear-gradient(160deg, #eaf4ff 0%, #def5e8 55%, #f1eadb 100%);
          }
          .mkut-card {
            background: rgba(255, 255, 255, 0.78);
            border: 1px solid rgba(50, 93, 73, 0.2);
            backdrop-filter: blur(4px);
            box-shadow: 0 18px 45px rgba(17, 45, 32, 0.16);
          }
          .orbits {
            position: relative;
            height: 56px;
            margin-bottom: 10px;
          }
          .planet {
            position: absolute;
            border-radius: 999px;
            animation: drift 1.6s ease-in-out infinite;
          }
          .planet-a {
            width: 14px;
            height: 14px;
            left: 48%;
            top: 4px;
            background: #4469a8;
          }
          .planet-b {
            width: 10px;
            height: 10px;
            left: 28%;
            top: 24px;
            background: #5ea08b;
            animation-delay: 0.2s;
          }
          .planet-c {
            width: 8px;
            height: 8px;
            right: 30%;
            top: 30px;
            background: #7a5f3f;
            animation-delay: 0.35s;
          }
          .leaf-wrap {
            display: flex;
            justify-content: center;
            gap: 8px;
            margin-bottom: 2px;
          }
          .leaf {
            width: 12px;
            height: 20px;
            border-radius: 12px 12px 2px 12px;
            background: linear-gradient(180deg, #6cb38d, #3b7c5b);
            transform-origin: bottom center;
            animation: sway 1.8s ease-in-out infinite;
          }
          .leaf-b {
            animation-delay: 0.15s;
          }
          .leaf-c {
            animation-delay: 0.3s;
          }
          @keyframes drift {
            0%,
            100% {
              transform: translateY(0px);
              opacity: 0.9;
            }
            50% {
              transform: translateY(-6px);
              opacity: 0.6;
            }
          }
          @keyframes sway {
            0%,
            100% {
              transform: rotate(-5deg);
            }
            50% {
              transform: rotate(7deg);
            }
          }
        `}</style>
      </div>
    )
  }

  return (
    <div className="kkut-shell min-h-screen flex items-center justify-center px-6">
      <div className="kkut-card max-w-md w-full rounded-2xl p-6 text-center">
        <div className="gpm-box" aria-hidden="true">
          <div className="panel panel-left">G</div>
          <div className="panel panel-front">P</div>
          <div className="panel panel-right">M</div>
        </div>

        <p className="mt-3 text-xs tracking-[0.35em] font-bold text-[#C8A882] uppercase">K-KUT</p>
        <h1 className="mt-2 text-2xl font-black text-[#F5E6D3] uppercase tracking-tight">GPM Signature Open</h1>
        <p className="mt-3 text-sm text-[#e7d4b6]">Delivering your special K-KUT experience.</p>
        <p className="mt-5 text-[11px] uppercase tracking-[0.25em] text-[#d9c3a0]">
          {isNavigating ? `Entering ${resolvedTarget?.label ?? '…'}` : 'Preparing reveal'}
        </p>
      </div>

      <style jsx>{`
        .kkut-shell {
          background:
            radial-gradient(900px 420px at 20% -20%, rgba(200, 168, 130, 0.22), transparent 65%),
            linear-gradient(145deg, #27160f 0%, #3d2417 48%, #4e2e1d 100%);
        }
        .kkut-card {
          background: rgba(28, 14, 9, 0.72);
          border: 1px solid rgba(200, 168, 130, 0.3);
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
        }
        .gpm-box {
          height: 124px;
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 8px;
          align-items: end;
          margin: 0 auto;
          perspective: 700px;
        }
        .panel {
          border: 1px solid rgba(222, 190, 154, 0.48);
          border-radius: 10px;
          color: #f9e7cb;
          font-weight: 900;
          font-size: 2.3rem;
          letter-spacing: 0.08em;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(180deg, #8d5e3a 0%, #5d3a23 100%);
          box-shadow: inset 0 1px 0 rgba(255, 244, 224, 0.2);
        }
        .panel-left {
          height: 86px;
          transform-origin: top;
          animation: drop-left 1.25s ease-in-out infinite;
        }
        .panel-front {
          height: 106px;
          transform-origin: top;
          animation: drop-front 1.25s ease-in-out infinite;
          animation-delay: 0.1s;
        }
        .panel-right {
          height: 92px;
          transform-origin: top;
          animation: drop-right 1.25s ease-in-out infinite;
          animation-delay: 0.2s;
        }
        @keyframes drop-left {
          0%,
          100% {
            transform: rotateX(0deg) translateY(0);
          }
          45% {
            transform: rotateX(75deg) translateY(8px);
          }
        }
        @keyframes drop-front {
          0%,
          100% {
            transform: rotateX(0deg) translateY(0);
          }
          45% {
            transform: rotateX(82deg) translateY(12px);
          }
        }
        @keyframes drop-right {
          0%,
          100% {
            transform: rotateX(0deg) translateY(0);
          }
          45% {
            transform: rotateX(76deg) translateY(9px);
          }
        }
      `}</style>
    </div>
  )
}

export default function KUTRedirect() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black flex items-center justify-center text-white/40 text-sm">Loading…</div>}>
      <KUTRedirectContent />
    </Suspense>
  )
}
