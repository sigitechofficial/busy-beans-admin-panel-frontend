"use client";
import React from "react";

/** Status badges for a tracked machine (flags computed by the backend). */
const pill = "px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap";

export default function MachineBadges({ machine }) {
  const b = machine?.badges || {};
  return (
    <div className="flex flex-wrap gap-1">
      {machine?.status === "returned" ? (
        <span className={`${pill} bg-gray-100 text-gray-700`}>Returned</span>
      ) : (
        <span className={`${pill} bg-green-100 text-green-700`}>Installed</span>
      )}
      {b.serviceOverdue ? (
        <span className={`${pill} bg-red-100 text-red-700`}>Service overdue</span>
      ) : b.serviceDue ? (
        <span className={`${pill} bg-orange-100 text-orange-700`}>Service due</span>
      ) : null}
      {b.warrantyEnding && <span className={`${pill} bg-yellow-100 text-yellow-800`}>Warranty ending</span>}
      {b.lowUsage && <span className={`${pill} bg-purple-100 text-purple-700`}>Low usage</span>}
    </div>
  );
}

export const fmtDate = (d) => {
  if (!d) return "-";
  const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  return Number.isNaN(dt.getTime())
    ? "-"
    : dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

export const usageText = (u) =>
  u ? `${u.recentOrders} order${u.recentOrders === 1 ? "" : "s"} in ${u.windowDays} days · last ${fmtDate(u.lastOrderDate)}` : "-";

export const money = (n) =>
  `$${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
