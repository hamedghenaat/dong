import { createContext, useContext, type ReactNode } from "react";
import { fa } from "../farsi/strings.js";
import { Icon, type IconName } from "./Icon.js";

export const HeaderAction = createContext<ReactNode>(null);

export function Header() {
  const action = useContext(HeaderAction);

  return (
    <header className="sd-header">
      <div className="sd-brand">
        <svg width="30" height="23" viewBox="0 0 34 26" aria-hidden="true" focusable="false">
          <path
            fill="#126148"
            d="M2.2 6.8C9.2 6.5 18.5 4.7 31.7 2c1.9 8.6-2.7 18.4-14 21.1C9.1 25 3.4 18.7 2.2 6.8Z"
          />
          <path
            fill="#fff3d9"
            d="M3.3 7.3C12 6.5 20.7 4.6 31 2.5c1.4 8.4-4.1 16-13.6 18.1C10.8 22 5 17 3.3 7.3Z"
          />
          <path
            fill="#c73855"
            d="M4.6 7.4C13.3 6.4 21.5 4.6 30 3c.4 7.5-4.5 13.8-12.8 15.6C11 20 6.5 15.4 4.6 7.4Z"
          />
          <path
            d="m11 10 1.1 1.2m5.4 1.8.2 1.5m4.6-5.8-.4 1.5m4.1-3.8-.3 1"
            fill="none"
            stroke="#18372f"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
        <h1>{fa.appName}</h1>
      </div>
      {action}
    </header>
  );
}

function BasketIllustration() {
  return (
    <svg
      className="sd-basket-illustration"
      viewBox="0 0 240 126"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M24 111c0-6 44-10 91-10 56 0 104 3 104 9 0 7-44 10-103 10-53 0-92-3-92-9Z"
        fill="#eaf3ed"
      />
      <g strokeLinecap="round" strokeLinejoin="round">
        <path d="M66 61 85 25c7-13 25-16 34-1l22 36" stroke="#c6dcd0" strokeWidth="8" />
        <path d="M66 61 85 25c7-13 25-16 34-1l22 36" stroke="#126148" strokeWidth="2" />
        <path
          d="M57 64c2 14 8 34 12 41 2 4 7 6 13 6 19 1 43 .5 62-.7 5-.4 10-3.3 11-7.5l10-39"
          fill="#fff"
          stroke="#126148"
          strokeWidth="2"
        />
        <path
          d="m75 71 8 30m9-29 5 32m13-32 1 32m18-32-3 32m20-33-6 30"
          stroke="#a8cbbb"
          strokeWidth="2"
        />
        <path
          d="M52 56c29 1 79 0 114-1 4 0 6 2 6 5s-2 5-6 5c-34 2-82 2-114 1-3 0-5-2-5-5s2-5 5-5Z"
          fill="#eaf3ed"
          stroke="#126148"
          strokeWidth="2"
        />
        <path d="M31 46h8m-7 11 8-2m111-26 7-5m0 14 8-2" stroke="#a8cbbb" strokeWidth="2" />
        <path d="M45 32v8m-4-4h8m132 24v8m-4-4h8" stroke="#b52b48" strokeWidth="1.6" />
        <path d="M169 101c16-2 26-9 37-21 6 9 4 22-4 30-10 9-25 6-33-9Z" fill="#126148" />
        <path d="M169 101c16-2 26-9 37-21 4 8 1 19-6 25-9 8-23 6-31-4Z" fill="#fff3d9" />
        <path d="M170 100c16-3 25-10 36-20 1 7-1 15-8 22-7 7-20 6-28-2Z" fill="#c73855" />
        <path d="m183 100 1.5 1m6.5-6 .6 1.5m6.7-5-.2 1.4" stroke="#18372f" strokeWidth="1.4" />
      </g>
    </svg>
  );
}

function StateScreen({
  icon,
  title,
  body,
  alert,
  children,
}: {
  icon?: IconName;
  title: string;
  body: string;
  alert?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={icon ? "sd-state" : "sd-state empty"}>
      {icon ? (
        <div className={alert ? "sd-state-symbol error" : "sd-state-symbol"}>
          <Icon name={icon} size={26} />
        </div>
      ) : (
        <BasketIllustration />
      )}
      <div role={alert ? "alert" : undefined}>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      {children}
    </main>
  );
}

export function UnsupportedSite() {
  return (
    <StateScreen icon="globe" title={fa.states.unsupportedTitle} body={fa.states.unsupportedBody}>
      <div className="sd-state-actions">
        <a className="sd-btn" href="https://snappfood.ir/" target="_blank" rel="noreferrer">
          <Icon name="popout" />
          {fa.states.siteCta}
        </a>
      </div>
    </StateScreen>
  );
}

export function PermissionRequired({ onGrant }: { onGrant: () => void }) {
  return (
    <StateScreen icon="shield" title={fa.states.permissionTitle} body={fa.states.permissionBody}>
      <div className="sd-state-actions">
        <button className="sd-btn" onClick={onGrant}>
          {fa.states.permissionCta}
        </button>
      </div>
    </StateScreen>
  );
}

export function NotAuthenticated({ onRetry }: { onRetry: () => void }) {
  return (
    <StateScreen icon="refresh" title={fa.states.notAuthTitle} body={fa.states.notAuthBody}>
      <div className="sd-state-actions">
        <button className="sd-btn" onClick={onRetry}>
          <Icon name="refresh" />
          {fa.states.recover}
        </button>
      </div>
    </StateScreen>
  );
}

export function Loading() {
  return (
    <main className="sd-state">
      <div role="status">
        <div className="sd-spinner" aria-hidden="true" />
        <p>{fa.states.loading}</p>
      </div>
    </main>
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
    <StateScreen
      title={fa.states.noOrderTitle}
      body={onShowReorders ? fa.states.noOrderBody : fa.states.noOrderWithoutHistory}
    >
      <div className="sd-state-actions">
        {onShowReorders && (
          <button className="sd-btn" onClick={onShowReorders}>
            <Icon name="history" size={18} />
            {fa.states.showReorders}
          </button>
        )}
        <button className={onShowReorders ? "sd-btn quiet small" : "sd-btn"} onClick={onRetry}>
          <Icon name="refresh" />
          {fa.states.refreshBasket}
        </button>
      </div>
    </StateScreen>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <StateScreen icon="warning" title={fa.states.errorTitle} body={fa.states.errorBody} alert>
      <div className="sd-state-actions">
        <button className="sd-btn" onClick={onRetry}>
          <Icon name="refresh" />
          {fa.states.retry}
        </button>
      </div>
      {message && (
        <details className="sd-diagnostic">
          <summary>{fa.states.errorDetails}</summary>
          <bdi>{message}</bdi>
        </details>
      )}
    </StateScreen>
  );
}
