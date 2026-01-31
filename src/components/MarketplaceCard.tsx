import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MapPin } from "lucide-react";
import { motion } from "framer-motion";

interface MarketplaceCardProps {
  title: string;
  price: number;
  unit: string;
  category: string;
  location?: string;
  imageUrl?: string;
  imageUrls?: string[];
  posterAvatarUrl?: string;
  onClick?: () => void;
}

export function MarketplaceCard({
  title,
  price,
  unit,
  category,
  location,
  imageUrl,
  imageUrls,
  posterAvatarUrl,
  onClick
}: MarketplaceCardProps) {
  const [isImageOpen, setIsImageOpen] = useState(false);
  const [activeImage, setActiveImage] = useState<string | null>(null);

  const gallery = Array.isArray(imageUrls) && imageUrls.length > 0 ? imageUrls : imageUrl ? [imageUrl] : [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      <Card
        className="overflow-hidden cursor-pointer shadow-soft hover:shadow-card transition-all duration-300 bg-card"
        onClick={onClick}
      >
        <div className="aspect-[4/3] relative overflow-hidden">
          {gallery.length > 0 ? (
            <img
              src={gallery[0]}
              alt={title}
              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/20 to-leaf-light/20 flex items-center justify-center">
              <span className="text-4xl">🌾</span>
            </div>
          )}
          <Badge className="absolute top-2 right-2 bg-background/90 text-foreground border-0">
            {category}
          </Badge>

          <div className="absolute top-2 left-2">
            <Avatar className="h-8 w-8 border-2 border-white/70 shadow-sm">
              <AvatarImage src={posterAvatarUrl} />
              <AvatarFallback className="text-xs">U</AvatarFallback>
            </Avatar>
          </div>
        </div>
        <div className="p-3">
          <h3 className="font-semibold text-foreground truncate">{title}</h3>

          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-1 mt-2">
              {gallery.slice(0, 4).map((src) => (
                <button
                  key={src}
                  type="button"
                  className="h-10 w-full overflow-hidden rounded-md"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImage(src);
                    setIsImageOpen(true);
                  }}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between mt-2">
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold text-primary">
                ${price.toFixed(2)}
              </span>
              <span className="text-xs text-muted-foreground">/{unit}</span>
            </div>
            {location && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" />
                <span className="truncate max-w-[80px]">{location}</span>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Dialog open={isImageOpen} onOpenChange={setIsImageOpen}>
        <DialogContent className="max-w-5xl p-0 overflow-hidden">
          {activeImage ? (
            <img src={activeImage} alt="" className="w-full h-[80vh] object-contain bg-black" />
          ) : null}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
