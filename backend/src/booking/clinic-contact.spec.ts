import { publicAppUrl, staffAppUrl } from './clinic-contact';

describe('link roots with the management app on its own subdomain', () => {
  const split = {
    PUBLIC_APP_URL: 'https://gensmile.online/',
    FRONTEND_URL: 'https://admin.gensmile.online',
  } as NodeJS.ProcessEnv;

  it('patient links go to the public site, staff links to the management app', () => {
    expect(publicAppUrl(split)).toBe('https://gensmile.online');
    expect(staffAppUrl(split)).toBe('https://admin.gensmile.online');
  });

  it('one domain for both still works with either variable alone', () => {
    expect(staffAppUrl({ PUBLIC_APP_URL: 'https://x.vn' } as NodeJS.ProcessEnv)).toBe(
      'https://x.vn',
    );
    expect(publicAppUrl({ FRONTEND_URL: 'https://x.vn' } as NodeJS.ProcessEnv)).toBe(
      'https://x.vn',
    );
  });
});
