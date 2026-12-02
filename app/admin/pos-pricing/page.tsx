
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Boxes,
  Check,
  LayoutGrid,
  List,
  Loader2,
  Save,
  Search,
  Tag,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

type Product = {
  id: number;
  name: string;
};

type PosPrice = {
  id: number;
  product_id: number;
  sale_type: string;
  pack_size_kg: number;
  unit_price: number;
};

type PriceInputs = Record<string, string>;

const PACK_SIZES = [1, 2, 5];

const priceKey = (
  productId: number,
  saleType: string,
  packSize = 0
) => `${productId}_${saleType}_${packSize}`;

export default function PosPricingPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [prices, setPrices] = useState<PriceInputs>({});
  const [view, setView] = useState<"card" | "table">("card");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await adminFetch("/api/admin/pos/pricing");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load POS pricing.");
      }

      setProducts(result.products || []);

      const priceMap: PriceInputs = {};

      (result.prices || []).forEach((price: PosPrice) => {
        priceMap[
          priceKey(
            price.product_id,
            price.sale_type,
            Number(price.pack_size_kg)
          )
        ] = String(price.unit_price);
      });

      setPrices(priceMap);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updatePrice = (
    productId: number,
    saleType: string,
    value: string,
    packSize = 0
  ) => {
    setPrices((previous) => ({
      ...previous,
      [priceKey(productId, saleType, packSize)]: value,
    }));

    setMessage("");
    setError("");
  };

  const savePrices = async () => {
    try {
      setSaving(true);
      setMessage("");
      setError("");

      const priceRows = Object.entries(prices)
        .filter(([, value]) => value.trim() !== "")
        .map(([key, value]) => {
          const [productId, ...remaining] = key.split("_");
          const packSize = remaining.pop();
          const saleType = remaining.join("_");

          return {
            productId: Number(productId),
            saleType,
            packSizeKg: Number(packSize),
            unitPrice: Number(value),
          };
        });

      if (priceRows.length === 0) {
        throw new Error("Enter at least one price before saving.");
      }

      const invalidPrice = priceRows.some(
        (item) =>
          !Number.isFinite(item.productId) ||
          !Number.isFinite(item.packSizeKg) ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice <= 0
      );

      if (invalidPrice) {
        throw new Error("All entered prices must be greater than zero.");
      }

      const response = await adminFetch("/api/admin/pos/pricing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prices: priceRows,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save prices.");
      }

      setMessage("POS prices saved successfully.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save prices."
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase())
  );

  const getValue = (
    productId: number,
    saleType: string,
    packSize = 0
  ) =>
    prices[priceKey(productId, saleType, packSize)] ?? "";

  // Reusable input renderer. It does not create a new React component
  // on every render, so inputs retain focus while typing.
  const renderPriceField = ({
    productId,
    saleType,
    label,
    packSize = 0,
  }: {
    productId: number;
    saleType: string;
    label: string;
    packSize?: number;
  }) => (
    <div
      key={priceKey(productId, saleType, packSize)}
      className="space-y-1.5"
    >
      {label && (
        <label className="block text-sm font-medium text-slate-600">
          {label}
        </label>
      )}

      <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
        <span className="pl-3 text-sm text-slate-400">₦</span>

        <input
          type="number"
          min="0"
          step="0.01"
          value={getValue(productId, saleType, packSize)}
          onChange={(e) =>
            updatePrice(
              productId,
              saleType,
              e.target.value,
              packSize
            )
          }
          placeholder="0.00"
          className="w-full min-w-0 rounded-lg bg-transparent px-2 py-2.5 text-sm text-slate-800 outline-none"
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Tag className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-slate-900">
              POS Pricing
            </h1>
          </div>

          <p className="mt-1 text-sm text-slate-500">
            Manage shop selling prices independently of your online store.
          </p>
        </div>

        <button
          onClick={savePrices}
          disabled={saving || loading}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? "Saving..." : "Save all prices"}
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <Check className="h-4 w-4" />
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <button
            onClick={() => setView("card")}
            className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
              view === "card"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Cards
          </button>

          <button
            onClick={() => setView("table")}
            className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
              view === "table"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <List className="h-4 w-4" />
            Table
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading products and prices...
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-16 text-center">
          <Boxes className="mx-auto mb-3 h-8 w-8 text-slate-400" />
          <p className="font-medium text-slate-700">
            No products found
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Add products to your store or change your search.
          </p>
        </div>
      ) : view === "card" ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
                <h2 className="font-semibold text-slate-900">
                  {product.name}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Product ID: {product.id}
                </p>
              </div>

              <div className="space-y-5 p-5">
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">
                    Weight-based pricing
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {renderPriceField({
                      productId: product.id,
                      saleType: "loose_kg",
                      label: "Loose chicken (per kg)",
                    })}

                    {renderPriceField({
                      productId: product.id,
                      saleType: "pack_on_demand",
                      label: "Pack on demand (per kg)",
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">
                    Whole chicken
                  </h3>

                  {renderPriceField({
                    productId: product.id,
                    saleType: "whole_bird",
                    label: "Price per bird",
                  })}
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">
                    Pre-packed chicken
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {PACK_SIZES.map((size) =>
                      renderPriceField({
                        productId: product.id,
                        saleType: "prepacked",
                        packSize: size,
                        label: `${size} kg pack`,
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-[1100px] w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-4 py-4">
                  Product
                </th>
                <th className="px-4 py-4">Loose / kg</th>
                <th className="px-4 py-4">Pack on demand / kg</th>
                <th className="px-4 py-4">Whole bird</th>
                {PACK_SIZES.map((size) => (
                  <th key={size} className="px-4 py-4">
                    {size} kg pack
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((product) => (
                <tr key={product.id} className="hover:bg-slate-50">
                  <td className="sticky left-0 bg-white px-4 py-4 font-medium text-slate-800">
                    {product.name}
                  </td>

                  <td className="px-3 py-3">
                    {renderPriceField({
                      productId: product.id,
                      saleType: "loose_kg",
                      label: "",
                    })}
                  </td>

                  <td className="px-3 py-3">
                    {renderPriceField({
                      productId: product.id,
                      saleType: "pack_on_demand",
                      label: "",
                    })}
                  </td>

                  <td className="px-3 py-3">
                    {renderPriceField({
                      productId: product.id,
                      saleType: "whole_bird",
                      label: "",
                    })}
                  </td>

                  {PACK_SIZES.map((size) => (
                    <td key={size} className="px-3 py-3">
                      {renderPriceField({
                        productId: product.id,
                        saleType: "prepacked",
                        packSize: size,
                        label: "",
                      })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-slate-500">
        Prices are saved separately from your online store. Leave a field
        blank if that sale type is not currently offered. Blank fields do
        not delete prices that were previously saved.
      </p>
    </div>
  );
}
