// =============================================================================
// Admin Module API — users, roles, audit logs, settings.
// All endpoints are under /admin/* (authenticated).
// =============================================================================

import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api';
import type {
  AdminUser,
  AdminUserListResponse,
  CreateAdminUserPayload,
  CreatedAdminUser,
  UpdateAdminUserPayload,
  AdminRole,
  AdminRoleListResponse,
  CreateAdminRolePayload,
  UpdateAdminRolePayload,
  AuditLogListResponse,
  AuditLogFilters,
  Permission,
} from '@/types/admin';

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

const get = async <T>(url: string, config?: Parameters<typeof api.get>[1]) => {
  const { data } = await api.get<{ data: T }>(url, config);
  return unwrap(data);
};

// Paginated list endpoints (users/roles/audit-logs) already respond with
// { data: T[], pagination } as their whole body — that shape IS the
// *ListResponse type, not something to unwrap a `data` layer out of. Using
// `get()` on these silently drops `pagination` and leaves callers reading
// `.data` off a bare array (always undefined -> "no results" with no error).
const getList = async <T>(url: string, config?: Parameters<typeof api.get>[1]): Promise<T> => {
  const { data } = await api.get<T>(url, config);
  return data;
};

const post = async <T>(url: string, body: unknown) => {
  const { data } = await api.post<{ data: T }>(url, body);
  return unwrap(data);
};

const patch = async <T>(url: string, body: unknown) => {
  const { data } = await api.patch<{ data: T }>(url, body);
  return unwrap(data);
};

const del = async (url: string) => {
  await api.delete(url);
};

const postVoid = async (url: string, body?: unknown) => {
  await api.post(url, body);
};

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

interface ListUsersParams {
  q?: string;
  status?: string;
  pageSize?: number;
}

/**
 * Users page by page (keyset cursor from the server). Search runs on the
 * server, so a user beyond the first page is still found.
 */
export function useUsers(params: ListUsersParams = {}) {
  return useInfiniteQuery({
    queryKey: ['admin', 'users', params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }): Promise<AdminUserListResponse> =>
      getList<AdminUserListResponse>('/admin/users', {
        params: { ...params, cursor: pageParam ?? undefined },
      }),
    getNextPageParam: (last) => (last.pagination.hasMore ? last.pagination.nextCursor : null),
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: ['admin', 'users', id],
    queryFn: (): Promise<AdminUser> => get<AdminUser>(`/admin/users/${id}`),
    enabled: !!id,
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateAdminUserPayload): Promise<CreatedAdminUser> =>
      post<CreatedAdminUser>('/admin/users', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export function useUpdateUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: UpdateAdminUserPayload): Promise<AdminUser> =>
      patch<AdminUser>(`/admin/users/${id}`, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

// Users have no hard-delete endpoint — status changes go through the
// dedicated deactivate/reactivate routes, which enforce the "can't
// deactivate the last admin" guard and revoke active sessions. The generic
// PATCH :id endpoint deliberately does not accept a status field.
export function useDeactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      postVoid(`/admin/users/${id}/deactivate`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

/** Signs the user out of every device now (refresh tokens + live access tokens). */
export function useRevokeSessions() {
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.post<{ data: { revokedRefreshTokens: number } }>(`/admin/users/${id}/revoke-sessions`)).data.data,
  });
}

export function useReactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => postVoid(`/admin/users/${id}/reactivate`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

/**
 * Replaces the user's roles (PUT /admin/users/:id/roles). The API refuses to
 * drop your own admin role or the last admin, and dropping the dentist role
 * while bookings still need the dentist.
 */
export function useUpdateUserRoles() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, roleIds }: { id: string; roleIds: string[] }) =>
      (await api.put<{ data: AdminUser }>(`/admin/users/${id}/roles`, { roleIds })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      // A dentist role change adds/removes the account from dentist pickers.
      qc.invalidateQueries({ queryKey: ['dentists'] });
    },
  });
}

/**
 * Issues a temporary password shown once to the admin (no email). The
 * account goes back to "Chờ thiết lập" and its sessions end; choosing a new
 * password in "Tài khoản của tôi" activates it.
 */
export function useIssueTemporaryPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post<{ data: { temporaryPassword?: string } }>(
          `/admin/users/${id}/reset-password`,
          { sendEmail: false },
        )
      ).data.data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

/** Emails the user a one-hour link to set (new account) or reset their password. */
export function useSendPasswordLink() {
  return useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post<{ data: { sent: boolean; expiresInMinutes: number; kind: 'setup' | 'reset' } }>(
          `/admin/users/${id}/send-password-link`,
        )
      ).data.data,
  });
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

export function useRoles() {
  return useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: (): Promise<AdminRoleListResponse> => getList<AdminRoleListResponse>('/admin/roles'),
  });
}

export function useRole(id: string) {
  return useQuery({
    queryKey: ['admin', 'roles', id],
    queryFn: (): Promise<AdminRole> => get<AdminRole>(`/admin/roles/${id}`),
    enabled: !!id,
  });
}

export function usePermissions() {
  return useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: (): Promise<Permission[]> => get<Permission[]>('/admin/roles/permissions'),
  });
}

export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateAdminRolePayload): Promise<AdminRole> =>
      post<AdminRole>('/admin/roles', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'roles'] }),
  });
}

export function useUpdateRole(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: UpdateAdminRolePayload): Promise<AdminRole> =>
      patch<AdminRole>(`/admin/roles/${id}`, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'roles'] }),
  });
}

export function useDeleteRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => del(`/admin/roles/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'roles'] }),
  });
}

// ---------------------------------------------------------------------------
// Audit Logs
// ---------------------------------------------------------------------------

/** Most rows one CSV export fetches (A6-27: export the filter, not the loaded pages). */
export const AUDIT_EXPORT_MAX = 5000;

/**
 * Every log matching the filters, page by page through the API's keyset
 * cursor, up to AUDIT_EXPORT_MAX rows. `truncated` says the cap was hit.
 */
export async function fetchAllAuditLogs(
  filters: Omit<AuditLogFilters, 'cursor' | 'limit'>,
): Promise<{ rows: AuditLogListResponse['data']; truncated: boolean }> {
  const rows: AuditLogListResponse['data'] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await getList<AuditLogListResponse>('/admin/audit-logs', {
      params: { ...filters, limit: 500, ...(cursor ? { cursor } : {}) },
    });
    rows.push(...page.data);
    cursor = page.pagination.nextCursor ?? undefined;
    if (!page.pagination.hasMore || !cursor) return { rows, truncated: false };
    if (rows.length >= AUDIT_EXPORT_MAX) return { rows: rows.slice(0, AUDIT_EXPORT_MAX), truncated: true };
  }
}

export function useAuditLogs(params?: AuditLogFilters) {
  return useQuery({
    queryKey: ['admin', 'audit-logs', params],
    queryFn: (): Promise<AuditLogListResponse> => {
      const { cursor, ...rest } = params ?? {};
      return getList<AuditLogListResponse>('/admin/audit-logs', {
        params: { ...rest, ...(cursor ? { cursor } : {}) },
      });
    },
  });
}
