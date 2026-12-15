import { useState } from "react";
import type {
  ComputedInvoice,
  Person,
  LineSplit,
  SharedAllocationMode,
  SplitResult,
} from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatToman, formatQty } from "../formatters/money.js";
import { Header } from "./StateScreens.js";

export interface SplitEditorProps {
  computed: ComputedInvoice;
  people: Person[];
  lineSplits: LineSplit[];
  sharedMode: SharedAllocationMode;
  result: SplitResult;
  onAddPerson: (name: string) => void;
  onRemovePerson: (id: string) => void;
  onSetShare: (lineId: string, personId: string, qty: number) => void;
  onSplitLineEqually: (lineId: string) => void;
  onSplitAllEqually: () => void;
  onSharedModeChange: (mode: SharedAllocationMode) => void;
  onBack: () => void;
}

const MODES: { id: SharedAllocationMode; label: string }[] = [
  { id: "equal", label: fa.split.modeEqual },
  { id: "proportional", label: fa.split.modeProportional },
];

function qtyFor(lineSplits: LineSplit[], lineId: string, personId: string): number {
  const split = lineSplits.find((s) => s.lineId === lineId);
  return split?.shares.find((sh) => sh.personId === personId)?.qty ?? 0;
}

function assignedFor(lineSplits: LineSplit[], lineId: string): number {
  const split = lineSplits.find((s) => s.lineId === lineId);
  return (split?.shares ?? []).reduce((acc, sh) => acc + sh.qty, 0);
}

export function SplitEditor(props: SplitEditorProps) {
  const { computed, people, lineSplits, sharedMode, result } = props;
  const [name, setName] = useState("");

  const addPerson = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    props.onAddPerson(trimmed);
    setName("");
  };

  return (
    <div className="sd-root">
      <Header />

      <button className="sd-btn ghost small" onClick={props.onBack} style={{ marginBottom: 8 }}>
        ← {fa.split.backToSummary}
      </button>

      <div className="sd-card">
        <strong>{fa.split.title}</strong>
        <div className="sd-pill-group" style={{ margin: "8px 0" }}>
          {people.map((p) => (
            <span className="sd-pill active" key={p.id}>
              {p.name}
              <button
                className="sd-stepper"
                style={{ marginInlineStart: 6 }}
                onClick={() => props.onRemovePerson(p.id)}
                aria-label={`${fa.split.remove} ${p.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="sd-row sd-addrow">
          <input
            className="sd-input"
            value={name}
            aria-label={fa.split.personNamePlaceholder}
            placeholder={fa.split.personNamePlaceholder}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addPerson()}
          />
          <button className="sd-btn small" onClick={addPerson}>
            {fa.split.addPerson}
          </button>
        </div>
      </div>

      {/* Only relevant when there ARE shared charges (e.g. delivery) to divide. */}
      {computed.sharedTotal > 0 && (
        <div className="sd-card">
          <div className="sd-muted" style={{ marginBottom: 6 }}>
            {fa.split.sharedMode}
          </div>
          <div className="sd-pill-group">
            {MODES.map((m) => (
              <button
                key={m.id}
                className={`sd-pill ${sharedMode === m.id ? "active" : ""}`}
                onClick={() => props.onSharedModeChange(m.id)}
                aria-pressed={sharedMode === m.id}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="sd-muted" style={{ margin: "6px 0 0" }}>
            {fa.split.sharedModeHint}
            {computed.sharedCharges.length > 0 && (
              <> ({computed.sharedCharges.map((c) => c.label).join("، ")})</>
            )}
          </p>
        </div>
      )}

      {people.length === 0 ? (
        <div className="sd-card sd-muted">{fa.split.addPeopleHint}</div>
      ) : (
        <div className="sd-card">
          <button
            className="sd-btn ghost small"
            onClick={props.onSplitAllEqually}
            style={{ marginBottom: 8 }}
          >
            {fa.split.splitAllEqually}
          </button>
          {computed.lines.map((line) => {
            const assigned = assignedFor(lineSplits, line.lineId);
            const title = line.title ?? `${fa.summary.product} #${line.productId}`;
            // A line can be split into fractions, so a person may "have" more than
            // a whole unit only via weights; the +/- steppers still move whole units.
            const canInc = assigned < line.count;
            return (
              <div className="sd-line" key={line.lineId}>
                <div className="sd-row">
                  <span className="sd-line-title">{title}</span>
                  <span className="sd-muted">
                    {formatQty(assigned)}/{formatQty(line.count)} · {formatToman(line.payable)}
                  </span>
                </div>
                <button
                  className="sd-btn ghost small"
                  onClick={() => props.onSplitLineEqually(line.lineId)}
                  style={{ marginBottom: 4 }}
                >
                  {fa.split.splitEqually}
                </button>
                {people.map((p) => {
                  const q = qtyFor(lineSplits, line.lineId, p.id);
                  return (
                    <div className="sd-row" key={p.id}>
                      <span className="sd-muted">{p.name}</span>
                      <span className="sd-qty">
                        <button
                          className="sd-stepper"
                          onClick={() =>
                            props.onSetShare(line.lineId, p.id, Math.max(0, Math.ceil(q) - 1))
                          }
                          disabled={q === 0}
                          aria-label={`کاهش سهم ${p.name} از ${title}`}
                        >
                          −
                        </button>
                        {formatQty(q)}
                        <button
                          className="sd-stepper"
                          onClick={() => props.onSetShare(line.lineId, p.id, Math.floor(q) + 1)}
                          disabled={!canInc}
                          aria-label={`افزایش سهم ${p.name} از ${title}`}
                        >
                          +
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      <div className="sd-card">
        <strong>{fa.split.perPerson}</strong>
        {result.unassignedPayable > 0 && (
          <div className="sd-row sd-note warn">
            <span>{fa.split.unassigned}</span>
            <span>{formatToman(result.unassignedPayable)}</span>
          </div>
        )}
        {result.people.map((b) => (
          <div className="sd-line" key={b.personId}>
            <div className="sd-row">
              <span className="sd-line-title">{b.name}</span>
              <span className="sd-final">{formatToman(b.total)}</span>
            </div>
            <div className="sd-row">
              <span className="sd-muted">{fa.split.items}</span>
              <span className="sd-muted">{formatToman(b.itemsPayable)}</span>
            </div>
            {b.sharedPayable > 0 && (
              <div className="sd-row">
                <span className="sd-muted">{fa.summary.shared}</span>
                <span className="sd-muted">{formatToman(b.sharedPayable)}</span>
              </div>
            )}
          </div>
        ))}
        <div className="sd-row">
          <span className="sd-total">{fa.split.total}</span>
          <span className="sd-total">{formatToman(result.grandTotal)}</span>
        </div>
      </div>
    </div>
  );
}
