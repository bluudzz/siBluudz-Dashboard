import * as React from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { stripUrlSignatureForIdentity } from './relight-session-stability'

interface BeforeAfterSliderProps {
  beforeSrc: string
  afterSrc: string
  beforeFallbackSrc?: string
  afterFallbackSrc?: string
  beforeLabel?: string
  afterLabel?: string
  position?: number
  onPositionChange?: (next: number) => void
  blendOpacity?: number
  interactiveCard?: boolean
  objectFit?: 'cover' | 'contain'
  lazy?: boolean
  className?: string
  ariaLabel?: string
}

const MAX_CONCURRENT_LAZY_SLIDERS = 2
let activeLazyLoads = 0
const lazyLoadQueue: Array<() => void> = []

function acquireLazySlot(onGrant: () => void): () => void {
  let granted = false
  let released = false
  let safetyTimer: number | null = null

  const release = () => {
    if (released) return
    released = true
    if (safetyTimer !== null) {
      window.clearTimeout(safetyTimer)
      safetyTimer = null
    }
    if (!granted) {
      const idx = lazyLoadQueue.indexOf(grant)
      if (idx !== -1) lazyLoadQueue.splice(idx, 1)
      return
    }
    activeLazyLoads = Math.max(0, activeLazyLoads - 1)
    const next = lazyLoadQueue.shift()
    if (next) next()
  }

  const grant = () => {
    if (released) return
    granted = true
    activeLazyLoads += 1
    safetyTimer = window.setTimeout(release, 8_000)
    onGrant()
  }

  if (activeLazyLoads < MAX_CONCURRENT_LAZY_SLIDERS) {
    window.queueMicrotask(grant)
  } else {
    lazyLoadQueue.push(grant)
  }

  return release
}

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeFallbackSrc,
  afterFallbackSrc,
  beforeLabel = 'Before',
  afterLabel = 'After',
  position,
  onPositionChange,
  blendOpacity = 1,
  interactiveCard = false,
  objectFit = 'cover',
  lazy = false,
  className = '',
  ariaLabel = 'Bandingkan foto sebelum dan sesudah relight',
}: BeforeAfterSliderProps) {
  const [internalPos, setInternalPos] = React.useState(position ?? 52)
  const [isDragging, setIsDragging] = React.useState(false)
  const [nearView, setNearView] = React.useState(!lazy)
  const [slotState, setSlotState] = React.useState<{ active: boolean; key: string }>({
    active: false,
    key: '',
  })

  const [failedBeforeSrc, setFailedBeforeSrc] = React.useState('')
  const [failedAfterSrc, setFailedAfterSrc] = React.useState('')

  const resolvedBeforeSrc =
    failedBeforeSrc === beforeSrc && beforeFallbackSrc && beforeFallbackSrc !== beforeSrc
      ? beforeFallbackSrc
      : beforeSrc
  const resolvedAfterSrc =
    failedAfterSrc === afterSrc && afterFallbackSrc && afterFallbackSrc !== afterSrc
      ? afterFallbackSrc
      : afterSrc

  const pairKey = `${stripUrlSignatureForIdentity(beforeSrc)}||${stripUrlSignatureForIdentity(afterSrc)}`
  const [loadedBeforeKey, setLoadedBeforeKey] = React.useState('')
  const [loadedAfterKey, setLoadedAfterKey] = React.useState('')
  const isReady = loadedBeforeKey === pairKey && loadedAfterKey === pairKey
  const slotGranted = slotState.active && slotState.key === pairKey
  const shouldRenderImages = !lazy || (nearView && (isReady || slotGranted))

  const containerRef = React.useRef<HTMLDivElement>(null)
  const beforeImgRef = React.useRef<HTMLImageElement>(null)
  const afterImgRef = React.useRef<HTMLImageElement>(null)
  const draggingPointerId = React.useRef<number | null>(null)

  React.useEffect(() => {
    if (!lazy) return
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      const raf = window.requestAnimationFrame(() => setNearView(true))
      return () => window.cancelAnimationFrame(raf)
    }

    const enterObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearView(true)
        }
      },
      { rootMargin: '250px 0px' }
    )

    const exitObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => !entry.isIntersecting)) {
          setNearView(false)
          setSlotState((prev) => (prev.active ? { active: false, key: '' } : prev))
        }
      },
      { rootMargin: '900px 0px' }
    )

    enterObserver.observe(el)
    exitObserver.observe(el)
    return () => {
      enterObserver.disconnect()
      exitObserver.disconnect()
    }
  }, [lazy])

  React.useEffect(() => {
    if (!lazy || !nearView || isReady) return
    return acquireLazySlot(() => {
      setSlotState({ active: true, key: pairKey })
    })
  }, [lazy, nearView, isReady, pairKey])

  React.useEffect(() => {
    if (!shouldRenderImages) return
    const raf = window.requestAnimationFrame(() => {
      const bImg = beforeImgRef.current
      if (bImg?.complete && bImg.naturalWidth > 0) setLoadedBeforeKey(pairKey)
      const aImg = afterImgRef.current
      if (aImg?.complete && aImg.naturalWidth > 0) setLoadedAfterKey(pairKey)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [shouldRenderImages, pairKey, resolvedBeforeSrc, resolvedAfterSrc])

  const currentPos = position !== undefined ? position : internalPos

  const updatePosition = React.useCallback(
    (next: number) => {
      const clamped = Math.round(Math.min(100, Math.max(0, next)))
      if (onPositionChange) {
        onPositionChange(clamped)
      } else {
        setInternalPos(clamped)
      }
    },
    [onPositionChange]
  )

  const updateFromClientX = React.useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return
      const pct = ((clientX - rect.left) / rect.width) * 100
      updatePosition(pct)
    },
    [updatePosition]
  )

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (interactiveCard) {
      event.stopPropagation()
    }
    draggingPointerId.current = event.pointerId
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    updateFromClientX(event.clientX)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId.current !== event.pointerId) return
    if (interactiveCard) {
      event.stopPropagation()
    }
    updateFromClientX(event.clientX)
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId.current !== event.pointerId) return
    if (interactiveCard) {
      event.stopPropagation()
    }
    draggingPointerId.current = null
    setIsDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 3
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      updatePosition(currentPos - step)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      updatePosition(currentPos + step)
    } else if (event.key === 'Home') {
      event.preventDefault()
      updatePosition(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      updatePosition(100)
    }
  }

  const fitClass = objectFit === 'contain' ? 'is-contain' : 'is-cover'

  return (
    <div
      ref={containerRef}
      className={`rs-compare ${fitClass}${isReady ? ' is-ready' : ''}${isDragging ? ' is-dragging' : ''} ${className}`.trim()}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={currentPos}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={(e) => {
        if (interactiveCard) e.stopPropagation()
      }}
      onKeyDown={handleKeyDown}
    >
      {!isReady && <div className="rs-compare-skeleton" aria-hidden="true" />}
      {shouldRenderImages && (
        <>
          <img
            ref={beforeImgRef}
            src={resolvedBeforeSrc}
            alt={beforeLabel}
            className="rs-compare-img"
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            draggable={false}
            onLoad={() => setLoadedBeforeKey(pairKey)}
            onError={() => {
              if (
                resolvedBeforeSrc === beforeSrc &&
                beforeFallbackSrc &&
                beforeFallbackSrc !== beforeSrc
              ) {
                setFailedBeforeSrc(beforeSrc)
                return
              }
              setLoadedBeforeKey(pairKey)
            }}
          />
          <img
            ref={afterImgRef}
            src={resolvedAfterSrc}
            alt={afterLabel}
            className="rs-compare-img rs-compare-after"
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            draggable={false}
            onLoad={() => setLoadedAfterKey(pairKey)}
            onError={() => {
              if (
                resolvedAfterSrc === afterSrc &&
                afterFallbackSrc &&
                afterFallbackSrc !== afterSrc
              ) {
                setFailedAfterSrc(afterSrc)
                return
              }
              setLoadedAfterKey(pairKey)
            }}
            style={{
              opacity: isReady ? blendOpacity : 0,
              clipPath: `inset(0 0 0 ${currentPos}%)`,
            }}
          />
        </>
      )}

      <span className="rs-compare-tag is-before">{beforeLabel}</span>
      <span className="rs-compare-tag is-after">{afterLabel}</span>

      <div className="rs-compare-divider" style={{ left: `${currentPos}%` }} aria-hidden="true">
        <span className="rs-compare-knob">
          <ArrowLeftRight size={14} />
        </span>
      </div>
    </div>
  )
}
