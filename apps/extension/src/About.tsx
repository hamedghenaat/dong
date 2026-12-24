import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fa, Header, HeaderAction, Icon, toFarsiDigits } from "@snappdong/ui";
import type { UpdateResponse } from "@snappdong/platform";
import { ThemePicker } from "./ThemePicker.js";
import "./about.css";

const email = "hamed.ghenaatkar@gmail.com";
const links = [
  [fa.about.website, "hamedghenaat.com", "https://hamedghenaat.com/"],
  [fa.about.email, email, "mailto:" + email],
  [fa.about.linkedin, "hamedghenaat", "https://www.linkedin.com/in/hamedghenaat/"],
  [fa.about.repository, "hamedghenaat/dong", "https://github.com/hamedghenaat/dong"],
] as const;

export function WithAbout({
  children,
  tools,
  settings = false,
}: {
  children: ReactNode;
  tools?: ReactNode;
  settings?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [update, setUpdate] = useState<UpdateResponse>();
  const trigger = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const scroll = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (open) {
      window.scrollTo(0, 0);
      back.current?.focus();
    } else if (scroll.current !== null) {
      trigger.current?.focus({ preventScroll: true });
      window.scrollTo(0, scroll.current);
      scroll.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void chrome.runtime
      .sendMessage({ type: "CHECK_FOR_UPDATE" })
      .then((response: UpdateResponse) => {
        if (active) setUpdate(response);
      })
      .catch(() => {
        if (active) setUpdate(undefined);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const actions = (
    <div className="dong-tools">
      <button
        type="button"
        className="sd-popout"
        title={fa.about.title}
        aria-label={fa.about.title}
        ref={trigger}
        onClick={() => {
          scroll.current = window.scrollY;
          setOpen(true);
        }}
      >
        <Icon name="info" size={18} />
      </button>
      {tools}
    </div>
  );

  return (
    <>
      {/* Keep draft names, filters and the current invoice mounted during a visit. */}
      <div hidden={open}>
        <HeaderAction.Provider value={actions}>{children}</HeaderAction.Provider>
      </div>
      {open && (
        <div
          className={settings ? "sd-root sd-options" : "sd-root"}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
            }
          }}
        >
          <HeaderAction.Provider value={<ThemePicker compact />}>
            <Header />
          </HeaderAction.Provider>
          <main className="dong-about">
            <div className="dong-about-heading">
              <h2>{fa.about.title}</h2>
              <button
                type="button"
                ref={back}
                className="sd-btn ghost small"
                onClick={() => setOpen(false)}
              >
                <Icon name="back" />
                {fa.back}
              </button>
            </div>
            <p>{fa.about.description}</p>
            <section className="dong-about-author" aria-labelledby="dong-creator">
              <header>
                <span>{fa.about.creator}</span>
                <h3 id="dong-creator" dir="ltr" lang="en">
                  Hamed Ghenaat
                </h3>
              </header>
              {links.map(([label, display, href]) => (
                <a
                  key={href}
                  href={href}
                  target={href.startsWith("mailto:") ? undefined : "_blank"}
                  rel="noopener noreferrer"
                >
                  <span>{label}</span>
                  <bdi dir="ltr">{display}</bdi>
                  <Icon name={href.startsWith("mailto:") ? "mail" : "popout"} size={15} />
                </a>
              ))}
            </section>
            <p className="sd-muted">
              {fa.about.version}{" "}
              <bdi dir="ltr">{toFarsiDigits(chrome.runtime.getManifest().version)}</bdi>
            </p>
            {update?.updateAvailable && update.latestVersion && (
              <aside className="dong-about-update" role="status">
                <strong>{fa.about.updateAvailable}</strong>
                <span>{fa.about.updateAvailableDetail(toFarsiDigits(update.latestVersion))}</span>
                <a href={update.repositoryUrl} target="_blank" rel="noopener noreferrer">
                  {fa.about.updateAction}
                  <Icon name="popout" size={14} />
                </a>
              </aside>
            )}
          </main>
        </div>
      )}
    </>
  );
}
