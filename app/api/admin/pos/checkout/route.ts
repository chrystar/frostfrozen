
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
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
    console.error("POS checkout: Invalid session.", error?.message);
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
    console.error("POS checkout: User lacks access.", {
      email,
      appRole: data.user.app_metadata?.role,
    });

    return null;
  }

  return data.user;
}

export async function POST(request: NextRequest) {
  try {
    // Verify the logged-in cashier.
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "You are not authorised to complete POS sales." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const {
      customerName,
      customerPhone,
      paymentMethod,
      discount,
      items,
    } = body;

    // Validate payment method.
    const allowedPaymentMethods = [
      "cash",
      "transfer",
      "card",
      "paystack",
    ];

    if (!allowedPaymentMethods.includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Please select a valid payment method." },
        { status: 400 }
      );
    }

    // Validate discount.
    const parsedDiscount = Number(discount ?? 0);

    if (
      !Number.isFinite(parsedDiscount) ||
      parsedDiscount < 0
    ) {
      return NextResponse.json(
        { error: "Please enter a valid discount." },
        { status: 400 }
      );
    }

    // Validate cart.
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Your cart is empty." },
        { status: 400 }
      );
    }

    if (items.length > 100) {
      return NextResponse.json(
        { error: "Too many items in one sale." },
        { status: 400 }
      );
    }

    const allowedSaleTypes = [
      "loose_kg",
      "whole_bird",
      "prepacked",
      "pack_on_demand",
    ];

    for (const item of items) {
      if (
        !Number.isInteger(Number(item.productId)) ||
        Number(item.productId) <= 0
      ) {
        return NextResponse.json(
          { error: "A cart item has an invalid product." },
          { status: 400 }
        );
      }

      if (!allowedSaleTypes.includes(item.saleType)) {
        return NextResponse.json(
          { error: "A cart item has an invalid sale type." },
          { status: 400 }
        );
      }

      const quantity = Number(item.quantity);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return NextResponse.json(
          { error: "A cart item has an invalid quantity." },
          { status: 400 }
        );
      }

      if (
        ["whole_bird", "prepacked", "pack_on_demand"].includes(
          item.saleType
        ) &&
        !Number.isInteger(quantity)
      ) {
        return NextResponse.json(
          { error: "This sale type requires a whole-number quantity." },
          { status: 400 }
        );
      }

      if (
        ["prepacked", "pack_on_demand"].includes(item.saleType) &&
        (!Number.isFinite(Number(item.packSizeKg)) ||
          Number(item.packSizeKg) <= 0)
      ) {
        return NextResponse.json(
          { error: "A valid pack size is required." },
          { status: 400 }
        );
      }
    }

    // Customer details are optional.
    const cleanCustomerName =
      typeof customerName === "string"
        ? customerName.trim().slice(0, 150)
        : null;

    const cleanCustomerPhone =
      typeof customerPhone === "string"
        ? customerPhone.trim().slice(0, 30)
        : null;

    // Only send the required cart information.
    // Prices are deliberately not accepted from the browser.
    const cleanItems = items.map((item: any) => ({
      productId: Number(item.productId),
      saleType: item.saleType,
      quantity: Number(item.quantity),
      packSizeKg:
        item.packSizeKg == null || item.packSizeKg === ""
          ? null
          : Number(item.packSizeKg),
      label:
        typeof item.label === "string"
          ? item.label.trim().slice(0, 100)
          : null,
    }));

    const supabase = getSupabaseAdmin();

    // Process sale, sale items and stock deductions atomically.
    const { data, error } = await supabase.rpc(
      "complete_pos_sale",
      {
        p_cashier_id: user.id,
        p_cashier_email: user.email,
        p_customer_name: cleanCustomerName,
        p_customer_phone: cleanCustomerPhone,
        p_payment_method: paymentMethod,
        p_discount: parsedDiscount,
        p_items: cleanItems,
      }
    );

    if (error) {
      console.error("POS checkout database error:", error.message);

      return NextResponse.json(
        { error: error.message || "Unable to complete this sale." },
        { status: 400 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("POS checkout error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while processing the sale." },
      { status: 500 }
    );
  }
}
