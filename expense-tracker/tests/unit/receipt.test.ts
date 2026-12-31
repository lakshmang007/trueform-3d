import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../../src/lib/defaults';
import { findDate, guessCategory, parseReceipt } from '../../src/lib/receipt';

const now = new Date(2026, 9, 25);

describe('parseReceipt', () => {
  it('reads a restaurant bill: grand total, not subtotal or tax', () => {
    const text = `SPICE GARDEN RESTAURANT
MG Road, Bengaluru  Ph: 9876543210
GSTIN 29ABCDE1234F1Z5
Bill No: 4521   Date: 23/10/2026
Veg Biryani       1   220.00
Sweet Lime Juice  2   120.00
Sub Total             340.00
CGST 2.5%               8.50
SGST 2.5%               8.50
Grand Total       ₹   357.00
Thank you, visit again`;
    expect(parseReceipt(text, DEFAULT_CATEGORIES, now)).toEqual({
      amount: 35700,
      date: '2026-10-23',
      merchant: 'SPICE GARDEN RESTAURANT',
      categoryId: 'exp-food',
    });
  });

  it('reads a total on the line after its label, and thousands separators', () => {
    const text = `FreshMart Supermarket
TAX INVOICE
22-10-26
Rice 5kg 450.00
Total Amount
1,234.50
Cash 1,500.00
Change 265.50`;
    const guess = parseReceipt(text, DEFAULT_CATEGORIES, now);
    expect(guess.amount).toBe(123450);
    expect(guess.date).toBe('2026-10-22');
    expect(guess.categoryId).toBe('exp-groceries');
    expect(guess.merchant).toBe('FreshMart Supermarket');
  });

  it('falls back to the largest amount, ignoring phone numbers', () => {
    const guess = parseReceipt('City Pharmacy\nPh 080 2345 6789\nParacetamol 35.00\nCough syrup 110.50', DEFAULT_CATEGORIES, now);
    expect(guess.amount).toBe(11050);
    expect(guess.categoryId).toBe('exp-health');
  });

  it('copes with nothing readable', () => {
    expect(parseReceipt('', DEFAULT_CATEGORIES, now)).toEqual({ amount: null, date: null, merchant: null, categoryId: null });
  });

  it('reads Rs. and /- amounts', () => {
    expect(parseReceipt('Auto stand\nNet Payable Rs.80/-', DEFAULT_CATEGORIES, now).amount).toBe(8000);
  });
});

describe('findDate', () => {
  it('reads common formats, day first', () => {
    expect(findDate('Date: 05/10/2026', now)).toBe('2026-10-05');
    expect(findDate('2026-10-21 14:02', now)).toBe('2026-10-21');
    expect(findDate('21 Oct 2026', now)).toBe('2026-10-21');
  });

  it('ignores dates in the future or impossible ones', () => {
    expect(findDate('31/12/2026', now)).toBeNull();
    expect(findDate('32/10/2026', now)).toBeNull();
  });
});

describe('guessCategory', () => {
  it('matches the person\'s own categories by name', () => {
    const categories = [...DEFAULT_CATEGORIES, { id: 'pets', name: 'Pet food', icon: '🐶', type: 'expense' as const }];
    expect(guessCategory('PAWS STORE\nPet food 2kg', categories.filter((c) => c.id !== 'exp-shopping'))).toBe('pets');
  });
});
