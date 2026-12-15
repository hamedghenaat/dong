import { useId, useRef, useState, type FormEvent } from "react";
import type { HistoryFilters as FilterValues } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { toFarsiDigits } from "../formatters/money.js";
import {
  displayIsoDate,
  displayPersianDate,
  persianToIso,
  readPersianDate,
  type PersianDate,
} from "../formatters/persian-date.js";
import { HistoryCalendar } from "./HistoryCalendar.js";
import { Icon } from "./Icon.js";
import "./HistoryFilters.css";

type Choice = { id: string; label: string };
type DateField = "dateFrom" | "dateTo";
type DateError = { field: DateField; message: string };

export type HistoryFilterProps = {
  filters?: FilterValues;
  onApplyFilters?: (filters: FilterValues) => void;
  onLoadAddresses?: () => void;
  addresses?: Choice[];
  addressStatus?: "idle" | "loading" | "ready" | "error";
  categories?: Choice[];
  filterError?: string;
  filterLoading?: boolean;
};

const DATE_FIELDS = ["dateFrom", "dateTo"] as const;

function makeDraft(filters: FilterValues) {
  return {
    vendorSuperTypeId: filters.vendorSuperTypeId ?? "",
    addressId: filters.addressId ?? "",
    dateFrom: displayIsoDate(filters.dateFrom),
    dateTo: displayIsoDate(filters.dateTo),
  };
}

function optionalIso(value: string): string | undefined {
  const date = readPersianDate(value);
  return date && persianToIso(date);
}

function ChoiceField({
  label,
  unset,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  unset: string;
  value: string;
  options: Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="sd-history-field">
      <span>{label}</span>
      <span className="sd-history-select">
        <select
          className="sd-input"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.value)}
        >
          <option value="">{unset}</option>
          {value && !options.some((option) => option.id === value) && (
            <option value={value}>{label}</option>
          )}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="down" />
      </span>
    </label>
  );
}

export function HistoryFilters({
  filters = {},
  onApplyFilters,
  onLoadAddresses,
  addresses = [],
  addressStatus = "idle",
  categories = [],
  filterLoading = false,
  filterError,
}: HistoryFilterProps & { onApplyFilters: NonNullable<HistoryFilterProps["onApplyFilters"]> }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const fromInput = useRef<HTMLInputElement>(null);
  const toInput = useRef<HTMLInputElement>(null);
  const fromCalendar = useRef<HTMLButtonElement>(null);
  const toCalendar = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => makeDraft(filters));
  const [calendarField, setCalendarField] = useState<DateField | null>(null);
  const [dateError, setDateError] = useState<DateError>();
  const active = [];

  if (filters.vendorSuperTypeId) {
    active.push({
      key: "category",
      label:
        categories.find((category) => category.id === filters.vendorSuperTypeId)?.label ??
        fa.reorder.filterCategory,
      remaining: { ...filters, vendorSuperTypeId: undefined },
    });
  }
  if (filters.addressId) {
    active.push({
      key: "address",
      label:
        addresses.find((address) => address.id === filters.addressId)?.label ??
        fa.reorder.addressLabel,
      remaining: { ...filters, addressId: undefined },
    });
  }
  if (filters.dateFrom || filters.dateTo) {
    const dates = [
      filters.dateFrom && `${fa.reorder.dateFrom} ${displayIsoDate(filters.dateFrom)}`,
      filters.dateTo && `${fa.reorder.dateTo} ${displayIsoDate(filters.dateTo)}`,
    ].filter(Boolean);
    active.push({
      key: "date",
      label: dates.join(" "),
      remaining: { ...filters, dateFrom: undefined, dateTo: undefined },
    });
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setDraft(makeDraft(filters));
    setDateError(undefined);
    setCalendarField(null);
    setOpen(true);
    if (addressStatus === "idle") onLoadAddresses?.();
  }

  function submitFilters(next: FilterValues) {
    if (filterLoading) return;
    setOpen(false);
    trigger.current?.focus();
    onApplyFilters(next);
  }

  function showDateError(field: DateField, message: string) {
    setDateError({ field, message });
    const input = field === "dateFrom" ? fromInput : toInput;
    input.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dateFrom = optionalIso(draft.dateFrom);
    const dateTo = optionalIso(draft.dateTo);
    if (draft.dateFrom.trim() && !dateFrom) {
      showDateError("dateFrom", fa.reorder.invalidDate);
      return;
    }
    if (draft.dateTo.trim() && !dateTo) {
      showDateError("dateTo", fa.reorder.invalidDate);
      return;
    }
    if (dateFrom && dateTo && dateTo < dateFrom) {
      showDateError("dateTo", fa.reorder.invalidDateRange);
      return;
    }
    submitFilters({
      vendorSuperTypeId: draft.vendorSuperTypeId || undefined,
      addressId: draft.addressId || undefined,
      dateFrom,
      dateTo,
    });
  }

  function selectDay(field: DateField, date: PersianDate) {
    setDraft({ ...draft, [field]: displayPersianDate(date) });
    setDateError(undefined);
    setCalendarField(null);
    const calendarTrigger = field === "dateFrom" ? fromCalendar : toCalendar;
    calendarTrigger.current?.focus();
  }

  return (
    <section className="sd-history-filters" aria-label={fa.reorder.filters}>
      <div className="sd-history-filter-bar">
        <button
          type="button"
          className="sd-btn ghost small sd-history-filter-toggle"
          ref={trigger}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={toggle}
        >
          <Icon name="settings" />
          {fa.reorder.filters}
          {active.length > 0 && (
            <span className="sd-history-filter-count">
              <span aria-hidden="true">{toFarsiDigits(active.length)}</span>
              <span className="sd-history-sr-only">
                {toFarsiDigits(active.length)} {fa.reorder.activeFilters}
              </span>
            </span>
          )}
          <Icon name="down" />
        </button>
        {active.length > 0 && (
          <button
            type="button"
            className="sd-btn quiet small"
            aria-disabled={filterLoading}
            onClick={() => submitFilters({})}
          >
            {fa.reorder.clearFilters}
          </button>
        )}
      </div>
      {active.length > 0 && (
        <div className="sd-history-filter-chips">
          {active.map(({ key, label, remaining }) => (
            <button
              key={key}
              type="button"
              className="sd-pill active"
              aria-disabled={filterLoading}
              aria-label={`${fa.reorder.removeFilter} ${label}`}
              onClick={() => submitFilters(remaining)}
            >
              <bdi>{label}</bdi>
              <Icon name="close" size={14} />
            </button>
          ))}
        </div>
      )}
      <div id={`${id}-panel`} hidden={!open}>
        {open && (
          <form
            className="sd-history-filter-form"
            onSubmit={submit}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              if (calendarField) {
                (calendarField === "dateFrom" ? fromCalendar : toCalendar).current?.focus();
                setCalendarField(null);
              } else {
                setOpen(false);
                trigger.current?.focus();
              }
            }}
          >
            <ChoiceField
              label={fa.reorder.filterCategory}
              unset={fa.reorder.allCategories}
              value={draft.vendorSuperTypeId}
              options={categories}
              onChange={(vendorSuperTypeId) => setDraft({ ...draft, vendorSuperTypeId })}
            />
            <div className="sd-history-address">
              <ChoiceField
                label={fa.reorder.filterAddress}
                unset={fa.reorder.allAddresses}
                value={draft.addressId}
                options={addresses}
                disabled={!addresses.length && !draft.addressId}
                onChange={(addressId) => setDraft({ ...draft, addressId })}
              />
              <div role="status" className="sd-muted">
                {addressStatus === "loading" && fa.reorder.loadingAddresses}
                {addressStatus === "ready" && addresses.length === 0 && fa.reorder.noAddresses}
                {addressStatus === "error" && fa.reorder.addressesError}
              </div>
              {addressStatus === "error" && onLoadAddresses && (
                <button type="button" className="sd-btn secondary small" onClick={onLoadAddresses}>
                  {fa.reorder.retryAddresses}
                </button>
              )}
            </div>
            <fieldset className="sd-history-daterange">
              <legend>{fa.reorder.dateRange}</legend>
              <p className="sd-muted" id={`${id}-date-help`}>
                {fa.reorder.dateHelp}
              </p>
              <div className="sd-history-date-fields">
                {DATE_FIELDS.map((field) => {
                  const label = fa.reorder[field];
                  const expanded = calendarField === field;
                  return (
                    <div className="sd-history-date-field" key={field}>
                      <label htmlFor={`${id}-${field}`}>{label}</label>
                      <div className="sd-history-date-input">
                        <input
                          id={`${id}-${field}`}
                          ref={field === "dateFrom" ? fromInput : toInput}
                          className="sd-input"
                          dir="ltr"
                          type="text"
                          maxLength={14}
                          autoComplete="off"
                          value={draft[field]}
                          placeholder={fa.reorder.dateExample}
                          aria-invalid={dateError?.field === field || undefined}
                          aria-describedby={`${id}-date-help${dateError?.field === field ? ` ${id}-date-error` : ""}`}
                          onChange={(event) => {
                            setDraft({ ...draft, [field]: event.currentTarget.value });
                            setDateError(undefined);
                          }}
                        />
                        <button
                          type="button"
                          ref={field === "dateFrom" ? fromCalendar : toCalendar}
                          className="sd-stepper"
                          aria-expanded={expanded}
                          aria-controls={expanded ? `${id}-calendar` : undefined}
                          aria-label={`${expanded ? fa.reorder.closeCalendar : fa.reorder.openCalendar}، ${label}`}
                          onClick={() => setCalendarField(expanded ? null : field)}
                        >
                          <svg
                            width={16}
                            height={16}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x={4} y={5} width={16} height={15} rx={2} />
                            <path d="M8 3v4m8-4v4M4 10h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {calendarField && (
                <HistoryCalendar
                  key={calendarField}
                  id={`${id}-calendar`}
                  label={fa.reorder[calendarField]}
                  selected={readPersianDate(draft[calendarField])}
                  onSelect={(date) => selectDay(calendarField, date)}
                />
              )}
              {dateError && (
                <p id={`${id}-date-error`} className="sd-note warn" role="alert">
                  {dateError.message}
                </p>
              )}
            </fieldset>
            <div className="sd-history-filter-actions">
              <button
                type="button"
                className="sd-btn ghost"
                onClick={() => {
                  setDraft(makeDraft({}));
                  setDateError(undefined);
                  setCalendarField(null);
                }}
              >
                {fa.reorder.clearDraftFilters}
              </button>
              <button type="submit" className="sd-btn" aria-disabled={filterLoading}>
                {fa.reorder.applyFilters}
              </button>
            </div>
          </form>
        )}
      </div>
      {filterError && !filterLoading && (
        <div className="sd-history-request-error sd-note warn">
          <p role="alert">{fa.reorder.filtersError}</p>
          <button
            type="button"
            className="sd-btn secondary small"
            onClick={() => submitFilters(filters)}
          >
            {fa.states.retry}
          </button>
        </div>
      )}
    </section>
  );
}
