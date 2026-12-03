"use client";

import { useEffect, useState } from "react";
import api from "@/utilities/StatusErrorHandler";

/**
 * Main admin only: two-step verification (emailed code) for local partners and their employees.
 * HQ staff always use it; suppliers never. Backed by GET/PATCH api/v1/admin/security-settings.
 */
export default function SecuritySettings() {
  const [partnerTwoFactor, setPartnerTwoFactor] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get("api/v1/admin/security-settings")
      .then((res) => setPartnerTwoFactor(Boolean(res?.data?.data?.partnerTwoFactor)))
      .catch(() => setPartnerTwoFactor(null));
  }, []);

  const toggle = async () => {
    if (partnerTwoFactor === null || saving) return;
    const next = !partnerTwoFactor;
    if (!next && !window.confirm("Turn off two-step verification for local partners? They will sign in with a password only.")) {
      return;
    }
    setSaving(true);
    try {
      const res = await api.patch("api/v1/admin/security-settings", { partnerTwoFactor: next });
      setPartnerTwoFactor(Boolean(res?.data?.data?.partnerTwoFactor));
    } catch {
      // The API client already shows the error.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full mt-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm font-inter" data-testid="security-settings">
      <h2 className="text-lg font-semibold text-gray-900">Security</h2>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="text-sm text-gray-700">
          <p className="font-medium text-gray-900">Two-step verification for local partners</p>
          <p className="mt-1 text-gray-500">
            Local partners and their employees enter a code sent to their email when they sign in on a new device
            (a trusted device skips it for 30 days). Admins, sub-admins and admin employees always use it; suppliers do not.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(partnerTwoFactor)}
          aria-label="Two-step verification for local partners"
          disabled={partnerTwoFactor === null || saving}
          onClick={toggle}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
            partnerTwoFactor ? "bg-theme" : "bg-gray-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              partnerTwoFactor ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {partnerTwoFactor === null ? <p className="mt-3 text-xs text-gray-400">Loading…</p> : null}
    </div>
  );
}
