import { useId, useRef, useState } from "react";
import type {
  ComputedInvoice,
  LinePayable,
  Person,
  LineSplit,
  SharedAllocationMode,
  SplitResult,
} from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatToman, formatQty } from "../formatters/money.js";
import { Icon } from "./Icon.js";
import { SharePerson } from "./SharePerson.js";
import { Header } from "./StateScreens.js";
import { getInvoiceStatus } from "./invoice-status.js";
import "./split-editor.css";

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

interface ItemShares {
  line: LinePayable;
  shares: LineSplit["shares"];
  assigned: number;
  hasRemaining: boolean;
}

function EqualSplitAction({
  label,
  hasAssignments,
  onSplit,
  disabled,
  primary,
}: {
  label: string;
  hasAssignments: boolean;
  onSplit: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const reviewId = useId();
  const actionRef = useRef<HTMLButtonElement>(null);

  function closeReview() {
    setConfirming(false);
    actionRef.current?.focus();
  }

  return (
    <div className={primary ? "sd-split-equal sd-split-equal-primary" : "sd-split-equal"}>
      <button
        type="button"
        ref={actionRef}
        className={primary ? "sd-btn" : "sd-btn ghost small"}
        disabled={disabled}
        aria-expanded={hasAssignments ? confirming : undefined}
        aria-controls={confirming ? reviewId : undefined}
        onClick={() => {
          if (hasAssignments) setConfirming(!confirming);
          else onSplit();
        }}
      >
        <Icon name="split" size={16} />
        {label}
      </button>
      {confirming && hasAssignments && (
        <div className="sd-note warn sd-split-review" id={reviewId}>
          <p>{fa.split.replaceSharesHint}</p>
          <div className="sd-split-review-actions">
            <button
              type="button"
              className="sd-btn small"
              onClick={() => {
                onSplit();
                closeReview();
              }}
            >
              {fa.split.replaceShares}
            </button>
            <button type="button" className="sd-btn ghost small" onClick={closeReview}>
              {fa.split.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemAllocation({
  item,
  people,
  onSetShare,
  onSplitLineEqually,
}: {
  item: ItemShares;
  people: Person[];
  onSetShare: SplitEditorProps["onSetShare"];
  onSplitLineEqually: SplitEditorProps["onSplitLineEqually"];
}) {
  const { line, shares, assigned, hasRemaining } = item;
  const title = line.title ?? `${fa.summary.product} #${line.productId}`;

  return (
    <details className="sd-split-adjustment">
      <summary>
        <span className="sd-split-item-label">
          <strong>
            <bdi>{title}</bdi>
          </strong>
          <span>
            <bdi dir="ltr">
              {formatQty(assigned)} / {formatQty(line.count)}
            </bdi>{" "}
            {fa.split.assignedQuantity}
          </span>
        </span>
        <bdi dir="rtl" className="sd-split-money">
          {formatToman(line.payable)}
        </bdi>
        <Icon name="down" />
      </summary>
      <EqualSplitAction
        label={fa.split.splitEqually}
        hasAssignments={assigned > 0}
        onSplit={() => onSplitLineEqually(line.lineId)}
      />
      <ul className="sd-split-people">
        {people.map((person) => {
          const qty = shares.find((share) => share.personId === person.id)?.qty ?? 0;
          // Aim for whole quantities while keeping the line within its available count.
          const increasedQty = Math.min(Math.floor(qty) + 1, qty + (line.count - assigned));
          return (
            <li className="sd-split-allocation-row" key={person.id}>
              <bdi>{person.name}</bdi>
              <span className="sd-split-step-controls">
                <button
                  type="button"
                  className="sd-split-icon-button"
                  onClick={() =>
                    onSetShare(line.lineId, person.id, Math.max(0, Math.ceil(qty) - 1))
                  }
                  disabled={qty === 0}
                  aria-label={fa.split.decreaseShare(person.name, title)}
                >
                  <Icon name="minus" />
                </button>
                <bdi dir="ltr">{formatQty(qty)}</bdi>
                <button
                  type="button"
                  className="sd-split-icon-button"
                  onClick={() => onSetShare(line.lineId, person.id, increasedQty)}
                  disabled={!hasRemaining}
                  aria-label={fa.split.increaseShare(person.name, title)}
                >
                  <Icon name="plus" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function SplitTotals({
  result,
  invoiceStatus,
  hasRemainingItems,
  onRemovePerson,
}: {
  result: SplitResult;
  invoiceStatus: ReturnType<typeof getInvoiceStatus>["kind"];
  hasRemainingItems: boolean;
  onRemovePerson: SplitEditorProps["onRemovePerson"];
}) {
  const [shareId, setShareId] = useState<string>();
  const sharePanelId = useId();
  const complete = result.reconciled && result.unassignedPayable === 0 && !hasRemainingItems;

  return (
    <section className="sd-split-section">
      <h3>{fa.split.perPerson}</h3>
      <div role="status">
        {invoiceStatus !== "verified" && (
          <p className="sd-note warn">
            {invoiceStatus === "mismatch" ? fa.summary.reconciledOff : fa.split.estimateNote}
          </p>
        )}
        {result.unassignedPayable !== 0 ? (
          <div className="sd-note warn sd-split-remaining">
            <span>{fa.split.remainingAmount}</span>
            <bdi dir="rtl" className="sd-split-money">
              {formatToman(result.unassignedPayable)}
            </bdi>
          </div>
        ) : hasRemainingItems ? (
          <p className="sd-note warn sd-split-remaining">{fa.split.remainingItems}</p>
        ) : (
          result.people.length > 0 &&
          result.reconciled && (
            <p className="sd-split-complete">
              <Icon name="check" />
              {invoiceStatus === "verified" ? fa.split.complete : fa.split.computedComplete}
            </p>
          )
        )}
      </div>
      {result.people.length > 0 && (
        <>
          <ul className="sd-split-people">
            {result.people.map((person) => {
              const shareOpen = complete && shareId === person.personId;
              const shareLabel = fa.split.sharePerson(person.name);
              return (
                <li className="sd-split-person-row" key={person.personId}>
                  <bdi className="sd-split-person-name">{person.name}</bdi>
                  <bdi dir="rtl" className="sd-split-money sd-split-person-total">
                    {formatToman(person.total)}
                  </bdi>
                  {complete && (
                    <button
                      type="button"
                      className="sd-split-icon-button"
                      onClick={() => setShareId(shareOpen ? undefined : person.personId)}
                      aria-expanded={shareOpen}
                      aria-controls={shareOpen ? sharePanelId : undefined}
                      aria-label={shareLabel}
                      title={shareLabel}
                    >
                      <Icon name="share" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="sd-split-icon-button"
                    onClick={() => onRemovePerson(person.personId)}
                    aria-label={`${fa.split.remove} ${person.name}`}
                  >
                    <Icon name="close" />
                  </button>
                  {shareOpen && (
                    <SharePerson id={sharePanelId} person={person} invoiceStatus={invoiceStatus} />
                  )}
                </li>
              );
            })}
          </ul>
          <div className="sd-split-order-total">
            <span>{fa.split.orderTotal}</span>
            <bdi dir="rtl" className="sd-split-money">
              {formatToman(result.grandTotal)}
            </bdi>
          </div>
          <details className="sd-split-breakdown">
            <summary>
              <span>{fa.split.breakdown}</span>
              <Icon name="down" />
            </summary>
            {result.people.map((person) => (
              <div className="sd-split-cost-person" key={person.personId}>
                <strong>
                  <bdi>{person.name}</bdi>
                </strong>
                <dl>
                  <div>
                    <dt>{fa.split.items}</dt>
                    <dd>
                      <bdi dir="rtl">{formatToman(person.itemsPayable)}</bdi>
                    </dd>
                  </div>
                  {person.sharedPayable !== 0 && (
                    <div>
                      <dt>{fa.summary.shared}</dt>
                      <dd>
                        <bdi dir="rtl">{formatToman(person.sharedPayable)}</bdi>
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}

export function SplitEditor(props: SplitEditorProps) {
  const { computed, people, lineSplits, sharedMode, result } = props;
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const nameHintId = useId();
  const sharedHeadingId = useId();
  const names = name
    .split(/[,،]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const peopleIds = new Set(people.map((person) => person.id));
  const splitsByLine = new Map(lineSplits.map((split) => [split.lineId, split]));
  const items = computed.lines.map((line): ItemShares => {
    const shares =
      splitsByLine.get(line.lineId)?.shares.filter((share) => {
        return peopleIds.has(share.personId) && share.qty > 0;
      }) ?? [];
    const assigned = shares.reduce((sum, share) => sum + share.qty, 0);
    // Ignore floating-point drift when equal fractions add up to a whole line.
    const tolerance = Math.abs(line.count) * Number.EPSILON * shares.length;
    return { line, shares, assigned, hasRemaining: line.count - assigned > tolerance };
  });

  return (
    <div className="sd-root sd-split-editor">
      <Header />
      <button type="button" className="sd-btn ghost small sd-split-back" onClick={props.onBack}>
        <Icon name="back" />
        {fa.split.backToSummary}
      </button>

      <main className="sd-split-paper">
        <h2>{fa.split.title}</h2>
        <form
          className="sd-split-add"
          onSubmit={(event) => {
            event.preventDefault();
            if (names.length === 0) return;
            names.forEach((personName) => props.onAddPerson(personName));
            setName("");
            inputRef.current?.focus();
          }}
        >
          <input
            ref={inputRef}
            className="sd-input"
            value={name}
            dir="auto"
            autoComplete="off"
            autoFocus={people.length === 0}
            aria-label={fa.split.personNamePlaceholder}
            aria-describedby={nameHintId}
            placeholder={fa.split.personNamePlaceholder}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="sd-btn secondary small" disabled={names.length === 0}>
            <Icon name="plus" />
            {fa.split.addPerson}
          </button>
        </form>
        <p id={nameHintId} className="sd-split-name-hint">
          {fa.split.multipleNamesHint}
        </p>

        <EqualSplitAction
          label={fa.split.splitAllEqually}
          hasAssignments={items.some((item) => item.shares.length > 0)}
          onSplit={props.onSplitAllEqually}
          disabled={people.length === 0 || computed.lines.length === 0}
          primary
        />

        <SplitTotals
          result={result}
          invoiceStatus={getInvoiceStatus(computed).kind}
          hasRemainingItems={items.some((item) => item.hasRemaining)}
          onRemovePerson={props.onRemovePerson}
        />

        {computed.sharedTotal !== 0 && (
          <section className="sd-split-section sd-split-mode">
            <h3 id={sharedHeadingId}>{fa.split.sharedMode}</h3>
            <div className="sd-split-mode-options" role="group" aria-labelledby={sharedHeadingId}>
              {MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`sd-pill ${sharedMode === mode.id ? "active" : ""}`}
                  onClick={() => props.onSharedModeChange(mode.id)}
                  aria-pressed={sharedMode === mode.id}
                >
                  {sharedMode === mode.id && <Icon name="check" size={14} />}
                  {mode.label}
                </button>
              ))}
            </div>
            <p>{fa.split.sharedModeHint}</p>
          </section>
        )}

        {people.length > 0 && computed.lines.length > 0 && (
          <section className="sd-split-section">
            <h3>{fa.split.adjustItems}</h3>
            {items.map((item) => (
              <ItemAllocation
                key={item.line.lineId}
                item={item}
                people={people}
                onSetShare={props.onSetShare}
                onSplitLineEqually={props.onSplitLineEqually}
              />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
