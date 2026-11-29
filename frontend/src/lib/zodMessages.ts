import { z } from 'zod';
import type { i18n as I18n } from 'i18next';

/**
 * Form validation messages for schemas that do not set their own: the common
 * cases in plain words from uiCommon.formErrors, anything rarer from zod's
 * built-in locale. Follows the UI language.
 */
export function applyZodMessages(i18n: I18n, lng: string): void {
  const t = (key: string, opts: Record<string, unknown> = {}) => i18n.t(`uiCommon.formErrors.${key}`, opts);
  const base = lng.startsWith('en') ? z.locales.en() : z.locales.vi();
  z.config({
    ...base,
    customError: (issue) => {
      if (issue.code === 'invalid_type') {
        if (issue.input === undefined || issue.input === null || issue.input === '') return t('required');
        if (issue.expected === 'number') return t('notNumber');
        return undefined;
      }
      if (issue.code === 'too_small') {
        if (issue.origin === 'number') return t('numberMin', { min: Number(issue.minimum) });
        if (issue.origin === 'string') return Number(issue.minimum) <= 1 ? t('required') : t('textMin', { min: Number(issue.minimum) });
      }
      if (issue.code === 'too_big') {
        if (issue.origin === 'number') return t('numberMax', { max: Number(issue.maximum) });
        if (issue.origin === 'string') return t('textMax', { max: Number(issue.maximum) });
      }
      return undefined;
    },
  });
}
