"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/utilities/StatusErrorHandler";

/**
 * Main admin only: two-step verification (emailed code at sign-in on a new device), per group.
 *   Off        – nobody in the group gets a code
 *   On         – everyone gets a code; each person may turn theirs off in their Profile
 *   Compulsory – everyone must use it; only people allowed below may turn theirs off
 * The main admin's own code is their own switch ("My sign-in security"). Suppliers never use it.
 * Backed by api/v1/admin/security-settings and api/v1/admin/security-settings/two-factor-users.
 */
const GROUPS = [
  { key: "staffMode", group: "staff", title: "Admins and staff", text: "Sub-admins and admin employees." },
  { key: "partnerMode", group: "partner", title: "Local partners", text: "Local partners and their employees." },
];
const MODES = [
  { value: "off", label: "Off", help: "Nobody in this group gets a code." },
  { value: "on", label: "On", help: "Everyone gets a code. Each person may turn theirs off in their Profile." },
  { value: "required", label: "Compulsory", help: "Everyone must use the code. Only people you allow below may turn theirs off." },
];
const CONFIRM = {
  off: "Turn two-step verification off for this group? Nobody in it will get a sign-in code.",
  required: "Make two-step verification compulsory for this group? People who turned theirs off will get a code again, unless you allow them below.",
};

export default function SecuritySettings() {
  const [settings, setSettings] = useState(null);
  const [people, setPeople] = useState(null);
  const [saving, setSaving] = useState("");

  const loadPeople = useCallback(() => {
    api
      .get("api/v1/admin/security-settings/two-factor-users")
      .then((res) => {
        setPeople(res?.data?.data?.people || []);
        if (res?.data?.data?.settings) setSettings(res.data.data.settings);
      })
      .catch(() => setPeople(null));
  }, []);

  useEffect(() => {
    api
      .get("api/v1/admin/security-settings")
      .then((res) => setSettings(res?.data?.data || null))
      .catch(() => setSettings(null));
    loadPeople();
  }, [loadPeople]);

  const setMode = async (key, mode) => {
    if (!settings || saving || settings[key] === mode) return;
    if (CONFIRM[mode] && !window.confirm(CONFIRM[mode])) return;
    setSaving(key);
    try {
      const res = await api.patch("api/v1/admin/security-settings", { [key]: mode });
      setSettings(res?.data?.data || settings);
      loadPeople();
    } catch {
      // The API client already shows the error.
    } finally {
      setSaving("");
    }
  };

  const setMayDisable = async (person, mayDisable) => {
    const id = `${person.type}-${person.id}`;
    if (saving) return;
    setSaving(id);
    try {
      await api.patch("api/v1/admin/security-settings/two-factor-users", { type: person.type, id: person.id, mayDisable });
      loadPeople();
    } catch {
      // The API client already shows the error.
    } finally {
      setSaving("");
    }
  };

  return (
    <div className="w-full mt-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm font-inter" data-testid="security-settings">
      <h2 className="text-lg font-semibold text-gray-900">Security</h2>
      <p className="mt-1 text-sm text-gray-500">
        Two-step verification: a code sent to the person&rsquo;s email when they sign in on a new device.
      </p>
      <div className="mt-2 divide-y">
        {GROUPS.map((g) => {
          const current = settings?.[g.key];
          const help = MODES.find((m) => m.value === current)?.help;
          const groupPeople = (people || []).filter((p) => p.group === g.group);
          return (
            <div key={g.key} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-sm">
                  <p className="font-medium text-gray-900">{g.title}</p>
                  <p className="mt-1 text-gray-500">{g.text}</p>
                </div>
                <div role="radiogroup" aria-label={`Two-step verification for ${g.title}`} className="inline-flex overflow-hidden rounded-md border border-gray-300">
                  {MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={current === m.value}
                      disabled={!settings || Boolean(saving)}
                      onClick={() => setMode(g.key, m.value)}
                      className={`px-3 py-1.5 text-sm disabled:opacity-60 ${
                        current === m.value ? "bg-theme text-white" : "bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              {help ? <p className="mt-2 text-sm text-gray-600">{help}</p> : null}
              {people ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs uppercase text-gray-500">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Name</th>
                        <th className="py-2 pr-3 font-medium">Type</th>
                        <th className="py-2 pr-3 font-medium">Own switch</th>
                        <th className="py-2 pr-3 font-medium">Gets a code</th>
                        <th className="py-2 font-medium">May turn own off (compulsory)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {groupPeople.map((p) => (
                        <tr key={`${p.type}-${p.id}`} className={p.active ? "" : "text-gray-400"}>
                          <td className="py-2 pr-3">
                            {p.name || "—"}
                            <span className="block text-xs text-gray-500">{p.email}</span>
                          </td>
                          <td className="py-2 pr-3">{p.typeLabel}{p.active ? "" : " (blocked)"}</td>
                          <td className="py-2 pr-3">{p.enabled ? "On" : "Off"}</td>
                          <td className="py-2 pr-3">{p.getsCode ? "Yes" : "No"}</td>
                          <td className="py-2">
                            <input
                              type="checkbox"
                              checked={Boolean(p.mayDisable)}
                              disabled={Boolean(saving)}
                              onChange={(e) => setMayDisable(p, e.target.checked)}
                              aria-label={`Allow ${p.name || p.email} to turn off their own two-step verification`}
                              className="h-4 w-4 accent-[#86644c]"
                            />
                          </td>
                        </tr>
                      ))}
                      {!groupPeople.length ? (
                        <tr>
                          <td colSpan={5} className="py-2 text-gray-500">Nobody in this group.</td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-500">
        Your own code is set in &ldquo;My sign-in security&rdquo; above. A device trusted with &ldquo;Remember this device&rdquo; skips the code for 30 days. Suppliers sign in with a password only.
      </p>
      {!settings ? <p className="mt-2 text-xs text-gray-400">Loading…</p> : null}
    </div>
  );
}
