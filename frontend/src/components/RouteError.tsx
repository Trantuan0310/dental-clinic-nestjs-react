import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/Loading';
import { isStaleChunkError, recoverPage } from '@/lib/staleChunk';

/**
 * Router-level error page: a stale build reloads itself, a lost connection
 * waits for the network and then opens the page, anything else gets a plain
 * message.
 */
export function RouteError() {
  const error = useRouteError();
  const { t } = useTranslation();
  const stale = isStaleChunkError(error);
  const [state, setState] = useState<'reloading' | 'offline' | 'failed'>('reloading');

  useEffect(() => (stale ? recoverPage(setState) : undefined), [stale]);

  if (stale && state === 'reloading') return <PageLoader />;
  const message = !stale ? 'generic' : state === 'offline' ? 'offline' : 'staleVersion';
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4 dark:bg-gray-900">
      <div
        role="alert"
        className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800"
      >
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          {t(message === 'offline' ? 'uiCommon.appError.offlineTitle' : 'uiCommon.appError.title')}
        </h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{t(`uiCommon.appError.${message}`)}</p>
        {message !== 'offline' && (
          <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
            {t('uiCommon.appError.reload')}
          </Button>
        )}
      </div>
    </div>
  );
}
