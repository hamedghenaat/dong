import { useEffect, useState } from "react";
import { THEME_KEY } from "@snappdong/core-application";
import { fa, Icon } from "@snappdong/ui";
import "./theme.css";

type Theme = "light" | "dark";

function readTheme(value: unknown): Theme {
  return value === "dark" ? "dark" : "light";
}

function apply(value: unknown): Theme {
  const theme = readTheme(value);
  document.documentElement.dataset.theme = theme;
  return theme;
}

// Set the document theme before mounting React. Only extension pages load this module.
export const themeReady = chrome.storage.local.get(THEME_KEY).then(
  (data) => apply(data[THEME_KEY]),
  () => apply("light"),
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

  const dark = theme === "dark";

  async function toggle() {
    setFailed(false);
    try {
      await chrome.storage.local.set({ [THEME_KEY]: dark ? "light" : "dark" });
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        className={compact ? "sd-popout" : "sd-btn secondary small"}
        aria-label={fa.theme.toggle}
        aria-pressed={dark}
        title={compact ? fa.theme.toggle : undefined}
        disabled={disabled}
        onClick={() => void toggle()}
      >
        <Icon name={dark ? "light" : "dark"} size={17} />
        {!compact && fa.theme.toggle}
      </button>
      {failed && (
        <span role="alert" className="sd-note warn">
          {fa.theme.failed}
        </span>
      )}
    </>
  );
}
