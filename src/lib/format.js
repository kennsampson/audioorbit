/** "3:54" or "1:02:11" → seconds. Returns 0 for the many blank durations. */
export function durationToSeconds(value = '') {
  const parts = value.trim().split(':').map(Number)
  if (!parts.length || parts.some(Number.isNaN)) return 0
  return parts.reduce((total, part) => total * 60 + part, 0)
}

/** 2534 → "42 min". Long-players cross into "1 hr 12 min". */
export function formatRuntime(seconds) {
  if (!seconds) return null
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `${mins} min`
  const hrs = Math.floor(mins / 60)
  const rest = mins % 60
  return rest ? `${hrs} hr ${rest} min` : `${hrs} hr`
}

/**
 * Total playtime for a tracklist. Discogs durations are frequently blank, so
 * report how much of the tracklist actually contributed — a runtime derived
 * from 3 of 12 tracks shouldn't be presented as the album's length.
 */
export function totalRuntime(tracks = []) {
  const timed = tracks.filter((t) => durationToSeconds(t.duration) > 0)
  const seconds = timed.reduce((sum, t) => sum + durationToSeconds(t.duration), 0)
  return {
    seconds,
    label: formatRuntime(seconds),
    isPartial: timed.length > 0 && timed.length < tracks.length,
    timedCount: timed.length,
    trackCount: tracks.length,
  }
}
