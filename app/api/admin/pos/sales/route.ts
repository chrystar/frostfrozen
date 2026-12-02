import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase server environment variables.");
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

export async function GET(request: NextRequest) {
  try {
    const user = await authenticate(request);

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { searchParams } = new URL(request.url);

    const search = (searchParams.get("search") || "")
      .trim()
      .replace(/[,.()"\\]/g, " ")
      .replace(/[%_*]/g, " ")
      .trim();

    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") || "1", 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(searchParams.get("limit") || "25", 10) || 25
      )
    );

    const start = (page - 1) * limit;
    const end = start + limit - 1;

    let salesQuery = supabase
      .from("pos_sales")
      .select("*", { count: "exact" })
      .eq("status", "completed")
      .order("created_at", { ascending: false });

    if (search) {
      salesQuery = salesQuery.or(
        `receipt_number.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%`
      );
    }

    if (from) {
      salesQuery = salesQuery.gte("created_at", from);
    }

    if (to) {
      salesQuery = salesQuery.lte("created_at", to);
    }

    const {
      data: sales,
      error: salesError,
      count,
    } = await salesQuery.range(start, end);

    if (salesError) {
      console.error("POS sales history error:", salesError.message);

      return NextResponse.json(
        { error: "Unable to retrieve sales history." },
        { status: 500 }
      );
    }

    const saleIds = (sales || []).map((sale) => sale.id);

    let items: any[] = [];

    if (saleIds.length > 0) {
      const { data: saleItems, error: itemsError } = await supabase
        .from("pos_sale_items")
        .select("*")
        .in("sale_id", saleIds)
        .order("id", { ascending: true });

      if (itemsError) {
        console.error("POS sale items error:", itemsError.message);

        return NextResponse.json(
          { error: "Unable to retrieve purchased items." },
          { status: 500 }
        );
      }

      items = saleItems || [];
    }

    const salesWithItems = (sales || []).map((sale) => ({
      ...sale,
      items: items.filter((item) => item.sale_id === sale.id),
    }));

    return NextResponse.json({
      success: true,
      sales: salesWithItems,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    });
  } catch (error) {
    console.error("POS sales history API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}