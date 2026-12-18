import { useId, useLayoutEffect, useRef, useState } from "react";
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
  onAssignLineEqually: (lineId: string, personIds: string[]) => void;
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
}: {
  label: string;
  hasAssignments: boolean;
  onSplit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const reviewId = useId();
  const actionRef = useRef<HTMLButtonElement>(null);

  function closeReview() {
    setConfirming(false);
    actionRef.current?.focus();
  }

  return (
    <div className="sd-split-equal">
      <button
        type="button"
        ref={actionRef}
        className="sd-btn ghost small"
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
  onAssignLineEqually,
  onNext,
  nextLabel,
}: {
  item: ItemShares;
  people: Person[];
  onSetShare: SplitEditorProps["onSetShare"];
  onAssignLineEqually: SplitEditorProps["onAssignLineEqually"];
  onNext?: () => void;
  nextLabel?: string;
}) {
  const { line, shares, assigned, hasRemaining } = item;
  const title = line.title ?? `${fa.summary.product} #${line.productId}`;
  const [selected, setSelected] = useState<string[]>();
  const sharing = selected !== undefined;
  const recipients = people.filter((person) => selected?.includes(person.id));
  const shareTrigger = useRef<HTMLButtonElement>(null);
  const firstRecipient = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (sharing) firstRecipient.current?.focus();
    else if (restoreFocus.current) {
      shareTrigger.current?.focus();
      restoreFocus.current = false;
    }
  }, [sharing]);

  function closeSelection() {
    restoreFocus.current = true;
    setSelected(undefined);
  }

  return (
    <div className="sd-split-item-controls">
      {sharing ? (
        <fieldset className="sd-split-recipients">
          <legend>{fa.split.chooseRecipients}</legend>
          {people.map((person, index) => (
            <label className="sd-split-choice" key={person.id}>
              <input
                type="checkbox"
                ref={index === 0 ? firstRecipient : undefined}
                checked={selected.includes(person.id)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((ids) =>
                    checked ? [...(ids ?? []), person.id] : ids?.filter((id) => id !== person.id),
                  );
                }}
              />
              <bdi>{person.name}</bdi>
            </label>
          ))}
          <div className="sd-split-inline-actions">
            <button
              type="button"
              className="sd-btn secondary small"
              disabled={recipients.length < 2}
              onClick={() => {
                onAssignLineEqually(
                  line.lineId,
                  recipients.map((person) => person.id),
                );
                closeSelection();
              }}
            >
              {fa.split.applyEqualSelection}
            </button>
            <button type="button" className="sd-btn ghost small" onClick={closeSelection}>
              {fa.split.cancel}
            </button>
          </div>
        </fieldset>
      ) : (
        <>
          <p className="sd-split-hint">
            {line.count === 1 ? fa.split.chooseOwner : fa.split.chooseQuantities}
          </p>
          {line.count === 1 ? (
            <div className="sd-split-owners" role="group" aria-label={fa.split.chooseOwner}>
              {people.map((person) => {
                const ownsItem =
                  shares.length === 1 && shares[0]?.personId === person.id && !hasRemaining;
                return (
                  <button
                    type="button"
                    key={person.id}
                    className={`sd-pill${ownsItem ? " active" : ""}`}
                    aria-pressed={ownsItem}
                    onClick={() => onAssignLineEqually(line.lineId, [person.id])}
                  >
                    {ownsItem && <Icon name="check" size={14} />}
                    <bdi>{person.name}</bdi>
                  </button>
                );
              })}
            </div>
          ) : (
            <ul className="sd-split-people">
              {people.map((person) => {
                const qty = shares.find((share) => share.personId === person.id)?.qty ?? 0;
                const increasedQty = Math.min(Math.floor(qty) + 1, qty + (line.count - assigned));
                return (
                  <li className="sd-split-allocation-row" key={person.id}>
                    <bdi>{person.name}</bdi>
                    <span className="sd-split-step-controls">
                      <button
                        type="button"
                        className="sd-split-icon-button"
                        onClick={() => onSetShare(line.lineId, person.id, increasedQty)}
                        disabled={!hasRemaining}
                        aria-label={fa.split.increaseShare(person.name, title)}
                      >
                        <Icon name="plus" />
                      </button>
                      <bdi dir="ltr">{formatQty(qty)}</bdi>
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
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="sd-split-inline-actions">
            {people.length > 1 && (
              <button
                type="button"
                className="sd-btn ghost small"
                ref={shareTrigger}
                onClick={() =>
                  setSelected(shares.length > 1 ? shares.map((share) => share.personId) : [])
                }
              >
                {fa.split.shareItem}
              </button>
            )}
            {assigned > 0 && (
              <button
                type="button"
                className="sd-btn quiet small"
                onClick={() => onAssignLineEqually(line.lineId, [])}
              >
                {fa.split.clearItem}
              </button>
            )}
            {onNext && (
              <button
                type="button"
                className="sd-btn secondary small sd-split-next"
                onClick={onNext}
              >
                {nextLabel}
                <Icon name="chevron" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SplitTotals({
  result,
  invoiceStatus,
  hasRemainingItems,
}: {
  result: SplitResult;
  invoiceStatus: ReturnType<typeof getInvoiceStatus>["kind"];
  hasRemainingItems: boolean;
}) {
  const [shareId, setShareId] = useState<string>();
  const sharePanelId = useId();
  const complete = result.reconciled && result.unassignedPayable === 0 && !hasRemainingItems;

  return (
    <section className="sd-split-totals" aria-label={fa.split.perPerson}>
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
  const [view, setView] = useState<"items" | "totals">();
  const [peopleOpen, setPeopleOpen] = useState<boolean>();
  const [openedLine, setOpenedLine] = useState<string | null>();
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsTab = useRef<HTMLButtonElement>(null);
  const totalsTab = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<string>();
  const itemButtons = useRef(new Map<string, HTMLButtonElement>());
  const nameHintId = useId();
  const sharedHeadingId = useId();
  const itemPanelId = useId();
  const names = name
    .split(/[,،]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const peopleById = new Map(people.map((person) => [person.id, person.name]));
  const splitsByLine = new Map(lineSplits.map((split) => [split.lineId, split]));
  const items = computed.lines.map((line): ItemShares => {
    const shares =
      splitsByLine.get(line.lineId)?.shares.filter((share) => {
        return peopleById.has(share.personId) && share.qty > 0;
      }) ?? [];
    const assigned = shares.reduce((sum, share) => sum + share.qty, 0);
    const tolerance = Math.abs(line.count) * Number.EPSILON * shares.length;
    return { line, shares, assigned, hasRemaining: line.count - assigned > tolerance };
  });
  const unfinished = items.filter((item) => item.hasRemaining);
  const complete = people.length > 0 && unfinished.length === 0 && result.reconciled;
  const activeView = view ?? (complete ? "totals" : "items");
  const activeLine = openedLine === undefined ? unfinished[0]?.line.lineId : openedLine;

  useLayoutEffect(() => {
    if (nextFocus.current === "items") itemsTab.current?.focus();
    else if (nextFocus.current === "totals") totalsTab.current?.focus();
    else if (nextFocus.current) itemButtons.current.get(nextFocus.current)?.focus();
    nextFocus.current = undefined;
  });

  function openTotals() {
    nextFocus.current = "totals";
    setView("totals");
  }

  return (
    <div className="sd-root sd-split-editor">
      <Header />
      <button type="button" className="sd-btn quiet small sd-split-back" onClick={props.onBack}>
        <Icon name="back" />
        {fa.split.backToSummary}
      </button>

      <main className="sd-split-paper">
        <h2>{fa.split.title}</h2>
        <details
          className="sd-split-manage"
          open={people.length === 0 || peopleOpen}
          onToggle={(event) => {
            if (people.length > 0) setPeopleOpen(event.currentTarget.open);
          }}
        >
          <summary>
            <span>{people.length ? fa.split.managePeople(people.length) : fa.split.addPeople}</span>
            <Icon name="down" />
          </summary>
          <form
            className="sd-split-add"
            onSubmit={(event) => {
              event.preventDefault();
              if (names.length === 0) return;
              names.forEach((personName) => props.onAddPerson(personName));
              setName("");
              if (people.length === 0) {
                nextFocus.current = "items";
                setPeopleOpen(false);
              } else {
                inputRef.current?.focus();
              }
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
          <p id={nameHintId} className="sd-split-hint">
            {fa.split.multipleNamesHint}
          </p>
          {people.length > 0 && (
            <ul className="sd-split-people">
              {people.map((person) => (
                <li key={person.id} className="sd-split-allocation-row">
                  <bdi>{person.name}</bdi>
                  <button
                    type="button"
                    className="sd-split-icon-button"
                    onClick={() => props.onRemovePerson(person.id)}
                    aria-label={`${fa.split.remove} ${person.name}`}
                  >
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>

        {people.length > 0 && (
          <>
            <div className="sd-split-views" role="group" aria-label={fa.split.title}>
              <button
                type="button"
                ref={itemsTab}
                aria-pressed={activeView === "items"}
                onClick={() => setView("items")}
              >
                {fa.split.orderItems}
              </button>
              <button
                type="button"
                ref={totalsTab}
                aria-pressed={activeView === "totals"}
                onClick={() => setView("totals")}
              >
                {fa.split.perPerson}
              </button>
            </div>
            {activeView === "items" ? (
              <section aria-label={fa.split.orderItems}>
                {items.length > 0 && (
                  <div className="sd-split-item-toolbar">
                    <p
                      role="status"
                      className={unfinished.length === 0 ? "sd-split-ready" : undefined}
                    >
                      {unfinished.length > 0
                        ? fa.split.itemsToAssign(unfinished.length)
                        : fa.split.itemsAssigned}
                    </p>
                    <EqualSplitAction
                      label={fa.split.splitAllShort}
                      hasAssignments={items.some((item) => item.shares.length > 0)}
                      onSplit={() => {
                        props.onSplitAllEqually();
                        openTotals();
                      }}
                    />
                  </div>
                )}
                {items.map((item) => {
                  const { line, shares, assigned, hasRemaining } = item;
                  const isOpen = activeLine === line.lineId;
                  const nextItem = unfinished.find(
                    (candidate) => candidate.line.lineId !== line.lineId,
                  );
                  const title = line.title ?? `${fa.summary.product} #${line.productId}`;
                  return (
                    <div key={line.lineId} className="sd-split-adjustment">
                      <button
                        ref={(button) => {
                          if (button) itemButtons.current.set(line.lineId, button);
                          else itemButtons.current.delete(line.lineId);
                        }}
                        type="button"
                        className="sd-split-item-trigger"
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? itemPanelId : undefined}
                        onClick={() => {
                          setView("items");
                          setOpenedLine(isOpen ? null : line.lineId);
                        }}
                      >
                        <span className="sd-split-item-label">
                          <strong>
                            <bdi>{title}</bdi>
                          </strong>
                          <span>
                            {hasRemaining
                              ? fa.split.remainingQty(formatQty(line.count - assigned))
                              : shares.map((share, index) => (
                                  <span key={share.personId}>
                                    {index > 0 && "، "}
                                    <bdi>{peopleById.get(share.personId)}</bdi>
                                    {(line.count > 1 || shares.length > 1) && (
                                      <> ({formatQty(share.qty)})</>
                                    )}
                                  </span>
                                ))}
                          </span>
                        </span>
                        <bdi dir="rtl" className="sd-split-money">
                          {formatToman(line.payable)}
                        </bdi>
                        <Icon name="down" />
                      </button>
                      {isOpen && (
                        <div id={itemPanelId}>
                          <ItemAllocation
                            item={item}
                            people={people}
                            onSetShare={(lineId, personId, qty) => {
                              setView("items");
                              setOpenedLine(lineId);
                              props.onSetShare(lineId, personId, qty);
                            }}
                            onAssignLineEqually={(lineId, ids) => {
                              setView("items");
                              setOpenedLine(lineId);
                              if (ids.length === 0) nextFocus.current = lineId;
                              props.onAssignLineEqually(lineId, ids);
                            }}
                            nextLabel={nextItem ? fa.split.nextItem : fa.split.viewTotals}
                            onNext={
                              !hasRemaining
                                ? () => {
                                    if (!nextItem) {
                                      openTotals();
                                      return;
                                    }
                                    nextFocus.current = nextItem.line.lineId;
                                    setOpenedLine(nextItem.line.lineId);
                                  }
                                : undefined
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            ) : (
              <>
                <SplitTotals
                  result={result}
                  invoiceStatus={getInvoiceStatus(computed).kind}
                  hasRemainingItems={unfinished.length > 0}
                />
                {computed.sharedTotal !== 0 && (
                  <details className="sd-split-breakdown sd-split-fees">
                    <summary>
                      <span id={sharedHeadingId}>{fa.split.sharedMode}</span>
                      <span>{MODES.find((mode) => mode.id === sharedMode)?.label}</span>
                      <Icon name="down" />
                    </summary>
                    <div
                      className="sd-split-mode-options"
                      role="group"
                      aria-labelledby={sharedHeadingId}
                    >
                      {MODES.map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          className={`sd-pill${sharedMode === mode.id ? " active" : ""}`}
                          onClick={() => props.onSharedModeChange(mode.id)}
                          aria-pressed={sharedMode === mode.id}
                        >
                          {sharedMode === mode.id && <Icon name="check" size={14} />}
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
