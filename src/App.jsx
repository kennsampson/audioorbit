import Gallery from './components/Gallery'
import Preloader from './components/Preloader'
import SceneBoundary from './components/SceneBoundary'
import { useCollection } from './hooks/useCollection'
import { DiscogsConfigError } from './services/discogs'

export default function App() {
  const { status, progress, albums, error, store } = useCollection()

  if (status === 'error') {
    const isConfig = error instanceof DiscogsConfigError
    return (
      <div className="state">
        <h1>Couldn’t reach Discogs</h1>
        <p>
          {isConfig
            ? error.message
            : 'The collection request failed. Check the console for the response — note that Discogs rate-limits to 60 requests per minute.'}
        </p>
      </div>
    )
  }

  if (status === 'empty') {
    return (
      <div className="state">
        <h1>Nothing in the collection yet</h1>
        <p>Add some releases on Discogs and reload.</p>
      </div>
    )
  }

  return (
    <>
      {status === 'ready' && (
        <SceneBoundary>
          <Gallery albums={albums} store={store} />
        </SceneBoundary>
      )}
      <Preloader progress={progress} done={status === 'ready'} />
    </>
  )
}
