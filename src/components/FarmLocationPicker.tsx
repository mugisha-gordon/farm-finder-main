import { useEffect, useRef, useState } from "react";

type LatLng = { lat: number; lng: number };

declare global {
  interface Window {
    google: any;
  }
}

let googleMapsScriptPromise: Promise<void> | null = null;

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();

  if (window.google && window.google.maps) {
    return Promise.resolve();
  }

  if (googleMapsScriptPromise) return googleMapsScriptPromise;

  googleMapsScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-google-maps='true']");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Failed to load Google Maps")));
      return;
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&loading=async`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMaps = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Maps"));
    document.head.appendChild(script);
  });

  return googleMapsScriptPromise;
}

export function FarmLocationPicker(props: {
  apiKey: string;
  value: LatLng | null;
  onChange: (value: LatLng) => void;
}) {
  const { apiKey, value, onChange } = props;
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) {
      setError("Missing Google Maps API key");
      return;
    }

    if (!apiKey.startsWith("AIza")) {
      setError(
        "Invalid Google Maps API key. It should look like 'AIza...'. Do not use service account JSON fields like private_key_id."
      );
      return;
    }

    let isCancelled = false;

    const init = async () => {
      try {
        await loadGoogleMapsScript(apiKey);
        if (isCancelled) return;
        if (!mapElRef.current) return;

        const initialCenter = value || { lat: 0, lng: 0 };
        const initialZoom = value ? 15 : 2;

        const map = new window.google.maps.Map(mapElRef.current, {
          center: initialCenter,
          zoom: initialZoom,
          disableDefaultUI: true,
          zoomControl: true,
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
        });

        mapRef.current = map;

        if (!value && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              map.setCenter(next);
              map.setZoom(14);
            },
            () => {},
            { enableHighAccuracy: true, maximumAge: 60_000, timeout: 5_000 }
          );
        }

        map.addListener("click", (e: any) => {
          if (!e?.latLng) return;
          const next = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          onChange(next);
        });

        setError(null);
      } catch (e: any) {
        setError(
          e?.message ||
            "Failed to load Google Maps. Check that Maps JavaScript API is enabled and the API key is correct."
        );
      }
    };

    init();

    return () => {
      isCancelled = true;
    };
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps) return;

    if (!value) {
      if (markerRef.current) {
        markerRef.current.setMap(null);
        markerRef.current = null;
      }
      return;
    }

    const position = new window.google.maps.LatLng(value.lat, value.lng);

    if (!markerRef.current) {
      markerRef.current = new window.google.maps.Marker({
        position,
        map,
      });
    } else {
      markerRef.current.setPosition(position);
    }

    map.panTo(position);
    if (map.getZoom() < 12) map.setZoom(14);
  }, [value?.lat, value?.lng]);

  return (
    <div className="space-y-2">
      <div className="w-full h-56 rounded-xl overflow-hidden bg-muted">
        <div ref={mapElRef} className="w-full h-full" />
      </div>
      {error && <p className="text-xs text-muted-foreground">{error}</p>}
      {!error && (
        <p className="text-xs text-muted-foreground">
          Tap on the map to drop a pin. The coordinates will be saved automatically.
        </p>
      )}
    </div>
  );
}
