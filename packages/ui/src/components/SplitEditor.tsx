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
import { ShareSplit } from "./ShareSplit.js";
import { Header } from "./StateScreens.js";
import { getInvoiceStatus } from "./invoice-status.js";
import { detectCardBrand, hasKnownCardBrand } from "./card-brand.js";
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
  cardNumber: string;
  onCardNumberChange: (cardNumber: string) => void;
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

function PersonAssignment({
  items,
  people,
  lineSplits,
  onSetShare,
  onAssignLineEqually,
}: {
  items: ItemShares[];
  people: Person[];
  lineSplits: LineSplit[];
  onSetShare: SplitEditorProps["onSetShare"];
  onAssignLineEqually: SplitEditorProps["onAssignLineEqually"];
}) {
  const [personId, setPersonId] = useState(people[0]?.id);
  const [sharingLineId, setSharingLineId] = useState<string>();
  const [otherIds, setOtherIds] = useState<string[]>([]);
  const selectedPerson = people.find((person) => person.id === personId) ?? people[0];
  if (!selectedPerson) return null;
  const activePerson = selectedPerson;

  const sharesByLine = new Map(lineSplits.map((split) => [split.lineId, split]));
  const selectedItems = items.filter((item) =>
    item.shares.some((share) => share.personId === selectedPerson.id && share.qty > 0),
  ).length;

  function openSharing(item: ItemShares) {
    const currentIds =
      sharesByLine
        .get(item.line.lineId)
        ?.shares.filter((share) => share.qty > 0)
        .map((share) => share.personId) ?? [];
    setSharingLineId(item.line.lineId);
    setOtherIds(currentIds.filter((id) => id !== activePerson.id));
  }

  function applySharing(item: ItemShares) {
    onAssignLineEqually(item.line.lineId, [activePerson.id, ...otherIds]);
    setSharingLineId(undefined);
    setOtherIds([]);
  }

  return (
    <section className="sd-person-assignment" aria-label={fa.split.orderItems}>
      <p className="sd-split-hint">{fa.split.choosePerson}</p>
      <div className="sd-person-picker" role="group" aria-label={fa.split.choosePerson}>
        {people.map((person) => {
          const itemCount = items.filter((item) =>
            item.shares.some((share) => share.personId === person.id && share.qty > 0),
          ).length;
          const active = person.id === selectedPerson.id;
          return (
            <button
              type="button"
              key={person.id}
              className={`sd-person-choice${active ? " active" : ""}`}
              aria-pressed={active}
              onClick={() => {
                setPersonId(person.id);
                setSharingLineId(undefined);
              }}
            >
              <span className="sd-person-choice-icon">
                {active && <Icon name="check" size={16} />}
              </span>
              <span className="sd-person-choice-text">
                <bdi>{person.name}</bdi>
                <small>{fa.split.selectedItems(itemCount)}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="sd-person-assignment-heading">
        <strong>{fa.split.selectItemsFor(selectedPerson.name)}</strong>
        <span>{fa.split.selectedItems(selectedItems)}</span>
      </div>
      <ul className="sd-person-items">
        {items.map((item) => {
          const title = item.line.title ?? `${fa.summary.product} #${item.line.productId}`;
          const currentShare = item.shares.find((share) => share.personId === selectedPerson.id);
          const checked = Boolean(currentShare && currentShare.qty > 0);
          const otherShares = item.shares.filter((share) => share.personId !== selectedPerson.id);
          const lockedForPerson = !checked && otherShares.length > 0;
          const assignedNames = otherShares
            .map((share) => people.find((person) => person.id === share.personId)?.name)
            .filter(Boolean)
            .join("، ");
          const sharing = sharingLineId === item.line.lineId;
          const others = people.filter((person) => person.id !== selectedPerson.id);
          return (
            <li className="sd-person-item" key={item.line.lineId}>
              <label className="sd-person-item-select">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={lockedForPerson}
                  aria-describedby={lockedForPerson ? `${item.line.lineId}-assigned` : undefined}
                  onChange={() => {
                    if (checked) onSetShare(item.line.lineId, selectedPerson.id, 0);
                    else onAssignLineEqually(item.line.lineId, [selectedPerson.id]);
                  }}
                />
                <span>
                  <strong>{title}</strong>
                  <small>
                    {formatQty(item.line.count)} {fa.summary.quantityUnit} ·{" "}
                    {formatToman(item.line.payable)}
                  </small>
                  {lockedForPerson && (
                    <em id={`${item.line.lineId}-assigned`} className="sd-person-item-locked">
                      {otherShares.length > 1
                        ? fa.split.assignedToPeople(assignedNames)
                        : fa.split.assignedTo(assignedNames)}
                    </em>
                  )}
                </span>
              </label>
              {checked && (
                <button
                  type="button"
                  className="sd-btn ghost small"
                  onClick={() => openSharing(item)}
                >
                  {fa.split.shareWithOthers}
                </button>
              )}
              {sharing && (
                <fieldset className="sd-person-item-sharing">
                  <legend>{fa.split.shareWithOthers}</legend>
                  <label className="sd-split-choice">
                    <input type="checkbox" checked disabled />
                    <bdi>{selectedPerson.name}</bdi>
                  </label>
                  {others.map((person) => (
                    <label className="sd-split-choice" key={person.id}>
                      <input
                        type="checkbox"
                        checked={otherIds.includes(person.id)}
                        onChange={(event) => {
                          setOtherIds((ids) =>
                            event.currentTarget.checked
                              ? [...ids, person.id]
                              : ids.filter((id) => id !== person.id),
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
                      disabled={otherIds.length === 0}
                      onClick={() => applySharing(item)}
                    >
                      {fa.split.applyEqualSelection}
                    </button>
                    <button
                      type="button"
                      className="sd-btn ghost small"
                      onClick={() => setSharingLineId(undefined)}
                    >
                      {fa.split.cancel}
                    </button>
                  </div>
                </fieldset>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SplitTotals({
  computed,
  lineSplits,
  people,
  result,
  invoiceStatus,
  hasRemainingItems,
  cardNumber,
}: {
  computed: ComputedInvoice;
  lineSplits: LineSplit[];
  people: Person[];
  result: SplitResult;
  invoiceStatus: ReturnType<typeof getInvoiceStatus>["kind"];
  hasRemainingItems: boolean;
  cardNumber: string;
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
          {complete && (
            <ShareSplit
              computed={computed}
              lineSplits={lineSplits}
              people={people}
              result={result}
              cardNumber={cardNumber}
            />
          )}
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
                    <SharePerson
                      id={sharePanelId}
                      person={person}
                      computed={computed}
                      lineSplits={lineSplits}
                      invoiceStatus={invoiceStatus}
                      cardNumber={cardNumber}
                    />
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
  const { computed, people, lineSplits, sharedMode, result, cardNumber } = props;
  const [name, setName] = useState("");
  const [view, setView] = useState<"items" | "totals">();
  const [peopleOpen, setPeopleOpen] = useState<boolean>();
  const inputRef = useRef<HTMLInputElement>(null);
  const nameHintId = useId();
  const sharedHeadingId = useId();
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
                aria-pressed={activeView === "items"}
                onClick={() => setView("items")}
              >
                {fa.split.orderItems}
              </button>
              <button
                type="button"
                aria-pressed={activeView === "totals"}
                onClick={() => setView("totals")}
              >
                {fa.split.splitResult}
              </button>
            </div>
            {activeView === "items" ? (
              <PersonAssignment
                items={items}
                people={people}
                lineSplits={lineSplits}
                onSetShare={props.onSetShare}
                onAssignLineEqually={props.onAssignLineEqually}
              />
            ) : (
              <>
                <section className="sd-card-number" aria-labelledby="sd-card-number-title">
                  {(() => {
                    const cardBrand = detectCardBrand(cardNumber);
                    const knownBrand = hasKnownCardBrand(cardNumber);
                    return (
                      <div
                        className="sd-card-number-brand"
                        style={{
                          color: cardBrand.ink,
                          backgroundColor: cardBrand.surface,
                          borderColor: cardBrand.accent,
                        }}
                      >
                        <span>{cardNumber ? cardBrand.name : fa.split.cardNumber}</span>
                        <small>
                          {knownBrand
                            ? fa.split.bankDetected(cardBrand.name)
                            : fa.split.bankUnknown}
                        </small>
                      </div>
                    );
                  })()}
                  <div className="sd-card-number-heading">
                    <div>
                      <strong id="sd-card-number-title">{fa.split.cardNumber}</strong>
                      <small>{fa.split.cardNumberHint}</small>
                    </div>
                    <Icon name="shield" size={17} />
                  </div>
                  <input
                    className="sd-input sd-card-number-input"
                    value={cardNumber}
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={19}
                    aria-label={fa.split.cardNumber}
                    placeholder={fa.split.cardNumberPlaceholder}
                    onChange={(event) => props.onCardNumberChange(event.target.value)}
                  />
                  <p>{fa.split.cardNumberSaved}</p>
                </section>
                <SplitTotals
                  computed={computed}
                  lineSplits={lineSplits}
                  people={people}
                  result={result}
                  invoiceStatus={getInvoiceStatus(computed).kind}
                  hasRemainingItems={unfinished.length > 0}
                  cardNumber={cardNumber}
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
