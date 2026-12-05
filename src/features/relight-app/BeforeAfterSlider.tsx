import * as React from 'react'
import { ArrowLeftRight } from 'lucide-react'

interface BeforeAfterSliderProps {
  beforeSrc: string
  afterSrc: string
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

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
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
  const [inView, setInView] = React.useState(!lazy)
  const pairKey = `${beforeSrc}||${afterSrc}`
  const [loadedBeforeKey, setLoadedBeforeKey] = React.useState('')
  const [loadedAfterKey, setLoadedAfterKey] = React.useState('')
  const isReady = loadedBeforeKey === pairKey && loadedAfterKey === pairKey
  const containerRef = React.useRef<HTMLDivElement>(null)
  const beforeImgRef = React.useRef<HTMLImageElement>(null)
  const afterImgRef = React.useRef<HTMLImageElement>(null)
  const draggingPointerId = React.useRef<number | null>(null)

  React.useEffect(() => {
    if (!lazy || inView) return
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      const raf = window.requestAnimationFrame(() => setInView(true))
      return () => window.cancelAnimationFrame(raf)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [lazy, inView])

  React.useEffect(() => {
    if (!inView) return
    const raf = window.requestAnimationFrame(() => {
      if (beforeImgRef.current?.complete) setLoadedBeforeKey(pairKey)
      if (afterImgRef.current?.complete) setLoadedAfterKey(pairKey)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [inView, pairKey])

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
      className={`rs-compare ${fitClass}${isReady ? ' is-ready' : ''} ${className}`.trim()}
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
      {inView && (
        <>
          <img
            ref={beforeImgRef}
            src={beforeSrc}
            alt={beforeLabel}
            className="rs-compare-img"
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            draggable={false}
            onLoad={() => setLoadedBeforeKey(pairKey)}
            onError={() => setLoadedBeforeKey(pairKey)}
          />
          <img
            ref={afterImgRef}
            src={afterSrc}
            alt={afterLabel}
            className="rs-compare-img rs-compare-after"
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            draggable={false}
            onLoad={() => setLoadedAfterKey(pairKey)}
            onError={() => setLoadedAfterKey(pairKey)}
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
