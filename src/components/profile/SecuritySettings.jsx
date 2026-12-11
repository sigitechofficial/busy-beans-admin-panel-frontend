"use client";

import { useEffect, useState } from "react";
import api from "@/utilities/StatusErrorHandler";

/**
 * Main admin only: two-step verification (emailed code at sign-in on a new device) for HQ staff and
 * for local partners. Suppliers never use it. Backed by GET/PATCH api/v1/admin/security-settings.
 */
const SWITCHES = [
  {
    key: "staffTwoFactor",
    title: "Two-step verification for admins and staff",
    text: "The main admin, sub-admins and admin employees enter a code sent to their email when they sign in on a new device.",
    offWarning: "Turn off two-step verification for admins, sub-admins and admin employees? They will sign in with a password only.",
  },
  {
    key: "partnerTwoFactor",
    title: "Two-step verification for local partners",
    text: "Local partners and their employees enter a code sent to their email when they sign in on a new device.",
    offWarning: "Turn off two-step verification for local partners? They will sign in with a password only.",
  },
];

export default function SecuritySettings() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState("");
  const [offPeople, setOffPeople] = useState(null);

  useEffect(() => {
    api
      .get("api/v1/admin/security-settings")
      .then((res) => setSettings(res?.data?.data || null))
      .catch(() => setSettings(null));
    api
      .get("api/v1/admin/security-settings/two-factor-off")
      .then((res) => setOffPeople(res?.data?.data?.people || []))
      .catch(() => setOffPeople(null));
  }, []);

  const toggle = async (key, offWarning) => {
    if (!settings || saving) return;
    const next = !settings[key];
    if (!next && !window.confirm(offWarning)) return;
    setSaving(key);
    try {
      const res = await api.patch("api/v1/admin/security-settings", { [key]: next });
      setSettings(res?.data?.data || settings);
    } catch {
      // The API client already shows the error.
    } finally {
      setSaving("");
    }
  };

  return (
    <div className="w-full mt-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm font-inter" data-testid="security-settings">
      <h2 className="text-lg font-semibold text-gray-900">Security</h2>
      <div className="mt-2 divide-y">
        {SWITCHES.map((s) => {
          const on = Boolean(settings?.[s.key]);
          return (
            <div key={s.key} className="flex items-start justify-between gap-4 py-4">
              <div className="text-sm text-gray-700">
                <p className="font-medium text-gray-900">{s.title}</p>
                <p className="mt-1 text-gray-500">{s.text}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={s.title}
                disabled={!settings || Boolean(saving)}
                onClick={() => toggle(s.key, s.offWarning)}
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
          );
        })}
      </div>
      <p className="text-xs text-gray-500">
        A device trusted with &ldquo;Remember this device&rdquo; skips the code for 30 days. Suppliers sign in with a password only.
      </p>
      {!settings ? <p className="mt-2 text-xs text-gray-400">Loading…</p> : null}
      {offPeople ? (
        <div className="mt-4 border-t pt-4 text-sm" data-testid="two-factor-off-list">
          <p className="font-medium text-gray-900">People who turned off their own two-step verification</p>
          {offPeople.length ? (
            <ul className="mt-2 space-y-1 text-gray-700">
              {offPeople.map((p) => (
                <li key={`${p.type}-${p.id}`}>
                  {p.name || "—"} <span className="text-gray-500">({p.type}, {p.email})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-gray-500">Nobody. Everyone gets a code at sign-in.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
