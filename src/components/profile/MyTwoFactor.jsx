"use client";

import { useEffect, useState } from "react";
import api from "@/utilities/StatusErrorHandler";

/**
 * The signed-in person's own two-step verification (emailed code at sign-in on a new device).
 * Turning it off asks for the current password. Locked (with the reason shown) while the main admin
 * has turned the group off, or made it compulsory without allowing this person to turn theirs off.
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

  // The switch shows what really happens at sign-in; while the main admin has locked it, it cannot be changed.
  const locked = Boolean(state?.locked);
  const on = locked ? Boolean(state?.getsCode) : Boolean(state?.enabled);
  let note = null;
  if (state?.lockReason === "required") {
    note = "The main admin has made two-step verification compulsory for your account, so you can't turn it off.";
  } else if (state?.lockReason === "off") {
    note = "The main admin has turned two-step verification off for your group, so no code is asked right now.";
  } else if (state?.mode === "required" && state?.allowedToDisable) {
    note = "Two-step verification is compulsory, but the main admin has allowed you to turn yours off.";
  }

  return (
    <div className="w-full mt-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm font-inter" data-testid="my-two-factor">
      <h2 className="text-lg font-semibold text-gray-900">My sign-in security</h2>
      <div className="flex items-start justify-between gap-4 py-4">
        <div className="text-sm text-gray-700">
          <p className="font-medium text-gray-900">Two-step verification for my account</p>
          <p className="mt-1 text-gray-500">
            When on, you enter a code sent to your email when you sign in on a new device.
          </p>
          {note ? <p className="mt-1 text-amber-700" data-testid="my-two-factor-note">{note}</p> : null}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Two-step verification for my account"
          disabled={!state || saving || locked}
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
