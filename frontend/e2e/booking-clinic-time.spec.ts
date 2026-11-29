import { test, expect } from './fixtures';
import { ACCOUNTS, loginAs } from './flow-helpers';

/**
 * Issue #8: the booking form used the browser's time zone, so a front desk
 * PC not set to Vietnam time booked the wrong hour. This browser runs in
 * UTC; the time picked in the form must still be sent as clinic time.
 */
test('a front desk PC set to UTC still books clinic wall-clock time', async ({ browser }) => {
  test.setTimeout(150_000);
  // Explicitly empty storage: the `browser` fixture would otherwise hand this
  // context admin.json, and reusing admin's refresh token here revokes every
  // admin session for the rest of the suite (see appointment-booking-roles).
  const context = await browser.newContext({
    timezoneId: 'UTC',
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  try {
    // POST /auth/login allows 5 per minute and the specs before this one
    // (global setup, appointment-booking-roles) use most of it: if this
    // login is throttled, wait out the window once and try again.
    await loginAs(page, ACCOUNTS.receptionist.email, ACCOUNTS.receptionist.password).catch(
      async () => {
        // 429 message from the API error filter (Vietnamese since audit round 2).
        await expect(page.getByText(/thao tác quá nhanh|too many requests/i)).toBeVisible();
        await page.waitForTimeout(61_000);
        await loginAs(page, ACCOUNTS.receptionist.email, ACCOUNTS.receptionist.password);
      },
    );
    // A weekday at least 10 days out (seeded schedules run Monday–Friday).
    let day = new Date(Date.now() + 7 * 3600000 + 10 * 86400000);
    while ([0, 6].includes(day.getUTCDay())) day = new Date(day.getTime() + 86400000);
    const date = day.toISOString().slice(0, 10);

    await page.goto('/appointments/list');
    await page.getByRole('button', { name: 'Tạo lịch hẹn' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Tìm bệnh nhân' }).click();
    await dialog.getByLabel('Tìm bệnh nhân').fill('Phạm');
    const pick = dialog.getByRole('button', { name: /chọn →/i }).first();
    const patientName = (await pick.locator('p.font-medium').innerText()).trim();
    await pick.click();
    await dialog.getByLabel('Bác sĩ').selectOption({ label: 'BS. Trần Thị Bình' });
    await dialog.getByLabel('Ngày hẹn *').fill(date);

    const firstFree = dialog.getByText(/giờ bắt đầu còn trống/).locator('..').getByRole('button').first();
    const time = (await firstFree.innerText()).trim();
    await firstFree.click();

    const request = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/api/v1/appointments'),
    );
    await dialog.getByRole('button', { name: 'Tạo lịch hẹn' }).click();
    const body = (await request).postDataJSON() as { startAt: string };
    expect(body.startAt).toBe(new Date(`${date}T${time}:00+07:00`).toISOString());
    await expect(dialog).toBeHidden();

    // …and every screen shows it back at that clinic time, not UTC (7 h earlier).
    await page.getByLabel('Chọn ngày').fill(date);
    // (The patient may have other visits that day; the new one must show at `time`.)
    await expect(
      page.locator('tbody tr', { hasText: patientName }).filter({ hasText: time }),
    ).not.toHaveCount(0);

    await page.goto('/appointments?view=month');
    const clinicMonth = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
    if (date.slice(0, 7) !== clinicMonth) await page.getByRole('button', { name: 'Kỳ sau' }).click();
    const shown = `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
    const cell = page.getByTitle(`Xem ngày ${shown}`).locator('xpath=../..');
    const visit = new RegExp(`${time}.*${patientName}`);
    // A busy day shows its first visits and "+N lịch hẹn" (a reused test
    // database collects one more visit on this day per run): open the rest.
    const more = cell.getByRole('button', { name: /^\+\d+ lịch hẹn$/ });
    const inCell = cell.getByRole('button', { name: visit });
    await expect(inCell.or(more).first()).toBeVisible();
    if (!(await inCell.isVisible())) {
      await more.click();
      const dayList = page.getByRole('dialog');
      await expect(dayList.getByRole('button', { name: visit }).first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dayList).toBeHidden();
    }

    await page.getByTitle(`Xem ngày ${shown}`).click();
    await expect(page.getByText(new RegExp(`${shown}`))).toBeVisible();
    await expect(page.getByRole('button', { name: new RegExp(patientName) }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});
