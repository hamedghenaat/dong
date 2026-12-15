import { ThemePicker } from "../ThemePicker.js";
import { useEffect, useRef, useState } from "react";
import { fa, Header, Icon } from "@snappdong/ui";
import {
  LocalDataService,
  DEFAULT_PREFERENCES,
  type Preferences,
  type SharedAllocationMode,
} from "@snappdong/core-application";
import { ChromeKeyValueStore, clearBackgroundCache } from "@snappdong/platform";
import "./Options.css";

const localData = new LocalDataService(new ChromeKeyValueStore());

const MODES = [
  {
    id: "equal",
    label: fa.split.modeEqual,
    description: fa.options.equalDescription,
  },
  {
    id: "proportional",
    label: fa.split.modeProportional,
    description: fa.options.proportionalDescription,
  },
] as const;

type Feedback = { tone: "good" | "warn"; message: string };
type ClearStatus = "idle" | "confirming" | "clearing" | "cleared" | "error";

export function Options() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [preferenceFeedback, setPreferenceFeedback] = useState<Feedback>();
  const [clearStatus, setClearStatus] = useState<ClearStatus>("idle");
  const clearTrigger = useRef<HTMLButtonElement>(null);
  const cancelClear = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const clearing = clearStatus === "clearing";
  const confirming = clearStatus === "confirming" || clearing || clearStatus === "error";

  useEffect(() => {
    let active = true;
    void localData.getPreferences().then(
      (stored) => {
        if (active) setPrefs(stored);
      },
      () => {
        if (!active) return;
        setPrefs(DEFAULT_PREFERENCES);
        setPreferenceFeedback({ tone: "warn", message: fa.options.readError });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (confirming) cancelClear.current?.focus();
    else if (wasConfirming.current) clearTrigger.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  async function updateMode(sharedMode: SharedAllocationMode) {
    if (!prefs || saving || clearing || sharedMode === prefs.sharedMode) return;
    const next = { ...prefs, sharedMode };
    setSaving(true);
    setPrefs(next);
    setPreferenceFeedback(undefined);
    if (clearStatus === "cleared") setClearStatus("idle");
    try {
      await localData.savePreferences(next);
      setPreferenceFeedback({ tone: "good", message: fa.options.saved });
    } catch {
      setPrefs(prefs);
      setPreferenceFeedback({ tone: "warn", message: fa.options.saveError });
    } finally {
      setSaving(false);
    }
  }

  async function clearAll() {
    if (clearing || saving) return;
    setClearStatus("clearing");
    setPreferenceFeedback(undefined);
    try {
      await localData.clearAll();
      setPrefs(DEFAULT_PREFERENCES);
      await clearBackgroundCache();
      setClearStatus("cleared");
    } catch {
      setClearStatus("error");
    }
  }

  return (
    <div className="sd-root sd-options sd-settings">
      <Header />
      <main>
        <h2 className="sd-settings-title">{fa.options.heading}</h2>
        <div className="sd-settings-sheet">
          <section aria-labelledby="dd-shared-mode">
            <h3 id="dd-shared-mode">{fa.options.defaultSharedMode}</h3>
            <p className="sd-settings-copy" id="dd-shared-mode-hint">
              {fa.options.defaultSharedModeHint}
            </p>
            <fieldset
              className="sd-settings-modes"
              aria-labelledby="dd-shared-mode"
              aria-describedby="dd-shared-mode-hint"
              aria-busy={saving}
              disabled={!prefs || clearing}
            >
              {MODES.map((mode) => (
                <label key={mode.id} className="sd-settings-mode">
                  <input
                    type="radio"
                    name="sharedMode"
                    value={mode.id}
                    checked={prefs?.sharedMode === mode.id}
                    onChange={() => void updateMode(mode.id)}
                    aria-labelledby={`dd-mode-${mode.id}`}
                    aria-describedby={`dd-mode-${mode.id}-description`}
                  />
                  <span>
                    <strong id={`dd-mode-${mode.id}`}>{mode.label}</strong>
                    <span id={`dd-mode-${mode.id}-description`} className="sd-settings-mode-detail">
                      {mode.description}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div role="status" className="sd-settings-feedback">
              {preferenceFeedback && (
                <p className={`sd-note ${preferenceFeedback.tone}`}>
                  {preferenceFeedback.tone === "good" && <Icon name="check" />}
                  {preferenceFeedback.message}
                </p>
              )}
            </div>
          </section>

          <section>
            <ThemePicker disabled={clearing} />
          </section>

          <section aria-labelledby="dd-privacy">
            <h3 id="dd-privacy" className="sd-settings-icon-heading">
              <Icon name="shield" />
              {fa.options.privacy}
            </h3>
            <p className="sd-settings-copy">{fa.options.privacyBody}</p>
            <p className="sd-settings-copy">{fa.options.localDataBody}</p>
          </section>

          <section aria-labelledby="dd-data">
            <h3 id="dd-data">{fa.options.data}</h3>
            <p className="sd-settings-copy">{fa.options.dataBody}</p>
            {confirming ? (
              <div
                className="sd-settings-clear-confirm"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !clearing) setClearStatus("idle");
                }}
              >
                <h4>{fa.options.clearConfirm}</h4>
                <p id="dd-clear-detail">{fa.options.clearDetail}</p>
                <div className="sd-settings-clear-actions">
                  <button
                    type="button"
                    ref={cancelClear}
                    className="sd-btn ghost"
                    aria-disabled={clearing}
                    aria-describedby="dd-clear-detail"
                    onClick={() => {
                      if (!clearing) setClearStatus("idle");
                    }}
                  >
                    {fa.options.cancel}
                  </button>
                  <button
                    type="button"
                    className="sd-btn"
                    aria-disabled={clearing || saving}
                    onClick={() => void clearAll()}
                  >
                    {fa.options.clearAction}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                ref={clearTrigger}
                className="sd-btn ghost sd-settings-clear"
                disabled={!prefs || saving}
                onClick={() => setClearStatus("confirming")}
              >
                <Icon name="trash" />
                {fa.options.clearData}
              </button>
            )}
            <div role="status" className="sd-settings-feedback">
              {clearing && <p className="sd-settings-copy">{fa.options.clearing}</p>}
              {clearStatus === "cleared" && (
                <p className="sd-note good">
                  <Icon name="check" />
                  {fa.options.cleared}
                </p>
              )}
              {clearStatus === "error" && <p className="sd-note warn">{fa.options.clearError}</p>}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
