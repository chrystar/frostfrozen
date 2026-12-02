"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  CalendarDays,
  RefreshCw,
  Eye,
  Printer,
  ChevronLeft,
  ChevronRight,
  X,
  Receipt,
  ShoppingBag,
  Banknote,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

type SaleItem = {
  id: number;
  sale_id: string;
  product_id: number;
  product_name: string;
  sale_type: string;
  label: string;
  quantity: number;
  pack_size_kg: number | null;
  unit_price: number;
  line_total: number;
};

type Sale = {
  id: string;
  receipt_number: string;
  cashier_id: string;
  cashier_email: string;
  customer_name: string | null;
  customer_phone: string | null;
  payment_method: string;
  subtotal: number;
  discount: number;
  total: number;
  status: string;
  created_at: string;
  items: SaleItem[];
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

const formatMoney = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const formatDate = (date: string) =>
  new Date(date).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char];
  });

const getSaleTypeLabel = (type: string) => {
  const labels: Record<string, string> = {
    loose_kg: "Loose chicken",
    whole_bird: "Whole chicken",
    prepacked: "Pre-packed",
    pack_on_demand: "Packed on demand",
  };

  return labels[type] || type.replaceAll("_", " ");
};

export default function SalesHistoryPage() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchSales = useCallback(
    async (page = 1, showRefresh = false) => {
      try {
        setError("");

        if (showRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const params = new URLSearchParams({
          page: String(page),
          limit: "25",
        });

        if (search) params.set("search", search);
        if (from) params.set("from", new Date(`${from}T00:00:00`).toISOString());
        if (to) params.set("to", new Date(`${to}T23:59:59.999`).toISOString());

        const response = await adminFetch(
          `/api/admin/pos/sales?${params.toString()}`
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load sales history.");
        }

        setSales(result.sales || []);
        setPagination(
          result.pagination || {
            page: 1,
            limit: 25,
            total: 0,
            totalPages: 0,
          }
        );
      } catch (err) {
        console.error("Sales history error:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading sales."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, from, to]
  );

  useEffect(() => {
    fetchSales(1);
  }, [fetchSales]);

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearch(searchInput.trim());
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setFrom("");
    setTo("");
  };

  const printReceipt = (sale: Sale) => {
    const printWindow = window.open(
      "",
      "_blank",
      "width=420,height=700"
    );

    if (!printWindow) {
      alert("Please allow pop-ups to print receipts.");
      return;
    }

    const itemRows = sale.items
      .map(
        (item) => `
          <tr>
            <td>
              <strong>${escapeHtml(item.product_name)}</strong>
              <small>${escapeHtml(getSaleTypeLabel(item.sale_type))} - ${escapeHtml(item.label)}</small>
            </td>
            <td class="number">${escapeHtml(item.quantity)}</td>
            <td class="number">${escapeHtml(formatMoney(item.unit_price))}</td>
            <td class="number">${escapeHtml(formatMoney(item.line_total))}</td>
          </tr>
        `
      )
      .join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${escapeHtml(sale.receipt_number)}</title>
          <meta charset="UTF-8" />
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            * { box-sizing: border-box; }
            body {
              width: 72mm;
              margin: 0 auto;
              padding: 0;
              color: #111;
              font-family: Arial, sans-serif;
              font-size: 11px;
            }
            .center { text-align: center; }
            h2 { margin: 0 0 5px; font-size: 19px; }
            p { margin: 3px 0; }
            .muted { color: #555; }
            .line {
              border-top: 1px dashed #555;
              margin: 10px 0;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 10px;
            }
            th {
              text-align: left;
              border-bottom: 1px solid #222;
              padding: 5px 2px;
            }
            td { padding: 6px 2px; vertical-align: top; }
            td small { display: block; margin-top: 3px; color: #555; }
            .number { text-align: right; white-space: nowrap; }
            .summary p {
              display: flex;
              justify-content: space-between;
              gap: 8px;
            }
            .total {
              font-size: 16px;
              font-weight: bold;
              border-top: 1px solid #222;
              padding-top: 8px;
            }
            .footer { margin-top: 15px; }
          </style>
        </head>
        <body>
          <div class="center">
            <h2>FROSTFROZEN</h2>
            <p>Sales Receipt</p>
            <p class="muted">${escapeHtml(sale.receipt_number)}</p>
          </div>

          <div class="line"></div>

          <p><strong>Date:</strong> ${escapeHtml(formatDate(sale.created_at))}</p>
          <p><strong>Customer:</strong> ${escapeHtml(sale.customer_name || "Walk-in customer")}</p>
          <p><strong>Phone:</strong> ${escapeHtml(sale.customer_phone || "N/A")}</p>
          <p><strong>Payment:</strong> ${escapeHtml(sale.payment_method.toUpperCase())}</p>

          <div class="line"></div>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th class="number">Qty</th>
                <th class="number">Price</th>
                <th class="number">Total</th>
              </tr>
            </thead>
            <tbody>${itemRows}</tbody>
          </table>

          <div class="line"></div>

          <div class="summary">
            <p><span>Subtotal</span><strong>${escapeHtml(formatMoney(sale.subtotal))}</strong></p>
            <p><span>Discount</span><strong>${escapeHtml(formatMoney(sale.discount))}</strong></p>
            <p class="total"><span>TOTAL</span><span>${escapeHtml(formatMoney(sale.total))}</span></p>
          </div>

          <div class="line"></div>

          <div class="center footer">
            <p><strong>Thank you for shopping with us!</strong></p>
            <p>FrostFrozen</p>
          </div>

          <script>
            window.onload = function () {
              window.focus();
              window.print();
            };
            window.onafterprint = function () {
              window.close();
            };
          </script>
        </body>
      </html>
    `);

    printWindow.document.close();
  };

  const today = new Date().toISOString().slice(0, 10);

  const todaySales = sales.filter(
    (sale) => sale.created_at.slice(0, 10) === today
  );

  const todayRevenue = todaySales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Sales History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            View completed transactions and reprint receipts.
          </p>
        </div>

        <button
          onClick={() => fetchSales(pagination.page, true)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={refreshing ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">All transactions</p>
            <Receipt className="text-blue-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {pagination.total.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Completed sales matching your filters
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Today's transactions</p>
            <ShoppingBag className="text-emerald-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {todaySales.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            On the currently displayed page
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Today's displayed revenue</p>
            <Banknote className="text-amber-600" size={20} />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {formatMoney(todayRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Based on today's sales on this page
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search receipt, customer or phone..."
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="relative">
              <CalendarDays
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                aria-label="From date"
              />
            </div>

            <div className="relative">
              <CalendarDays
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                aria-label="To date"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Apply filters
            </button>

            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <X size={15} />
              Clear filters
            </button>
          </div>
        </form>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Sales table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">
              Completed transactions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {pagination.total} matching transaction(s)
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Loading sales history...
          </div>
        ) : sales.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt className="mx-auto text-slate-300" size={38} />
            <p className="mt-3 font-medium text-slate-700">
              No sales found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Completed transactions will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Receipt</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3">Items</th>
                    <th className="px-5 py-3">Total</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {sales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold text-blue-700">
                        {sale.receipt_number}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(sale.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-800">
                          {sale.customer_name || "Walk-in customer"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {sale.customer_phone || "No phone number"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                          {sale.payment_method}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {sale.items.length} item(s)
                      </td>

                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {formatMoney(sale.total)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setSelectedSale(sale)}
                            title="View transaction"
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            onClick={() => printReceipt(sale)}
                            title="Print receipt"
                            className="rounded-lg border border-slate-200 p-2 text-blue-600 hover:bg-blue-50"
                          >
                            <Printer size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                {" · "}
                {pagination.total} transactions
              </p>

              <div className="flex gap-2">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => fetchSales(pagination.page - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <button
                  disabled={
                    pagination.page >= pagination.totalPages ||
                    pagination.totalPages === 0
                  }
                  onClick={() => fetchSales(pagination.page + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Transaction details modal */}
      {selectedSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedSale(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Transaction details
                </h2>
                <p className="mt-1 text-sm text-blue-700">
                  {selectedSale.receipt_number}
                </p>
              </div>

              <button
                onClick={() => setSelectedSale(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-400">Date</p>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    {formatDate(selectedSale.created_at)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Customer</p>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    {selectedSale.customer_name || "Walk-in customer"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Phone</p>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    {selectedSale.customer_phone || "N/A"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Payment method</p>
                  <p className="mt-1 text-sm font-medium capitalize text-slate-800">
                    {selectedSale.payment_method}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Cashier</p>
                  <p className="mt-1 break-all text-sm font-medium text-slate-800">
                    {selectedSale.cashier_email}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-3 font-semibold text-slate-900">
                  Purchased items
                </h3>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[500px] text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-3 text-left">Product</th>
                        <th className="px-3 py-3 text-left">Type</th>
                        <th className="px-3 py-3 text-right">Qty</th>
                        <th className="px-3 py-3 text-right">Unit price</th>
                        <th className="px-3 py-3 text-right">Total</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {selectedSale.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-3 font-medium text-slate-800">
                            {item.product_name}
                            <p className="text-xs font-normal text-slate-400">
                              {item.label}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {getSaleTypeLabel(item.sale_type)}
                          </td>
                          <td className="px-3 py-3 text-right text-slate-700">
                            {item.quantity}
                          </td>
                          <td className="px-3 py-3 text-right text-slate-700">
                            {formatMoney(item.unit_price)}
                          </td>
                          <td className="px-3 py-3 text-right font-medium text-slate-900">
                            {formatMoney(item.line_total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ml-auto max-w-sm space-y-2 border-t border-slate-200 pt-4">
                <div className="flex justify-between text-sm text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(selectedSale.subtotal)}</span>
                </div>

                <div className="flex justify-between text-sm text-slate-600">
                  <span>Discount</span>
                  <span>{formatMoney(selectedSale.discount)}</span>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-900">
                  <span>Total</span>
                  <span>{formatMoney(selectedSale.total)}</span>
                </div>
              </div>

              <button
                onClick={() => printReceipt(selectedSale)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Printer size={17} />
                Print receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}