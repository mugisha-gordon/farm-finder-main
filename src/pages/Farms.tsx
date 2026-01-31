import { useState, useEffect } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { FarmCard } from "@/components/FarmCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Search, MapPin } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { FarmLocationPicker } from "@/components/FarmLocationPicker";

interface Farm {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  size_acres: number | null;
  crops: string[] | null;
  whatsapp_number: string;
  image_url: string | null;
  image_urls: string[] | null;
}

export default function Farms() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [posterAvatars, setPosterAvatars] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const farmImagesBucket = "farm-images";
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [selectedImagePreviews, setSelectedImagePreviews] = useState<string[]>([]);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [imageViewerIndex, setImageViewerIndex] = useState(0);

  const openImageViewerAt = (index: number) => {
    setImageViewerIndex(index);
    setIsImageViewerOpen(true);
  };

  const gotoPrevImage = (images: string[]) => {
    if (images.length === 0) return;
    setImageViewerIndex((i) => (i - 1 + images.length) % images.length);
  };

  const gotoNextImage = (images: string[]) => {
    if (images.length === 0) return;
    setImageViewerIndex((i) => (i + 1) % images.length);
  };

  const fileToDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });

  const uploadWithFallback = async (bucket: string, path: string, file: File) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      throw new Error("Please sign in to upload images.");
    }

    const base64 = await fileToDataUrl(file);

    const { data, error } = await supabase.functions.invoke("upload-image", {
      body: { bucket, path, base64, contentType: file.type || undefined, accessToken },
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (error) throw error;
    if (!data?.publicUrl) throw new Error(data?.error || "Upload failed");
    return data.publicUrl as string;
  };

  const encodeLocationWithCoords = (location: string, latitude: number, longitude: number) => {
    return `${location}|||${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  };

  const [newFarm, setNewFarm] = useState({
    name: "",
    description: "",
    location: "",
    latitude: null as number | null,
    longitude: null as number | null,
    sizeAcres: "",
    crops: "",
    whatsappNumber: "",
  });

  const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  useEffect(() => {
    fetchFarms();
  }, []);

  useEffect(() => {
    const next = selectedImages.map((f) => URL.createObjectURL(f));
    setSelectedImagePreviews(next);
    return () => {
      next.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [selectedImages]);

  const toSignedFarmUrl = async (url: string): Promise<string> => {
    try {
      if (!url) return url;
      if (url.includes("/storage/v1/object/sign/")) return url;
      if (url.includes("token=")) return url;

      const u = new URL(url);
      const m = u.pathname.match(/\/storage\/v1\/object\/(?:public\/)?([^/]+)\/(.+)$/);
      if (!m) return url;
      const bucket = m[1];
      const path = m[2];
      if (!bucket || !path) return url;

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.access_token) {
        return url;
      }

      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
      if (error || !data?.signedUrl) {
        const msg = String((error as any)?.message || "");
        if (msg.toLowerCase().includes("public")) return url;
        return url;
      }
      return data.signedUrl;
    } catch {
      return url;
    }
  };

  const signFarmImages = async (rows: Farm[]): Promise<Farm[]> => {
    const out: Farm[] = [];
    for (const r of rows) {
      const image_url = r.image_url ? await toSignedFarmUrl(r.image_url) : r.image_url;
      const image_urls = Array.isArray(r.image_urls)
        ? await Promise.all(r.image_urls.map((x) => (x ? toSignedFarmUrl(x) : x)))
        : r.image_urls;
      out.push({ ...r, image_url, image_urls });
    }
    return out;
  };

  const fetchFarms = async () => {
    try {
      const { data, error } = await supabase
        .from('farms')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = (data || []) as Farm[];
      const signed = await signFarmImages(rows);
      setFarms(signed);

      const userIds = Array.from(
        new Set(rows.map((f) => f.user_id).filter((id): id is string => typeof id === "string" && id.length > 0))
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
      console.error('Error fetching farms:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddFarm = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      toast({
        title: "Please sign in",
        description: "You need to be signed in to add a farm.",
        variant: "destructive"
      });
      return;
    }

    if (!newFarm.whatsappNumber) {
      toast({
        title: "WhatsApp number required",
        description: "Please enter your WhatsApp number.",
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

          const url = await uploadWithFallback(farmImagesBucket, path, file);
          uploadedImageUrls.push(url);
        }
      }

      const insertPayloadWithCoords = {
        user_id: user.id,
        name: newFarm.name,
        description: newFarm.description,
        location: newFarm.location,
        size_acres: newFarm.sizeAcres ? parseFloat(newFarm.sizeAcres) : null,
        crops: newFarm.crops ? newFarm.crops.split(',').map(c => c.trim()) : null,
        whatsapp_number: newFarm.whatsappNumber,
      };

      if (newFarm.latitude != null && newFarm.longitude != null) {
        (insertPayloadWithCoords as any).latitude = newFarm.latitude;
        (insertPayloadWithCoords as any).longitude = newFarm.longitude;
      }

      if (uploadedImageUrls.length > 0) {
        (insertPayloadWithCoords as any).image_urls = uploadedImageUrls;
      }

      const { error } = await supabase.from('farms').insert(insertPayloadWithCoords);

      if (error) {
        const message = (error as any)?.message || "";
        const isSchemaCacheMissingColumns =
          message.toLowerCase().includes("schema cache") &&
          (message.toLowerCase().includes("latitude") || message.toLowerCase().includes("longitude"));

        if (isSchemaCacheMissingColumns && newFarm.latitude != null && newFarm.longitude != null) {
          const locationWithCoords = encodeLocationWithCoords(
            newFarm.location,
            newFarm.latitude,
            newFarm.longitude
          );

          const insertPayloadFallback = {
            user_id: user.id,
            name: newFarm.name,
            description: newFarm.description,
            location: locationWithCoords,
            size_acres: newFarm.sizeAcres ? parseFloat(newFarm.sizeAcres) : null,
            crops: newFarm.crops ? newFarm.crops.split(',').map(c => c.trim()) : null,
            whatsapp_number: newFarm.whatsappNumber,
          };

          const { error: fallbackError } = await supabase.from('farms').insert(insertPayloadFallback);
          if (fallbackError) throw fallbackError;
        } else {
          throw error;
        }
      }

      toast({ title: "Farm added successfully!" });
      setIsDialogOpen(false);
      setNewFarm({ name: "", description: "", location: "", latitude: null, longitude: null, sizeAcres: "", crops: "", whatsappNumber: "" });
      setSelectedImages([]);
      fetchFarms();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const filteredFarms = farms.filter(farm =>
    farm.name.toLowerCase().includes(search.toLowerCase()) ||
    farm.location.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-card border-b border-border px-4 pt-6 pb-4 sticky top-0 z-40">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <MapPin className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-display font-bold text-foreground">Farm Directory</h1>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Add Your Farm</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Farm Name *</Label>
                    <Input
                      value={newFarm.name}
                      onChange={(e) => setNewFarm({ ...newFarm, name: e.target.value })}
                      placeholder="Green Valley Farm"
                    />
                  </div>
                  <div>
                    <Label>Location *</Label>
                    <Input
                      value={newFarm.location}
                      onChange={(e) => setNewFarm({ ...newFarm, location: e.target.value })}
                      placeholder="City, State"
                    />
                  </div>

                  <div>
                    <Label>Pin Farm Location (Google Maps)</Label>
                    {googleMapsApiKey ? (
                      <FarmLocationPicker
                        apiKey={googleMapsApiKey}
                        value={
                          newFarm.latitude != null && newFarm.longitude != null
                            ? { lat: newFarm.latitude, lng: newFarm.longitude }
                            : null
                        }
                        onChange={({ lat, lng }) => {
                          setNewFarm((prev) => {
                            const nextLocation = prev.location
                              ? prev.location
                              : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
                            return {
                              ...prev,
                              latitude: lat,
                              longitude: lng,
                              location: nextLocation,
                            };
                          });
                        }}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Set VITE_GOOGLE_MAPS_API_KEY in your .env to enable in-app pin drop.
                      </p>
                    )}
                  </div>

                  {selectedImagePreviews.length > 0 && (
                    <div>
                      <Label>Image Gallery</Label>
                      <div className="grid grid-cols-3 gap-2 mt-2">
                        {selectedImagePreviews.slice(0, 9).map((src, index) => (
                          <button
                            key={src}
                            type="button"
                            className="aspect-square rounded-md overflow-hidden bg-muted"
                            onClick={() => openImageViewerAt(index)}
                          >
                            <img src={src} className="h-full w-full object-cover" alt="" />
                          </button>
                        ))}
                      </div>

                      <Dialog open={isImageViewerOpen} onOpenChange={setIsImageViewerOpen}>
                        <DialogContent className="max-w-md">
                          <DialogHeader>
                            <DialogTitle>Farm image</DialogTitle>
                          </DialogHeader>
                          {selectedImagePreviews[imageViewerIndex] && (
                            <div className="space-y-3">
                              <div className="rounded-xl overflow-hidden bg-muted">
                                <img
                                  src={selectedImagePreviews[imageViewerIndex]}
                                  alt=""
                                  className="w-full h-auto"
                                />
                              </div>

                              <div className="flex items-center justify-between">
                                <Button variant="outline" onClick={() => gotoPrevImage(selectedImagePreviews)}>
                                  Previous
                                </Button>
                                <p className="text-xs text-muted-foreground">
                                  {selectedImagePreviews.length > 0 ? imageViewerIndex + 1 : 0}/{selectedImagePreviews.length}
                                </p>
                                <Button variant="outline" onClick={() => gotoNextImage(selectedImagePreviews)}>
                                  Next
                                </Button>
                              </div>
                            </div>
                          )}
                        </DialogContent>
                      </Dialog>
                    </div>
                  )}
                  <div>
                    <Label>WhatsApp Number *</Label>
                    <Input
                      value={newFarm.whatsappNumber}
                      onChange={(e) => setNewFarm({ ...newFarm, whatsappNumber: e.target.value })}
                      placeholder="+1234567890"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Include country code (e.g., +1 for US)
                    </p>
                  </div>
                  <div>
                    <Label>Farm Size (acres)</Label>
                    <Input
                      type="number"
                      value={newFarm.sizeAcres}
                      onChange={(e) => setNewFarm({ ...newFarm, sizeAcres: e.target.value })}
                      placeholder="50"
                    />
                  </div>
                  <div>
                    <Label>Crops (comma-separated)</Label>
                    <Input
                      value={newFarm.crops}
                      onChange={(e) => setNewFarm({ ...newFarm, crops: e.target.value })}
                      placeholder="Corn, Wheat, Soybeans"
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      value={newFarm.description}
                      onChange={(e) => setNewFarm({ ...newFarm, description: e.target.value })}
                      placeholder="Tell us about your farm..."
                    />
                  </div>

                  <div>
                    <Label>Farm Images</Label>
                    <Input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        setSelectedImages(files);
                      }}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Selected images will appear in the gallery above.
                    </p>
                  </div>
                  <Button className="w-full" onClick={handleAddFarm}>
                    Add Farm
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
              placeholder="Search farms by name or location..."
              className="pl-10"
            />
          </div>
        </div>
      </header>

      <main className="px-4 py-4 max-w-lg mx-auto">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 bg-muted animate-pulse rounded-xl" />
            ))}
          </div>
        ) : filteredFarms.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-4"
          >
            {filteredFarms.map((farm, index) => (
              <motion.div
                key={farm.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <FarmCard
                  name={farm.name}
                  location={farm.location}
                  latitude={farm.latitude}
                  longitude={farm.longitude}
                  sizeAcres={farm.size_acres || undefined}
                  crops={farm.crops || undefined}
                  whatsappNumber={farm.whatsapp_number}
                  imageUrl={farm.image_url || undefined}
                  imageUrls={farm.image_urls || undefined}
                  posterAvatarUrl={farm.user_id ? posterAvatars[farm.user_id] : undefined}
                />
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="text-center py-12">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <MapPin className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">No farms found</h3>
            <p className="text-sm text-muted-foreground">
              Add your farm to connect with other farmers!
            </p>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
