"use client";

import { useState } from "react";
import Link from "next/link";
import { CiMenuBurger } from "react-icons/ci";
import { Dialog } from "primereact/dialog";
import MyDataTable from "@/components/ui/MyDataTable";
import Loader from "@/components/ui/Loader";
import GetAPI from "@/utilities/GetAPI";
import { DeleteAPI } from "@/utilities/DeleteAPI";
import { useDataContext } from "@/utilities/DataContext";
import { hasPermission } from "@/utilities/Permission";
import { error_toaster } from "@/utilities/Toaster";
import MachineForm from "@/components/machines/MachineForm";
import MachineBadges, { fmtDate, usageText, money } from "@/components/machines/MachineBadges";

/**
 * Machines: every coffee machine placed at a customer (serial, order, install, warranty, service,
 * coffee usage), plus past machine orders that are not tracked yet.
 * API: api/v1/admin/coffee-machine-units (Machine Subscriptions permission).
 */
const FILTERS = [
  { key: "", label: "All machines", count: (s) => s.total },
  { key: "service", label: "Service due", count: (s) => s.serviceDue },
  { key: "warranty", label: "Warranty ending (30 days)", count: (s) => s.warrantyEnding },
  { key: "lowUsage", label: "Low usage (no order 30 days)", count: (s) => s.lowUsage },
];

export default function MachinesPage() {
  const { toggle, setToggle } = useDataContext();
  const canEdit = hasPermission("subscription_update") || hasPermission("subscription_create");
  const canDelete = hasPermission("subscription_delete");
  const [status, setStatus] = useState("installed");
  const [due, setDue] = useState("");
  const { data, reFetch } = GetAPI(
    `api/v1/admin/coffee-machine-units?status=${status}${due ? `&due=${due}` : ""}`,
    "subscription",
  );
  const { data: reportData, reFetch: reFetchReport } = GetAPI("api/v1/admin/coffee-machine-units/report", "subscription");
  const { data: sugData, reFetch: reFetchSug } = GetAPI("api/v1/admin/coffee-machine-units/suggestions", "subscription");
  const [form, setForm] = useState({ visible: false, machine: null, orderId: null });
  const [toDelete, setToDelete] = useState(null);

  const machines = data?.data?.machines ?? [];
  const summary = data?.data?.summary ?? { total: 0, serviceDue: 0, warrantyEnding: 0, lowUsage: 0 };
  const suggestions = (sugData?.data?.suggestions ?? []).filter((s) => !s.tracked);

  const refresh = () => {
    reFetch();
    reFetchSug();
    reFetchReport();
  };
  const reportModels = reportData?.data?.models ?? [];
  const reportTotals = reportData?.data?.totals;

  const remove = async () => {
    if (!toDelete) return;
    try {
      await DeleteAPI(`api/v1/admin/coffee-machine-units/${toDelete.id}`, "subscription");
      setToDelete(null);
      refresh();
    } catch (err) {
      error_toaster(err?.normalizedMessage || "Could not remove the machine.");
    }
  };

  const columns = [
    { field: "customer", header: "Customer" },
    { field: "model", header: "Machine" },
    { field: "serial", header: "Serial" },
    { field: "order", header: "Order" },
    { field: "installed", header: "Installed" },
    { field: "warranty", header: "Warranty ends" },
    { field: "nextService", header: "Next service" },
    { field: "machineSale", header: "Machine sale" },
    { field: "coffeeSales", header: "Coffee sales since" },
    { field: "totalRevenue", header: "Total revenue" },
    { field: "usage", header: "Coffee usage" },
    { field: "badges", header: "Status" },
    { field: "action", header: "Action" },
  ];

  const rows = machines.map((m) => ({
    id: m.id,
    customer: (
      <div>
        <p className="font-medium">{m.customer?.companyName || m.customer?.name || "-"}</p>
        <p className="text-xs text-gray-500">{m.customer?.email}</p>
      </div>
    ),
    model: m.modelName,
    serial: m.serialNumber || "-",
    order: m.orderId ? (
      <Link className="text-theme underline" href={`/orders/detail/${m.orderId}`}>
        #{m.orderId}
      </Link>
    ) : (
      "-"
    ),
    installed: fmtDate(m.installDate),
    warranty: fmtDate(m.warrantyEndDate),
    nextService: fmtDate(m.nextServiceDate),
    machineSale:
      m.revenue?.machineSaleSource === "none" ? (
        <span className="text-xs text-gray-500">Not found, set it in Edit</span>
      ) : (
        money(m.revenue?.machineSale)
      ),
    coffeeSales: (
      <div>
        <p>{money(m.revenue?.coffeeSales)}</p>
        <p className="text-xs text-gray-500">
          {m.revenue?.coffeeOrders ?? 0} orders · {money(m.revenue?.coffeePerMonth)}/mo
        </p>
      </div>
    ),
    totalRevenue: <span className="font-semibold">{money(m.revenue?.totalRevenue)}</span>,
    usage: <span className="text-xs">{usageText(m.usage)}</span>,
    badges: <MachineBadges machine={m} />,
    action: (
      <div className="flex gap-2">
        {canEdit && (
          <button
            onClick={() => setForm({ visible: true, machine: m, orderId: null })}
            className="border border-theme rounded-md px-3 py-1 text-theme hover:bg-theme hover:text-white text-sm"
          >
            Edit
          </button>
        )}
        {canDelete && (
          <button
            onClick={() => setToDelete(m)}
            className="border border-red-400 rounded-md px-3 py-1 text-red-500 hover:bg-red-400 hover:text-white text-sm"
          >
            Remove
          </button>
        )}
      </div>
    ),
  }));

  if (!data) return <Loader />;

  return (
    <div className="w-full">
      <div className="w-full md:w-[calc(100%-240px)] lg:w-[calc(100%-288px)] bg-white z-10 flex items-center justify-between h-[70px] 2xl:h-[94px] border-b px-6 2xl:px-12 fixed">
        <div className="flex items-center gap-2">
          <p onClick={() => setToggle(!toggle)} className="cursor-pointer md:hidden">
            <CiMenuBurger size={20} />
          </p>
          <h2 className="text-xl font-semibold">Machines</h2>
        </div>
        {canEdit && (
          <button
            onClick={() => setForm({ visible: true, machine: null, orderId: null })}
            className="px-5 py-2 rounded-lg bg-theme text-white border border-theme text-sm"
          >
            + Track machine
          </button>
        )}
      </div>

      <div className="space-y-8 pb-6 pt-28 2xl:pt-32 px-6 2xl:px-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {FILTERS.map((f) => (
            <button
              key={f.key || "all"}
              onClick={() => setDue(f.key)}
              className={`text-left p-5 space-y-3 font-inter font-medium bg-themeTab border rounded-xl shadow-tabShadow ${
                due === f.key ? "border-theme ring-1 ring-theme" : "border-tabBorderColor"
              }`}
            >
              <p className="text-base">{f.label}</p>
              <p className="text-2xl">{f.count(summary)}</p>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-600">Show</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="installed">Installed at customers</option>
            <option value="returned">Returned</option>
            <option value="all">All</option>
          </select>
        </div>

        <MyDataTable columns={columns} data={rows} placeholder="Search ..." pagination search />

        {reportModels.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
            <div>
              <h3 className="text-lg font-semibold">Revenue by machine model</h3>
              <p className="text-xs text-gray-500">
                Money in from each model: the machine sale plus the coffee its customers bought after it (installed and
                returned machines). Revenue only: machine and coffee costs are not in the system, so this is not profit.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3">Machines</th>
                    <th className="py-2 pr-3">Machine sales</th>
                    <th className="py-2 pr-3">Avg machine price</th>
                    <th className="py-2 pr-3">Coffee sales after</th>
                    <th className="py-2 pr-3">Avg coffee / machine / month</th>
                    <th className="py-2 pr-3">Total revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {reportModels.map((r) => (
                    <tr key={`${r.coffeeMachineId || r.model}`} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{r.model}</td>
                      <td className="py-2 pr-3">
                        {r.machines}
                        {r.returned ? <span className="text-xs text-gray-500"> ({r.returned} returned)</span> : null}
                      </td>
                      <td className="py-2 pr-3">{money(r.machineSales)}</td>
                      <td className="py-2 pr-3">{money(r.avgMachineSale)}</td>
                      <td className="py-2 pr-3">{money(r.coffeeSales)}</td>
                      <td className="py-2 pr-3">{money(r.avgCoffeePerMonth)}</td>
                      <td className="py-2 pr-3 font-semibold">{money(r.totalRevenue)}</td>
                    </tr>
                  ))}
                  {reportTotals && (
                    <tr className="font-semibold bg-gray-50">
                      <td className="py-2 pr-3">Total</td>
                      <td className="py-2 pr-3">{reportTotals.machines}</td>
                      <td className="py-2 pr-3">{money(reportTotals.machineSales)}</td>
                      <td className="py-2 pr-3" />
                      <td className="py-2 pr-3">{money(reportTotals.coffeeSales)}</td>
                      <td className="py-2 pr-3" />
                      <td className="py-2 pr-3">{money(reportTotals.totalRevenue)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {canEdit && suggestions.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
            <div>
              <h3 className="text-lg font-semibold">Machine orders not tracked yet ({suggestions.length})</h3>
              <p className="text-xs text-gray-500">
                Past orders with a machine line. Click Track to add the machine&apos;s serial, install and service details.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Lines</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((s) => (
                    <tr key={s.orderId} className="border-b last:border-0 align-top">
                      <td className="py-2 pr-3">
                        <Link className="text-theme underline" href={`/orders/detail/${s.orderId}`}>
                          #{s.orderId}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(s.orderDate)}</td>
                      <td className="py-2 pr-3">{s.customer?.companyName || s.customer?.name || s.customer?.email || "-"}</td>
                      <td className="py-2 pr-3">{s.lines}</td>
                      <td className="py-2 pr-3">${Number(s.totalBill || 0).toFixed(2)}</td>
                      <td className="py-2">
                        <button
                          onClick={() => setForm({ visible: true, machine: null, orderId: s.orderId })}
                          className="border border-theme rounded-md px-3 py-1 text-theme hover:bg-theme hover:text-white"
                        >
                          Track
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <MachineForm
        visible={form.visible}
        machine={form.machine}
        orderId={form.orderId}
        onHide={() => setForm({ visible: false, machine: null, orderId: null })}
        onSaved={refresh}
      />

      <Dialog
        header="Remove machine"
        visible={Boolean(toDelete)}
        onHide={() => setToDelete(null)}
        className="w-[90%] max-w-[460px] font-nunito"
      >
        <p className="text-gray-700 py-3">
          Remove {toDelete?.modelName}
          {toDelete?.serialNumber ? ` (serial ${toDelete.serialNumber})` : ""} from tracking? Use this only for a
          mistaken entry. For a machine that came back, edit it and set the status to Returned.
        </p>
        <div className="flex justify-end gap-3">
          <button onClick={() => setToDelete(null)} className="px-4 py-2 border border-gray-300 rounded-lg">
            Cancel
          </button>
          <button onClick={remove} className="px-4 py-2 bg-red-500 text-white rounded-lg">
            Remove
          </button>
        </div>
      </Dialog>
    </div>
  );
}
