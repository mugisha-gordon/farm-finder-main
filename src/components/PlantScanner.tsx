import { useState, useRef, useEffect } from "react";
import { Camera, Upload, Loader2, Leaf, AlertCircle, CheckCircle2, MapPin, Info, Sparkles, ExternalLink, BookOpen, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addPlantScan } from "@/lib/scanHistory";
import { supabase } from "@/integrations/supabase/client";

let mobilenetModelPromise: Promise<any> | null = null;
const getMobileNetModel = () => {
  if (!mobilenetModelPromise) {
    mobilenetModelPromise = (async () => {
      await import("@tensorflow/tfjs");
      const mobilenet = await import("@tensorflow-models/mobilenet");
      return mobilenet.load();
    })();
  }
  return mobilenetModelPromise;
};

interface ScanResult {
  plant_name: string;
  scientific_name: string;
  family?: string;
  confidence: number;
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
}

export function PlantScanner() {
  const [isScanning, setIsScanning] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [resultSource, setResultSource] = useState<"plantnet" | "offline" | null>(null);
  const [relatedImages, setRelatedImages] = useState<string[]>([]);
  const [isLoadingImages, setIsLoadingImages] = useState(false);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [imageViewerIndex, setImageViewerIndex] = useState(0);
  const [useHighAccuracy, setUseHighAccuracy] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const getInvokeErrorMessage = (err: any): { status?: number; message: string } => {
    const status: number | undefined = typeof err?.status === "number" ? err.status : err?.context?.status;
    const body = err?.context?.body;

    if (typeof body === "string" && body.trim().length > 0) {
      try {
        const parsed = JSON.parse(body);
        if (parsed?.error) return { status, message: String(parsed.error) };
      } catch {
        return { status, message: body };
      }
    }

    if (body && typeof body === "object" && body.error) {
      return { status, message: String(body.error) };
    }

    return { status, message: err?.message ? String(err.message) : "High accuracy scan failed" };
  };

  const openImageViewerAt = (index: number) => {
    setImageViewerIndex(index);
    setIsImageViewerOpen(true);
  };

  const downscaleDataUrl = async (dataUrl: string, maxDim = 1024, quality = 0.85): Promise<string> => {
    try {
      const img = await loadImageEl(dataUrl);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return dataUrl;

      const scale = Math.min(1, maxDim / Math.max(w, h));
      if (scale >= 1) return dataUrl;

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return dataUrl;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", quality);
    } catch {
      return dataUrl;
    }
  };

  const fetchWikipediaSummary = async (title: string) => {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch Wikipedia summary");
    const json: any = await res.json();
    const pageUrl: string | null = json?.content_urls?.desktop?.page || json?.content_urls?.mobile?.page || null;
    const extract: string | null = typeof json?.extract === "string" ? json.extract : null;
    const displayTitle: string | null = typeof json?.title === "string" ? json.title : null;
    return { pageUrl, extract, displayTitle };
  };

  const normalizeLabel = (label: string) => {
    return label
      .replace(/\(.*?\)/g, "")
      .split(",")[0]
      .trim()
      .replace(/\s+/g, " ");
  };

  const resolveWikipediaFromPredictions = async (
    preds: Array<{ className: string; probability: number }>
  ): Promise<{ wikiTitle: string | null; summary: { pageUrl: string | null; extract: string | null; displayTitle: string | null } | null }> => {
    const candidates: string[] = [];
    preds.slice(0, 5).forEach((p) => {
      if (!p?.className) return;
      const base = normalizeLabel(String(p.className));
      if (base) {
        candidates.push(base);
        candidates.push(`${base} plant`);
        candidates.push(`${base} tree`);
        candidates.push(`${base} flower`);
      }
    });

    const seen = new Set<string>();
    for (const q of candidates) {
      const key = q.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const wikiTitle = await searchWikipediaTitle(q, { requirePlantLike: true });
      if (!wikiTitle) continue;
      try {
        const summary = await fetchWikipediaSummary(wikiTitle);
        return { wikiTitle, summary };
      } catch {
        continue;
      }
    }

    return { wikiTitle: null, summary: null };
  };

  const isPlantLikeSummary = (summary: { extract: string | null; displayTitle: string | null } | null) => {
    const text = `${summary?.displayTitle || ""} ${summary?.extract || ""}`.toLowerCase();
    if (!text) return false;
    if (text.includes("disambiguation")) return false;
    if (text.includes("snake") && !text.includes("snake plant")) return false;
    return (
      text.includes("plant") ||
      text.includes("flower") ||
      text.includes("tree") ||
      text.includes("shrub") ||
      text.includes("succulent") ||
      text.includes("species of")
    );
  };

  const searchWikipediaTitle = async (
    query: string,
    opts?: { requirePlantLike?: boolean; preferScientificName?: string | null }
  ): Promise<string | null> => {
    const base = "https://en.wikipedia.org/w/api.php?origin=*";
    const url = `${base}&action=query&format=json&list=search&srsearch=${encodeURIComponent(query)}&srlimit=5`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json: any = await res.json();
    const items: any[] = Array.isArray(json?.query?.search) ? json.query.search : [];

    const prefer = (opts?.preferScientificName || "").toLowerCase().trim();
    for (const it of items) {
      const raw = it?.title;
      if (typeof raw !== "string" || raw.length === 0) continue;
      const candidate = raw.replace(/\s+/g, "_");
      try {
        const summary = await fetchWikipediaSummary(candidate);
        if (prefer) {
          const st = `${summary?.displayTitle || ""}`.toLowerCase();
          const ex = `${summary?.extract || ""}`.toLowerCase();
          if (st.includes(prefer) || ex.includes(prefer)) return candidate;
        }
        if (opts?.requirePlantLike) {
          if (isPlantLikeSummary(summary)) return candidate;
          continue;
        }
        return candidate;
      } catch {
        continue;
      }
    }

    return null;
  };

  const loadImageEl = (dataUrl: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to load image"));
      img.src = dataUrl;
    });

  const gotoPrevImage = (images: string[]) => {
    if (images.length === 0) return;
    setImageViewerIndex((i) => (i - 1 + images.length) % images.length);
  };

  const gotoNextImage = (images: string[]) => {
    if (images.length === 0) return;
    setImageViewerIndex((i) => (i + 1) % images.length);
  };

  const getWikipediaTitleForResult = (r: ScanResult | null): string | null => {
    if (!r) return null;
    if (r.wikipedia_title) return r.wikipedia_title;
    if (r.wikipedia_url) {
      try {
        const url = new URL(r.wikipedia_url);
        const path = url.pathname || "";
        const wikiPrefix = "/wiki/";
        const idx = path.indexOf(wikiPrefix);
        if (idx !== -1) {
          const raw = path.slice(idx + wikiPrefix.length);
          const title = decodeURIComponent(raw);
          return title || null;
        }
      } catch {
      }
    }

    if (r.scientific_name) {
      return r.scientific_name.replace(/\s+/g, "_");
    }

    return null;
  };

  const fetchWikipediaImages = async (title: string): Promise<string[]> => {
    try {
      const restRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`
      );

      if (restRes.ok) {
        const restJson: any = await restRes.json();
        const items: any[] = Array.isArray(restJson?.items) ? restJson.items : [];
        const urls = items
          .filter((i) => i?.type === "image")
          .map((i) => i?.original?.source || i?.srcset?.[i?.srcset?.length - 1]?.src)
          .filter(Boolean)
          .slice(0, 12);

        if (urls.length > 0) {
          return Array.from(new Set(urls));
        }
      }
    } catch {
    }

    const base = "https://en.wikipedia.org/w/api.php?origin=*";

    const imagesRes = await fetch(
      `${base}&action=query&format=json&titles=${encodeURIComponent(title)}&prop=images&imlimit=30`
    );

    if (!imagesRes.ok) {
      throw new Error("Failed to fetch Wikipedia images");
    }

    const imagesJson: any = await imagesRes.json();
    const pages = imagesJson?.query?.pages;
    const page = pages ? (Object.values(pages)[0] as any) : null;
    const imageTitles: string[] = Array.isArray(page?.images)
      ? page.images.map((img: any) => img?.title).filter(Boolean)
      : [];

    const filtered = imageTitles
      .filter((t) => typeof t === "string")
      .filter((t) => /\.(jpg|jpeg|png)$/i.test(t))
      .slice(0, 12);

    if (filtered.length === 0) return [];

    const titlesParam = filtered.map((t) => encodeURIComponent(t)).join("|");
    const infoRes = await fetch(
      `${base}&action=query&format=json&prop=imageinfo&iiprop=url&titles=${titlesParam}`
    );

    if (!infoRes.ok) {
      throw new Error("Failed to fetch image urls");
    }

    const infoJson: any = await infoRes.json();
    const infoPages = infoJson?.query?.pages;
    const urls: string[] = infoPages
      ? (Object.values(infoPages) as any[])
          .map((p) => p?.imageinfo?.[0]?.url)
          .filter(Boolean)
      : [];

    return Array.from(new Set(urls));
  };

  useEffect(() => {
    const title = getWikipediaTitleForResult(result);
    if (!title) {
      setRelatedImages([]);
      setIsLoadingImages(false);
      return;
    }
    let isCancelled = false;

    const run = async () => {
      setIsLoadingImages(true);
      try {
        const urls = await fetchWikipediaImages(title);
        if (!isCancelled) setRelatedImages(urls);
      } catch (e) {
        if (!isCancelled) setRelatedImages([]);
      } finally {
        if (!isCancelled) setIsLoadingImages(false);
      }
    };

    run();

    return () => {
      isCancelled = true;
    };
  }, [result?.wikipedia_title, result?.scientific_name, result?.wikipedia_url, result?.plant_name]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      setPreview(base64);
      await scanPlant(base64);
    };
    reader.readAsDataURL(file);
  };

  const scanPlant = async (imageBase64: string) => {
    setIsScanning(true);
    setResult(null);
    setResultSource(null);

    try {
      if (useHighAccuracy) {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        if (!accessToken) {
          setUseHighAccuracy(false);
          toast({
            title: "Sign In Required for High Accuracy",
            description:
              "Your deployed plant-identification Edge Function is currently protected and requires authentication. Please sign in, or redeploy the function with verify_jwt=false to allow public access.",
            variant: "destructive",
          });
        } else {
        try {
          const compressed = await downscaleDataUrl(imageBase64, 1024, 0.85);
          const { data, error } = await supabase.functions.invoke("identify-plant", {
            body: { imageBase64: compressed },
          });

          if (error || (data && data.error)) {
            const extracted = data && data.error
              ? { status: (error as any)?.status, message: String(data.error) }
              : getInvokeErrorMessage(error);
            const status = extracted.status;
            const msg = extracted.message;

            if (status === 401 || /unauthorized/i.test(msg) || /\b401\b/.test(msg)) {
              setUseHighAccuracy(false);
              toast({
                title: "High Accuracy Not Available",
                description:
                  "Your deployed 'identify-plant' Edge Function is rejecting requests (401). Redeploy it with JWT verification disabled (verify_jwt=false) or sign in, then try again. High accuracy mode was turned off to prevent repeated errors.",
                variant: "destructive",
              });
            } else {
              toast({
                title: "High Accuracy Scan Failed",
                description: status ? `${msg} (status ${status})` : msg,
                variant: "destructive",
              });
            }
          }

          if (!error && data && !data.error) {
            const plantName = typeof data.plant_name === "string" ? data.plant_name : "Plant";
            const scientificName = typeof data.scientific_name === "string" ? data.scientific_name : plantName;
            const confidence = typeof data.confidence === "number" ? data.confidence : 0;
            const alternatives = Array.isArray(data.alternatives)
              ? data.alternatives
                  .map((a: any) => ({
                    plant_name: typeof a?.plant_name === "string" ? a.plant_name : "",
                    scientific_name: typeof a?.scientific_name === "string" ? a.scientific_name : "",
                    confidence: typeof a?.confidence === "number" ? a.confidence : 0,
                    organ: typeof a?.organ === "string" ? a.organ : null,
                  }))
                  .filter((a: any) => a.scientific_name)
              : undefined;

            const searchQuery = `${scientificName || plantName} plant`;
            const wikiTitle = await searchWikipediaTitle(searchQuery, {
              requirePlantLike: true,
              preferScientificName: scientificName || null,
            });
            let wikiSummary: { pageUrl: string | null; extract: string | null; displayTitle: string | null } | null = null;
            if (wikiTitle) {
              try {
                wikiSummary = await fetchWikipediaSummary(wikiTitle);
              } catch {
              }
            }

            const displayName = wikiSummary?.displayTitle || plantName;
            const extract = wikiSummary?.extract;
            const pageUrl = wikiSummary?.pageUrl || null;

            const highAcc: ScanResult = {
              plant_name: displayName || plantName,
              scientific_name: scientificName || displayName || plantName,
              family: undefined,
              confidence,
              alternatives,
              identifying_features: extract || undefined,
              native_region: undefined,
              health_status: "unknown",
              diagnosis: extract || "Identified from the uploaded photo.",
              care_summary: undefined,
              recommendations: Array.isArray(data.recommendations) ? data.recommendations : [
                "Take a clearer close-up photo of leaves/flowers for better accuracy",
                "Use good lighting and avoid blur",
                "Try multiple angles",
              ],
              wikipedia_url: pageUrl,
              wikipedia_title: wikiTitle,
              common_uses: null,
              interesting_facts: null,
            };

            setResult(highAcc);
            setResultSource("plantnet");
            try {
              addPlantScan({ image_base64: imageBase64, result: highAcc });
            } catch (e) {
              console.error("Failed to save scan history:", e);
            }
            return;
          }
        } catch (e: any) {
          const msg = e?.message ? String(e.message) : "High accuracy scan failed";
          if (/unauthorized/i.test(msg) || /\b401\b/.test(msg)) {
            setUseHighAccuracy(false);
            toast({
              title: "High Accuracy Not Available",
              description:
                "Your deployed 'identify-plant' Edge Function is rejecting requests (401). Redeploy it with JWT verification disabled (verify_jwt=false) or sign in, then try again. High accuracy mode was turned off to prevent repeated errors.",
              variant: "destructive",
            });
          }
        }
        }
      }

      const model = await getMobileNetModel();
      const img = await loadImageEl(imageBase64);
      const preds: Array<{ className: string; probability: number }> = await model.classify(img);
      const best = preds?.[0];

      const rawLabel = typeof best?.className === "string" ? best.className : "plant";
      const label = normalizeLabel(rawLabel) || "Plant";
      const confidence = typeof best?.probability === "number" ? best.probability : 0;

      const { wikiTitle, summary: wikiSummary } = await resolveWikipediaFromPredictions(preds);

      const displayName = wikiSummary?.displayTitle || label;
      const extract = wikiSummary?.extract;
      const pageUrl = wikiSummary?.pageUrl || null;

      const data: ScanResult = {
        plant_name: displayName || label,
        scientific_name: displayName || label,
        family: undefined,
        confidence,
        identifying_features: extract || `Likely: ${label}`,
        native_region: undefined,
        health_status: "unknown",
        diagnosis:
          extract ||
          "Identified from the uploaded photo using an on-device model. Wikipedia page could not be resolved for a more detailed description.",
        care_summary: undefined,
        recommendations: [
          "Take a clearer close-up photo of leaves/flowers for better accuracy",
          "Use good lighting and avoid blur",
          "Try multiple angles",
        ],
        wikipedia_url: pageUrl,
        wikipedia_title: wikiTitle,
        common_uses: null,
        interesting_facts: null,
      };

      setResult(data);
      setResultSource("offline");

      try {
        addPlantScan({ image_base64: imageBase64, result: data });
      } catch (e) {
        console.error("Failed to save scan history:", e);
      }
    } catch (error: any) {
      console.error('Scan error:', error);
      toast({
        title: "Scan Failed",
        description: error.message || "Failed to identify plant. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsScanning(false);
    }
  };

  const getHealthColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'from-leaf/20 to-leaf/5 border-leaf/40 text-leaf';
      case 'mild_issues': return 'from-sun/20 to-sun/5 border-sun/40 text-sun';
      case 'moderate_issues': return 'from-orange-500/20 to-orange-500/5 border-orange-500/40 text-orange-500';
      case 'severe_issues': return 'from-tomato/20 to-tomato/5 border-tomato/40 text-tomato';
      default: return 'from-muted to-muted/50 border-border text-muted-foreground';
    }
  };

  const getHealthIcon = (status: string) => {
    switch (status) {
      case 'healthy': return <CheckCircle2 className="h-6 w-6" />;
      default: return <AlertCircle className="h-6 w-6" />;
    }
  };

  const getHealthLabel = (status: string) => {
    switch (status) {
      case 'healthy': return 'Healthy';
      case 'mild_issues': return 'Mild Issues';
      case 'moderate_issues': return 'Moderate Issues';
      case 'severe_issues': return 'Severe Issues';
      default: return 'Not assessed';
    }
  };

  const resetScanner = () => {
    setPreview(null);
    setResult(null);
    setResultSource(null);
    setRelatedImages([]);
    setIsLoadingImages(false);
    setIsImageViewerOpen(false);
    setImageViewerIndex(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openWikipedia = () => {
    const title = result?.wikipedia_title || (result?.scientific_name ? result.scientific_name.replace(/\s+/g, "_") : null);
    if (result?.wikipedia_url) {
      window.open(result.wikipedia_url, "_blank");
      return;
    }
    if (title) {
      const searchUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`;
      window.open(searchUrl, "_blank");
    }
  };

  return (
    <div className="space-y-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      <AnimatePresence mode="wait">
        {!preview ? (
          <motion.div
            key="upload"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <Card className="border-2 border-dashed border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent hover:from-primary/15 hover:via-primary/10 transition-all duration-300 cursor-pointer overflow-hidden group"
              onClick={() => fileInputRef.current?.click()}>
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary to-leaf flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform duration-300">
                    <Leaf className="h-12 w-12 text-white" />
                  </div>
                  <div className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-sun flex items-center justify-center animate-pulse">
                    <Sparkles className="h-4 w-4 text-white" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2">
                  AI Plant Scanner
                </h3>
                <p className="text-muted-foreground text-sm mb-6 max-w-xs">
                  Identify plants from a photo and view Wikipedia details and a photo gallery
                </p>
                <div className="w-full max-w-xs mb-4">
                  <button
                    type="button"
                    className={cn(
                      "w-full text-left text-sm px-3 py-2 rounded-lg border",
                      useHighAccuracy ? "border-primary/40 bg-primary/5" : "border-border bg-background"
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      setUseHighAccuracy((v) => !v);
                    }}
                  >
                    High accuracy mode: {useHighAccuracy ? "On" : "Off"}
                  </button>
                </div>
                <div className="flex gap-3">
                  <Button variant="default" size="lg" className="gap-2 shadow-md">
                    <Camera className="h-5 w-5" />
                    Take Photo
                  </Button>
                  <Button variant="outline" size="lg" className="gap-2">
                    <Upload className="h-5 w-5" />
                    Upload
                  </Button>
                </div>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-4"
          >
            {/* Image Preview */}
            <Card className="overflow-hidden shadow-xl rounded-2xl">
              <div className="relative aspect-square">
                <img
                  src={preview}
                  alt="Scanned plant"
                  className="w-full h-full object-cover"
                />
                {isScanning && (
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/60 backdrop-blur-sm flex flex-col items-center justify-center">
                    <div className="relative">
                      <div className="w-20 h-20 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
                      <Leaf className="absolute inset-0 m-auto h-8 w-8 text-primary" />
                    </div>
                    <p className="text-foreground font-semibold mt-4">Analyzing plant...</p>
                    <p className="text-muted-foreground text-sm">AI is identifying species & health</p>
                  </div>
                )}
                {result && !isScanning && (
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background via-background/95 to-transparent p-4 pt-12">
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className="bg-primary/90">{Math.round((result.confidence || 0) * 100)}% Confidence</Badge>
                          {resultSource && (
                            <Badge variant="outline" className="bg-background/80">
                              {resultSource === "plantnet" ? "PlantNet" : "Offline"}
                            </Badge>
                          )}
                          {resultSource === "offline" && (
                            <Badge variant="outline" className="bg-background/80">
                              Low accuracy fallback
                            </Badge>
                          )}
                          {resultSource === "plantnet" && (result.confidence || 0) < 0.5 && (
                            <Badge variant="outline" className="bg-background/80">
                              Low confidence
                            </Badge>
                          )}
                        </div>
                        <h2 className="text-2xl font-bold text-foreground leading-tight">{result.plant_name}</h2>
                        <p className="text-primary italic font-medium">{result.scientific_name}</p>
                      </div>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="rounded-full shadow-lg"
                        onClick={(e) => { e.stopPropagation(); openWikipedia(); }}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {result && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="space-y-3"
              >
                {/* Quick Info Pills */}
                <div className="flex flex-wrap gap-2">
                  {result.family && (
                    <Badge variant="outline" className="py-1.5 px-3 bg-background/80 backdrop-blur">
                      <Leaf className="h-3 w-3 mr-1.5 text-primary" />
                      {result.family}
                    </Badge>
                  )}
                  {result.native_region && (
                    <Badge variant="outline" className="py-1.5 px-3 bg-background/80 backdrop-blur">
                      <MapPin className="h-3 w-3 mr-1.5 text-primary" />
                      {result.native_region.split('.')[0]}
                    </Badge>
                  )}
                </div>

                {/* Health Status Card */}
                <Card className={cn(
                  "p-4 border-2 bg-gradient-to-br overflow-hidden relative",
                  getHealthColor(result.health_status)
                )}>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-full bg-background/50 backdrop-blur">
                      {getHealthIcon(result.health_status)}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold text-lg">{getHealthLabel(result.health_status)}</h4>
                      <p className="text-sm opacity-90 mt-1">{result.diagnosis}</p>
                    </div>
                  </div>
                </Card>

                {resultSource === "plantnet" && (result.confidence || 0) < 0.5 && result.alternatives && result.alternatives.length > 1 && (
                  <Card className="p-4">
                    <h4 className="font-semibold text-foreground mb-2">Possible matches</h4>
                    <div className="space-y-2">
                      {result.alternatives.slice(0, 3).map((a) => (
                        <button
                          key={a.scientific_name}
                          type="button"
                          className="w-full text-left rounded-md border px-3 py-2 hover:bg-muted"
                          onClick={async () => {
                            const searchQuery = `${a.scientific_name} plant`;
                            const wikiTitle = await searchWikipediaTitle(searchQuery, {
                              requirePlantLike: true,
                              preferScientificName: a.scientific_name,
                            });
                            let wikiSummary: { pageUrl: string | null; extract: string | null; displayTitle: string | null } | null = null;
                            if (wikiTitle) {
                              try {
                                wikiSummary = await fetchWikipediaSummary(wikiTitle);
                              } catch {
                              }
                            }
                            setResult((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    plant_name: wikiSummary?.displayTitle || a.plant_name,
                                    scientific_name: a.scientific_name,
                                    wikipedia_title: wikiTitle,
                                    wikipedia_url: wikiSummary?.pageUrl || null,
                                    identifying_features: wikiSummary?.extract || prev.identifying_features,
                                    diagnosis: wikiSummary?.extract || prev.diagnosis,
                                  }
                                : prev
                            );
                          }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="font-medium text-foreground">{a.plant_name}</div>
                              <div className="text-xs text-muted-foreground italic">{a.scientific_name}</div>
                            </div>
                            <Badge variant="outline">{Math.round((a.confidence || 0) * 100)}%</Badge>
                          </div>
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      If your plant is far away or blurry, take a closer photo of leaves/flowers/fruits.
                    </p>
                  </Card>
                )}

                {/* Identifying Features */}
                {result.identifying_features && (
                  <Card className="p-4 bg-gradient-to-br from-card to-card/50">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="p-1.5 rounded-lg bg-primary/10">
                        <Sparkles className="h-4 w-4 text-primary" />
                      </div>
                      <h4 className="font-semibold text-foreground">Key Features</h4>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {result.identifying_features}
                    </p>
                  </Card>
                )}

                {/* Interesting Facts & Uses */}
                {(result.interesting_facts || result.common_uses) && (
                  <Card className="p-4 bg-gradient-to-br from-sun/10 to-sun/5 border-sun/20">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="p-1.5 rounded-lg bg-sun/20">
                        <BookOpen className="h-4 w-4 text-sun" />
                      </div>
                      <h4 className="font-semibold text-foreground">Did You Know?</h4>
                    </div>
                    <div className="space-y-2">
                      {result.interesting_facts && (
                        <p className="text-sm text-muted-foreground">
                          ✨ {result.interesting_facts}
                        </p>
                      )}
                      {result.common_uses && (
                        <p className="text-sm text-muted-foreground">
                          🌿 <span className="font-medium">Uses:</span> {result.common_uses}
                        </p>
                      )}
                    </div>
                  </Card>
                )}

                {/* Care Summary */}
                {result.care_summary && (
                  <Card className="p-4 bg-gradient-to-br from-leaf/10 to-leaf/5 border-leaf/20">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="p-1.5 rounded-lg bg-leaf/20">
                        <Heart className="h-4 w-4 text-leaf" />
                      </div>
                      <h4 className="font-semibold text-foreground">Care Tips</h4>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {result.care_summary}
                    </p>
                  </Card>
                )}

                {/* Recommendations */}
                {result.recommendations && result.recommendations.length > 0 && (
                  <Card className="p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="p-1.5 rounded-lg bg-primary/10">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                      </div>
                      <h4 className="font-semibold text-foreground">Recommendations</h4>
                    </div>
                    <ul className="space-y-2">
                      {result.recommendations.map((rec, index) => (
                        <li key={index} className="flex items-start gap-3 text-sm">
                          <span className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center flex-shrink-0 text-xs font-bold text-white shadow-sm">
                            {index + 1}
                          </span>
                          <span className="text-muted-foreground pt-0.5">{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}

                <Card className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-foreground">More Photos</h4>
                    {isLoadingImages && (
                      <span className="text-xs text-muted-foreground">Loading...</span>
                    )}
                  </div>

                  {relatedImages.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {relatedImages.slice(0, 9).map((url, index) => (
                        <button
                          key={url}
                          type="button"
                          className="aspect-square rounded-lg overflow-hidden bg-muted"
                          onClick={() => openImageViewerAt(index)}
                        >
                          <img src={url} alt={result.plant_name} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {isLoadingImages
                        ? "Fetching additional photos..."
                        : "No additional photos found for this plant."}
                    </p>
                  )}

                  <Dialog open={isImageViewerOpen} onOpenChange={setIsImageViewerOpen}>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle>{result.plant_name}</DialogTitle>
                      </DialogHeader>

                      {relatedImages[imageViewerIndex] && (
                        <div className="space-y-3">
                          <div className="rounded-xl overflow-hidden bg-muted">
                            <img
                              src={relatedImages[imageViewerIndex]}
                              alt={result.plant_name}
                              className="w-full h-auto"
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <Button variant="outline" onClick={() => gotoPrevImage(relatedImages)}>
                              Previous
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              {relatedImages.length > 0 ? imageViewerIndex + 1 : 0}/{relatedImages.length}
                            </p>
                            <Button variant="outline" onClick={() => gotoNextImage(relatedImages)}>
                              Next
                            </Button>
                          </div>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </Card>

                {/* Wikipedia Button */}
                <Button
                  variant="outline"
                  className="w-full gap-2 py-5"
                  onClick={openWikipedia}
                >
                  <ExternalLink className="h-4 w-4" />
                  Learn More on Wikipedia
                </Button>

                {/* Scan Again Button */}
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={resetScanner}
                >
                  <Camera className="h-4 w-4 mr-2" />
                  Scan Another Plant
                </Button>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
