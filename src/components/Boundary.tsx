import { Component, type ReactNode } from 'react'

/** Keeps the way out on screen when a page breaks, instead of leaving an empty one. */
export class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  override render() {
    if (!this.state.broken) return this.props.children
    return (
      <section className="plain" role="alert">
        <h1>This page broke</h1>
        <p>Whatever was written on the network is still there. Load the page again, or go back to the start.</p>
        <p className="row">
          <button type="button" className="main" onClick={() => location.reload()}>Load it again</button>
          <a href="#/">Back to the start</a>
        </p>
      </section>
    )
  }
}
