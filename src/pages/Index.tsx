import { PlantScanner } from "@/components/PlantScanner";
import { BottomNav } from "@/components/ui/BottomNav";
import { Card } from "@/components/ui/card";
import { Leaf, TrendingUp, Users, Cloud } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";

const quickActions = [
  { icon: TrendingUp, label: "Market", path: "/marketplace", color: "bg-sun/20 text-sun" },
  { icon: Users, label: "Farms", path: "/farms", color: "bg-leaf/20 text-leaf" },
  { icon: Cloud, label: "Weather", path: "/weather", color: "bg-sky/20 text-sky" },
];

export default function Index() {
  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Hero Header */}
      <header className="gradient-hero px-4 pt-8 pb-12 rounded-b-3xl shadow-lg">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-lg mx-auto"
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Leaf className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-white">FarmWise</h1>
              <p className="text-white/80 text-sm">Your Smart Farming Companion</p>
            </div>
          </div>
        </motion.div>
      </header>

      <main className="px-4 -mt-6 max-w-lg mx-auto space-y-6">
        {/* Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="p-4 shadow-card bg-card">
            <div className="grid grid-cols-3 gap-3">
              {quickActions.map((action, index) => (
                <Link
                  key={action.path}
                  to={action.path}
                  className="flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-muted transition-colors"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2 + index * 0.1 }}
                    className={`w-12 h-12 rounded-xl ${action.color} flex items-center justify-center`}
                  >
                    <action.icon className="h-6 w-6" />
                  </motion.div>
                  <span className="text-sm font-medium text-foreground">{action.label}</span>
                </Link>
              ))}
            </div>
          </Card>
        </motion.div>

        {/* Plant Scanner */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="flex items-center gap-2 mb-3">
            <Leaf className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-display font-bold text-foreground">Plant Scanner</h2>
          </div>
          <PlantScanner />
        </motion.section>

        {/* Tips Section */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <Card className="p-4 bg-gradient-to-br from-leaf/10 to-sun/10 border-leaf/20">
            <h3 className="font-semibold text-foreground mb-2">💡 Farming Tip of the Day</h3>
            <p className="text-sm text-muted-foreground">
              Water your plants early in the morning to reduce evaporation and allow leaves to dry before evening, preventing fungal diseases.
            </p>
          </Card>
        </motion.section>
      </main>

      <BottomNav />
    </div>
  );
}
