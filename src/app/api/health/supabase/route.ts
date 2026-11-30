import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        connected: false,
        message: "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local",
      },
      { status: 200 }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ configured: false, connected: false }, { status: 200 });
    }

    const { count, error } = await supabase
      .from("component_categories")
      .select("*", { count: "exact", head: true });

    if (error) {
      return NextResponse.json(
        {
          configured: true,
          connected: true,
          schemaReady: false,
          error: error.message,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      configured: true,
      connected: true,
      schemaReady: true,
      categoriesCount: count ?? 0,
    });
  } catch (e) {
    return NextResponse.json(
      {
        configured: true,
        connected: false,
        error: (e as Error).message,
      },
      { status: 500 }
    );
  }
}
