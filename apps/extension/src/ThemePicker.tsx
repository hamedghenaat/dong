import { useEffect, useState } from "react";
import { THEME_KEY } from "@snappdong/core-application";
import { fa, Icon } from "@snappdong/ui";
import "./theme.css";

const themes = ["system", "light", "dark"] as const;
type Theme = (typeof themes)[number];

function readTheme(value: unknown): Theme {
  return value === "dark" || value === "light" ? value : "system";
}

function apply(value: unknown): Theme {
  const theme = readTheme(value);
  document.documentElement.dataset.theme = theme;
  return theme;
}

// Set the document theme before mounting React. Only extension pages load this module.
export const themeReady = chrome.storage.local.get(THEME_KEY).then(
  (data) => apply(data[THEME_KEY]),
  () => apply("system"),
);

export function ThemePicker({ compact = false, disabled = false }) {
  const [theme, setTheme] = useState<Theme>(() =>
    readTheme(document.documentElement.dataset.theme),
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const changed = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && THEME_KEY in changes) {
        setTheme(apply(changes[THEME_KEY]?.newValue));
        setFailed(false);
      }
    };
    chrome.storage.onChanged.addListener(changed);
    return () => chrome.storage.onChanged.removeListener(changed);
  }, []);

  async function choose(next: Theme) {
    try {
      await chrome.storage.local.set({ [THEME_KEY]: next });
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      {compact ? (
        <label className="sd-popout dong-theme" title={fa.theme.title}>
          <Icon name={theme} size={17} />
          <select
            aria-label={fa.theme.title}
            value={theme}
            onChange={(event) => void choose(event.target.value as Theme)}
          >
            {themes.map((t) => (
              <option key={t} value={t}>
                {fa.theme[t]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <fieldset className="dong-themes" disabled={disabled}>
          <legend>{fa.theme.title}</legend>
          {themes.map((t) => (
            <label key={t}>
              <input
                type="radio"
                name="theme"
                value={t}
                checked={theme === t}
                onChange={() => void choose(t)}
              />
              <Icon name={t} />
              {fa.theme[t]}
            </label>
          ))}
        </fieldset>
      )}
      {failed && (
        <span role="alert" className="sd-note warn">
          {fa.theme.failed}
        </span>
      )}
    </>
  );
}
