
"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Save, Package, Boxes } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

interface Product {
  id: number;
  name: string;
  price: number;
  weight: string;
  category: string;
}

interface Inventory {
  product_id: number;
  loose_kg: number;
  whole_birds: number;
  prepacked_stock: Record<string, number>;
}

interface StockForm {
  looseKg: string;
  wholeBirds: string;
  pack1: string;
  pack2: string;
  pack5: string;
}

const emptyStock: StockForm = {
  looseKg: "0",
  wholeBirds: "0",
  pack1: "0",
  pack2: "0",
  pack5: "0",
};

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [stock, setStock] = useState<Record<number, StockForm>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadInventory = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await adminFetch("/api/admin/pos/inventory");

      if (!response.ok) {
        throw new Error("Unable to load inventory.");
      }

      const data = await response.json();

      setProducts(data.products || []);

      const inventoryMap: Record<number, StockForm> = {};

      (data.products || []).forEach((product: Product) => {
        const existing = (data.inventory || []).find(
          (item: Inventory) => item.product_id === product.id
        );

        const packs = existing?.prepacked_stock || {};

        inventoryMap[product.id] = {
          looseKg: String(existing?.loose_kg ?? 0),
          wholeBirds: String(existing?.whole_birds ?? 0),
          pack1: String(packs["1"] ?? 0),
          pack2: String(packs["2"] ?? 0),
          pack5: String(packs["5"] ?? 0),
        };
      });

      setStock(inventoryMap);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const updateStock = (
    productId: number,
    field: keyof StockForm,
    value: string
  ) => {
    setStock((previous) => ({
      ...previous,
      [productId]: {
        ...(previous[productId] || emptyStock),
        [field]: value,
      },
    }));
  };

  const saveStock = async (productId: number) => {
    const values = stock[productId] || emptyStock;

    const numbers = Object.values(values).map(Number);

    if (
      numbers.some((value) => !Number.isFinite(value) || value < 0) ||
      !Number.isInteger(Number(values.wholeBirds)) ||
      !Number.isInteger(Number(values.pack1)) ||
      !Number.isInteger(Number(values.pack2)) ||
      !Number.isInteger(Number(values.pack5))
    ) {
      setError("Enter valid stock quantities. Pack and bird quantities must be whole numbers.");
      return;
    }

    try {
      setSaving(productId);
      setError("");
      setSuccess("");

      const response = await adminFetch("/api/admin/pos/inventory", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId,
          looseKg: Number(values.looseKg),
          wholeBirds: Number(values.wholeBirds),
          prepackedStock: {
            "1": Number(values.pack1),
            "2": Number(values.pack2),
            "5": Number(values.pack5),
          },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save stock.");
      }

      setSuccess("Inventory saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save inventory."
      );
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto mb-3 h-8 w-8 animate-spin text-blue-600" />
          <p className="text-slate-600">Loading inventory...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Inventory Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage loose chicken, whole birds and pre-packed stock.
          </p>
        </div>

        <button
          onClick={loadInventory}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Products</p>
              <p className="text-2xl font-bold text-slate-900">
                {products.length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600">
              <Boxes className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Inventory records</p>
              <p className="text-2xl font-bold text-slate-900">
                {Object.keys(stock).length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Package className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <p className="font-medium text-slate-800">
            No products found
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Add products before recording inventory.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {products.map((product) => {
            const values = stock[product.id] || emptyStock;

            return (
              <div
                key={product.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-semibold text-slate-900">
                      {product.name}
                    </h2>
                    <p className="text-sm text-slate-500">
                      {product.category} · ₦
                      {Number(product.price).toLocaleString("en-NG")}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    Product #{product.id}
                  </span>
                </div>

                <div className="grid gap-5 p-5 md:grid-cols-2">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-800">
                      Loose chicken
                    </h3>
                    <label className="block text-sm text-slate-600">
                      Available weight (kg)
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={values.looseKg}
                        onChange={(e) =>
                          updateStock(product.id, "looseKg", e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </label>

                    <label className="block text-sm text-slate-600">
                      Whole chicken (birds)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={values.wholeBirds}
                        onChange={(e) =>
                          updateStock(product.id, "wholeBirds", e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-800">
                      Pre-packed chicken
                    </h3>

                    <div className="grid grid-cols-3 gap-3">
                      <label className="text-sm text-slate-600">
                        1kg packs
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={values.pack1}
                          onChange={(e) =>
                            updateStock(product.id, "pack1", e.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-slate-900 outline-none focus:border-blue-500"
                        />
                      </label>

                      <label className="text-sm text-slate-600">
                        2kg packs
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={values.pack2}
                          onChange={(e) =>
                            updateStock(product.id, "pack2", e.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-slate-900 outline-none focus:border-blue-500"
                        />
                      </label>

                      <label className="text-sm text-slate-600">
                        5kg packs
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={values.pack5}
                          onChange={(e) =>
                            updateStock(product.id, "pack5", e.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-slate-900 outline-none focus:border-blue-500"
                        />
                      </label>
                    </div>

                    <p className="text-xs text-slate-500">
                      These are packs already prepared and stored.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-4">
                  <button
                    onClick={() => saveStock(product.id)}
                    disabled={saving === product.id}
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {saving === product.id ? "Saving..." : "Save inventory"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
