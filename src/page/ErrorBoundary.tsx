import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryState {
  failure: Error | undefined
}

/** What is left of the page when something in it throws: the reason, in place of a blank window. */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failure: undefined }

  static getDerivedStateFromError(failure: Error): ErrorBoundaryState {
    return { failure }
  }

  override componentDidCatch(failure: Error, info: ErrorInfo): void {
    console.error(failure, info.componentStack)
  }

  override render(): ReactNode {
    const { failure } = this.state
    if (!failure) return this.props.children
    return (
      <main>
        <h1>twinkle</h1>
        <p role="alert">The page ran into a fault and stopped: {failure.message}</p>
        <p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      </main>
    )
  }
}
