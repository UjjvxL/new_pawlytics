import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { failed: boolean };

/**
 * Last line of defence for the map app. An unexpected error, or a code chunk that no
 * longer exists after a deploy, shows a reload screen instead of a blank page.
 * Styles are inline because the app's stylesheet may be what failed to load.
 */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Pawlytics stopped after an unexpected error", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        role="alert"
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeContent: "center",
          gap: 12,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          color: "#17221f",
          background: "#edf1ef",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 24 }}>Something went wrong</h1>
        <p style={{ margin: 0, color: "#5e6e68" }}>Reload the page to continue.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            justifySelf: "center",
            minHeight: 44,
            padding: "0 20px",
            border: 0,
            borderRadius: 12,
            background: "#136f63",
            color: "#fff",
            font: "inherit",
            fontWeight: 700,
          }}
        >
          Reload page
        </button>
      </main>
    );
  }
}
