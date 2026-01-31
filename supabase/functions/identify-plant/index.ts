import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const decodeBase64ToBytes = (base64: string) => {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};

const parseDataUrl = (input: string): { mime: string; base64: string } => {
  const trimmed = String(input || "").trim();
  if (trimmed.startsWith("data:")) {
    const comma = trimmed.indexOf(",");
    if (comma === -1) return { mime: "image/jpeg", base64: "" };
    const meta = trimmed.slice(5, comma);
    const mime = meta.split(";")[0] || "image/jpeg";
    const base64 = trimmed.slice(comma + 1);
    return { mime, base64 };
  }
  return { mime: "image/jpeg", base64: trimmed };
};

type IdentifyPlantResponse = {
  plant_name: string;
  scientific_name: string;
  family?: string;
  confidence: number;
  organ?: string | null;
  alternatives?: Array<{ plant_name: string; scientific_name: string; confidence: number; organ?: string | null }>;
  identifying_features?: string;
  native_region?: string;
  health_status: string;
  diagnosis: string;
  care_summary?: string;
  recommendations: string[];
  wikipedia_url?: string | null;
  wikipedia_title?: string | null;
  common_uses?: string | null;
  interesting_facts?: string | null;
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { imageBase64, organ } = await req.json();
    
    if (!imageBase64) {
      return new Response(
        JSON.stringify({ error: 'Image is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const PLANTNET_API_KEY = Deno.env.get('PLANTNET_API_KEY');
    if (!PLANTNET_API_KEY) {
      return new Response(
        JSON.stringify({ error: 'PLANTNET_API_KEY is not configured' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { mime, base64 } = parseDataUrl(imageBase64);
    if (!base64) {
      return new Response(
        JSON.stringify({ error: 'Invalid image data' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const requestedOrgan = typeof organ === 'string' && organ.trim().length > 0 ? organ.trim().toLowerCase() : null;
    const organCandidates = requestedOrgan ? [requestedOrgan] : ['leaf', 'flower', 'fruit'];

    const bytes = decodeBase64ToBytes(base64);
    const endpoint = `https://my-api.plantnet.org/v2/identify/all?api-key=${encodeURIComponent(PLANTNET_API_KEY)}`;

    let lastUpstreamStatus: number | null = null;
    let lastUpstreamBody: string | null = null;

    const collected: Array<{ plant_name: string; scientific_name: string; confidence: number; organ?: string | null }> = [];
    let bestPick: { plant_name: string; scientific_name: string; confidence: number; organ?: string | null } | null = null;

    for (const organValue of organCandidates) {
      const form = new FormData();
      form.append('images', new Blob([bytes], { type: mime || 'image/jpeg' }), 'plant.jpg');
      form.append('organs', organValue);

      const response = await fetch(endpoint, {
        method: 'POST',
        body: form,
      });

      if (!response.ok) {
        lastUpstreamStatus = response.status;
        lastUpstreamBody = await response.text();
        console.error('PlantNet error:', response.status, lastUpstreamBody);

        if (response.status === 401 || response.status === 403) {
          const payload: Record<string, unknown> = {
            error:
              'PlantNet rejected the request (401/403). Check that PLANTNET_API_KEY is set correctly in Supabase Edge Function secrets.',
            plantnet_status: response.status,
            plantnet_body: lastUpstreamBody,
          };
          return new Response(JSON.stringify(payload), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (response.status === 429) {
          const payload: Record<string, unknown> = {
            error: 'PlantNet rate limit exceeded. Please try again later.',
            plantnet_status: response.status,
            plantnet_body: lastUpstreamBody,
          };
          return new Response(JSON.stringify(payload), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        continue;
      }

      const data: any = await response.json();
      const results: any[] = Array.isArray(data?.results) ? data.results : [];
      for (const r of results.slice(0, 3)) {
        const score = typeof r?.score === 'number' ? r.score : 0;
        const species = r?.species || null;
        const sci =
          typeof species?.scientificNameWithoutAuthor === 'string'
            ? species.scientificNameWithoutAuthor
            : typeof species?.scientificName === 'string'
              ? species.scientificName
              : '';
        if (!sci) continue;
        const common =
          Array.isArray(species?.commonNames) && typeof species.commonNames[0] === 'string'
            ? species.commonNames[0]
            : sci;
        const item = { plant_name: common || sci, scientific_name: sci, confidence: score, organ: organValue };
        collected.push(item);
        if (!bestPick || item.confidence > bestPick.confidence) bestPick = item;
      }
    }

    if (!bestPick) {
      const payload: Record<string, unknown> = {
        error:
          'PlantNet returned no matches for this photo. Try a closer photo of leaves/flowers/fruits in good light.',
      };
      if (lastUpstreamStatus) payload.plantnet_status = lastUpstreamStatus;
      if (lastUpstreamBody) payload.plantnet_body = lastUpstreamBody;
      return new Response(JSON.stringify(payload), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const score = bestPick.confidence;
    const sci = bestPick.scientific_name;

    if (sci === 'Plant' || score <= 0) {
      return new Response(
        JSON.stringify({ error: 'PlantNet could not confidently identify this plant. Please try another photo.' }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result: IdentifyPlantResponse = {
      plant_name: bestPick.plant_name,
      scientific_name: sci,
      family: undefined,
      confidence: score,
      organ: bestPick.organ || null,
      alternatives: Array.from(
        new Map(
          collected
            .sort((a, b) => b.confidence - a.confidence)
            .map((x) => [`${x.scientific_name}`.toLowerCase(), x])
        ).values()
      ).slice(0, 3),
      identifying_features: undefined,
      native_region: undefined,
      health_status: 'unknown',
      diagnosis: 'Identified from the uploaded photo.',
      care_summary: undefined,
      recommendations: [
        'Take a clearer close-up photo of leaves/flowers for better accuracy',
        'Use good lighting and avoid blur',
        'Try multiple angles',
      ],
      wikipedia_url: null,
      wikipedia_title: null,
      common_uses: null,
      interesting_facts: null,
    };

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('Error in identify-plant function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to identify plant';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
