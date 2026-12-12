// Rise Up CRM - Centralized FastAPI Client

import {
  API_ORIGIN,
  API_BASE,
  getCsrfToken,
  setCsrfToken,
  httpClient,
} from '@/shared/api/client';
import { formatPersonName, formatStreetAddress, formatCityName, formatStateCode, formatZipCode } from '@/utils/formatters';
import type { SignatureAccess } from '@/lib/signatureAccess';
import type {
  CompanySignatureHistoryResponse,
  CompanySignatureResponse,
  CompanySignatureStatus,
  CompanySignatureUpdatePayload,
  CompanySignatureVersionDetail,
} from '@/types/companySignatureTypes';

export { API_ORIGIN, API_BASE };

export function normalizePersonAndAddressPayload<T>(payload: T): T {
  if (!payload || typeof payload !== 'object') return payload;
  const p = { ...(payload as Record<string, unknown>) };
  if (typeof p.full_name === 'string' && p.full_name) p.full_name = formatPersonName(p.full_name);
  if (typeof p.fullName === 'string' && p.fullName) p.fullName = formatPersonName(p.fullName);
  if (typeof p.name === 'string' && p.name) p.name = formatPersonName(p.name);
  if (typeof p.customer_name === 'string' && p.customer_name) p.customer_name = formatPersonName(p.customer_name);
  if (typeof p.customerName === 'string' && p.customerName) p.customerName = formatPersonName(p.customerName);
  if (typeof p.address === 'string' && p.address) p.address = formatStreetAddress(p.address);
  if (typeof p.customer_address === 'string' && p.customer_address) p.customer_address = formatStreetAddress(p.customer_address);
  if (typeof p.city === 'string' && p.city) p.city = formatCityName(p.city);
  if (typeof p.customer_city === 'string' && p.customer_city) p.customer_city = formatCityName(p.customer_city);
  if (typeof p.state === 'string' && p.state) p.state = formatStateCode(p.state);
  if (typeof p.customer_state === 'string' && p.customer_state) p.customer_state = formatStateCode(p.customer_state);
  if (typeof p.zip === 'string' && p.zip) p.zip = formatZipCode(p.zip);
  if (typeof p.zipCode === 'string' && p.zipCode) p.zipCode = formatZipCode(p.zipCode);
  if (typeof p.customer_zip === 'string' && p.customer_zip) p.customer_zip = formatZipCode(p.customer_zip);
  return p as T;
}

class ApiClient {
  setToken(token: string | null) {
    httpClient.setToken(token);
  }

  getToken(): string | null {
    return httpClient.getToken();
  }

  setCsrfToken(token: string | null) {
    setCsrfToken(token);
    httpClient.setCsrfToken(token);
  }

  getCsrfToken(): string | null {
    return getCsrfToken();
  }

  getAuthHeaders(method: string = 'GET'): Record<string, string> {
    return httpClient.getAuthHeaders(method);
  }

  async requestBlob(endpoint: string, options: RequestInit = {}): Promise<Blob> {
    return httpClient.getBlob(endpoint, options);
  }

  async request<T = any>(endpoint: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
    return httpClient.request<T>(endpoint, options);
  }

  // ── Authentication ──
  async login(password: string, email?: string, rememberMe: boolean = true) {
    if (!email || !email.trim()) {
      throw new Error('Email is required for authentication.');
    }
    const res = await this.request('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        password,
        email: email.trim().toLowerCase(),
        remember_me: rememberMe,
      }),
    });
    if (res.token) {
      this.setToken(res.token);
    }
    if (res.csrf_token) {
      this.setCsrfToken(res.csrf_token);
    }
    return res;
  }

  async verifyOtp(email: string, otp: string) {
    const res = await this.request<{ ok: boolean; message: string; token: string; csrf_token?: string; email: string }>('/admin/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), otp: otp.trim() }),
    });
    if (res?.token) {
      this.setToken(res.token);
    }
    if (res?.csrf_token) {
      this.setCsrfToken(res.csrf_token);
    }
    return res;
  }

  async resendOtp(email: string) {
    return this.request<{ ok: boolean; message: string; email: string }>('/admin/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
  }

  async logout() {
    try {
      await this.request('/admin/auth/logout', { method: 'POST' });
    } catch {
      // ignore network errors when offline
    } finally {
      this.setToken(null);
      this.setCsrfToken(null);
    }
  }

  async getMe() {
    const res = await this.request('/admin/auth/me');
    if (res?.csrf_token) {
      this.setCsrfToken(res.csrf_token);
    }
    return res;
  }

  // ── Profile & Account Management ──
  async updateProfile(data: { name?: string; phone?: string; avatar_url?: string }) {
    return await this.request('/admin/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async changePassword(data: { current_password?: string; currentPassword?: string; new_password?: string; newPassword?: string }): Promise<{ ok: boolean; message: string }> {
    return await this.request('/admin/profile/password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async uploadAvatar(file: File): Promise<{ ok: boolean; avatar_url: string; message?: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return await this.request('/admin/profile/avatar', {
      method: 'POST',
      body: formData,
    });
  }

  async removeAvatar(): Promise<{ ok: boolean; avatar_url: null; message?: string }> {
    return await this.request('/admin/profile/avatar', {
      method: 'DELETE',
    });
  }

  // ── Leads ──
  async getLeads(params?: Record<string, string>) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/admin/leads${qs}`);
  }

  async getLead(id: number | string) {
    return this.request(`/admin/leads/${id}`);
  }

  async createLead(
    payload: Record<string, unknown> & {
      name?: string;
      phone?: string;
      email?: string;
      service?: string;
      estimated_value?: number;
      estimatedValue?: number;
      leadSource?: string;
    }
  ) {
    const normalized = normalizePersonAndAddressPayload(payload);
    return this.request('/admin/leads', {
      method: 'POST',
      body: JSON.stringify(normalized),
    });
  }

  async updateLead(id: number | string, payload: Record<string, unknown> | object) {
    const normalized = normalizePersonAndAddressPayload(payload);
    return this.request(`/admin/leads/${id}`, {
      method: 'PUT',
      body: JSON.stringify(normalized),
    });
  }

  async deleteLead(id: number | string) {
    return this.request(`/admin/leads/${id}`, {
      method: 'DELETE',
    });
  }

  async claimLead(id: number | string) {
    return this.request(`/admin/pipeline/${id}/claim`, {
      method: 'POST',
    });
  }

  async reassignLead(id: number | string, newUserId: number, notes?: string) {
    return this.request(`/admin/pipeline/${id}/reassign`, {
      method: 'POST',
      body: JSON.stringify({ new_user_id: newUserId, notes }),
    });
  }

  async getLeadActivities(id: number | string) {
    return this.request(`/admin/leads/${id}/activities`);
  }

  async addLeadActivity(
    id: number | string,
    activity: {
      title: string;
      description?: string;
      activityType?: string;
      authorName?: string;
      authorRole?: string;
    }
  ) {
    return this.request(`/admin/leads/${id}/activities`, {
      method: 'POST',
      body: JSON.stringify(activity),
    });
  }

  // ── Clients 360 ──
  async getClient(id: number | string) {
    return this.request(`/admin/clients/${id}`);
  }

  async updateClient(id: number | string, payload: Record<string, unknown> | object) {
    const normalized = normalizePersonAndAddressPayload(payload);
    return this.request(`/admin/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(normalized),
    });
  }

  // ── Calendar & Operations Tasks ──
  async getTasks(params?: Record<string, string>) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/admin/tasks${qs}`);
  }

  async createTask(payload: Record<string, unknown> | object) {
    return this.request('/admin/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateTask(payload: Record<string, unknown> | object) {
    return this.request('/admin/tasks', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async deleteTask(id: string | number) {
    return this.request(`/admin/tasks?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async bulkDeleteTasks(ids: string[]) {
    return this.request('/admin/tasks/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  }

  // ── Finances & Invoices ──
  async getFinances() {
    return this.request('/admin/finances');
  }

  // ── Dynamic RBAC, Roles & Permissions ──
  async getRoles() {
    return this.request('/admin/roles');
  }

  async createRole(data: {
    name: string;
    description?: string;
    signature_access?: SignatureAccess;
    permissions?: Array<{ permission_id: number; scope: string }>;
    modules?: Record<string, { view: string; manage: boolean }>;
  }) {
    return this.request('/admin/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateRole(
    roleId: number,
    data: {
      name?: string;
      description?: string;
      signature_access?: SignatureAccess;
      permissions?: Array<{ permission_id: number; scope: string }>;
      modules?: Record<string, { view: string; manage: boolean }>;
    }
  ) {
    return this.request(`/admin/roles/${roleId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteRole(roleId: number) {
    return this.request(`/admin/roles/${roleId}`, {
      method: 'DELETE',
    });
  }

  // ── Company Contractor Signature (single, shared) ──
  async getCompanySignatureStatus(): Promise<CompanySignatureStatus> {
    return this.request('/admin/company-signature/status');
  }

  async getCompanySignature(): Promise<CompanySignatureResponse> {
    return this.request('/admin/company-signature');
  }

  async getCompanySignatureHistory(): Promise<CompanySignatureHistoryResponse> {
    return this.request('/admin/company-signature/history');
  }

  async getCompanySignatureVersion(version: number): Promise<CompanySignatureVersionDetail> {
    return this.request(`/admin/company-signature/history/${encodeURIComponent(version)}`);
  }

  async updateCompanySignature(body: CompanySignatureUpdatePayload) {
    return this.request('/admin/company-signature', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  // ── Users Management ──
  async getUsers() {
    return this.request('/admin/users');
  }

  async updateUser(userId: number, data: { name?: string; phone?: string; role?: string; role_id?: number; status?: string; avatar_url?: string }) {
    return this.request(`/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // ── Team Invitations ──
  async getInvitations() {
    return this.request('/admin/invitations');
  }

  async createInvitation(data: { email: string; roleIds?: number[]; roleId?: number }) {
    return this.request('/admin/invitations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async revokeInvitation(invitationId: number) {
    return this.request(`/admin/invitations/${invitationId}`, {
      method: 'DELETE',
    });
  }

  async resendInvitation(invitationId: number) {
    return this.request(`/admin/invitations/${invitationId}/resend`, {
      method: 'POST',
    });
  }

  // ── Settings & System ──
  async getAuditLogs(params?: Record<string, string>) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/admin/audit/logs${qs}`);
  }

  // ── Public Invitations ──
  async getPublicInvitation(token: string) {
    return this.request(`/public/invitations/${token}`);
  }

  async acceptPublicInvitation(
    token: string,
    data: { name: string; password: string; phone?: string; sms_opt_in?: boolean }
  ) {
    return this.request(`/public/invitations/${token}/accept`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ── Reports ──
  async getTopPerformers() {
    return this.request('/admin/reports/top-performers');
  }
}

export const api = new ApiClient();

