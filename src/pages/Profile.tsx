import { useState, useEffect } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { User, Mail, Lock, LogOut, Leaf, History, Settings } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { clearPlantScans, deletePlantScan, listPlantScans, SCAN_HISTORY_UPDATED_EVENT, type StoredPlantScan } from "@/lib/scanHistory";
type SupabaseUser = { id: string; email?: string; user_metadata?: { full_name?: string } };
type Session = { user: SupabaseUser };

export default function Profile() {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string>("");
  const [scans, setScans] = useState<StoredPlantScan[]>([]);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const avatarsBucket = "avatars";

  const refreshScans = () => {
    try {
      setScans(listPlantScans());
    } catch (e) {
      console.error("Failed to load scan history:", e);
      setScans([]);
    }
  };

  const scansWithImages = scans.filter((s) => !!s.image_base64);
  const activeGalleryScan = scansWithImages[galleryIndex];

  const openGalleryAt = (index: number) => {
    setGalleryIndex(index);
    setIsGalleryOpen(true);
  };

  const gotoPrevImage = () => {
    if (scansWithImages.length === 0) return;
    setGalleryIndex((i) => (i - 1 + scansWithImages.length) % scansWithImages.length);
  };

  const gotoNextImage = () => {
    if (scansWithImages.length === 0) return;
    setGalleryIndex((i) => (i + 1) % scansWithImages.length);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const loadProfile = async () => {
      if (!user) {
        setAvatarUrl("");
        return;
      }

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("avatar_url")
          .eq("user_id", user.id)
          .maybeSingle();

        if (error) throw error;
        setAvatarUrl(data?.avatar_url || "");
      } catch (e) {
        console.error("Failed to load profile:", e);
        setAvatarUrl("");
      }
    };

    loadProfile();
  }, [user]);

  const handleAvatarSelected = async (file: File) => {
    if (!user) return;

    try {
      setIsUploadingAvatar(true);
      const ext = file.name.includes(".") ? file.name.split(".").pop() : "jpg";
      const path = `${user.id}/avatar.${ext}`;

      let publicUrl: string | undefined;
      const { error: uploadError } = await supabase.storage.from(avatarsBucket).upload(path, file, {
        cacheControl: "3600",
        upsert: true,
      });

      if (!uploadError) {
        const { data } = supabase.storage.from(avatarsBucket).getPublicUrl(path);
        publicUrl = data?.publicUrl;
      } else {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });

        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;

        const { data, error } = await supabase.functions.invoke("upload-image", {
          body: { bucket: avatarsBucket, path, base64, contentType: file.type || undefined, accessToken },
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        });

        if (error) throw error;
        publicUrl = data?.publicUrl;
      }

      if (!publicUrl) throw new Error("Failed to get avatar URL");

      const { error: upsertError } = await supabase
        .from("profiles")
        .upsert({ user_id: user.id, avatar_url: publicUrl }, { onConflict: "user_id" });
      if (upsertError) throw upsertError;

      setAvatarUrl(publicUrl);
      toast({ title: "Updated", description: "Profile picture updated." });
    } catch (e: any) {
      toast({ title: "Error", description: e?.message || "Failed to upload avatar.", variant: "destructive" });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  useEffect(() => {
    refreshScans();
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith("farmwise.plant_scans")) {
        refreshScans();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const onUpdated = () => refreshScans();
    window.addEventListener(SCAN_HISTORY_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(SCAN_HISTORY_UPDATED_EVENT, onUpdated);
  }, []);

  const handleDeleteScan = (id: string) => {
    try {
      deletePlantScan(id);
      refreshScans();
      toast({ title: "Removed", description: "Scan removed from history." });
    } catch (e: any) {
      toast({ title: "Error", description: e?.message || "Failed to delete scan.", variant: "destructive" });
    }
  };

  const handleClearScans = () => {
    try {
      clearPlantScans();
      refreshScans();
      toast({ title: "Cleared", description: "Scan history cleared." });
    } catch (e: any) {
      toast({ title: "Error", description: e?.message || "Failed to clear history.", variant: "destructive" });
    }
  };

  const handleAuth = async () => {
    setIsLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            data: { full_name: fullName }
          }
        });
        if (error) throw error;

        if (!data.session) {
          setPendingEmail(email);
          toast({
            title: "Confirm your email",
            description: "We sent you a confirmation link. Please check your inbox (and spam).",
          });
        } else {
          toast({ title: "Welcome!", description: "Account created successfully." });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast({ title: "Welcome back!", description: "Signed in successfully." });
      }
    } catch (error: any) {
      const msg = String(error?.message || "");
      const code = String(error?.code || "");
      const looksUnconfirmed =
        code === "email_not_confirmed" ||
        msg.toLowerCase().includes("email not confirmed") ||
        msg.toLowerCase().includes("email_not_confirmed");

      if (looksUnconfirmed) {
        setPendingEmail(email);
        toast({
          title: "Email not confirmed",
          description: "Please confirm your email first. You can resend the confirmation link below.",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Error",
        description: msg,
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const to = pendingEmail || email;
    if (!to) return;

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: to,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (error) throw error;
      toast({
        title: "Sent",
        description: "Confirmation email resent. Please check your inbox (and spam).",
      });
    } catch (e: any) {
      toast({ title: "Error", description: e?.message || "Failed to resend confirmation email.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast({ title: "Signed out", description: "See you soon!" });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="gradient-hero px-4 pt-8 pb-16 rounded-b-3xl shadow-lg">
        <div className="max-w-lg mx-auto">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-4"
          >
            <Avatar className="h-16 w-16 border-4 border-white/30">
              <AvatarImage src={avatarUrl} />
              <AvatarFallback className="bg-white/20 text-white text-lg">
                {user?.email?.charAt(0).toUpperCase() || "F"}
              </AvatarFallback>
            </Avatar>
            <div className="text-white">
              <h1 className="text-xl font-display font-bold">
                {user ? (user.user_metadata?.full_name || "Farmer") : "FarmWise"}
              </h1>
              <p className="text-white/80 text-sm">{user?.email || "Scan history is saved on this device"}</p>
            </div>
          </motion.div>
        </div>
      </header>

      <main className="px-4 -mt-8 max-w-lg mx-auto space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Tabs defaultValue="scans" className="w-full">
            <TabsList className="w-full bg-card shadow-soft">
              <TabsTrigger value="scans" className="flex-1 gap-2">
                <History className="h-4 w-4" />
                Scan History
              </TabsTrigger>
              <TabsTrigger value="settings" className="flex-1 gap-2">
                <Settings className="h-4 w-4" />
                {user ? "Settings" : "Sign In"}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="scans" className="mt-4">
              {scans.length === 0 ? (
                <Card className="p-6 text-center shadow-card">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
                    <Leaf className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-1">No scans yet</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Start scanning plants from the home page
                  </p>
                  <Button onClick={() => navigate("/")} variant="outline">
                    Go to Scanner
                  </Button>
                </Card>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      {scans.length} saved scan{scans.length === 1 ? "" : "s"}
                    </p>
                    <Button variant="outline" size="sm" onClick={handleClearScans}>
                      Clear All
                    </Button>
                  </div>

                  {scansWithImages.length > 0 && (
                    <Card className="p-4 shadow-soft">
                      <div className="flex items-center justify-between mb-3">
                        <p className="font-semibold text-foreground">Gallery</p>
                        <p className="text-xs text-muted-foreground">Tap an image to view</p>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {scansWithImages.map((scan, index) => (
                          <button
                            key={scan.id}
                            type="button"
                            className="aspect-square rounded-lg overflow-hidden bg-muted"
                            onClick={() => openGalleryAt(index)}
                          >
                            <img
                              src={scan.image_base64 as string}
                              alt={scan.result.plant_name}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </Card>
                  )}

                  {scans.map((scan) => (
                    <Card key={scan.id} className="p-4 shadow-soft">
                      <div className="flex gap-3">
                        <div className="w-20 h-20 rounded-xl bg-muted overflow-hidden flex-shrink-0">
                          {scan.image_base64 ? (
                            <img
                              src={scan.image_base64}
                              alt={scan.result.plant_name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Leaf className="h-6 w-6 text-muted-foreground" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground truncate">{scan.result.plant_name}</p>
                              <p className="text-xs text-muted-foreground italic truncate">
                                {scan.result.scientific_name}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {new Date(scan.created_at).toLocaleString()}
                              </p>
                            </div>

                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleDeleteScan(scan.id)}
                            >
                              Delete
                            </Button>
                          </div>

                          <div className="mt-2">
                            <p className="text-sm text-foreground">{scan.result.diagnosis}</p>
                            {Array.isArray(scan.result.recommendations) && scan.result.recommendations.length > 0 && (
                              <p className="text-xs text-muted-foreground mt-1">
                                {scan.result.recommendations[0]}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}

                  <Dialog open={isGalleryOpen} onOpenChange={setIsGalleryOpen}>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle>
                          {activeGalleryScan?.result.plant_name || "Scan"}
                        </DialogTitle>
                      </DialogHeader>

                      {activeGalleryScan?.image_base64 && (
                        <div className="space-y-3">
                          <div className="rounded-xl overflow-hidden bg-muted">
                            <img
                              src={activeGalleryScan.image_base64}
                              alt={activeGalleryScan.result.plant_name}
                              className="w-full h-auto"
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <Button variant="outline" onClick={gotoPrevImage}>
                              Previous
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              {scansWithImages.length > 0 ? galleryIndex + 1 : 0}/{scansWithImages.length}
                            </p>
                            <Button variant="outline" onClick={gotoNextImage}>
                              Next
                            </Button>
                          </div>

                          <div>
                            <p className="text-sm text-muted-foreground italic">
                              {activeGalleryScan.result.scientific_name}
                            </p>
                            <p className="text-sm text-foreground mt-2">
                              {activeGalleryScan.result.diagnosis}
                            </p>
                          </div>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </div>
              )}
            </TabsContent>

            <TabsContent value="settings" className="mt-4 space-y-4">
              {user ? (
                <>
                  <Card className="p-4 shadow-soft">
                    <h3 className="font-semibold text-foreground mb-3">Profile Picture</h3>
                    <div className="space-y-3">
                      <Input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingAvatar}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleAvatarSelected(file);
                            e.currentTarget.value = "";
                          }
                        }}
                      />
                      <p className="text-xs text-muted-foreground">
                        {isUploadingAvatar ? "Uploading..." : "Choose an image to upload"}
                      </p>
                    </div>
                  </Card>

                  <Card className="p-4 shadow-soft">
                    <h3 className="font-semibold text-foreground mb-3">Account</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                        <div className="flex items-center gap-3">
                          <Mail className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium">Email</p>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Button
                    variant="destructive"
                    className="w-full gap-2"
                    onClick={handleSignOut}
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </Button>
                </>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Card className="p-6 shadow-card">
                    <div className="space-y-4">
                      {isSignUp && (
                        <div>
                          <Label htmlFor="name">Full Name</Label>
                          <div className="relative mt-1">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                              id="name"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="John Farmer"
                              className="pl-10"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <Label htmlFor="email">Email</Label>
                        <div className="relative mt-1">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="password">Password</Label>
                        <div className="relative mt-1">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="pl-10"
                          />
                        </div>
                      </div>

                      <Button
                        className="w-full"
                        size="lg"
                        onClick={handleAuth}
                        disabled={isLoading}
                      >
                        {isLoading ? "Loading..." : isSignUp ? "Create Account" : "Sign In"}
                      </Button>

                      {pendingEmail && (
                        <div className="space-y-2">
                          <p className="text-xs text-muted-foreground">
                            Waiting for confirmation for: <span className="font-medium text-foreground">{pendingEmail}</span>
                          </p>
                          <Button type="button" variant="outline" className="w-full" onClick={handleResendConfirmation} disabled={isLoading}>
                            Resend confirmation email
                          </Button>
                        </div>
                      )}

                      <p className="text-center text-sm text-muted-foreground">
                        {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
                        <button
                          onClick={() => setIsSignUp(!isSignUp)}
                          className="text-primary font-medium hover:underline"
                        >
                          {isSignUp ? "Sign In" : "Sign Up"}
                        </button>
                      </p>
                    </div>
                  </Card>
                </motion.div>
              )}
            </TabsContent>
          </Tabs>
        </motion.div>
      </main>

      <BottomNav />
    </div>
  );
}
