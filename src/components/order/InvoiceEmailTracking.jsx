"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { Dialog } from "primereact/dialog";
import { CgNotes } from "react-icons/cg";
import { RiArrowDownSLine } from "react-icons/ri";
import MiniLoader from "@/components/ui/MiniLoader";
import GetAPI from "@/utilities/GetAPI";
import { PostAPI } from "@/utilities/PostAPI";
import ErrorHandler from "@/utilities/ErrorHandler";
import { success_toaster } from "@/utilities/Toaster";
import { formatDateTimeISO } from "@/utilities/constants";
import { useUserType } from "@/utilities/useUserType";
import { getEmailHelperRetryPayload, getEmailLogTypeLabel, logEmailTypeToBulkApi } from "@/utilities/emailLogTypes";

/**
 * Invoice email tracking for one order, as on the order detail page:
 * - card with Invoice Sent / Invoice Reminder and a "View invoice tracking" button (Invoice Activity
 *   timeline: created, sent N times, first / recent open of the pay link, views, paid);
 * - "Emails/Invoices sent for this order": every email logged for the order with status, opens,
 *   clicks, soft bounces and a Retry for failed sends (admin and local partners only).
 *
 * Used on the direct invoice pages (customer and partner). `refreshKey`: bump it after an action that
 * sends an email (e.g. Send Invoice); the section then refreshes after 12 s, when the provider has
 * reported back.
 *
 * @param {{ orderType: "customer" | "partner", orderId: string|number, order?: object, refreshKey?: number }} props
 */
const REFRESH_DELAY_MS = 12000;

const secondsLeft = (end) => (end ? Math.max(0, Math.ceil((end - Date.now()) / 1000)) : 0);

export default function InvoiceEmailTracking({ orderType = "customer", orderId, order, refreshKey = 0 }) {
  const { isAllowed: canViewEmailLogs } = useUserType(["admin", "salesRepresentative"], {
    redirectIfNotAllowed: false,
  });
  const partner = orderType === "partner";
  const [expanded, setExpanded] = useState(false);
  const [showTracking, setShowTracking] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [retryCooldown, setRetryCooldown] = useState({});
  const [sectionRefreshAt, setSectionRefreshAt] = useState(null);
  const [, setTick] = useState(0);

  const emailLogUrl =
    orderId && canViewEmailLogs
      ? `api/v1/admin/order-management/email-log?${partner ? "partnerOrderId" : "orderId"}=${orderId}`
      : "";
  const { data: emailLogData, reFetch: reFetchEmailLogs, isLoading: emailLogLoading } = GetAPI(emailLogUrl);

  const trackingUrl =
    showTracking && orderId
      ? `api/v1/admin/order-management/invoice-tracking/${partner ? "partner-order" : "customer-order"}/${orderId}`
      : "";
  const { data: trackingData, isLoading: trackingLoading, reFetch: reFetchTracking } = GetAPI(trackingUrl);

  const emailLogs = emailLogData?.data?.emailLogs ?? [];

  const refreshAll = useCallback(() => {
    if (emailLogUrl) reFetchEmailLogs();
    if (trackingUrl) reFetchTracking();
  }, [emailLogUrl, trackingUrl, reFetchEmailLogs, reFetchTracking]);

  // An email was just sent from the page: refresh once the provider has had time to report.
  const firstRefreshKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey === firstRefreshKey.current) return;
    setSectionRefreshAt(Date.now() + REFRESH_DELAY_MS);
  }, [refreshKey]);

  // One-second tick: countdowns, and a refresh when the last retry cooldown or the section timer ends.
  const retryRef = useRef(retryCooldown);
  const sectionRef = useRef(sectionRefreshAt);
  useEffect(() => {
    retryRef.current = retryCooldown;
  }, [retryCooldown]);
  useEffect(() => {
    sectionRef.current = sectionRefreshAt;
  }, [sectionRefreshAt]);
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const prev = retryRef.current;
      const next = Object.fromEntries(Object.entries(prev).filter(([, end]) => end > now));
      if (Object.keys(prev).length && !Object.keys(next).length) {
        setRetryCooldown({});
        refreshAll();
      } else if (Object.keys(next).length !== Object.keys(prev).length) {
        setRetryCooldown(next);
      }
      if (sectionRef.current != null && now >= sectionRef.current) {
        sectionRef.current = null;
        setSectionRefreshAt(null);
        refreshAll();
      }
      setTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [refreshAll]);

  const handleRetry = async (log) => {
    setRetryingId(log.id);
    try {
      const res = await PostAPI("api/v1/admin/order-management/email-helper", {
        ...getEmailHelperRetryPayload(
          { ...log, orderType: log.orderType || (partner ? "local-partner" : "customer") },
          { fallbackOrderId: orderId },
        ),
        emailType: logEmailTypeToBulkApi(log.emailType),
      });
      if (res?.data?.status === "success" || res?.data?.status === true) {
        success_toaster("Email sent successfully");
      } else {
        throw new Error(res?.data?.message || "Failed to send email.");
      }
    } catch (error) {
      ErrorHandler(error);
    } finally {
      setRetryingId(null);
      setRetryCooldown((prev) => ({ ...prev, [log.id]: Date.now() + REFRESH_DELAY_MS }));
    }
  };

  const tracked = trackingData?.data?.order;
  const steps = [
    { label: "Invoice Created", at: tracked?.invoiceDate, done: Boolean(tracked?.invoiceDate), dateOnly: true },
    {
      label: `Sent ${tracked?.invoiceEmailSentCount ?? 0} times`,
      at: tracked?.invoiceReminder || tracked?.invoiceDate,
      done: Boolean(tracked?.invoiceEmailSentCount),
      dateOnly: true,
    },
    { label: "First Open", at: tracked?.paymentLinkFirstOpenedAt, done: Boolean(tracked?.paymentLinkFirstOpenedAt) },
    { label: "Recently Opened", at: tracked?.paymentLinkLastOpenedAt, done: Boolean(tracked?.paymentLinkLastOpenedAt) },
    {
      label: `Viewed ${tracked?.paymentLinkOpenCount ?? 0} times`,
      at: tracked?.paymentLinkLastOpenedAt || tracked?.paymentLinkFirstOpenedAt,
      done: (tracked?.paymentLinkOpenCount ?? 0) > 0,
    },
    { label: "Paid", at: tracked?.invoicePaidDate, done: Boolean(tracked?.invoicePaidDate), dateOnly: true },
  ];

  const refreshingIn = secondsLeft(sectionRefreshAt);

  return (
    <div className="space-y-4" data-testid="invoice-email-tracking">
      {/* Invoice Sent / Reminder + tracking */}
      <div className="rounded-lg border border-blue-100 bg-white px-3 py-2.5 shadow-sm w-full max-w-full sm:max-w-md">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-gray-800">
              Invoice Sent:{" "}
              <span className="text-gray-700 font-medium">
                {order?.invoiceDate ? dayjs(order.invoiceDate).format("MM/DD/YYYY") : "Not Sent"}
              </span>
            </p>
            <p className="text-sm font-semibold text-gray-800">
              Invoice Reminder:{" "}
              <span className="text-gray-700 font-medium">
                {order?.invoiceReminder && order?.invoiceDate
                  ? dayjs(order.invoiceReminder).format("MM/DD/YYYY")
                  : "—"}
              </span>
            </p>
          </div>
          <div className="relative group shrink-0">
            <button
              type="button"
              onClick={() => setShowTracking(true)}
              className="h-9 w-9 rounded-md border border-theme/30 text-theme flex items-center justify-center hover:bg-theme hover:text-white transition-colors"
              aria-label="View invoice tracking"
            >
              <CgNotes size={16} />
            </button>
            <span className="pointer-events-none absolute -top-9 right-0 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap text-[11px] bg-gray-900 text-white px-2 py-1 rounded">
              View invoice tracking
            </span>
          </div>
        </div>
      </div>

      {/* Emails/Invoices sent for this order */}
      {canViewEmailLogs && (
        <div className="w-full py-4 px-4 2xl:px-8 font-inter border border-borderColor bg-white shadow-tableShadow rounded-sm">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left font-semibold text-gray-800 mb-1 hover:opacity-80 transition-opacity"
            aria-expanded={expanded}
          >
            <span className="flex items-center gap-2 flex-wrap">
              <CgNotes size={18} />
              Emails/Invoices sent for this order
              <span className="text-gray-500 font-normal text-sm">({emailLogs.length})</span>
              {sectionRefreshAt != null && (
                <span className="text-theme font-medium text-sm">(Refreshing in {refreshingIn}s…)</span>
              )}
            </span>
            <RiArrowDownSLine
              size={22}
              className={`shrink-0 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
            />
          </button>
          {expanded && (
            <div className="space-y-3 mt-4">
              {emailLogLoading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-6">
                  <MiniLoader />
                  <p className="text-gray-500 text-sm">Loading email logs…</p>
                </div>
              ) : emailLogs.length === 0 ? (
                <p className="text-gray-500 text-sm py-2">No emails sent for this order.</p>
              ) : (
                emailLogs.map((log) => {
                  let meta = {};
                  try {
                    meta = typeof log.metadata === "string" ? JSON.parse(log.metadata) : log.metadata || {};
                  } catch {
                    meta = {};
                  }
                  const isFailed = log.emailSent === "Failed";
                  const isRetrying = retryingId === log.id;
                  const remaining = secondsLeft(retryCooldown[log.id]);
                  return (
                    <div
                      key={log.id}
                      className="border border-gray-200 rounded-xl p-4 text-sm space-y-3 bg-white shadow-sm hover:shadow-md transition-shadow"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs text-gray-500 uppercase tracking-wide">Sent At</p>
                          <p className="font-semibold text-gray-800">{formatDateTimeISO(log.sentAt, "datetime")}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center h-7 px-3 rounded-full bg-theme/10 text-theme text-xs leading-none font-semibold whitespace-nowrap">
                            {getEmailLogTypeLabel(log.emailType)}
                          </span>
                          <span
                            className={`inline-flex items-center h-7 px-3 rounded-full text-xs leading-none font-semibold tracking-wide whitespace-nowrap ${
                              isFailed ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
                            }`}
                          >
                            {isFailed ? "Failed" : log.emailSent || "Sent"}
                          </span>
                        </div>
                        {isFailed && (
                          <button
                            type="button"
                            onClick={() => handleRetry(log)}
                            disabled={isRetrying || remaining > 0}
                            className="shrink-0 px-4 py-2 rounded-lg border-2 border-theme text-theme text-sm font-semibold hover:bg-theme hover:text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {isRetrying ? "Sending…" : remaining > 0 ? `Retry (${remaining}s)` : "Retry"}
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5 text-sm">
                        {log.recipients && (
                          <p className="text-gray-700 break-all">
                            <span className="font-semibold text-gray-900">To:</span> {log.recipients}
                          </p>
                        )}
                        {meta.subject && (
                          <p className="text-gray-700">
                            <span className="font-semibold text-gray-900">Subject:</span> {meta.subject}
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-1.5">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Engagement</p>
                          <p className="text-gray-700 text-xs">
                            <span className="font-medium">First opened:</span>{" "}
                            {log.firstOpenedAt ? formatDateTimeISO(log.firstOpenedAt, "datetime") : "—"}
                          </p>
                          <p className="text-gray-700 text-xs">
                            <span className="font-medium">Last opened:</span>{" "}
                            {log.lastOpenedAt ? formatDateTimeISO(log.lastOpenedAt, "datetime") : "—"}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <span className="inline-flex items-center h-7 px-2.5 rounded-md bg-white border text-[11px] leading-none text-gray-700 font-medium">
                              Opens: {log.openCount ?? 0}
                            </span>
                            <span className="inline-flex items-center h-7 px-2.5 rounded-md bg-white border text-[11px] leading-none text-gray-700 font-medium">
                              Clicks: {log.clickCount ?? 0}
                            </span>
                          </div>
                        </div>
                        <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-1.5">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Delivery</p>
                          <p className="text-gray-700 text-xs">
                            <span className="font-medium">Soft bounced at:</span>{" "}
                            {log.softBouncedAt ? formatDateTimeISO(log.softBouncedAt, "datetime") : "—"}
                          </p>
                          <p className="text-gray-700 text-xs break-words">
                            <span className="font-medium">Soft bounce reason:</span> {log.softBounceReason || "—"}
                          </p>
                        </div>
                      </div>
                      {isFailed && log.errorMessage && (
                        <p className="text-red-600 text-xs bg-red-50 border border-red-200 rounded-md p-2">
                          <span className="font-semibold">Error:</span> {log.errorMessage}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      <Dialog
        visible={showTracking}
        onHide={() => setShowTracking(false)}
        header="Invoice Activity"
        className="font-nunito w-[92vw] max-w-md"
        dismissableMask={true}
      >
        <div className="py-1">
          {sectionRefreshAt != null && (
            <div className="mb-3 rounded-md border border-theme/20 bg-theme/5 px-3 py-2 text-xs text-theme font-medium">
              Refreshing invoice activity in {refreshingIn}s...
            </div>
          )}
          {trackingLoading ? (
            <div className="w-full min-h-[260px] flex items-center justify-center">
              <MiniLoader />
            </div>
          ) : (
            steps.map((step, index) => (
              <div key={`${step.label}-${index}`} className="relative pl-8 pb-5">
                {index !== steps.length - 1 && (
                  <span className="absolute left-[11px] top-5 h-[calc(100%-6px)] w-[2px] bg-gray-200" />
                )}
                <span
                  className={`absolute left-0 top-1 h-[22px] w-[22px] rounded-full border-2 ${
                    step.done ? "border-green-500 bg-green-50" : "border-gray-300 bg-white"
                  }`}
                >
                  {step.done && <span className="absolute inset-[5px] rounded-full bg-green-500" />}
                </span>
                <p className="text-[15px] font-semibold text-gray-800">{step.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {step.at
                    ? step.dateOnly
                      ? dayjs(step.at).format("MM/DD/YYYY")
                      : formatDateTimeISO(step.at, "datetime")
                    : "—"}
                </p>
              </div>
            ))
          )}
        </div>
      </Dialog>
    </div>
  );
}
