import { Card } from "@/components/ui/card";
import { Sun, Cloud, CloudRain, CloudSnow, Wind, Droplets, Thermometer } from "lucide-react";
import { motion } from "framer-motion";

interface WeatherCardProps {
  day: string;
  temp: number;
  tempMin: number;
  tempMax: number;
  condition: 'sunny' | 'cloudy' | 'rainy' | 'snowy';
  humidity: number;
  windSpeed: number;
  isToday?: boolean;
}

const weatherIcons = {
  sunny: Sun,
  cloudy: Cloud,
  rainy: CloudRain,
  snowy: CloudSnow,
};

const weatherColors = {
  sunny: "from-sun to-sun-light",
  cloudy: "from-gray-400 to-gray-300",
  rainy: "from-sky to-blue-400",
  snowy: "from-slate-200 to-slate-100",
};

export function WeatherCard({
  day,
  temp,
  tempMin,
  tempMax,
  condition,
  humidity,
  windSpeed,
  isToday
}: WeatherCardProps) {
  const Icon = weatherIcons[condition];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.02 }}
      transition={{ duration: 0.2 }}
    >
      <Card className={`overflow-hidden shadow-soft transition-all duration-300 ${isToday ? 'ring-2 ring-primary shadow-card' : ''}`}>
        <div className={`bg-gradient-to-br ${weatherColors[condition]} p-4 text-white`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium opacity-90">
                {isToday ? 'Today' : day}
              </p>
              <div className="flex items-end gap-1 mt-1">
                <span className="text-4xl font-bold">{temp}°</span>
                <span className="text-sm opacity-75 mb-1">C</span>
              </div>
            </div>
            <Icon className="h-14 w-14 opacity-90" />
          </div>
        </div>
        <div className="p-3 bg-card">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Thermometer className="h-4 w-4" />
              <span>{tempMin}° - {tempMax}°</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <Droplets className="h-4 w-4 text-sky" />
                <span>{humidity}%</span>
              </div>
              <div className="flex items-center gap-1">
                <Wind className="h-4 w-4" />
                <span>{windSpeed} km/h</span>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
