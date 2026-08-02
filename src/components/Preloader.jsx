import { useEffect, useState } from 'react'

/**
 * Stays mounted through its own fade-out so the gallery is already painted
 * behind it — no flash of empty canvas between the bar hitting 100% and the
 * first rendered frame.
 */
export default function Preloader({ progress, done }) {
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDismissed(true), 700)
    return () => clearTimeout(timer)
  }, [done])

  if (dismissed) return null

  const percent = Math.round(progress * 100)

  return (
    <div className={`preloader${done ? ' is-done' : ''}`} aria-hidden={done}>
      <div className="preloader__mark">AUDIO&thinsp;ORBIT</div>
      <div className="preloader__track">
        <div className="preloader__fill" style={{ width: `${percent}%` }} />
      </div>
      <div
        className="preloader__percent"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Loading collection"
      >
        {String(percent).padStart(3, '0')}
      </div>
    </div>
  )
}
