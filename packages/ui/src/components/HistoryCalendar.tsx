import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { fa } from "../farsi/strings.js";
import { toFarsiDigits } from "../formatters/money.js";
import {
  displayPersianDate,
  persianMonth,
  persianToIso,
  shiftPersianMonth,
  todayInPersian,
  type PersianDate,
} from "../formatters/persian-date.js";
import { Icon } from "./Icon.js";

type Props = {
  id: string;
  label: string;
  selected?: PersianDate;
  onSelect: (date: PersianDate) => void;
};

const DAY_MOVES: Record<string, number | undefined> = {
  ArrowUp: -7,
  ArrowDown: 7,
  ArrowRight: -1,
  ArrowLeft: 1,
};

export function HistoryCalendar({ id, label, selected, onSelect }: Props) {
  const [today] = useState(todayInPersian);
  const [view, setView] = useState(() => (selected && persianToIso(selected) ? selected : today));
  const grid = useRef<HTMLDivElement>(null);
  const month = useMemo(() => persianMonth(view.year, view.month), [view.year, view.month]);
  const todayLabel = displayPersianDate(today);
  const selectedLabel = selected && displayPersianDate(selected);

  useEffect(() => {
    grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, []);

  if (!month) return null;
  const { days, label: monthLabel, startColumn } = month;

  function moveFocus(event: KeyboardEvent, day: number) {
    const offset = DAY_MOVES[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${day + offset}"]`)?.focus();
  }

  return (
    <div id={id} role="group" aria-label={label} className="sd-history-calendar">
      <div className="sd-history-month">
        <button
          type="button"
          className="sd-stepper"
          aria-label={fa.reorder.previousMonth}
          disabled={view.year === 1 && view.month === 1}
          onClick={() => setView(shiftPersianMonth(view.year, view.month, -1))}
        >
          <Icon name="chevron" />
        </button>
        <strong role="status">{monthLabel}</strong>
        <button
          type="button"
          className="sd-stepper"
          aria-label={fa.reorder.nextMonth}
          disabled={view.year === 9377 && view.month >= 11}
          onClick={() => setView(shiftPersianMonth(view.year, view.month, 1))}
        >
          <Icon name="chevron" />
        </button>
      </div>
      <div className="sd-history-days" ref={grid}>
        {fa.reorder.weekdaysShort.map((day) => (
          <span key={day} aria-hidden="true">
            {day}
          </span>
        ))}
        {Array.from({ length: days }, (_, index) => {
          const date = { ...view, day: index + 1 };
          const dateLabel = displayPersianDate(date);
          const weekday = fa.reorder.weekdays[(index + startColumn) % 7];
          return (
            <button
              type="button"
              key={date.day}
              className="sd-history-day"
              style={index === 0 ? { gridColumnStart: startColumn + 1 } : undefined}
              aria-current={dateLabel === todayLabel ? "date" : undefined}
              aria-label={`${weekday} ${dateLabel}`}
              aria-pressed={dateLabel === selectedLabel}
              data-day={date.day}
              tabIndex={date.day === view.day ? 0 : -1}
              onFocus={() => setView({ ...view, day: date.day })}
              onKeyDown={(event) => moveFocus(event, date.day)}
              onClick={() => onSelect(date)}
            >
              {toFarsiDigits(date.day)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
