import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getExtensionFromContentType(contentType: string | null | undefined) {
  const ct = (contentType || "").toLowerCase();
  if (ct.includes("png")) return "png";
  if (ct.includes("webp")) return "webp";
  if (ct.includes("gif")) return "gif";
  return "jpg";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SERVICE_ROLE_KEY = Deno.env.get("SERVICE_ROLE_KEY");

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return new Response(JSON.stringify({ error: "Server is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
      },
    });

    const body = await req.json();
    const bucket = String(body?.bucket || "");
    const path = String(body?.path || "");
    const base64 = String(body?.base64 || "");
    const contentType = typeof body?.contentType === "string" ? body.contentType : null;

    const headerAuth = req.headers.get("Authorization") || "";
    const headerToken = headerAuth.toLowerCase().startsWith("bearer ") ? headerAuth.slice(7).trim() : "";
    const accessToken = typeof body?.accessToken === "string" ? body.accessToken : headerToken;

    if (!accessToken) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(accessToken);

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allowedBuckets = new Set(["farm-images", "marketplace-images", "avatars"]);
    if (!allowedBuckets.has(bucket)) {
      return new Response(JSON.stringify({ error: "Invalid bucket" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!path.startsWith(`${user.id}/`)) {
      return new Response(JSON.stringify({ error: "Invalid path" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!bucket || !path || !base64) {
      return new Response(JSON.stringify({ error: "bucket, path and base64 are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const dataUrlPrefix = /^data:.*;base64,/;
    const rawBase64 = base64.replace(dataUrlPrefix, "");

    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(rawBase64), (c) => c.charCodeAt(0));
    } catch {
      return new Response(JSON.stringify({ error: "Invalid base64" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const inferredExt = getExtensionFromContentType(contentType);
    const inferredContentType = contentType || (inferredExt === "png" ? "image/png" : inferredExt === "webp" ? "image/webp" : inferredExt === "gif" ? "image/gif" : "image/jpeg");

    const { error: uploadError } = await supabaseAdmin.storage.from(bucket).upload(path, bytes, {
      cacheControl: "3600",
      upsert: false,
      contentType: inferredContentType,
    });

    if (uploadError) {
      return new Response(JSON.stringify({ error: uploadError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const publicUrl = supabaseAdmin.storage.from(bucket).getPublicUrl(path).data?.publicUrl || null;

    return new Response(JSON.stringify({ publicUrl, path }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
