
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  return createClient(supabaseUrl, serviceRoleKey);
}

async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.substring(7);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    return null;
  }

  const adminEmails = [
    process.env.ADMIN_EMAILS || "",
    process.env.ADMIN_EMAIL || "",
    process.env.NEXT_PUBLIC_ADMIN_EMAIL || "",
  ]
    .join(",")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  const email = (data.user.email || "").toLowerCase();
  const isAdmin = adminEmails.includes(email);
  const isManager = data.user.app_metadata?.role === "manager";

  if (!isAdmin && !isManager) {
    return null;
  }

  return data.user;
}

// GET: Retrieve products and their POS prices.
export async function GET(request: NextRequest) {
  try {
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();

    const [{ data: products, error: productsError }, { data: prices, error: pricesError }] =
      await Promise.all([
        supabase
          .from("products")
          .select("id, name")
          .order("name", { ascending: true }),

        supabase
          .from("pos_product_prices")
          .select("*")
          .order("product_id", { ascending: true }),
      ]);

    if (productsError) {
      console.error("POS pricing products error:", productsError.message);
      return NextResponse.json(
        { error: "Could not load products." },
        { status: 500 }
      );
    }

    if (pricesError) {
      console.error("POS pricing error:", pricesError.message);
      return NextResponse.json(
        { error: "Could not load POS prices." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      products: products || [],
      prices: prices || [],
    });
  } catch (error) {
    console.error("POS pricing GET error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

// POST: Create or update POS prices.
export async function POST(request: NextRequest) {
  try {
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const prices = body.prices;

    if (!Array.isArray(prices) || prices.length === 0) {
      return NextResponse.json(
        { error: "Please provide at least one price." },
        { status: 400 }
      );
    }

    const allowedSaleTypes = [
      "loose_kg",
      "whole_bird",
      "prepacked",
      "pack_on_demand",
    ];

    const rows = [];

    for (const item of prices) {
      const productId = Number(item.productId);
      const packSizeKg = Number(item.packSizeKg ?? 0);
      const unitPrice = Number(item.unitPrice);
      const saleType = item.saleType;

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !allowedSaleTypes.includes(saleType) ||
        !Number.isFinite(packSizeKg) ||
        packSizeKg < 0 ||
        !Number.isFinite(unitPrice) ||
        unitPrice <= 0
      ) {
        return NextResponse.json(
          { error: "One or more price entries are invalid." },
          { status: 400 }
        );
      }

      if (
        (saleType === "prepacked" && packSizeKg <= 0) ||
        (saleType !== "prepacked" && packSizeKg !== 0)
      ) {
        return NextResponse.json(
          { error: "Invalid pack size for the selected sale type." },
          { status: 400 }
        );
      }

      rows.push({
        product_id: productId,
        sale_type: saleType,
        pack_size_kg: packSizeKg,
        unit_price: unitPrice,
        updated_at: new Date().toISOString(),
      });
    }

    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("pos_product_prices")
      .upsert(rows, {
        onConflict: "product_id,sale_type,pack_size_kg",
      })
      .select();

    if (error) {
      console.error("POS pricing save error:", error.message);

      return NextResponse.json(
        { error: "Could not save POS prices." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      prices: data || [],
      message: "POS prices saved successfully.",
    });
  } catch (error) {
    console.error("POS pricing POST error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
