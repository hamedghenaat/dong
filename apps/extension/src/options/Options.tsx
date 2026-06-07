import { useEffect, useState } from "react";
import { fa } from "@snappdong/ui";
import {
  LocalDataService,
  DEFAULT_PREFERENCES,
  type Preferences,
  type SharedAllocationMode,
} from "@snappdong/core-application";
import { ChromeKeyValueStore, clearBackgroundCache } from "@snappdong/platform";

const localData = new LocalDataService(new ChromeKeyValueStore());

const MODES: { id: SharedAllocationMode; label: string }[] = [
  { id: "equal", label: fa.split.modeEqual },
  { id: "proportional", label: fa.split.modeProportional },
  { id: "manual", label: fa.split.modeManual },
];

export function Options() {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    void localData.getPreferences().then(setPrefs);
  }, []);

  const update = (next: Preferences) => {
    setPrefs(next);
    void localData.savePreferences(next);
  };

  const clearAll = async () => {
    await localData.clearAll();
    await clearBackgroundCache();
    setCleared(true);
  };

  return (
    <div className="sd-root" style={{ width: 420 }}>
      <h1 style={{ fontSize: 16 }}>{fa.options.title}</h1>

      <div className="sd-card">
        <strong>{fa.options.privacy}</strong>
        <p className="sd-muted">{fa.options.privacyBody}</p>
      </div>

      <div className="sd-card">
        <div className="sd-muted" style={{ marginBottom: 6 }}>
          {fa.options.defaultSharedMode}
        </div>
        <div className="sd-pill-group">
          {MODES.map((m) => (
            <button
              key={m.id}
              className={`sd-pill ${prefs.sharedMode === m.id ? "active" : ""}`}
              onClick={() => update({ ...prefs, sharedMode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sd-card">
        <button className="sd-btn ghost" onClick={() => void clearAll()}>
          {fa.options.clearData}
        </button>
        {cleared && <div className="sd-note good">{fa.options.cleared}</div>}
      </div>
    </div>
  );
}
