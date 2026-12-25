export interface TaxBracket {
  min: number;
  max?: number;
  rate: number;
}

export interface StoredTaxBracket {
  thresholdVnd: number | null;
  rate: number;
}

export interface TaxBracketsConfig {
  brackets: TaxBracket[] | StoredTaxBracket[];
  personalDeductionVnd?: number;
  /**
   * Social, health and unemployment insurance come off the gross before tax.
   * Part of the config, so a period frozen without it is not recalculated
   * differently (BR-PAY-023).
   */
  deductInsurance?: boolean;
}

/**
 * Monthly salary income of a resident from the 2026 tax year: PIT Law
 * 109/2025/QH15 art. 9 (5 brackets) and Resolution 110/2025/UBTVQH15 (personal
 * deduction 15.5 million).
 */
export const DEFAULT_TAX_BRACKETS: TaxBracketsConfig = {
  personalDeductionVnd: 15_500_000,
  deductInsurance: true,
  brackets: [
    { min: 0, max: 10_000_000, rate: 0.05 },
    { min: 10_000_000, max: 30_000_000, rate: 0.1 },
    { min: 30_000_000, max: 60_000_000, rate: 0.2 },
    { min: 60_000_000, max: 100_000_000, rate: 0.3 },
    { min: 100_000_000, rate: 0.35 },
  ],
};

export interface TaxComputationResult {
  totalTaxVnd: number;
  taxableIncomeVnd: number;
  brackets: Array<{
    bracket: TaxBracket;
    taxableInBracket: number;
    taxInBracket: number;
    rate: number;
    appliedVnd: number;
    taxVnd: number;
  }>;
}

export const computeProgressiveTax = (
  annualIncomeVnd: number,
  config: TaxBracketsConfig,
): TaxComputationResult => {
  if (!Number.isFinite(annualIncomeVnd) || annualIncomeVnd < 0) {
    throw new Error('grossVnd must be non-negative');
  }
  const rawBrackets = config.brackets || DEFAULT_TAX_BRACKETS.brackets;
  const personalDeduction = (config as { personalDeductionVnd?: number }).personalDeductionVnd ?? 0;
  const taxableIncome = Math.max(0, annualIncomeVnd - personalDeduction);
  let remainingIncome = taxableIncome;
  let totalTax = 0;
  const breakdown: TaxComputationResult['brackets'] = [];

  const normalize = (b: TaxBracket | StoredTaxBracket): TaxBracket => {
    if ('thresholdVnd' in b) {
      return { min: b.thresholdVnd ?? 0, rate: b.rate };
    }
    return b;
  };

  for (const raw of rawBrackets) {
    if (remainingIncome <= 0) break;
    const bracket = normalize(raw);

    const bracketMin = bracket.min;
    const bracketMax = bracket.max ?? Infinity;
    const bracketRange = bracketMax - bracketMin;
    const appliedInBracket = Math.min(remainingIncome, bracketRange);
    const taxInBracket = appliedInBracket * bracket.rate;

    totalTax += taxInBracket;
    remainingIncome -= appliedInBracket;

    breakdown.push({
      bracket,
      taxableInBracket: Math.round(appliedInBracket),
      taxInBracket: Math.round(taxInBracket),
      rate: bracket.rate,
      appliedVnd: Math.round(appliedInBracket),
      taxVnd: Math.round(taxInBracket),
    });
  }

  return {
    totalTaxVnd: Math.round(totalTax),
    taxableIncomeVnd: taxableIncome,
    brackets: breakdown,
  };
};
