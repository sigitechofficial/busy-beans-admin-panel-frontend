"use client";
import React, { useEffect, useState } from "react";
import { Dialog } from "primereact/dialog";
import GetAPI from "@/utilities/GetAPI";
import { PostAPI } from "@/utilities/PostAPI";
import { PatchAPI } from "@/utilities/PatchAPI";
import { error_toaster } from "@/utilities/Toaster";

/**
 * Add / edit a tracked machine (physical coffee machine at a customer).
 * API: POST / PATCH api/v1/admin/coffee-machine-units (backend customerMachineController).
 * New machines are added from an order: `orderId` is given (order page) or typed (Machines page).
 */
const EMPTY = {
  orderId: "",
  coffeeMachineId: "",
  serialNumber: "",
  salePrice: "",
  installDate: "",
  installAddress: "",
  warrantyEndDate: "",
  lastServiceDate: "",
  nextServiceDate: "",
  status: "installed",
  returnedDate: "",
  notes: "",
};

const toForm = (m) => ({
  ...EMPTY,
  ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, m?.[k] ?? ""])),
  orderId: m?.orderId ? String(m.orderId) : "",
  coffeeMachineId: m?.coffeeMachineId ? String(m.coffeeMachineId) : "",
  status: m?.status || "installed",
});

const inputCls =
  "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-theme";

function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-gray-500">{hint}</span> : null}
    </label>
  );
}

export default function MachineForm({ visible, onHide, machine, orderId, onSaved }) {
  const isEdit = Boolean(machine?.id);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const { data: catalogData } = GetAPI(visible ? "api/v1/admin/coffee-machine" : "", "subscription");
  const models = (catalogData?.data?.data ?? []).filter(
    (m) => !m.deleted || String(m.id) === String(machine?.coffeeMachineId),
  );

  useEffect(() => {
    if (!visible) return;
    setForm(isEdit ? toForm(machine) : { ...EMPTY, orderId: orderId ? String(orderId) : "" });
  }, [visible, isEdit, machine, orderId]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!isEdit && !form.orderId) return error_toaster("Enter the order number.");
    if (!form.coffeeMachineId && !machine?.modelName) return error_toaster("Pick the machine model.");
    const payload = {
      coffeeMachineId: form.coffeeMachineId ? Number(form.coffeeMachineId) : undefined,
      serialNumber: form.serialNumber,
      salePrice: form.salePrice === "" || form.salePrice === null ? null : Number(form.salePrice),
      installDate: form.installDate || null,
      installAddress: form.installAddress,
      lastServiceDate: form.lastServiceDate || null,
      nextServiceDate: form.nextServiceDate || null,
      status: form.status,
      returnedDate: form.status === "returned" ? form.returnedDate || null : null,
      notes: form.notes,
    };
    // Empty warranty on a new machine: the server sets install date + 12 months.
    if (isEdit || form.warrantyEndDate) payload.warrantyEndDate = form.warrantyEndDate || null;
    if (!isEdit) payload.orderId = Number(String(form.orderId).replace(/\D/g, ""));
    if (!payload.coffeeMachineId) delete payload.coffeeMachineId;

    setSaving(true);
    try {
      const res = isEdit
        ? await PatchAPI(`api/v1/admin/coffee-machine-units/${machine.id}`, payload, "subscription")
        : await PostAPI("api/v1/admin/coffee-machine-units", payload, "subscription");
      if (res?.data?.status === "success") {
        onSaved?.(res.data.data?.machine);
        onHide();
      }
    } catch (err) {
      error_toaster(err?.normalizedMessage || err?.response?.data?.message || "Could not save the machine.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      header={isEdit ? "Edit machine" : "Track a machine"}
      visible={visible}
      onHide={onHide}
      className="w-[95%] max-w-[720px] font-nunito"
    >
      <form onSubmit={submit} className="space-y-4 pt-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {!isEdit && (
            <Field label="Order number" hint="The order that sold this machine. The customer comes from the order.">
              <input
                className={inputCls}
                value={form.orderId}
                onChange={set("orderId")}
                disabled={Boolean(orderId)}
                placeholder="e.g. 2342"
                inputMode="numeric"
              />
            </Field>
          )}
          <Field label="Machine model">
            <select className={inputCls} value={form.coffeeMachineId} onChange={set("coffeeMachineId")}>
              <option value="">{machine?.modelName && !machine?.coffeeMachineId ? machine.modelName : "Select model"}</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Serial number">
            <input className={inputCls} value={form.serialNumber} onChange={set("serialNumber")} maxLength={120} />
          </Field>
          <Field label="Machine sale price ($)" hint="Empty = the machine's price on the order.">
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={form.salePrice ?? ""}
              onChange={set("salePrice")}
            />
          </Field>
          <Field label="Install date">
            <input type="date" className={inputCls} value={form.installDate} onChange={set("installDate")} />
          </Field>
          <Field label="Warranty ends" hint={!isEdit ? "Leave empty for 12 months from the install date." : undefined}>
            <input type="date" className={inputCls} value={form.warrantyEndDate} onChange={set("warrantyEndDate")} />
          </Field>
          <Field label="Last service">
            <input type="date" className={inputCls} value={form.lastServiceDate} onChange={set("lastServiceDate")} />
          </Field>
          <Field label="Next service due">
            <input type="date" className={inputCls} value={form.nextServiceDate} onChange={set("nextServiceDate")} />
          </Field>
          <Field label="Status">
            <select className={inputCls} value={form.status} onChange={set("status")}>
              <option value="installed">Installed at customer</option>
              <option value="returned">Returned</option>
            </select>
          </Field>
          {form.status === "returned" && (
            <Field label="Returned on" hint="Empty = today.">
              <input type="date" className={inputCls} value={form.returnedDate} onChange={set("returnedDate")} />
            </Field>
          )}
        </div>
        <Field label="Install address" hint={!isEdit ? "Empty = the order's delivery address." : undefined}>
          <input className={inputCls} value={form.installAddress} onChange={set("installAddress")} maxLength={500} />
        </Field>
        <Field label="Notes" hint="Where it is installed, contact person, what was done at the last service, etc.">
          <textarea className={`${inputCls} min-h-[90px]`} value={form.notes} onChange={set("notes")} maxLength={5000} />
        </Field>
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onHide}
            className="px-5 py-2 rounded-lg border border-theme text-theme hover:bg-theme hover:text-white duration-150"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-8 py-2 rounded-lg bg-theme text-white border border-theme disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
