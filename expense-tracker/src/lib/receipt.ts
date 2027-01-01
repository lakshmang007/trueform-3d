import type { Category } from '../types';
import { isValidISODate, toISODate } from './dates';
import { OTHER_EXPENSE } from './defaults';
import { parseAmount } from './money';

export interface ReceiptGuess {
  /** Hundredths, or null when no total could be read. */
  amount: number | null;
  /** YYYY-MM-DD, or null. */
  date: string | null;
  /** The shop's name, usually the receipt's first line. */
  merchant: string | null;
  categoryId: string | null;
}

// Lines that carry the amount paid, strongest first. "Sub total" and "total tax" are not it.
const TOTAL_LABELS = [
  /\b(grand\s*total|net\s*(amount|payable|total)|amount\s*(payable|paid|due)|total\s*(amount|payable|due|rs\.?|inr)?|to\s*pay|bill\s*amount|balance\s*due)\b/i,
];
const NOT_TOTAL = /\b(sub\s*-?\s*total|total\s*(tax|gst|vat|qty|quantity|items?|savings?|discount)|tax\s*amount|[cis]gst|change|tendered|cash\s*paid|you\s*saved|discount)\b/i;

// An amount: 1,234.56 / 1234,56 / ₹ 250 / Rs.250.00 / 250/-.
const AMOUNT = /(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:[,\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:\/-)?/gi;

const KEYWORDS: [categoryId: string, words: RegExp][] = [
  ['exp-food', /\b(restaurant|cafe|caf[eé]|coffee|bakery|hotel|dhaba|pizza|burger|biryani|kitchen|food|swiggy|zomato|chai|juice|tea|sweets|canteen|mess)\b/i],
  ['exp-groceries', /\b(supermarket|mart|grocery|groceries|kirana|bigbasket|blinkit|zepto|dmart|reliance\s*fresh|vegetables?|provisions|fresh)\b/i],
  ['exp-transport', /\b(petrol|diesel|fuel|filling\s*station|uber|ola|rapido|metro|bus|railway|irctc|parking|toll|cab|auto)\b/i],
  ['exp-health', /\b(pharmacy|chemist|medical|medicals|clinic|hospital|apollo|medplus|tablet|diagnostic|lab)\b/i],
  ['exp-shopping', /\b(fashion|apparel|clothing|garments|footwear|shoes|textiles|store|electronics|mall|amazon|flipkart|myntra)\b/i],
  ['exp-bills', /\b(electricity|recharge|broadband|internet|water\s*bill|gas\s*bill|postpaid|prepaid|airtel|jio|vodafone|vi\b|bsnl)\b/i],
  ['exp-fun', /\b(cinema|movie|pvr|inox|theatre|theater|tickets?|bookmyshow|gaming)\b/i],
  ['exp-education', /\b(book\s*store|books?|stationery|xerox|college|school|tuition|course|fees)\b/i],
  ['exp-travel', /\b(airlines?|flight|airport|resort|lodge|travels?|holiday)\b/i],
];

function amountsIn(line: string): number[] {
  const found: number[] = [];
  for (const match of line.matchAll(AMOUNT)) {
    const raw = match[1].replace(/\s/g, '');
    // A comma before exactly two final digits is a decimal comma; otherwise commas group thousands.
    const value = parseAmount(/,\d{2}$/.test(raw) && !raw.includes('.') ? raw.replace(/,(?=\d{2}$)/, '.') : raw.replace(/,/g, ''));
    if (value !== null) found.push(value);
  }
  return found;
}

/** Finds a date written as 23/10/2026, 23-10-26, 2026-10-23 or 23 Oct 2026. Day first, as in India and most of the world. */
export function findDate(text: string, now = new Date()): string | null {
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  const candidates: string[] = [];
  for (const m of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) candidates.push(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/g)) {
    candidates.push(`${year(m[3])}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  }
  for (const m of text.matchAll(/\b(\d{1,2})[\s-]*([a-z]{3})[a-z]*[\s,-]*(\d{2}|\d{4})\b/gi)) {
    const month = months.indexOf(m[2].toLowerCase());
    if (month >= 0) candidates.push(`${year(m[3])}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  }
  const today = toISODate(now);
  // A receipt is from the past, and not from long ago.
  return candidates.find((date) => isValidISODate(date) && date <= today && date >= `${now.getFullYear() - 2}`) ?? null;
}

export function guessCategory(text: string, categories: Category[]): string | null {
  // A category named on the receipt is the most specific match ("Pet food" before "food").
  const named = categories.find(
    (c) => c.type === 'expense' && c.id !== OTHER_EXPENSE && c.name.length > 2 && new RegExp(`\\b${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text),
  );
  if (named) return named.id;
  const expense = new Set(categories.filter((c) => c.type === 'expense').map((c) => c.id));
  for (const [id, words] of KEYWORDS) if (expense.has(id) && words.test(text)) return id;
  return null;
}

/** Reads what a receipt's text says was paid, when, where, and for what kind of thing. */
export function parseReceipt(text: string, categories: Category[], now = new Date()): ReceiptGuess {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let amount: number | null = null;
  for (const label of TOTAL_LABELS) {
    // The last labelled total wins: the grand total comes after subtotals and taxes.
    for (let i = lines.length - 1; i >= 0 && amount === null; i--) {
      const line = lines[i];
      if (!label.test(line) || NOT_TOTAL.test(line)) continue;
      const here = amountsIn(line.replace(label, ' '));
      const next = here.length ? here : amountsIn(lines[i + 1] ?? '');
      if (next.length) amount = next[next.length - 1];
    }
  }
  if (amount === null) {
    // No total line: the largest amount on the receipt, ignoring phone numbers and long codes.
    const all = lines.filter((line) => !/\b(ph|phone|mob|tel|gstin|invoice\s*no|bill\s*no|no\.)\b/i.test(line)).flatMap(amountsIn);
    const plausible = all.filter((value) => value < 10_000_000 * 100);
    amount = plausible.length ? Math.max(...plausible) : null;
  }

  const merchant =
    lines.find((line) => /[a-z]{3,}/i.test(line) && !/\b(tax\s*invoice|invoice|receipt|bill|gstin|cash\s*memo|welcome)\b/i.test(line) && amountsIn(line).length === 0) ??
    null;

  return {
    amount,
    date: findDate(text, now),
    merchant: merchant ? merchant.slice(0, 60) : null,
    categoryId: guessCategory(text, categories),
  };
}
