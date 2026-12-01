"use client";
import React, { useEffect, useState } from "react";
import { Dialog } from "primereact/dialog";
import { useRouter } from "next/navigation";
import api from "@/utilities/StatusErrorHandler";

/**
 * Merge this (duplicate) customer into another customer that is kept. Main admin only; the backend
 * enforces it too. Steps: find the account to keep → review what moves → confirm.
 */
const COUNT_LABELS = {
  orders: "Orders (with invoices)",
  unpaidInvoices: "…of which unpaid invoices",
  addresses: "Shipping addresses",
  billingAddresses: "Billing addresses",
  recurringOrders: "Recurring orders",
  discounts: "Discounts",
  subscriptions: "Machine subscriptions",
  checkoutBatches: "Checkout batches",
  leads: "Leads",
  machineQueries: "Machine queries",
};

function CustomerCard({ title, tone, customer }) {
  if (!customer) return null;
  return (
    <div className={`flex-1 rounded-md border p-4 ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className="mt-1 font-semibold text-gray-900">
        #{customer.id} {customer.companyName || customer.name}
      </p>
      {customer.companyName && customer.name ? <p className="text-sm text-gray-700">{customer.name}</p> : null}
      <p className="text-sm text-gray-700 break-all">{customer.email}</p>
      {customer.phoneNumber ? <p className="text-sm text-gray-700">{customer.phoneNumber}</p> : null}
      <p className="mt-1 text-xs text-gray-500">Local partner: {customer.partner?.name || "None (HQ)"}</p>
    </div>
  );
}

export default function MergeCustomerDialog({ visible, onHide, sourceId }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [targetId, setTargetId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [partnerId, setPartnerId] = useState(undefined);
  const [qboDone, setQboDone] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [merging, setMerging] = useState(false);

  const reset = () => {
    setQuery("");
    setResults([]);
    setTargetId(null);
    setPreview(null);
    setPartnerId(undefined);
    setQboDone(false);
    setConfirm("");
  };

  useEffect(() => {
    if (!visible) reset();
  }, [visible]);

  // Search for the account to keep (debounced).
  useEffect(() => {
    if (!visible || targetId) return undefined;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get("api/v1/admin/customer-merge/search", { params: { q, exclude: sourceId } });
        setResults(res?.data?.data?.customers || []);
      } catch {
        // The API client already shows the error.
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, visible, targetId, sourceId]);

  // Preview once the account to keep is chosen.
  useEffect(() => {
    if (!targetId) return;
    let cancelled = false;
    (async () => {
      setLoadingPreview(true);
      try {
        const res = await api.get("api/v1/admin/customer-merge/preview", { params: { sourceId, targetId } });
        if (cancelled) return;
        const data = res?.data?.data;
        setPreview(data);
        setPartnerId(data?.target?.partner?.id ?? null);
      } catch {
        if (!cancelled) setTargetId(null);
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetId, sourceId]);

  const blocked = Boolean(preview?.blockers?.length);
  const needsQbo = Boolean(preview?.quickBooks?.required);
  const confirmWord = preview?.confirmWord || "MERGE";
  const canMerge =
    preview && !blocked && (!needsQbo || qboDone) && confirm.trim().toUpperCase() === confirmWord && !merging;

  const handleMerge = async () => {
    if (!canMerge) return;
    setMerging(true);
    try {
      const body = { sourceId, targetId, confirm: confirm.trim(), quickBooksMerged: qboDone };
      if (preview?.differentPartners) body.salesRepId = partnerId ?? null;
      const res = await api.post("api/v1/admin/customer-merge", body);
      const keptId = res?.data?.data?.targetId || targetId;
      onHide?.();
      router.push(`/customers/${keptId}`);
    } catch {
      // The API client already shows the error.
    } finally {
      setMerging(false);
    }
  };

  const partnerOptions = preview
    ? [preview.target?.partner || null, preview.source?.partner || null]
        .map((p) => ({ id: p?.id ?? null, name: p?.name || "None (HQ)" }))
        .filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i)
    : [];

  return (
    <Dialog
      visible={visible}
      onHide={onHide}
      header="Merge customer"
      style={{ width: "92vw", maxWidth: "780px" }}
      dismissableMask={!merging}
      className="font-nunito"
      footer={
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onHide}
            disabled={merging}
            className="rounded-md border border-gray-300 px-5 py-2 font-medium text-gray-700 transition hover:bg-gray-100"
          >
            Cancel
          </button>
          {preview ? (
            <button
              type="button"
              onClick={handleMerge}
              disabled={!canMerge}
              className={`rounded-md px-5 py-2 font-medium text-white shadow-md transition ${
                canMerge ? "bg-red-600 hover:bg-red-700" : "cursor-not-allowed bg-gray-300"
              }`}
            >
              {merging ? "Merging…" : "Merge customers"}
            </button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-5 text-sm text-gray-800">
        {!targetId ? (
          <div className="space-y-3">
            <p>
              This customer is the <strong>duplicate</strong>. Find the account to <strong>keep</strong>: everything
              from this customer moves there and this account is closed.
            </p>
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company, name, email, phone or customer #"
              className="w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-theme"
            />
            {searching ? <p className="text-gray-500">Searching…</p> : null}
            {!searching && query.trim().length >= 2 && !results.length ? (
              <p className="text-gray-500">No customers found.</p>
            ) : null}
            <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
              {results.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setTargetId(c.id)}
                    className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left hover:bg-gray-50"
                  >
                    <span>
                      <span className="font-semibold">
                        #{c.id} {c.companyName || c.name}
                      </span>
                      <span className="block text-xs text-gray-600 break-all">
                        {[c.name, c.email, c.phoneNumber].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="whitespace-nowrap text-xs text-gray-500">{c.partnerName || "HQ"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : loadingPreview || !preview ? (
          <p className="text-gray-500">Checking both accounts…</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
              <CustomerCard title="Will be merged and closed" tone="border-red-200 bg-red-50" customer={preview.source} />
              <span className="self-center text-2xl text-gray-400">→</span>
              <CustomerCard title="Will be kept" tone="border-green-200 bg-green-50" customer={preview.target} />
            </div>
            <button type="button" onClick={() => reset()} className="text-xs text-blue-600 hover:underline">
              Choose a different account to keep
            </button>

            <div>
              <p className="mb-2 font-semibold">Moves to the kept account</p>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                {Object.entries(COUNT_LABELS)
                  .filter(([key]) => Number(preview.counts?.[key] || 0) > 0 || key === "orders")
                  .map(([key, text]) => (
                    <li key={key} className="flex justify-between border-b border-dashed py-1">
                      <span className={key === "unpaidInvoices" ? "pl-3 text-gray-500" : ""}>{text}</span>
                      <span className="font-semibold">{Number(preview.counts?.[key] || 0)}</span>
                    </li>
                  ))}
              </ul>
              <p className="mt-2 text-xs text-gray-500">
                Invoice numbers, pay links and PDFs stay the same. Past orders keep their local partner and commission.
              </p>
            </div>

            {blocked ? (
              <div className="rounded-md border border-red-300 bg-red-50 p-3 text-red-800">
                {preview.blockers.map((b) => (
                  <p key={b}>{b}</p>
                ))}
              </div>
            ) : null}

            {preview.warnings?.length ? (
              <div className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
                {preview.warnings.map((w) => (
                  <p key={w}>• {w}</p>
                ))}
              </div>
            ) : null}

            {preview.differentPartners && !blocked ? (
              <div>
                <p className="mb-2 font-semibold">Local partner for the merged account (future orders)</p>
                <div className="flex flex-wrap gap-4">
                  {partnerOptions.map((p) => (
                    <label key={String(p.id)} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="radio"
                        name="merge-partner"
                        checked={(partnerId ?? null) === p.id}
                        onChange={() => setPartnerId(p.id)}
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {needsQbo && !blocked ? (
              <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-blue-900">
                <p className="font-semibold">QuickBooks: merge these customers there first</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>In QuickBooks, open the duplicate customer and click Edit.</li>
                  <li>
                    Change its <strong>Display name</strong> to exactly the kept customer&apos;s display name, then Save.
                  </li>
                  <li>QuickBooks asks to merge: choose Yes. This cannot be undone in QuickBooks.</li>
                </ol>
                {preview.quickBooks?.pairs?.length ? (
                  <ul className="text-xs">
                    {preview.quickBooks.pairs.map((p, i) => (
                      <li key={i}>
                        {p.owner === "partner" ? "Partner QuickBooks" : "HQ QuickBooks"}: customer ID{" "}
                        <strong>{p.duplicateQboCustomerId}</strong> → keep <strong>{p.keptQboCustomerId}</strong>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <label className="flex cursor-pointer items-center gap-2 pt-1 font-medium">
                  <input type="checkbox" checked={qboDone} onChange={(e) => setQboDone(e.target.checked)} />
                  I have merged these customers in QuickBooks
                </label>
              </div>
            ) : null}

            {!blocked ? (
              <div>
                <p className="mb-1 font-semibold">
                  Type <span className="font-mono">{confirmWord}</span> to confirm
                </p>
                <input
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder={confirmWord}
                  className="w-48 rounded-md border border-gray-300 px-3 py-2 font-mono outline-none focus:border-theme"
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Dialog>
  );
}
