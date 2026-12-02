
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ShoppingCart,
  Plus,
  Trash2,
  RefreshCw,
  Receipt,
  Printer,
  Loader2,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

type Product = {
  id: number;
  name: string;
  [key: string]: any;
};

type Inventory = {
  product_id: number;
  loose_kg: number;
  whole_birds: number;
  prepacked_stock: Record<string, number>;
};

type Price = {
  id: number;
  product_id: number;
  sale_type: string;
  pack_size_kg: number;
  unit_price: number;
};

type SaleType =
  | "loose_kg"
  | "whole_bird"
  | "prepacked"
  | "pack_on_demand";

type CartItem = {
  key: string;
  productId: number;
  productName: string;
  saleType: SaleType;
  label: string;
  quantity: number;
  packSizeKg: number;
  unitPrice: number;
  lineTotal: number;
};

type ReceiptData = {
  receiptNumber: string;
  saleId?: string;
  subtotal: number;
  discount: number;
  total: number;
  items: CartItem[];
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  createdAt: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(value || 0);

const saleLabels: Record<SaleType, string> = {
  loose_kg: "Loose chicken (per kg)",
  whole_bird: "Whole chicken",
  prepacked: "Pre-packed chicken",
  pack_on_demand: "Pack on demand",
};

export default function POSPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [prices, setPrices] = useState<Price[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);

  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<number | "">("");
  const [saleType, setSaleType] = useState<SaleType>("loose_kg");
  const [quantity, setQuantity] = useState("1");
  const [packSize, setPackSize] = useState("1");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [discount, setDiscount] = useState("0");

  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  async function loadPOSData() {
    setLoading(true);
    setError("");

    try {
      const [inventoryResponse, pricingResponse] = await Promise.all([
        adminFetch("/api/admin/pos/inventory"),
        adminFetch("/api/admin/pos/pricing"),
      ]);

      if (!inventoryResponse.ok) {
        throw new Error("Could not load inventory.");
      }

      if (!pricingResponse.ok) {
        throw new Error("Could not load product prices.");
      }

      const inventoryData = await inventoryResponse.json();
      const pricingData = await pricingResponse.json();

      setProducts(inventoryData.products || []);
      setInventory(inventoryData.inventory || []);
      setPrices(pricingData.prices || []);
    } catch (err: any) {
      setError(err.message || "Unable to load POS data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPOSData();
  }, []);

  const filteredProducts = useMemo(() => {
    return products.filter((product) =>
      product.name?.toLowerCase().includes(search.toLowerCase())
    );
  }, [products, search]);

  const product = products.find(
    (item) => Number(item.id) === Number(selectedProduct)
  );

  const productInventory = inventory.find(
    (item) => Number(item.product_id) === Number(selectedProduct)
  );

  const productPrices = prices.filter(
    (item) => Number(item.product_id) === Number(selectedProduct)
  );

  const availablePrices = productPrices.filter(
    (item) => item.sale_type === saleType
  );

  const selectedPrice =
    saleType === "prepacked"
      ? availablePrices.find(
          (item) => Number(item.pack_size_kg) === Number(packSize)
        )
      : availablePrices[0];

  const currentQuantity = Number(quantity);
  const currentPackSize = Number(packSize);
  const unitPrice = Number(selectedPrice?.unit_price || 0);

  const lineTotal =
    saleType === "pack_on_demand"
      ? currentQuantity * currentPackSize * unitPrice
      : currentQuantity * unitPrice;

  const prepackedStock = productInventory?.prepacked_stock || {};

  const availableStock = (() => {
    if (!productInventory) return 0;

    if (saleType === "loose_kg") {
      return Number(productInventory.loose_kg || 0);
    }

    if (saleType === "whole_bird") {
      return Number(productInventory.whole_birds || 0);
    }

    if (saleType === "prepacked") {
      return Number(prepackedStock[packSize] || 0);
    }

    if (saleType === "pack_on_demand") {
      return Number(productInventory.loose_kg || 0);
    }

    return 0;
  })();

  const subtotal = cart.reduce(
    (sum, item) => sum + item.lineTotal,
    0
  );

  const discountAmount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountAmount);

  function addToCart() {
    setError("");
    setSuccess("");

    if (!product) {
      setError("Select a product first.");
      return;
    }

    if (!selectedPrice || unitPrice <= 0) {
      setError(
        "This product does not have a price configured for this sale type."
      );
      return;
    }

    if (!Number.isFinite(currentQuantity) || currentQuantity <= 0) {
      setError("Enter a valid quantity.");
      return;
    }

    if (
      (saleType === "whole_bird" ||
        saleType === "prepacked" ||
        saleType === "pack_on_demand") &&
      !Number.isInteger(currentQuantity)
    ) {
      setError("Quantity must be a whole number for this sale type.");
      return;
    }

    if (
      saleType === "pack_on_demand" &&
      (!Number.isFinite(currentPackSize) || currentPackSize <= 0)
    ) {
      setError("Enter a valid pack size.");
      return;
    }

    if (saleType === "loose_kg" && currentQuantity > availableStock) {
      setError("The requested quantity exceeds available loose stock.");
      return;
    }

    if (saleType === "whole_bird" && currentQuantity > availableStock) {
      setError("The requested quantity exceeds available whole birds.");
      return;
    }

    if (saleType === "prepacked" && currentQuantity > availableStock) {
      setError("The requested quantity exceeds available pre-packed stock.");
      return;
    }

    if (
      saleType === "pack_on_demand" &&
      currentQuantity * currentPackSize > availableStock
    ) {
      setError("There is not enough loose stock for this order.");
      return;
    }

    const label =
      saleType === "loose_kg"
        ? `${currentQuantity} kg`
        : saleType === "whole_bird"
        ? "Whole chicken"
        : saleType === "prepacked"
        ? `${packSize} kg pre-packed`
        : `${currentQuantity} pack(s) × ${packSize} kg`;

    const item: CartItem = {
      key: `${product.id}-${saleType}-${
        saleType === "prepacked" || saleType === "pack_on_demand"
          ? packSize
          : "0"
      }-${Date.now()}`,
      productId: Number(product.id),
      productName: product.name,
      saleType,
      label,
      quantity: currentQuantity,
      packSizeKg:
        saleType === "prepacked" || saleType === "pack_on_demand"
          ? currentPackSize
          : 0,
      unitPrice,
      lineTotal,
    };

    setCart((previous) => [...previous, item]);
    setQuantity("1");
  }

  function removeFromCart(key: string) {
    setCart((previous) => previous.filter((item) => item.key !== key));
  }

  async function completeSale() {
    setError("");
    setSuccess("");

    if (cart.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    if (discountAmount > subtotal) {
      setError("Discount cannot be greater than the subtotal.");
      return;
    }

    setCheckoutLoading(true);

    try {
      const response = await adminFetch("/api/admin/pos/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          paymentMethod,
          discount: discountAmount,
          items: cart.map((item) => ({
            productId: item.productId,
            saleType: item.saleType,
            quantity: item.quantity,
            packSizeKg: item.packSizeKg,
            label: item.label,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.error || "Checkout failed.");
      }

      const sale = result.data || result;

      // Preserve the complete receipt before clearing the cart.
      setReceipt({
        receiptNumber: sale.receiptNumber,
        saleId: sale.saleId,
        subtotal: Number(sale.subtotal ?? subtotal),
        discount: Number(sale.discount ?? discountAmount),
        total: Number(sale.total ?? total),
        items: [...cart],
        customerName: customerName.trim() || "Walk-in customer",
        customerPhone: customerPhone.trim() || "N/A",
        paymentMethod,
        createdAt: new Date().toLocaleString("en-NG"),
      });

      setSuccess("Sale completed successfully.");
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setDiscount("0");

      await loadPOSData();
    } catch (err: any) {
      setError(err.message || "Unable to complete sale.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  function printReceipt() {
    if (!receipt) return;

    const printWindow = window.open(
      "",
      "_blank",
      "width=420,height=700"
    );

    if (!printWindow) {
      setError("Please allow pop-ups to print your receipt.");
      return;
    }

    const escapeHtml = (value: any) =>
      String(value ?? "").replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        };

        return entities[character];
      });

    const itemsHtml = receipt.items
      .map(
        (item) => `
          <div class="item">
            <div class="item-name">${escapeHtml(item.productName)}</div>
            <div class="muted">${escapeHtml(saleLabels[item.saleType])}</div>
            <div class="muted">${escapeHtml(item.label)}</div>
            <div class="muted">
              ${escapeHtml(money(item.unitPrice))}
              ${
                item.saleType === "pack_on_demand"
                  ? " per kg"
                  : item.saleType === "loose_kg"
                  ? " per kg"
                  : item.saleType === "whole_bird"
                  ? " per bird"
                  : " per pack"
              }
            </div>
            <div class="item-total">${escapeHtml(money(item.lineTotal))}</div>
          </div>
        `
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt - ${escapeHtml(receipt.receiptNumber)}</title>
          <meta charset="UTF-8" />
          <style>
            @page {
              size: 80mm auto;
              margin: 4mm;
            }

            * {
              box-sizing: border-box;
            }

            body {
              width: 72mm;
              margin: 0 auto;
              padding: 0;
              color: #111;
              background: #fff;
              font-family: Arial, sans-serif;
              font-size: 12px;
            }

            .center {
              text-align: center;
            }

            .brand {
              font-size: 23px;
              font-weight: 800;
              letter-spacing: 1px;
            }

            .subtitle {
              font-size: 11px;
              margin-top: 3px;
            }

            .divider {
              border-top: 1px dashed #333;
              margin: 12px 0;
            }

            .details {
              line-height: 1.8;
              font-size: 11px;
              overflow-wrap: anywhere;
            }

            .item {
              padding: 8px 0;
              border-bottom: 1px dashed #aaa;
            }

            .item-name {
              font-weight: bold;
              font-size: 12px;
            }

            .muted {
              color: #444;
              font-size: 10px;
              margin-top: 3px;
            }

            .item-total {
              font-weight: bold;
              text-align: right;
              margin-top: 4px;
            }

            .summary-row {
              display: flex;
              justify-content: space-between;
              gap: 8px;
              margin: 8px 0;
            }

            .grand-total {
              font-size: 16px;
              font-weight: bold;
              border-top: 1px dashed #333;
              padding-top: 10px;
              margin-top: 10px;
            }

            .footer {
              text-align: center;
              margin-top: 20px;
              line-height: 1.6;
              font-size: 11px;
            }

            @media print {
              body {
                width: 72mm;
              }
            }
          </style>
        </head>

        <body>
          <div class="center">
            <div class="brand">FROSTFROZEN</div>
            <div class="subtitle">Chicken Sales Receipt</div>
          </div>

          <div class="divider"></div>

          <div class="details">
            <div><strong>Receipt:</strong> ${escapeHtml(receipt.receiptNumber)}</div>
            <div><strong>Date:</strong> ${escapeHtml(receipt.createdAt)}</div>
            <div><strong>Customer:</strong> ${escapeHtml(receipt.customerName)}</div>
            <div><strong>Phone:</strong> ${escapeHtml(receipt.customerPhone)}</div>
            <div><strong>Payment:</strong> ${escapeHtml(receipt.paymentMethod)}</div>
          </div>

          <div class="divider"></div>

          <strong>ITEMS</strong>

          ${itemsHtml}

          <div class="divider"></div>

          <div class="summary-row">
            <span>Subtotal</span>
            <strong>${escapeHtml(money(receipt.subtotal))}</strong>
          </div>

          <div class="summary-row">
            <span>Discount</span>
            <strong>${escapeHtml(money(receipt.discount))}</strong>
          </div>

          <div class="summary-row grand-total">
            <span>TOTAL</span>
            <span>${escapeHtml(money(receipt.total))}</span>
          </div>

          <div class="footer">
            <strong>Thank you for shopping with us!</strong>
            <div>FrostFrozen</div>
            <div>Please visit us again.</div>
          </div>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
        <span className="ml-3 text-sm text-slate-500">
          Loading POS...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Point of Sale
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create sales, manage customer payments and issue receipts.
          </p>
        </div>

        <button
          onClick={loadPOSData}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh stock
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {receipt && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-5 print:hidden">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 font-semibold text-green-800">
                <Receipt size={19} />
                Sale completed
              </div>

              <p className="mt-1 text-sm text-green-700">
                Receipt: {receipt.receiptNumber || "Generated"}
              </p>

              <p className="mt-1 text-sm text-green-700">
                Total: {money(receipt.total)}
              </p>
            </div>

            <button
              onClick={printReceipt}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              <Printer size={16} />
              Print receipt
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="space-y-5 xl:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-semibold text-slate-900">
              Select product
            </h2>

            <div className="relative mb-4">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search chicken products..."
                className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {filteredProducts.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No products found.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((item) => {
                  const selected =
                    Number(selectedProduct) === Number(item.id);

                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSelectedProduct(Number(item.id));
                        setSaleType("loose_kg");
                        setQuantity("1");
                        setPackSize("1");
                        setError("");
                      }}
                      className={`rounded-lg border p-4 text-left transition ${
                        selected
                          ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="font-semibold text-slate-900">
                        {item.name}
                      </div>

                      <div className="mt-2 text-xs text-slate-500">
                        {selected ? "Selected product" : "Select product"}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {product && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">
                Configure sale
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {product.name}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Sale type
                  </label>

                  <select
                    value={saleType}
                    onChange={(event) => {
                      setSaleType(event.target.value as SaleType);
                      setQuantity("1");
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="loose_kg">Loose chicken (per kg)</option>
                    <option value="whole_bird">Whole chicken</option>
                    <option value="prepacked">Pre-packed chicken</option>
                    <option value="pack_on_demand">Pack on demand</option>
                  </select>
                </div>

                {saleType === "prepacked" && (
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Pack size
                    </label>

                    <select
                      value={packSize}
                      onChange={(event) => setPackSize(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
                    >
                      {availablePrices.map((price) => (
                        <option
                          key={price.id}
                          value={String(price.pack_size_kg)}
                        >
                          {price.pack_size_kg} kg
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {saleType === "pack_on_demand" && (
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Pack size (kg)
                    </label>

                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={packSize}
                      onChange={(event) => setPackSize(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    {saleType === "loose_kg"
                      ? "Quantity (kg)"
                      : saleType === "whole_bird"
                      ? "Number of birds"
                      : "Number of packs"}
                  </label>

                  <input
                    type="number"
                    min="0.001"
                    step={saleType === "loose_kg" ? "0.001" : "1"}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">
                    Available stock
                  </div>

                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {saleType === "loose_kg"
                      ? `${availableStock} kg`
                      : saleType === "whole_bird"
                      ? `${availableStock} birds`
                      : saleType === "prepacked"
                      ? `${availableStock} packs`
                      : `${availableStock} kg loose stock`}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">
                    {saleType === "whole_bird"
                      ? "Price per bird"
                      : saleType === "prepacked"
                      ? "Price per pack"
                      : "Price per kg"}
                  </div>

                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {money(unitPrice)}
                  </div>
                </div>
              </div>

              {saleType === "pack_on_demand" && (
                <p className="mt-3 text-xs text-slate-500">
                  Pack-on-demand is priced per kg. The selected pack size
                  determines how much loose stock is deducted for each pack.
                </p>
              )}

              <div className="mt-5 flex flex-col justify-between gap-4 rounded-lg bg-blue-50 p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs text-blue-700">
                    Estimated line total
                  </div>

                  <div className="mt-1 text-xl font-bold text-blue-900">
                    {money(lineTotal)}
                  </div>
                </div>

                <button
                  onClick={addToCart}
                  disabled={!selectedPrice || unitPrice <= 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Plus size={17} />
                  Add to cart
                </button>
              </div>

              {!selectedPrice && (
                <p className="mt-3 text-sm text-amber-700">
                  No price has been configured for this sale type. Add its
                  price in POS Pricing first.
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">
                Current sale
              </h2>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {cart.length} item(s)
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingCart
                  size={30}
                  className="mx-auto text-slate-300"
                />

                <p className="mt-3 text-sm text-slate-500">
                  Your cart is empty.
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Select a product and add it to the cart.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.key}
                    className="flex justify-between gap-3 border-b border-slate-100 pb-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-800">
                        {item.productName}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        {saleLabels[item.saleType]}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        {item.label}
                      </div>

                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {money(item.lineTotal)}
                      </div>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.key)}
                      className="h-8 shrink-0 rounded-lg p-2 text-red-500 hover:bg-red-50"
                      aria-label="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-semibold text-slate-900">
              Customer details
            </h2>

            <div className="space-y-3">
              <input
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder="Customer name (optional)"
                className="w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
              />

              <input
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                placeholder="Customer phone (optional)"
                className="w-full rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
              />

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Payment method
                </label>

                <select
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
                >
                  <option value="cash">Cash</option>
                  <option value="transfer">Bank transfer</option>
                  <option value="card">POS terminal / Card</option>
                  <option value="paystack">Paystack</option>
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-semibold text-slate-900">
              Payment summary
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-600">
                  Discount (₦)
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-between border-t border-slate-100 pt-3 text-base font-bold text-slate-900">
                <span>Total</span>
                <span>{money(total)}</span>
              </div>
            </div>

            <button
              onClick={completeSale}
              disabled={checkoutLoading || cart.length === 0}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {checkoutLoading ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <ShoppingCart size={17} />
                  Complete sale
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
