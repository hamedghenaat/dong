import type { ReactNode } from "react";
import { fa } from "../farsi/strings.js";

/** Shared header shown across all popup states. */
export function Header() {
  return (
    <header className="sd-header">
      <span aria-hidden style={{ fontSize: 18 }}>
        🍉
      </span>
      <div>
        <h1>{fa.appName}</h1>
        <div className="sd-tag">{fa.tagline}</div>
      </div>
    </header>
  );
}

function StateCard(props: { icon: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="sd-state">
      <div style={{ fontSize: 30 }} aria-hidden>
        {props.icon}
      </div>
      <h2>{props.title}</h2>
      <p>{props.body}</p>
      {props.children}
    </div>
  );
}

export function UnsupportedSite() {
  return (
    <StateCard icon="🌐" title={fa.states.unsupportedTitle} body={fa.states.unsupportedBody} />
  );
}

export function PermissionRequired({ onGrant }: { onGrant: () => void }) {
  return (
    <StateCard icon="🔒" title={fa.states.permissionTitle} body={fa.states.permissionBody}>
      <button className="sd-btn" onClick={onGrant}>
        {fa.states.permissionCta}
      </button>
    </StateCard>
  );
}

export function NotAuthenticated({ onRetry }: { onRetry: () => void }) {
  return (
    <StateCard icon="👤" title={fa.states.notAuthTitle} body={fa.states.notAuthBody}>
      <button className="sd-btn secondary" onClick={onRetry}>
        {fa.states.retry}
      </button>
    </StateCard>
  );
}

export function Loading() {
  return (
    <div className="sd-state">
      <div className="sd-spinner" />
      <p>{fa.states.loading}</p>
    </div>
  );
}

export function NoActiveOrder({
  onRetry,
  onShowReorders,
}: {
  onRetry: () => void;
  onShowReorders?: () => void;
}) {
  return (
    <StateCard icon="🛒" title={fa.states.noOrderTitle} body={fa.states.noOrderBody}>
      {onShowReorders && (
        <button className="sd-btn" onClick={onShowReorders}>
          {fa.states.showReorders}
        </button>
      )}
      <button className="sd-btn secondary" onClick={onRetry}>
        {fa.states.retry}
      </button>
    </StateCard>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <StateCard icon="⚠️" title={fa.states.errorTitle} body={message}>
      <button className="sd-btn secondary" onClick={onRetry}>
        {fa.states.retry}
      </button>
    </StateCard>
  );
}
