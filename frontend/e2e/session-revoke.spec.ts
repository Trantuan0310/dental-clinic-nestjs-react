import { request as playwrightRequest } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * Signing an account out of every device is an administrator's action (a
 * user only signs themselves out). It must cut the account off at once:
 * the access token it already holds — still well within its 15 minutes —
 * stops working, and so does its refresh cookie. long.bui is a seeded
 * receptionist no other spec signs in as.
 */
test('admin signs a colleague out of every device immediately', async ({ page, baseURL }) => {
  const colleague = await playwrightRequest.newContext({ baseURL });
  const login = await colleague.post('/api/v1/auth/login', {
    data: { email: 'long.bui@clinic.local', password: 'Password123!' },
  });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = (await login.json()).data as { accessToken: string };
  const me = () => colleague.get('/api/v1/auth/me', { headers: { Authorization: `Bearer ${accessToken}` } });
  expect((await me()).status()).toBe(200);

  await page.goto('/admin/users');
  // Your own row has no such button: you sign yourself out instead.
  await expect(page.getByRole('button', { name: 'Đăng xuất admin@clinic.local khỏi mọi thiết bị' })).toHaveCount(0);
  await page.getByPlaceholder(/Tìm/).first().fill('long.bui');
  await page.getByRole('button', { name: 'Đăng xuất long.bui@clinic.local khỏi mọi thiết bị' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đăng xuất khỏi mọi thiết bị' });
  await dialog.getByRole('button', { name: 'Đăng xuất mọi thiết bị' }).click();
  await expect(page.getByText(/Đã đăng xuất .* khỏi mọi thiết bị\./)).toBeVisible();

  expect((await me()).status()).toBe(401);
  expect((await colleague.post('/api/v1/auth/refresh')).status()).toBe(401);

  // Signing in again works as usual.
  const again = await colleague.post('/api/v1/auth/login', {
    data: { email: 'long.bui@clinic.local', password: 'Password123!' },
  });
  expect(again.ok()).toBeTruthy();
  await colleague.dispose();
});
