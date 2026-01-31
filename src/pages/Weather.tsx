import { BottomNav } from "@/components/ui/BottomNav";
import { WeatherCard } from "@/components/WeatherCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Cloud, Droplets, Wind, Sun, Thermometer, AlertTriangle, MapPin, RefreshCw, CloudRain, CloudSnow, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { useWeather, type ForecastDay, type CurrentWeather } from "@/hooks/useWeather";

const weatherIcons = {
  sunny: Sun,
  cloudy: Cloud,
  rainy: CloudRain,
  snowy: CloudSnow,
};

function generateFarmingAlerts(forecast: ForecastDay[]) {
  const alerts: Array<{ type: 'warning' | 'info'; message: string }> = [];

  // Check for rain in the forecast
  const rainyDays = forecast.filter(day => day.condition === 'rainy');
  if (rainyDays.length > 0) {
    const rainyDayNames = rainyDays.map(d => d.day).join(', ');
    alerts.push({
      type: 'warning',
      message: `Rain expected on ${rainyDayNames} - plan your harvesting accordingly`,
    });
  }

  // Check for good planting conditions
  const today = forecast[0];
  if (today && (today.condition === 'sunny' || today.condition === 'cloudy') && today.temp >= 15 && today.temp <= 30) {
    alerts.push({
      type: 'info',
      message: 'Good conditions for outdoor planting activities today',
    });
  }

  // High wind warning
  const windyDays = forecast.filter(day => day.windSpeed > 25);
  if (windyDays.length > 0) {
    alerts.push({
      type: 'warning',
      message: 'High winds expected - secure loose equipment and structures',
    });
  }

  // Snow warning
  const snowyDays = forecast.filter(day => day.condition === 'snowy');
  if (snowyDays.length > 0) {
    alerts.push({
      type: 'warning',
      message: 'Snow expected - protect sensitive crops and livestock',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      type: 'info',
      message: 'Weather conditions look favorable for farming this week',
    });
  }

  return alerts;
}

function generateWeatherTips(current: CurrentWeather) {
  const tips: string[] = [];

  if (current.condition === 'sunny' && current.uvIndex >= 6) {
    tips.push('Apply sunscreen and stay hydrated - UV is high');
  }

  if (current.humidity < 40) {
    tips.push('Low humidity - consider irrigation for crops');
  } else if (current.humidity > 80) {
    tips.push('High humidity - watch for fungal diseases in crops');
  }

  if (current.condition === 'sunny') {
    tips.push('Ideal conditions for drying harvested crops');
  }

  if (current.condition === 'rainy') {
    tips.push('Postpone pesticide application until dry');
  }

  if (current.windSpeed > 20) {
    tips.push('Avoid spraying fertilizers or pesticides in high winds');
  }

  if (tips.length === 0) {
    tips.push('Weather conditions are moderate - good for general farm work');
  }

  return tips;
}

export default function Weather() {
  const { weather, loading, error, refetch, scanLocation, coords } = useWeather();

  const CurrentWeatherIcon = weather ? weatherIcons[weather.current.condition] : Sun;
  const farmingAlerts = weather ? generateFarmingAlerts(weather.forecast) : [];
  const weatherTips = weather ? generateWeatherTips(weather.current) : [];

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-gradient-to-br from-sky to-blue-400 px-4 pt-6 pb-8 rounded-b-3xl shadow-lg">
        <div className="max-w-lg mx-auto">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between mb-6"
          >
            <div className="flex items-center gap-2">
              <Cloud className="h-6 w-6 text-white" />
              <h1 className="text-xl font-display font-bold text-white">Weather</h1>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={scanLocation}
                disabled={loading}
                className="text-white hover:bg-white/20"
              >
                <MapPin className="h-5 w-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={refetch}
                disabled={loading || !weather}
                className="text-white hover:bg-white/20"
              >
                <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </motion.div>

          {loading && !weather ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center text-white py-12"
            >
              <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4" />
              <p className="font-medium">Getting your location...</p>
              <p className="text-sm text-white/70 mt-1">Please allow location access for accurate weather</p>
            </motion.div>
          ) : weather ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center text-white"
            >
              <div className="flex items-center justify-center gap-1 mb-2 text-white/90">
                <MapPin className="h-4 w-4" />
                <span className="text-sm font-medium">{weather.location}</span>
              </div>
              <p className="text-white/70 text-xs mb-1">Based on your scanned location</p>
              {coords && (
                <p className="text-white/70 text-[11px] mb-4">
                  {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                </p>
              )}

              <div className="flex items-center justify-center gap-4 mb-4">
                <CurrentWeatherIcon className="h-20 w-20" />
                <div className="text-left">
                  <div className="text-6xl font-bold">{weather.current.temp}°</div>
                  <p className="text-white/80 text-lg capitalize">{weather.current.condition}</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-6">
                <div className="bg-white/20 rounded-xl p-3 backdrop-blur-sm">
                  <Thermometer className="h-5 w-5 mx-auto mb-1" />
                  <p className="text-xs opacity-80">Feels Like</p>
                  <p className="font-semibold">{weather.current.feelsLike}°</p>
                </div>
                <div className="bg-white/20 rounded-xl p-3 backdrop-blur-sm">
                  <Droplets className="h-5 w-5 mx-auto mb-1" />
                  <p className="text-xs opacity-80">Humidity</p>
                  <p className="font-semibold">{weather.current.humidity}%</p>
                </div>
                <div className="bg-white/20 rounded-xl p-3 backdrop-blur-sm">
                  <Wind className="h-5 w-5 mx-auto mb-1" />
                  <p className="text-xs opacity-80">Wind</p>
                  <p className="font-semibold">{weather.current.windSpeed} km/h</p>
                </div>
                <div className="bg-white/20 rounded-xl p-3 backdrop-blur-sm">
                  <Sun className="h-5 w-5 mx-auto mb-1" />
                  <p className="text-xs opacity-80">UV Index</p>
                  <p className="font-semibold">{weather.current.uvIndex}</p>
                </div>
              </div>
            </motion.div>
          ) : null}

          {error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center text-white/80 text-sm mt-4"
            >
              ⚠️ {error}
            </motion.p>
          )}
        </div>
      </header>

      <main className="px-4 py-6 max-w-lg mx-auto space-y-6">
        {/* Farming Alerts */}
        {farmingAlerts.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <h2 className="text-lg font-display font-bold text-foreground mb-3 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-sun" />
              Farming Alerts
            </h2>
            <div className="space-y-2">
              {farmingAlerts.map((alert, index) => (
                <Card
                  key={index}
                  className={`p-3 ${
                    alert.type === "warning"
                      ? "bg-sun/10 border-sun/30"
                      : "bg-leaf/10 border-leaf/30"
                  }`}
                >
                  <p className="text-sm text-foreground">{alert.message}</p>
                </Card>
              ))}
            </div>
          </motion.section>
        )}

        {/* Today + Tomorrow */}
        {weather && weather.forecast.length >= 2 && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="space-y-3"
          >
            <h2 className="text-lg font-display font-bold text-foreground">
              Today & Tomorrow
            </h2>

            <div className="grid grid-cols-1 gap-3">
              {[weather.forecast[0], weather.forecast[1]].map((day, idx) => (
                <Card key={idx} className="p-4 shadow-soft">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {idx === 0 ? "Today" : "Tomorrow"}
                      </p>
                      <p className="text-xs text-muted-foreground capitalize">{day.condition}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-foreground">{day.temp}°</p>
                      <p className="text-xs text-muted-foreground">
                        {day.tempMin}° / {day.tempMax}°
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Droplets className="h-4 w-4" />
                      <span>Humidity: {day.humidity}%</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Wind className="h-4 w-4" />
                      <span>Wind: {day.windSpeed} km/h</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CloudRain className="h-4 w-4" />
                      <span>
                        Rain: {day.precipitationMm}mm ({day.precipitationProbability}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Sun className="h-4 w-4" />
                      <span>UV: {day.uvIndex}</span>
                    </div>
                  </div>

                  {(day.sunrise || day.sunset) && (
                    <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
                      <span>
                        Sunrise: {day.sunrise ? new Date(day.sunrise).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "—"}
                      </span>
                      <span>
                        Sunset: {day.sunset ? new Date(day.sunset).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "—"}
                      </span>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </motion.section>
        )}

        {/* 5-Day Forecast */}
        {weather && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <h2 className="text-lg font-display font-bold text-foreground mb-3">
              5-Day Forecast
            </h2>
            <div className="space-y-3">
              {weather.forecast.map((day, index) => (
                <motion.div
                  key={day.day}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + index * 0.05 }}
                >
                  <WeatherCard
                    day={day.day}
                    temp={day.temp}
                    tempMin={day.tempMin}
                    tempMax={day.tempMax}
                    condition={day.condition}
                    humidity={day.humidity}
                    windSpeed={day.windSpeed}
                    isToday={index === 0}
                  />
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}

        {/* Loading skeleton for forecast */}
        {loading && !weather && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <h2 className="text-lg font-display font-bold text-foreground mb-3">
              5-Day Forecast
            </h2>
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Card key={i} className="h-24 animate-pulse bg-muted" />
              ))}
            </div>
          </motion.section>
        )}

        {/* Weather Tips */}
        {weather && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="p-4 bg-gradient-to-br from-leaf/10 to-sun/10 border-leaf/20">
              <h3 className="font-semibold text-foreground mb-2">🌱 Weather-Based Tips</h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {weatherTips.map((tip, index) => (
                  <li key={index}>• {tip}</li>
                ))}
              </ul>
            </Card>
          </motion.section>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
