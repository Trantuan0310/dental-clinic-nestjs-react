import { useAuthStore } from '@/stores/authStore';
import { api, isSessionRejected, postRefresh, tokenStore, unwrap } from '@/lib/api';
import type { AuthEnvelope, LoginResponse, UserInfo } from '@/types/auth';

const setSession = (payload: LoginResponse) => {
  useAuthStore.getState().setSession(payload.user, payload.accessToken);
};

const clearSession = () => {
  useAuthStore.getState().clear();
  tokenStore.clear();
};

// Refresh tokens rotate on every use, so callers racing to refresh at once —
// e.g. StrictMode's double effect invocation on SessionBoot's mount — share
// one in-flight request. Two tabs cannot share it: for them the server accepts
// a token it rotated moments ago (REFRESH_ROTATION_GRACE_MS).
let refreshInFlight: Promise<LoginResponse | null> | null = null;

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const payload = unwrap(
      (await api.post<AuthEnvelope<LoginResponse>>('/auth/login', { email, password })).data,
    );
    setSession(payload);
    return payload;
  },
  /**
   * Changing the password signs out every session, this one included (the
   * server revokes all refresh tokens), so the caller sends the user back to
   * the login page.
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/change-password', { currentPassword, newPassword });
    clearSession();
  },
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
  },
  async refresh(): Promise<LoginResponse | null> {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
      try {
        const payload = unwrap(await postRefresh<AuthEnvelope<LoginResponse>>());
        setSession(payload);
        return payload;
      } catch (error) {
        // Unreachable server: stay signed in, the page's own requests refresh
        // again once it answers.
        if (isSessionRejected(error)) clearSession();
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  },
  async me(): Promise<UserInfo> {
    return unwrap((await api.get<AuthEnvelope<UserInfo>>('/auth/me')).data);
  },
  // Always resolves — the backend returns 204 whether or not the email
  // exists, so the UI can't (and shouldn't) distinguish the two cases.
  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await api.post('/auth/reset-password', { token, newPassword });
  },
};
