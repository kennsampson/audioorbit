import { useEffect } from 'react'
import { useReleaseDetail } from '../hooks/useReleaseDetail'
import { totalRuntime } from '../lib/format'

/**
 * The information side of the detail view. The sleeve itself stays in WebGL —
 * this is the text column that slides in beside it.
 */
export default function DetailPanel({ album, onClose }) {
  const { detail, status } = useReleaseDetail(album)

  useEffect(() => {
    if (!album) return
    const onKeyDown = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [album, onClose])

  useEffect(() => {
    document.body.classList.toggle('detail-open', Boolean(album))
    return () => document.body.classList.remove('detail-open')
  }, [album])

  const runtime = detail ? totalRuntime(detail.tracks) : null

  return (
    <div className={`detail${album ? ' is-open' : ''}`}>
      {/* Clicking the backdrop dismisses, matching the close button. */}
      <button
        type="button"
        className="detail__backdrop"
        onClick={onClose}
        tabIndex={-1}
        aria-hidden="true"
      />

      <button
        type="button"
        className="detail__close"
        onClick={onClose}
        aria-label="Close album details"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {album && (
        <div className="detail__panel" key={album.id}>
          <div className="detail__scroll">
            <p className="detail__artist">{album.artist}</p>
            <h2 className="detail__title">{album.title}</h2>

            <dl className="detail__facts">
              <Fact label="Released" value={detail?.released || album.year} />
              <Fact label="Format" value={album.format} />
              <Fact
                label="Playtime"
                value={
                  runtime?.label
                    ? runtime.isPartial
                      ? `${runtime.label}*`
                      : runtime.label
                    : status === 'loading'
                      ? '—'
                      : 'Not listed'
                }
              />
              <Fact
                label="Label"
                value={
                  album.label && album.catno
                    ? `${album.label} · ${album.catno}`
                    : album.label
                }
              />
            </dl>

            {album.genres.length > 0 && (
              <ul className="detail__tags">
                {album.genres.slice(0, 6).map((genre) => (
                  <li key={genre}>{genre}</li>
                ))}
              </ul>
            )}

            <div className="detail__tracks">
              <div className="detail__tracks-head">
                <span>Tracklist</span>
                {detail && <span>{detail.tracks.length} tracks</span>}
              </div>

              {status === 'loading' && (
                <ul className="detail__skeleton" aria-label="Loading tracklist">
                  {Array.from({ length: 6 }, (_, i) => (
                    <li key={i} style={{ animationDelay: `${i * 70}ms` }} />
                  ))}
                </ul>
              )}

              {status === 'error' && (
                <p className="detail__empty">Couldn’t load the tracklist.</p>
              )}

              {status === 'ready' && detail.tracks.length === 0 && (
                <p className="detail__empty">No tracklist on this release.</p>
              )}

              {status === 'ready' && detail.tracks.length > 0 && (
                <ol className="detail__tracklist">
                  {detail.tracks.map((track, i) => (
                    <li
                      key={`${track.position}-${i}`}
                      className={track.isSub ? 'is-sub' : undefined}
                    >
                      <span className="detail__pos">
                        {track.position || i + 1}
                      </span>
                      <span className="detail__track-title">{track.title}</span>
                      <span className="detail__dur">{track.duration}</span>
                    </li>
                  ))}
                </ol>
              )}

              {runtime?.isPartial && (
                <p className="detail__footnote">
                  * from {runtime.timedCount} of {runtime.trackCount} tracks
                  Discogs has timings for
                </p>
              )}
            </div>

            <a
              className="detail__link"
              href={album.discogsUrl}
              target="_blank"
              rel="noreferrer"
            >
              View on Discogs ↗
            </a>
          </div>
        </div>
      )}
    </div>
  )
}

function Fact({ label, value }) {
  if (!value) return null
  return (
    <div className="detail__fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
