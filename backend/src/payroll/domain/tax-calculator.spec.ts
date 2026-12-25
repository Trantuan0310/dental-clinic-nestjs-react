import { computeProgressiveTax, DEFAULT_TAX_BRACKETS } from './tax-calculator';

describe('computeProgressiveTax', () => {
  it('returns 0 tax when income equals the personal deduction', () => {
    const result = computeProgressiveTax(15_500_000, DEFAULT_TAX_BRACKETS);
    expect(result.taxableIncomeVnd).toBe(0);
    expect(result.totalTaxVnd).toBe(0);
    expect(result.brackets).toHaveLength(0);
  });

  it('returns 0 tax when income is below the personal deduction', () => {
    const result = computeProgressiveTax(8_000_000, DEFAULT_TAX_BRACKETS);
    expect(result.taxableIncomeVnd).toBe(0);
    expect(result.totalTaxVnd).toBe(0);
  });

  it.each([
    // [taxable, tax] across the five brackets of PIT Law 109/2025/QH15
    [10_000_000, 500_000],
    [30_000_000, 2_500_000],
    [60_000_000, 8_500_000],
    [100_000_000, 20_500_000],
    [120_000_000, 27_500_000],
  ])('taxes %i VND of taxable income at %i', (taxable, tax) => {
    const result = computeProgressiveTax(15_500_000 + taxable, DEFAULT_TAX_BRACKETS);
    expect(result.taxableIncomeVnd).toBe(taxable);
    expect(result.totalTaxVnd).toBe(tax);
  });

  it('splits an amount over two brackets', () => {
    const result = computeProgressiveTax(26_850_000, DEFAULT_TAX_BRACKETS);
    expect(result.brackets.map(b => [b.appliedVnd, b.taxVnd])).toEqual([
      [10_000_000, 500_000],
      [1_350_000, 135_000],
    ]);
    expect(result.totalTaxVnd).toBe(635_000);
  });

  it('throws for negative gross', () => {
    expect(() => computeProgressiveTax(-1, DEFAULT_TAX_BRACKETS)).toThrow(
      'grossVnd must be non-negative',
    );
  });

  it('rounds to integer VND', () => {
    const result = computeProgressiveTax(16_000_001, DEFAULT_TAX_BRACKETS);
    // taxable = 500,001 → 5% = 25,000.05
    expect(result.totalTaxVnd).toBe(25_000);
    expect(Number.isInteger(result.totalTaxVnd)).toBe(true);
  });

  it('uses configurable personal deduction', () => {
    const config = { ...DEFAULT_TAX_BRACKETS, personalDeductionVnd: 5_000_000 };
    const result = computeProgressiveTax(10_000_000, config);
    expect(result.taxableIncomeVnd).toBe(5_000_000);
    expect(result.totalTaxVnd).toBe(250_000);
  });
});
