import axios from 'axios'
import { proxyImage, isMissingArtwork } from './covers'

const username = import.meta.env.VITE_DISC_USER_NAME
const token = import.meta.env.VITE_DISC_ACCESS_TOKEN
const preferredFolder = import.meta.env.VITE_DISC_FOLDER

const api = axios.create({
  baseURL: 'https://api.discogs.com',
  headers: {
    Authorization: `Discogs token=${token}`,
    // Discogs rejects requests without a descriptive User-Agent.
    'User-Agent': 'AudioOrbit/1.0 +https://github.com/',
  },
})

export class DiscogsConfigError extends Error {}

function assertConfigured() {
  if (!username || !token) {
    throw new DiscogsConfigError(
      'Missing VITE_DISC_USER_NAME / VITE_DISC_ACCESS_TOKEN. Copy .env.example to .env and fill them in.',
    )
  }
}

/**
 * Resolve which collection folder to read.
 *
 * The previous implementation hard-coded `folders[1]`, which happens to be the
 * "Music owned" folder on this account but breaks the moment a folder is added,
 * removed or reordered. Folder 0 is always "All" and is guaranteed to exist.
 */
export async function getFolderId() {
  assertConfigured()
  const { data } = await api.get(`/users/${username}/collection/folders`)
  const folders = data?.folders ?? []

  if (preferredFolder) {
    const match = folders.find(
      (f) => f.name.toLowerCase() === preferredFolder.toLowerCase(),
    )
    if (match) return match.id
    console.warn(
      `[discogs] No folder named "${preferredFolder}"; falling back to All.`,
    )
  }

  // 0 is the built-in "All" folder.
  const all = folders.find((f) => f.id === 0)
  return all ? all.id : (folders[0]?.id ?? 0)
}

/**
 * Every release in the collection, following pagination to the end.
 * `onPage` reports progress so the preloader can show movement during
 * what is otherwise a silent multi-second fetch.
 */
export async function getCollection({ onPage } = {}) {
  assertConfigured()
  const folderId = await getFolderId()

  const releases = []
  let url = `/users/${username}/collection/folders/${folderId}/releases?per_page=100&sort=added&sort_order=desc`

  while (url) {
    const { data } = await api.get(url)
    releases.push(...(data.releases ?? []))
    onPage?.(data.pagination?.page ?? 1, data.pagination?.pages ?? 1)
    url = data.pagination?.urls?.next ?? null
  }

  return releases.map(normalizeRelease)
}

/**
 * Flatten Discogs' nested shape into something the renderer can use directly.
 *
 * `artists` is an array with `join` strings ("Featuring", "&", ...) that
 * describe how to concatenate the credit, so a two-artist release reads
 * "Sting Featuring Cheb Mami" rather than "Sting".
 */
export function normalizeRelease(entry) {
  const info = entry.basic_information ?? entry
  const label = info.labels?.[0]

  return {
    id: info.id,
    instanceId: entry.instance_id ?? info.id,
    title: cleanTitle(info.title),
    artist: joinArtists(info.artists),
    year: info.year || null,
    label: label?.name ? cleanTitle(label.name) : null,
    catno: label?.catno || null,
    format: formatSummary(info.formats),
    kind: classifyFormat(info.formats),
    genres: [...new Set([...(info.genres ?? []), ...(info.styles ?? [])])],
    // Both are run through the proxy — see vite.config.js for why.
    thumbUrl: isMissingArtwork(info.thumb) ? null : proxyImage(info.thumb),
    coverUrl: isMissingArtwork(info.cover_image)
      ? null
      : proxyImage(info.cover_image),
    discogsUrl: `https://www.discogs.com/release/${info.id}`,
    addedAt: entry.date_added ?? null,
  }
}

/** Full release record — this is the only place tracklists come from. */
export async function getReleaseDetail(id) {
  assertConfigured()
  const { data } = await api.get(`/releases/${id}`)

  const tracks = (data.tracklist ?? [])
    .filter((t) => t.type_ !== 'heading')
    .map((t) => ({
      position: t.position || '',
      title: t.title,
      duration: t.duration || '',
      // Sub-tracks of an index track shouldn't be numbered as top-level.
      isSub: t.type_ === 'index',
    }))

  return {
    id: data.id,
    tracks,
    released: data.released_formatted || data.released || null,
    country: data.country || null,
    notes: data.notes || null,
    credits: (data.extraartists ?? []).slice(0, 6).map((c) => ({
      name: c.name,
      role: c.role,
    })),
  }
}

// ── helpers ───────────────────────────────────────────────────────────────

/** Discogs disambiguates duplicate names with a trailing "(2)", "(17)" etc. */
function cleanTitle(value = '') {
  return value.replace(/\s\(\d+\)$/, '').trim()
}

function joinArtists(artists = []) {
  if (!artists.length) return 'Unknown Artist'
  return artists
    .map((a, i) => {
      const name = cleanTitle(a.anv || a.name)
      const join = artists[i]?.join?.trim()
      const isLast = i === artists.length - 1
      if (isLast || !join) return name
      return join === ',' ? `${name},` : `${name} ${join}`
    })
    .join(' ')
    .trim()
}

/**
 * Bucket a release for the format filter.
 *
 * Discogs carries this in `formats[].descriptions` as free-ish tags — a 7"
 * single is `["Single", "45 RPM"]`, an album `["Album", "LP"]`. Order matters
 * below: plenty of releases are tagged both "Album" and "Compilation", and a
 * "Maxi-Single" is a single before it is anything else.
 */
export function classifyFormat(formats = []) {
  const tags = formats
    .flatMap((f) => f.descriptions ?? [])
    .map((d) => d.toLowerCase())

  const has = (...names) => names.some((n) => tags.includes(n))

  if (has('single', 'maxi-single')) return 'single'
  if (has('ep', 'mini-album')) return 'ep'
  if (has('compilation')) return 'compilation'
  if (has('album', 'lp', 'mini lp')) return 'album'
  return 'other'
}

function formatSummary(formats = []) {
  if (!formats.length) return null
  const f = formats[0]
  const qty = Number(f.qty) > 1 ? `${f.qty}× ` : ''
  const desc = f.descriptions?.length ? `, ${f.descriptions.join(', ')}` : ''
  return `${qty}${f.name}${desc}`
}
