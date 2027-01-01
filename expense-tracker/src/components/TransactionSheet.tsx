import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TxType } from '../types';
import { amountToInput, currencySymbol, formatMoney, parseAmount } from '../lib/money';
import { dayLabel, isValidISODate, todayISO, toISODate } from '../lib/dates';
import { isDemo } from '../lib/install';
import { parseReceipt } from '../lib/receipt';
import { useStore } from '../store';
import { useFeedback } from './Feedback';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

interface Props {
  id?: string;
  initialType?: TxType;
  /** A date to start a new entry on, when the person is looking at another month. */
  defaultDate?: string;
  /** A receipt photo to read straight away (shared to the app from another app). */
  receipt?: Blob;
  onClose: () => void;
}

type ScanState = { status: 'reading'; progress: number } | { status: 'done'; found: string[] } | { status: 'failed'; message: string };

export function TransactionSheet({ id, initialType, defaultDate, receipt, onClose }: Props) {
  const store = useStore();
  const { notify } = useFeedback();
  const { categories, settings } = store.data;
  const existing = id ? store.data.transactions.find((tx) => tx.id === id) : undefined;

  const [type, setType] = useState<TxType>(existing?.type ?? initialType ?? 'expense');
  const [amountText, setAmountText] = useState(existing ? amountToInput(existing.amount) : '');
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [date, setDate] = useState(existing?.date ?? defaultDate ?? todayISO());
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanState | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  // Reads a receipt photo on the device and fills in what it finds; the person checks it and saves.
  const readReceipt = async (image: Blob) => {
    setError(null);
    setType('expense');
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(image);
    });
    setScan({ status: 'reading', progress: 0 });
    try {
      const { readText } = await import('../lib/ocr');
      const text = await readText(image, (status, progress) => {
        if (status === 'recognizing text') setScan({ status: 'reading', progress });
      });
      const guess = parseReceipt(text, categories);
      const found: string[] = [];
      if (guess.amount !== null) {
        setAmountText(amountToInput(guess.amount));
        found.push(`total ${formatMoney(guess.amount, settings.currency)}`);
      }
      if (guess.categoryId) {
        setCategoryId(guess.categoryId);
        found.push(categories.find((c) => c.id === guess.categoryId)?.name ?? '');
      }
      if (guess.date) {
        setDate(guess.date);
        found.push(dayLabel(guess.date));
      }
      if (guess.merchant) {
        setNote(guess.merchant);
        found.push(guess.merchant);
      }
      setScan(
        found.length
          ? { status: 'done', found }
          : { status: 'failed', message: "Couldn't read an amount on this receipt. Try a sharper, flatter photo, or type it in." },
      );
    } catch {
      setScan({ status: 'failed', message: "Couldn't read that image. Try another photo, or type the amount in." });
    }
  };

  useEffect(() => {
    if (receipt) void readReceipt(receipt);
    // Only for the receipt the sheet was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const today = todayISO();
  const now = new Date();
  const yesterday = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const choices = categories.filter((c) => c.type === type);

  if (id && !existing) {
    return (
      <Sheet title="Transaction" onClose={onClose}>
        <p className="empty-note">This transaction no longer exists.</p>
      </Sheet>
    );
  }

  const switchType = (next: TxType) => {
    setType(next);
    if (categoryId && categories.find((c) => c.id === categoryId)?.type !== next) setCategoryId(null);
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseAmount(amountText);
    if (amount === null) return setError('Enter an amount greater than zero, like 250 or 99.50.');
    if (!categoryId) return setError('Pick a category.');
    if (!isValidISODate(date)) return setError('Pick a date.');
    const input = { type, amount, categoryId, date, note: note.trim().slice(0, 200) };
    const name = categories.find((c) => c.id === categoryId)?.name ?? '';
    if (existing) {
      store.updateTransaction(existing.id, input);
      notify('Changes saved');
    } else {
      store.addTransaction(input);
      notify(`${type === 'expense' ? 'Spent' : 'Added'} ${formatMoney(amount, settings.currency)} · ${name}`);
    }
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    const removed = store.deleteTransaction(existing.id);
    onClose();
    if (removed) notify('Transaction deleted', { label: 'Undo', run: () => store.restoreTransaction(removed) });
  };

  return (
    <Sheet
      title={existing ? 'Edit transaction' : type === 'expense' ? 'Add expense' : 'Add money'}
      onClose={onClose}
      footer={
        <div className="sheet-actions">
          {existing && (
            <button type="button" className="btn btn-ghost btn-danger-text" onClick={remove}>
              <Icon name="trash" size={18} /> Delete
            </button>
          )}
          <button type="submit" form="tx-form" className="btn btn-primary btn-grow">
            {existing ? 'Save changes' : 'Save'}
          </button>
        </div>
      }
    >
      <form id="tx-form" className="tx-form" onSubmit={submit} noValidate>
        {!existing && !isDemo && (
          <div className="scan-box">
            <div className="scan-actions">
              <button type="button" className="btn btn-outline btn-small" onClick={() => camera.current?.click()}>
                <Icon name="camera" size={18} /> Scan receipt
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => gallery.current?.click()}>
                <Icon name="image" size={18} /> From photos
              </button>
            </div>
            {[camera, gallery].map((ref, i) => (
              <input
                key={i}
                ref={ref}
                type="file"
                accept="image/*"
                capture={i === 0 ? 'environment' : undefined}
                hidden
                aria-label={i === 0 ? 'Receipt photo from camera' : 'Receipt photo from gallery'}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void readReceipt(file);
                }}
              />
            ))}
            {scan && (
              <div className="scan-result" role="status">
                {preview && <img src={preview} alt="Receipt" className="scan-thumb" />}
                <div>
                  {scan.status === 'reading' && <span>Reading the receipt… {Math.round(scan.progress * 100)}%</span>}
                  {scan.status === 'done' && (
                    <span>
                      Filled in from the receipt: {scan.found.join(' · ')}. <strong>Check it before saving.</strong>
                    </span>
                  )}
                  {scan.status === 'failed' && <span className="scan-failed">{scan.message}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="segmented" role="radiogroup" aria-label="Type">
          {(['expense', 'income'] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={type === option}
              className={type === option ? 'active' : ''}
              onClick={() => switchType(option)}
            >
              {option === 'expense' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>

        <label className="amount-field">
          <span className="visually-hidden">Amount</span>
          <span className="amount-symbol" aria-hidden="true">
            {currencySymbol(settings.currency)}
          </span>
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={amountText}
            onChange={(event) => {
              setAmountText(event.target.value);
              setError(null);
            }}
            autoFocus={!existing}
            enterKeyHint="next"
            aria-invalid={error?.startsWith('Enter') || undefined}
          />
        </label>

        <fieldset className="field">
          <legend>Category</legend>
          <div className="category-grid">
            {choices.map((category) => (
              <button
                key={category.id}
                type="button"
                className={`category-chip ${categoryId === category.id ? 'active' : ''}`}
                aria-pressed={categoryId === category.id}
                onClick={() => {
                  setCategoryId(category.id);
                  setError(null);
                }}
              >
                <span className="category-emoji" aria-hidden="true">
                  {category.icon}
                </span>
                <span className="category-name">{category.name}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="tx-date">Date</label>
          <div className="date-row">
            <input id="tx-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <button type="button" className={`chip ${date === today ? 'active' : ''}`} onClick={() => setDate(today)}>
              Today
            </button>
            <button type="button" className={`chip ${date === yesterday ? 'active' : ''}`} onClick={() => setDate(yesterday)}>
              Yesterday
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="tx-note">Note</label>
          <input
            id="tx-note"
            type="text"
            placeholder="What was it for? (optional)"
            value={note}
            maxLength={200}
            onChange={(event) => setNote(event.target.value)}
            enterKeyHint="done"
          />
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}
