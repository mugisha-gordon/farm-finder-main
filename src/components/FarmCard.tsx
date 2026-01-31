import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MapPin, Phone, Ruler } from "lucide-react";
import { motion } from "framer-motion";

interface FarmCardProps {
  name: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  sizeAcres?: number;
  crops?: string[];
  whatsappNumber: string;
  imageUrl?: string;
  imageUrls?: string[];
  posterAvatarUrl?: string;
}

export function FarmCard({
  name,
  location,
  latitude,
  longitude,
  sizeAcres,
  crops,
  whatsappNumber,
  imageUrl,
  imageUrls,
  posterAvatarUrl
}: FarmCardProps) {
  const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [isImageOpen, setIsImageOpen] = useState(false);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  const parseLocationWithCoords = (raw: string) => {
    const idx = raw.indexOf("|||");
    if (idx === -1) {
      return { displayLocation: raw, latitude: null as number | null, longitude: null as number | null };
    }

    const displayLocation = raw.slice(0, idx);
    const coordPart = raw.slice(idx + 3).trim();
    const [latStr, lngStr] = coordPart.split(",").map((s) => s.trim());
    const lat = Number.parseFloat(latStr);
    const lng = Number.parseFloat(lngStr);

    const isValid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return {
      displayLocation,
      latitude: isValid ? lat : null,
      longitude: isValid ? lng : null,
    };
  };

  const decoded = parseLocationWithCoords(location);
  const effectiveLatitude = typeof latitude === "number" ? latitude : decoded.latitude;
  const effectiveLongitude = typeof longitude === "number" ? longitude : decoded.longitude;
  const displayLocation = decoded.displayLocation;
  const hasCoords = typeof effectiveLatitude === "number" && typeof effectiveLongitude === "number";
  const staticMapUrl =
    googleMapsApiKey && hasCoords
      ? `https://maps.googleapis.com/maps/api/staticmap?center=${effectiveLatitude},${effectiveLongitude}&zoom=15&size=640x360&scale=2&maptype=roadmap&markers=color:red%7C${effectiveLatitude},${effectiveLongitude}&key=${encodeURIComponent(googleMapsApiKey)}`
      : null;

  useEffect(() => {
    setMapFailed(false);
  }, [staticMapUrl]);

  const gallery = Array.isArray(imageUrls) && imageUrls.length > 0 ? imageUrls : imageUrl ? [imageUrl] : [];

  const handleWhatsApp = () => {
    const cleanNumber = whatsappNumber.replace(/\D/g, '');
    window.open(`https://wa.me/${cleanNumber}`, '_blank');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="overflow-hidden shadow-soft hover:shadow-card transition-all duration-300 bg-card">
        <div className="aspect-video relative overflow-hidden">
          {staticMapUrl && !mapFailed ? (
            <img
              src={staticMapUrl}
              alt={`${name} location map`}
              className="w-full h-full object-cover"
              onError={() => setMapFailed(true)}
            />
          ) : staticMapUrl && mapFailed ? (
            <div className="w-full h-full bg-muted flex flex-col items-center justify-center gap-2">
              <span className="text-sm text-muted-foreground">Map preview unavailable</span>
              {hasCoords ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    window.open(`https://www.google.com/maps?q=${effectiveLatitude},${effectiveLongitude}`, "_blank");
                  }}
                >
                  View on Google Maps
                </Button>
              ) : null}
            </div>
          ) : gallery.length > 0 ? (
            <img src={gallery[0]} alt={name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-leaf/30 to-sun/20 flex items-center justify-center">
              <span className="text-5xl">🏡</span>
            </div>
          )}

          <div className="absolute top-3 left-3">
            <Avatar className="h-9 w-9 border-2 border-white/70 shadow-sm">
              <AvatarImage src={posterAvatarUrl} />
              <AvatarFallback className="text-xs">F</AvatarFallback>
            </Avatar>
          </div>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <h3 className="font-bold text-lg text-foreground">{name}</h3>
            <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
              <MapPin className="h-4 w-4" />
              <span>{displayLocation}</span>
            </div>
          </div>

          {sizeAcres && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Ruler className="h-4 w-4" />
              <span>{sizeAcres} acres</span>
            </div>
          )}

          {crops && crops.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {crops.slice(0, 4).map((crop, index) => (
                <Badge key={index} variant="secondary" className="text-xs">
                  {crop}
                </Badge>
              ))}
              {crops.length > 4 && (
                <Badge variant="secondary" className="text-xs">
                  +{crops.length - 4}
                </Badge>
              )}
            </div>
          )}

          {gallery.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {gallery.slice(0, 8).map((src) => (
                <button
                  key={src}
                  type="button"
                  className="h-16 w-full overflow-hidden rounded-md"
                  onClick={() => {
                    setActiveImage(src);
                    setIsImageOpen(true);
                  }}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <Button
            className="w-full gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white"
            onClick={handleWhatsApp}
          >
            <Phone className="h-4 w-4" />
            Contact via WhatsApp
          </Button>
        </div>
      </Card>

      <Dialog open={isImageOpen} onOpenChange={setIsImageOpen}>
        <DialogContent className="max-w-5xl p-0 overflow-hidden">
          <DialogHeader>
            <DialogTitle>Farm image</DialogTitle>
          </DialogHeader>
          {activeImage ? (
            <img src={activeImage} alt="" className="w-full h-[80vh] object-contain bg-black" />
          ) : null}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
