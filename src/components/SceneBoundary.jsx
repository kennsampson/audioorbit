import { Component } from 'react'

/**
 * A lost WebGL context throws out of react-three-fiber's Canvas. Without a
 * boundary React unmounts the whole tree and the user is left staring at a
 * blank page with no clue what happened.
 */
export default class SceneBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('[audioorbit] scene crashed', error)
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div className="state">
        <h1>The gallery lost its graphics context</h1>
        <p>
          This usually means the GPU dropped the WebGL context — often after the
          tab sat in the background for a long stretch.
        </p>
        <button
          type="button"
          className="state__button"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    )
  }
}
