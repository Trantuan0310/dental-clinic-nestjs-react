BEGIN;
-- Personal income tax of 2026 (PIT Law 109/2025/QH15, Resolution
-- 110/2025/UBTVQH15). Only the untouched old default is replaced: brackets an
-- administrator set stay.
UPDATE payroll_config SET tax_brackets = '{"personalDeductionVnd":15500000,"deductInsurance":true,"brackets":[{"min":0,"max":10000000,"rate":0.05},{"min":10000000,"max":30000000,"rate":0.1},{"min":30000000,"max":60000000,"rate":0.2},{"min":60000000,"max":100000000,"rate":0.3},{"min":100000000,"rate":0.35}]}'::jsonb
WHERE tax_brackets = '{"personalDeductionVnd":11000000,"brackets":[{"min":0,"max":5000000,"rate":0.05},{"min":5000000,"max":10000000,"rate":0.1},{"min":10000000,"max":18000000,"rate":0.15},{"min":18000000,"max":32000000,"rate":0.2},{"min":32000000,"max":52000000,"rate":0.25},{"min":52000000,"max":80000000,"rate":0.3},{"min":80000000,"rate":0.35}]}'::jsonb;

-- Periods still open take the new rule at their next compute; approved, paid
-- and locked ones keep what they were calculated with (BR-PAY-023).
UPDATE payroll_periods
SET config_snapshot = jsonb_set(config_snapshot, '{taxBrackets}', '{"personalDeductionVnd":15500000,"deductInsurance":true,"brackets":[{"min":0,"max":10000000,"rate":0.05},{"min":10000000,"max":30000000,"rate":0.1},{"min":30000000,"max":60000000,"rate":0.2},{"min":60000000,"max":100000000,"rate":0.3},{"min":100000000,"rate":0.35}]}'::jsonb)
WHERE status IN ('DRAFT', 'REVIEWING')
  AND period_start >= DATE '2026-01-01'
  AND config_snapshot -> 'taxBrackets' = '{"personalDeductionVnd":11000000,"brackets":[{"min":0,"max":5000000,"rate":0.05},{"min":5000000,"max":10000000,"rate":0.1},{"min":10000000,"max":18000000,"rate":0.15},{"min":18000000,"max":32000000,"rate":0.2},{"min":32000000,"max":52000000,"rate":0.25},{"min":52000000,"max":80000000,"rate":0.3},{"min":80000000,"rate":0.35}]}'::jsonb;
COMMIT;
