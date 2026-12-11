"use client";

import { useEffect, useState } from "react";
import api from "@/utilities/StatusErrorHandler";

/**
 * The signed-in person's own two-step verification (emailed code at sign-in on a new device).
 * Turning it off asks for the current password. The main admin's switches still come first.
 * Backed by GET/PATCH api/v1/admin/my-two-factor.
 */
export default function MyTwoFactor() {
  const [state, setState] = useState(null);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get("api/v1/admin/my-two-factor")
      .then((res) => setState(res?.data?.data || null))
      .catch(() => setState(null));
  }, []);

  const save = async (enabled) => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await api.patch("api/v1/admin/my-two-factor", enabled ? { enabled } : { enabled, password });
      setState(res?.data?.data || state);
      setAskPassword(false);
      setPassword("");
    } catch {
      // The API client already shows the error.
    } finally {
      setSaving(false);
    }
  };

  const on = Boolean(state?.enabled);

  return (
    <div className="w-full mt-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm font-inter" data-testid="my-two-factor">
      <h2 className="text-lg font-semibold text-gray-900">My sign-in security</h2>
      <div className="flex items-start justify-between gap-4 py-4">
        <div className="text-sm text-gray-700">
          <p className="font-medium text-gray-900">Two-step verification for my account</p>
          <p className="mt-1 text-gray-500">
            When on, you enter a code sent to your email when you sign in on a new device.
          </p>
          {state && !state.groupOn ? (
            <p className="mt-1 text-amber-700">The main admin has turned two-step verification off for everyone in your group, so no code is asked right now.</p>
          ) : null}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Two-step verification for my account"
          disabled={!state || saving}
          onClick={() => (on ? setAskPassword(true) : save(true))}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
            on ? "bg-theme" : "bg-gray-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              on ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {askPassword ? (
        <form
          className="flex flex-wrap items-center gap-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
        >
          <p className="w-full text-sm text-gray-700">Enter your current password to turn off two-step verification.</p>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Current password"
            className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
          <button type="submit" disabled={!password || saving} className="rounded-md bg-theme px-4 py-2 text-sm text-white disabled:opacity-50">
            Turn off
          </button>
          <button
            type="button"
            onClick={() => {
              setAskPassword(false);
              setPassword("");
            }}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm"
          >
            Cancel
          </button>
        </form>
      ) : null}
      {!state ? <p className="text-xs text-gray-400">Loading…</p> : null}
    </div>
  );
}
