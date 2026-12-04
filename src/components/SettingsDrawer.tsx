import { useEffect, useState } from 'react';
import { Bell, Check, Cpu, LogOut, Moon, Palette, RefreshCw, RotateCcw, ShieldCheck, Sun, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ACCENT_PRESETS, DEFAULT_ACCENT_COLOR, normalizeHex } from '../lib/accentTheme';
import type { AiStatus, NotificationItem, User } from '../types';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: (next: 'light' | 'dark') => void;
  accentColor: string;
  onChangeAccentColor: (hex: string) => void;
  user: User | null;
  onUserUpdated: (user: User) => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
  aiStatus: AiStatus | null;
  onRefreshAiStatus: () => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: number) => void;
}

export function SettingsDrawer({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  accentColor,
  onChangeAccentColor,
  user,
  onUserUpdated,
  onSignOut,
  onOpenAuth,
  aiStatus,
  onRefreshAiStatus,
  notifications,
  onMarkNotificationRead,
}: SettingsDrawerProps) {
  const [enablingRole, setEnablingRole] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [hexInput, setHexInput] = useState<string>(accentColor.toUpperCase());

  useEffect(() => {
    setHexInput(accentColor.toUpperCase());
  }, [accentColor]);

  if (!isOpen) return null;

  const handleHexChange = (raw: string) => {
    setHexInput(raw.toUpperCase());
    const cleaned = raw.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChangeAccentColor(`#${cleaned.toLowerCase()}`);
    }
  };

  const handleHexBlur = () => {
    const valid = normalizeHex(hexInput);
    if (valid) {
      onChangeAccentColor(valid);
      setHexInput(valid.toUpperCase());
    } else {
      setHexInput(accentColor.toUpperCase());
    }
  };

  const enableRole = async (role: string) => {
    if (!user) return;
    setEnablingRole(role);
    setRoleError(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/roles/enable', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      onUserUpdated(res.user);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Unable to enable role.');
    } finally {
      setEnablingRole(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true">
      <div className="w-full max-w-md h-full overflow-y-auto bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Settings & Account</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appearance, ecosystem roles, notifications & Gemini AI
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme Appearance */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Theme Appearance</h3>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onToggleTheme('light')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme('dark')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-900 text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark Mode
            </button>
          </div>

          {/* Accent Color Picker */}
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Accent Color
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  {accentColor.toUpperCase()}
                </span>
                {accentColor !== DEFAULT_ACCENT_COLOR && (
                  <button
                    type="button"
                    onClick={() => onChangeAccentColor(DEFAULT_ACCENT_COLOR)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 rounded"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Accent color presets">
              {ACCENT_PRESETS.map((preset) => {
                const isSelected = accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => onChangeAccentColor(preset.hex)}
                    aria-label={`${preset.name} accent color`}
                    aria-pressed={isSelected}
                    title={preset.name}
                    className={`h-10 w-full rounded-lg flex items-center justify-center border transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                      isSelected
                        ? 'border-slate-900 dark:border-white ring-2 ring-offset-1 ring-slate-400 dark:ring-slate-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {isSelected && <Check className="w-4 h-4 text-white drop-shadow-xs" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label
                className="flex items-center gap-2 px-3 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => onChangeAccentColor(e.target.value)}
                  aria-label="Custom accent color picker"
                  className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                />
                <span>Custom</span>
              </label>

              <input
                type="text"
                value={hexInput}
                onChange={(e) => handleHexChange(e.target.value)}
                onBlur={handleHexBlur}
                maxLength={7}
                aria-label="Accent hex color code"
                placeholder="#4F46E5"
                className="flex-1 h-10 px-3 text-xs font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </section>

        {/* Account & Multi-Role Controls */}
        <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ecosystem Account & Roles</h3>
          {user ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{user.full_name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {user.email} · {user.location || 'Location not set'}
                </div>
              </div>

              {roleError && <p className="text-xs text-red-600 dark:text-red-400">{roleError}</p>}

              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Use the same account across customer shopping, part-time shifts, and business management:
                </p>
                {[
                  { id: 'customer', label: 'Customer', desc: 'Discover shops, place orders, track deliveries' },
                  { id: 'worker', label: 'Part-Time Worker', desc: 'Build skill profile, match & apply to jobs' },
                  { id: 'business_owner', label: 'Business Owner', desc: 'Manage shops, inventory, orders & hiring' },
                ].map((r) => {
                  const hasRole = user.roles.includes(r.id);
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{r.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.desc}</div>
                      </div>
                      {hasRole ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={enablingRole === r.id}
                          onClick={() => enableRole(r.id)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                        >
                          {enablingRole === r.id ? 'Enabling...' : 'Enable'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sign in or create an account to save orders, job applications, worker skills, and shop inventory to SQLite.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="w-full py-2 px-4 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
              >
                Sign In / Register
              </button>
            </div>
          )}
        </section>

        {/* Google Gemini AI Connection Status */}
        <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Google Gemini AI
            </h3>
            <button
              type="button"
              onClick={onRefreshAiStatus}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <RefreshCw className="w-3 h-3" />
              Test Connection
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Status</span>
              <span
                className={`font-medium ${
                  aiStatus?.reachable
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {aiStatus
                  ? aiStatus.reachable
                    ? 'Connected & Ready'
                    : 'Not Connected'
                  : 'Checking...'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Model</span>
              <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                {aiStatus?.configuredModel || 'gemini-4-hydrogen'}
              </span>
            </div>
            {aiStatus?.error && (
              <p className="text-[11px] text-red-700 dark:text-red-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                {aiStatus.error}
              </p>
            )}
          </div>
        </section>

        {/* Notifications */}
        {user && (
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Notifications
            </h3>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No notifications yet.</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs space-y-1 ${
                      n.is_read
                        ? 'border-slate-200 dark:border-slate-800 opacity-75'
                        : 'border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</span>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <Check className="w-3 h-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
