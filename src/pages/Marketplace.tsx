import { useState, useEffect } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { MarketplaceCard } from "@/components/MarketplaceCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Search, Store } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const categories = ["All", "Vegetables", "Fruits", "Grains", "Seeds", "Equipment", "Other"];

interface Listing {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  category: string;
  price: number;
  unit: string;
  quantity: number | null;
  location: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  is_available: boolean | null;
}

export default function Marketplace() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [posterAvatars, setPosterAvatars] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const marketplaceImagesBucket = "marketplace-images";
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [selectedImagePreviews, setSelectedImagePreviews] = useState<string[]>([]);

  const fileToDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });

  const uploadWithFallback = async (bucket: string, path: string, file: File) => {
    const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });

    if (!uploadError) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      if (data?.publicUrl) return data.publicUrl;
      throw new Error("Failed to get image URL");
    }

    const base64 = await fileToDataUrl(file);

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    const { data, error } = await supabase.functions.invoke("upload-image", {
      body: { bucket, path, base64, contentType: file.type || undefined, accessToken },
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    if (error) throw error;
    if (!data?.publicUrl) throw new Error(data?.error || "Upload failed");
    return data.publicUrl as string;
  };

  const [newListing, setNewListing] = useState({
    title: "",
    description: "",
    category: "",
    price: "",
    unit: "kg",
    location: "",
  });

  useEffect(() => {
    fetchListings();
  }, []);

  useEffect(() => {
    const next = selectedImages.map((f) => URL.createObjectURL(f));
    setSelectedImagePreviews(next);
    return () => {
      next.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [selectedImages]);

  const fetchListings = async () => {
    try {
      const { data, error } = await supabase
        .from('marketplace_listings')
        .select('*')
        .eq('is_available', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = (data || []) as Listing[];
      setListings(rows);

      const userIds = Array.from(
        new Set(rows.map((l) => l.user_id).filter((id): id is string => typeof id === "string" && id.length > 0))
      );

      if (userIds.length > 0) {
        const { data: profiles, error: profError } = await supabase
          .from("profiles")
          .select("user_id, avatar_url")
          .in("user_id", userIds);

        if (profError) throw profError;

        const next: Record<string, string> = {};
        (profiles || []).forEach((p: any) => {
          if (p?.user_id && p?.avatar_url) {
            next[p.user_id] = p.avatar_url;
          }
        });
        setPosterAvatars(next);
      } else {
        setPosterAvatars({});
      }
    } catch (error) {
      console.error('Error fetching listings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddListing = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      toast({
        title: "Please sign in",
        description: "You need to be signed in to add listings.",
        variant: "destructive"
      });
      return;
    }

    try {
      let uploadedImageUrls: string[] = [];

      if (selectedImages.length > 0) {
        for (const file of selectedImages) {
          const ext = file.name.includes(".") ? file.name.split(".").pop() : "jpg";
          const id =
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? (crypto as any).randomUUID()
              : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
          const path = `${user.id}/${id}.${ext}`;

          const url = await uploadWithFallback(marketplaceImagesBucket, path, file);
          uploadedImageUrls.push(url);
        }
      }

      const insertPayload: any = {
        user_id: user.id,
        title: newListing.title,
        description: newListing.description,
        category: newListing.category,
        price: parseFloat(newListing.price),
        unit: newListing.unit,
        location: newListing.location,
      };

      if (uploadedImageUrls.length > 0) {
        insertPayload.image_urls = uploadedImageUrls;
      }

      const { error } = await supabase.from('marketplace_listings').insert(insertPayload);

      if (error) throw error;

      toast({ title: "Listing added successfully!" });
      setIsDialogOpen(false);
      setNewListing({ title: "", description: "", category: "", price: "", unit: "kg", location: "" });
      setSelectedImages([]);
      fetchListings();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const filteredListings = listings.filter(listing => {
    const matchesSearch = listing.title.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === "All" || listing.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-card border-b border-border px-4 pt-6 pb-4 sticky top-0 z-40">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Store className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-display font-bold text-foreground">Marketplace</h1>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Add New Listing</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Title</Label>
                    <Input
                      value={newListing.title}
                      onChange={(e) => setNewListing({ ...newListing, title: e.target.value })}
                      placeholder="Fresh Tomatoes"
                    />
                  </div>
                  <div>
                    <Label>Category</Label>
                    <Select
                      value={newListing.category}
                      onValueChange={(value) => setNewListing({ ...newListing, category: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.slice(1).map((cat) => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Price</Label>
                      <Input
                        type="number"
                        value={newListing.price}
                        onChange={(e) => setNewListing({ ...newListing, price: e.target.value })}
                        placeholder="10.00"
                      />
                    </div>
                    <div>
                      <Label>Unit</Label>
                      <Select
                        value={newListing.unit}
                        onValueChange={(value) => setNewListing({ ...newListing, unit: value })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="kg">kg</SelectItem>
                          <SelectItem value="lb">lb</SelectItem>
                          <SelectItem value="unit">unit</SelectItem>
                          <SelectItem value="dozen">dozen</SelectItem>
                          <SelectItem value="bag">bag</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>Location</Label>
                    <Input
                      value={newListing.location}
                      onChange={(e) => setNewListing({ ...newListing, location: e.target.value })}
                      placeholder="City, State"
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      value={newListing.description}
                      onChange={(e) => setNewListing({ ...newListing, description: e.target.value })}
                      placeholder="Describe your product..."
                    />
                  </div>

                  <div>
                    <Label>Listing Images</Label>
                    <Input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        setSelectedImages(files);
                      }}
                    />
                    {selectedImagePreviews.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 mt-2">
                        {selectedImagePreviews.slice(0, 8).map((src) => (
                          <img key={src} src={src} className="h-16 w-full rounded-md object-cover" alt="" />
                        ))}
                      </div>
                    )}
                  </div>
                  <Button className="w-full" onClick={handleAddListing}>
                    Add Listing
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="pl-10"
            />
          </div>

          <div className="flex gap-2 mt-3 overflow-x-auto pb-2 no-scrollbar">
            {categories.map((cat) => (
              <Badge
                key={cat}
                variant={selectedCategory === cat ? "default" : "secondary"}
                className="cursor-pointer whitespace-nowrap"
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </Badge>
            ))}
          </div>
        </div>
      </header>

      <main className="px-4 py-4 max-w-lg mx-auto">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="aspect-[4/3] bg-muted animate-pulse rounded-xl" />
            ))}
          </div>
        ) : filteredListings.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-2 gap-3"
          >
            {filteredListings.map((listing, index) => (
              <motion.div
                key={listing.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <MarketplaceCard
                  title={listing.title}
                  price={listing.price}
                  unit={listing.unit}
                  category={listing.category}
                  location={listing.location || undefined}
                  imageUrl={listing.image_url || undefined}
                  imageUrls={listing.image_urls || undefined}
                  posterAvatarUrl={listing.user_id ? posterAvatars[listing.user_id] : undefined}
                />
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="text-center py-12">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <Store className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">No listings found</h3>
            <p className="text-sm text-muted-foreground">
              Be the first to add a product!
            </p>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
