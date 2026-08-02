/** Format buckets offered in the filter bar, in display order. */
export const FORMATS = [
  { id: 'all', label: 'All' },
  { id: 'album', label: 'Albums' },
  { id: 'single', label: 'Singles' },
  { id: 'ep', label: 'EPs' },
  { id: 'compilation', label: 'Comps' },
]

export const SORTS = [
  { id: 'added', label: 'Recent' },
  { id: 'artist', label: 'Artist' },
  { id: 'title', label: 'Title' },
  { id: 'year', label: 'Year' },
]

/** "The Beatles" files under B, the way a record shop would rack it. */
function sortKey(value = '') {
  return value.replace(/^(the|a|an)\s+/i, '').toLowerCase()
}

const COMPARATORS = {
  // The API already returns newest-first, so preserve that order as-is.
  added: null,
  artist: (a, b) =>
    sortKey(a.artist).localeCompare(sortKey(b.artist)) ||
    (a.year ?? 0) - (b.year ?? 0),
  title: (a, b) => sortKey(a.title).localeCompare(sortKey(b.title)),
  // Undated releases sort last rather than leading with a phantom year 0.
  year: (a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity),
}

/**
 * Apply the filter bar's format + sort choice.
 * Always returns a new array — never mutates the cached collection.
 */
export function filterAndSort(albums, { format = 'all', sort = 'added' } = {}) {
  const filtered =
    format === 'all' ? albums.slice() : albums.filter((a) => a.kind === format)

  const compare = COMPARATORS[sort]
  return compare ? filtered.sort(compare) : filtered
}

/**
 * Take an evenly-spaced slice of the collection rather than the first N.
 * The collection comes back newest-first, so a plain `.slice()` would show
 * only recent additions; striding samples the whole library.
 */
export function sampleAlbums(albums, max) {
  if (albums.length <= max) return albums
  const stride = albums.length / max
  const out = []
  for (let i = 0; i < max; i += 1) {
    out.push(albums[Math.floor(i * stride)])
  }
  return out
}

/**
 * Deal albums into rows round-robin. Contiguous chunks would put a whole
 * artist or genre run in one row; dealing spreads them across all three.
 */
export function splitRows(albums, rowCount) {
  const rows = Array.from({ length: rowCount }, () => [])
  albums.forEach((album, i) => rows[i % rowCount].push(album))

  // Rows must be equal-ish or the shortest one wraps visibly sooner.
  const shortest = Math.min(...rows.map((r) => r.length))
  return rows.map((row) => row.slice(0, shortest))
}
