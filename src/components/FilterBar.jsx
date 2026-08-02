import { FORMATS, SORTS } from '../lib/collection'

/**
 * Format + sort controls. Purely presentational — Gallery owns the state so
 * the wall and the header count stay in step with whatever is chosen here.
 *
 * `counts` maps a format id to how many releases it would show, which lets an
 * empty bucket be disabled rather than silently producing a blank wall.
 */
export default function FilterBar({ filter, onChange, counts }) {
  const set = (patch) => onChange({ ...filter, ...patch })

  return (
    <div className="filters">
      <div className="filters__group" role="group" aria-label="Filter by format">
        {FORMATS.map(({ id, label }) => {
          const count = counts[id] ?? 0
          return (
            <button
              key={id}
              type="button"
              className="chip"
              aria-pressed={filter.format === id}
              disabled={count === 0}
              onClick={() => set({ format: id })}
            >
              {label}
              <span className="chip__count">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="filters__group" role="group" aria-label="Sort by">
        <span className="filters__label">Sort</span>
        {SORTS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="chip chip--plain"
            aria-pressed={filter.sort === id}
            onClick={() => set({ sort: id })}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
