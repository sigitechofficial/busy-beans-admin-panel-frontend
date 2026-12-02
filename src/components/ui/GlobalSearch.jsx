"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { MdSearch } from "react-icons/md";
import { IoClose } from "react-icons/io5";
import api from "@/utilities/StatusErrorHandler";

/**
 * Global search: a "Search everything" button in the sidebar and Ctrl/Cmd + K anywhere open a
 * palette that searches customers, orders, partner orders, local partners, suppliers, leads and
 * products at once (GET /api/v1/admin/global-search). The backend limits results to what the
 * signed-in account may see; this component only decides where each result links to.
 */

const GROUPS = [
  { key: "customers", label: "Customers" },
  { key: "orders", label: "Orders & invoices" },
  { key: "partnerOrders", label: "Partner orders" },
  { key: "partners", label: "Local partners" },
  { key: "suppliers", label: "Suppliers" },
  { key: "leads", label: "Leads" },
  { key: "products", label: "Products" },
];

const money = (v) => (v === null || v === undefined || v === "" ? "" : `$${Number(v).toFixed(2)}`);
const dateOf = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { dateStyle: "medium" });
};
const joined = (...parts) => parts.filter(Boolean).join(" · ");

/** Title, detail line and link for one result. */
function describe(group, r, userType) {
  const supplier = userType === "supplier";
  switch (group) {
    case "customers":
      return {
        title: `#${r.id} ${r.companyName || r.name || ""}`,
        detail: joined(r.companyName ? r.name : "", r.email, r.phoneNumber, r.partnerName ? `Partner: ${r.partnerName}` : ""),
        href: `/customers/${r.id}`,
      };
    case "orders":
      return {
        title: `Order #${r.id}${r.invoiceNumber ? ` · ${r.invoiceNumber}` : ""}`,
        detail: joined(r.companyName || r.customerName, money(r.totalBill), r.paymentStatus === "done" ? "Paid" : "Unpaid", dateOf(r.createdAt), r.poNumber ? `PO ${r.poNumber}` : ""),
        href: supplier ? `/supplier/order-detail/${r.id}` : `/orders/detail/${r.id}`,
      };
    case "partnerOrders":
      return {
        title: `Partner order #${r.id}${r.invoiceNumber ? ` · ${r.invoiceNumber}` : ""}`,
        detail: joined(r.partnerName, money(r.totalBill), r.paymentStatus === "done" ? "Paid" : "Unpaid", dateOf(r.createdAt)),
        href: `/orders/partnerOrders/detail/${r.id}`,
      };
    case "partners":
      return { title: `#${r.id} ${r.name}`, detail: joined(r.email, r.phoneNumber, joined(r.city, r.state)), href: `/sale-representative/details/${r.id}` };
    case "suppliers":
      return { title: `#${r.id} ${r.name}`, detail: joined(r.email, r.phoneNumber, joined(r.city, r.state)), href: `/suppliers/details/${r.id}` };
    case "leads":
      return { title: `#${r.id} ${r.company || r.contactName || "Lead"}`, detail: joined(r.contactName, r.contactEmail, r.contactPhone, r.status), href: `/leads/${r.id}` };
    case "products":
      return { title: r.name, detail: joined(r.sku || r.productCode, money(r.price)), href: `/inventory` };
    default:
      return null;
  }
}

export default function GlobalSearch({ userType }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState({});
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const requestId = useRef(0);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setGroups({});
    setActive(0);
  }, []);

  // Ctrl/Cmd + K opens it anywhere; Escape closes.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === "Escape") {
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const q = query.trim();
    if (q.length < 2) {
      setGroups({});
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("api/v1/admin/global-search", { params: { q } });
        if (id === requestId.current) {
          setGroups(res?.data?.data?.groups || {});
          setActive(0);
        }
      } catch {
        if (id === requestId.current) setGroups({});
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open]);

  // Flat list in display order, for keyboard navigation.
  const items = useMemo(
    () =>
      GROUPS.flatMap(({ key, label }) =>
        (groups[key] || []).map((row) => ({ group: key, label, ...describe(key, row, userType), key: `${key}-${row.id}` })),
      ).filter((i) => i.href),
    [groups, userType],
  );

  const go = (item) => {
    if (!item) return;
    close();
    router.push(item.href);
  };

  const onInputKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[active]);
    }
  };

  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
  let index = -1;

  return (
    <>
      <div className="px-3 pt-3 md:px-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-testid="global-search-open"
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-gray-300 bg-white px-2.5 text-left text-sm font-inter text-gray-500 hover:border-black"
        >
          <MdSearch size={18} className="text-gray-500" aria-hidden="true" />
          <span className="flex-1 truncate">Search customers, orders…</span>
          <kbd className="rounded border border-gray-200 bg-gray-50 px-1.5 text-[11px] text-gray-500">{isMac ? "⌘K" : "Ctrl K"}</kbd>
        </button>
      </div>

      {open && typeof document !== "undefined" ? createPortal(
        // Portal: the sidebar is CSS-transformed, which would trap a fixed overlay inside it.
        <div className="fixed inset-0 z-[1000] flex items-start justify-center bg-black/40 px-3 pt-[10vh]" onMouseDown={close}>
          <div
            role="dialog"
            aria-label="Global search"
            className="w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b px-4">
              <MdSearch size={22} className="text-gray-400" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                placeholder="Customer, company, email, phone, order #, invoice no, PO, partner, supplier, lead, product…"
                aria-label="Search everything"
                data-testid="global-search-input"
                className="h-14 w-full bg-transparent font-inter text-base outline-none placeholder:text-gray-400"
              />
              <button type="button" onClick={close} aria-label="Close search" className="rounded p-1 text-gray-500 hover:bg-gray-100">
                <IoClose size={20} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto py-2 font-inter">
              {query.trim().length < 2 ? (
                <p className="px-4 py-6 text-center text-sm text-gray-500">Type at least 2 characters.</p>
              ) : loading && !items.length ? (
                <p className="px-4 py-6 text-center text-sm text-gray-500">Searching…</p>
              ) : !items.length ? (
                <p className="px-4 py-6 text-center text-sm text-gray-500">No results for &ldquo;{query.trim()}&rdquo;.</p>
              ) : (
                GROUPS.filter(({ key }) => (groups[key] || []).length).map(({ key, label }) => (
                  <div key={key} className="pb-1">
                    <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</p>
                    <ul>
                      {items
                        .filter((i) => i.group === key)
                        .map((item) => {
                          index += 1;
                          const mine = index;
                          return (
                            <li key={item.key}>
                              <button
                                type="button"
                                onMouseEnter={() => setActive(mine)}
                                onClick={() => go(item)}
                                className={`block w-full px-4 py-2 text-left ${mine === active ? "bg-gray-100" : ""}`}
                              >
                                <span className="block text-sm font-semibold text-gray-900">{item.title}</span>
                                {item.detail ? <span className="block truncate text-xs text-gray-500">{item.detail}</span> : null}
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-4 border-t px-4 py-2 text-[11px] text-gray-400">
              <span>↑ ↓ to move</span>
              <span>Enter to open</span>
              <span>Esc to close</span>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
