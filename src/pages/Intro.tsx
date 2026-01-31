import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Leaf, MapPin, ShoppingBasket } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

const ONBOARDING_DONE_KEY = "farmwise.onboarding_done";

export default function Intro() {
  const navigate = useNavigate();

  const finish = () => {
    localStorage.setItem(ONBOARDING_DONE_KEY, "1");
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="gradient-hero px-4 pt-10 pb-16 rounded-b-3xl shadow-lg">
        <div className="max-w-lg mx-auto">
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <p className="text-white/80 text-sm">Welcome to</p>
            <h1 className="text-white text-3xl font-display font-bold tracking-tight">FarmWise</h1>
            <p className="text-white/80 text-sm leading-relaxed">
              Discover farms near you, share locations, and buy & sell in the marketplace.
            </p>
          </motion.div>
        </div>
      </header>

      <main className="px-4 -mt-10 max-w-lg mx-auto space-y-4 pb-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <Card className="p-5 shadow-card">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
                <MapPin className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Pin farms accurately</p>
                <p className="text-sm text-muted-foreground">
                  Drop a pin on the map and help others find real farm locations fast.
                </p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="p-5 shadow-card">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
                <ShoppingBasket className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Marketplace listings</p>
                <p className="text-sm text-muted-foreground">
                  Post items with a gallery so buyers can see everything clearly.
                </p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Card className="p-5 shadow-card">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
                <Leaf className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Scan & learn</p>
                <p className="text-sm text-muted-foreground">Use the plant scanner and keep your scan history.</p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" size="lg" onClick={finish}>
              Skip
            </Button>
            <Button size="lg" onClick={finish}>
              Get Started
            </Button>
          </div>
          <p className="text-center text-xs text-muted-foreground mt-3">You can change settings anytime from Profile.</p>
        </motion.div>
      </main>
    </div>
  );
}
