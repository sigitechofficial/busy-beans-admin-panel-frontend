"use client";
import React, { useState } from "react";
import GetAPI from "@/utilities/GetAPI";
import { hasPermission } from "@/utilities/Permission";
import MachineForm from "./MachineForm";
import MachineBadges, { fmtDate, usageText, money } from "./MachineBadges";

/**
 * Order detail: coffee machines sold on this order (serial, install, warranty, service, coffee usage).
 * Shown to staff with the "Machine Subscriptions" permission.
 */
export default function OrderMachines({ orderId }) {
  const canView = hasPermission("subscription_view");
  const canEdit = hasPermission("subscription_update") || hasPermission("subscription_create");
  const { data, reFetch, isLoading } = GetAPI(
    canView && orderId ? `api/v1/admin/coffee-machine-units?status=all&orderId=${orderId}` : "",
    "subscription",
  );
  const [form, setForm] = useState({ visible: false, machine: null });
  if (!canView) return null;
  const machines = data?.data?.machines ?? [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Coffee machines</h3>
          <p className="text-xs text-gray-500">Serial, install, warranty and service of machines sold on this order.</p>
        </div>
        {canEdit && (
          <button
            onClick={() => setForm({ visible: true, machine: null })}
            className="px-4 py-2 rounded-lg border border-theme text-theme hover:bg-theme hover:text-white duration-150 text-sm"
          >
            + Track machine
          </button>
        )}
      </div>

      {isLoading && !data ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : machines.length === 0 ? (
        <p className="text-sm text-gray-500">No machine tracked on this order.</p>
      ) : (
        <div className="space-y-3">
          {machines.map((m) => (
            <div key={m.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {m.modelName}
                    {m.serialNumber ? <span className="font-normal text-gray-600"> · Serial {m.serialNumber}</span> : null}
                  </p>
                  <MachineBadges machine={m} />
                </div>
                {canEdit && (
                  <button
                    onClick={() => setForm({ visible: true, machine: m })}
                    className="text-sm text-theme underline"
                  >
                    Edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-sm">
                <div><p className="text-xs text-gray-500">Installed</p><p>{fmtDate(m.installDate)}</p></div>
                <div><p className="text-xs text-gray-500">Warranty ends</p><p>{fmtDate(m.warrantyEndDate)}</p></div>
                <div><p className="text-xs text-gray-500">Last service</p><p>{fmtDate(m.lastServiceDate)}</p></div>
                <div><p className="text-xs text-gray-500">Next service</p><p>{fmtDate(m.nextServiceDate)}</p></div>
                {m.status === "returned" && (
                  <div><p className="text-xs text-gray-500">Returned</p><p>{fmtDate(m.returnedDate)}</p></div>
                )}
                {m.revenue && (
                  <>
                    <div>
                      <p className="text-xs text-gray-500">Machine sale</p>
                      <p>{money(m.revenue.machineSale)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Coffee sales since</p>
                      <p>
                        {money(m.revenue.coffeeSales)}{" "}
                        <span className="text-xs text-gray-500">({m.revenue.coffeeOrders} orders)</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Coffee per month</p>
                      <p>{money(m.revenue.coffeePerMonth)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Total revenue</p>
                      <p className="font-semibold">{money(m.revenue.totalRevenue)}</p>
                    </div>
                  </>
                )}
                <div className="col-span-2 md:col-span-4">
                  <p className="text-xs text-gray-500">Coffee usage (this customer)</p>
                  <p>{usageText(m.usage)}</p>
                </div>
                {m.installAddress && (
                  <div className="col-span-2 md:col-span-4">
                    <p className="text-xs text-gray-500">Install address</p>
                    <p>{m.installAddress}</p>
                  </div>
                )}
                {m.notes && (
                  <div className="col-span-2 md:col-span-4">
                    <p className="text-xs text-gray-500">Notes</p>
                    <p className="whitespace-pre-wrap">{m.notes}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <MachineForm
        visible={form.visible}
        machine={form.machine}
        orderId={orderId}
        onHide={() => setForm({ visible: false, machine: null })}
        onSaved={() => reFetch()}
      />
    </div>
  );
}
