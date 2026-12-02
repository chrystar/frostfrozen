
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}


async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    console.error("POS inventory: No access token received.");
    return null;
  }

  const token = authorization.substring(7);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    console.error("POS inventory: Invalid session.", error?.message);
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

  // Existing admin accounts may have their role in user_metadata.
  // Manager access must use trusted app_metadata.
  const isAdmin = adminEmails.includes(email);
  const isManager = data.user.app_metadata?.role === "manager";

  if (!isAdmin && !isManager) {
    console.error("POS inventory: User is authenticated but lacks access.", {
      email,
      appRole: data.user.app_metadata?.role,
    });
    return null;
  }

  return data.user;
}


// GET: Retrieve products and inventory
export async function GET(request: NextRequest) {
  try {
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: products, error: productError } = await supabase
      .from("products")
      .select("*")
      .order("name");

    if (productError) throw productError;

    const { data: inventory, error: inventoryError } = await supabase
      .from("pos_inventory")
      .select("*");

    if (inventoryError) throw inventoryError;

    return NextResponse.json({
      products,
      inventory,
    });
  } catch (error) {
    console.error("POS inventory GET error:", error);

    return NextResponse.json(
      { error: "Unable to retrieve inventory." },
      { status: 500 }
    );
  }
}

// POST: Create or update inventory
export async function POST(request: NextRequest) {
  try {
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    const body = await request.json();

    const productId = Number(body.productId);
    const looseKg = Number(body.looseKg ?? 0);
    const wholeBirds = Number(body.wholeBirds ?? 0);
    const prepackedStock = body.prepackedStock ?? {};

    if (
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      !Number.isFinite(looseKg) ||
      looseKg < 0 ||
      !Number.isInteger(wholeBirds) ||
      wholeBirds < 0 ||
      !prepackedStock ||
      typeof prepackedStock !== "object" ||
      Array.isArray(prepackedStock)
    ) {
      return NextResponse.json(
        { error: "Invalid inventory information." },
        { status: 400 }
      );
    }

    for (const [size, quantity] of Object.entries(prepackedStock)) {
      const packSize = Number(size);
      const packQuantity = Number(quantity);

      if (
        !Number.isFinite(packSize) ||
        packSize <= 0 ||
        !Number.isInteger(packQuantity) ||
        packQuantity < 0
      ) {
        return NextResponse.json(
          { error: "Invalid pack size or pack quantity." },
          { status: 400 }
        );
      }
    }

    const supabase = getSupabaseAdmin();

    const { data: product, error: productError } = await supabase
      .from("products")
      .select("id")
      .eq("id", productId)
      .single();

    if (productError || !product) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    const { data, error } = await supabase
      .from("pos_inventory")
      .upsert(
        {
          product_id: productId,
          loose_kg: looseKg,
          whole_birds: wholeBirds,
          prepacked_stock: prepackedStock,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "product_id" }
      )
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      message: "Inventory updated successfully.",
      inventory: data,
    });
  } catch (error) {
    console.error("POS inventory POST error:", error);

    return NextResponse.json(
      { error: "Unable to update inventory." },
      { status: 500 }
    );
  }
}
