import { Component, useSyncExternalStore, type ReactNode } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { Link } from "react-router-dom";
import { Action } from "../components/Controls";

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}
const isOnline = () => navigator.onLine;
export function ConnectionNotice() {
  const online = useSyncExternalStore(subscribe, isOnline);
  if (online) return null;
  return (
    <div className="connection-notice" role="alert">
      <div className="wrap">
        <WifiOff aria-hidden="true" />
        <p>
          <strong>You’re offline.</strong> Conditions may have changed.
          Reconnect before submitting updates.
        </p>
      </div>
    </div>
  );
}

// A rejected lazy import is retained by React until the document is reloaded.
export class PageRecovery extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="wrap article">
        <div className="eyebrow">AccessPlus</div>
        <div role="alert">
          <h1>This page couldn’t load</h1>
        </div>
        <p>
          Check your connection and reload the page. You can also return home to
          explore other places.
        </p>
        <div className="flex flex-wrap gap-4">
          <Action className="primary" onClick={() => window.location.reload()}>
            <RefreshCw />
            Reload page
          </Action>
          <Link className="action" to="/">
            Back home
          </Link>
        </div>
      </section>
    );
  }
}
