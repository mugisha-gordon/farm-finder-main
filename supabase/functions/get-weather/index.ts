import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface WeatherData {
  current: {
    temp: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
    uvIndex: number;
    condition: 'sunny' | 'cloudy' | 'rainy' | 'snowy';
  };
  forecast: Array<{
    day: string;
    temp: number;
    tempMin: number;
    tempMax: number;
    condition: 'sunny' | 'cloudy' | 'rainy' | 'snowy';
    humidity: number;
    windSpeed: number;
    uvIndex: number;
    precipitationMm: number;
    precipitationProbability: number;
    sunrise: string | null;
    sunset: string | null;
  }>;
  location: string;
}

function getCondition(weatherCode: number): 'sunny' | 'cloudy' | 'rainy' | 'snowy' {
  // WMO Weather interpretation codes
  // https://open-meteo.com/en/docs
  if (weatherCode === 0 || weatherCode === 1) return 'sunny';
  if (weatherCode >= 2 && weatherCode <= 3) return 'cloudy';
  if (weatherCode >= 71 && weatherCode <= 77) return 'snowy';
  if (weatherCode >= 85 && weatherCode <= 86) return 'snowy';
  if (weatherCode >= 51 || (weatherCode >= 61 && weatherCode <= 67) || weatherCode >= 80) return 'rainy';
  return 'cloudy';
}

function getDayName(dateStr: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { latitude, longitude } = await req.json();

    if (latitude == null || longitude == null) {
      return new Response(
        JSON.stringify({ error: "Latitude and longitude are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch current weather and 5-day forecast from Open-Meteo
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,wind_speed_10m_max,uv_index_max,precipitation_sum,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=5`;
    
    const weatherResponse = await fetch(weatherUrl);
    const weatherData = await weatherResponse.json();

    if (weatherData.error) {
      throw new Error(weatherData.reason || 'Failed to fetch weather data');
    }

    // Get location name using reverse geocoding
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${latitude}&longitude=${longitude}&count=1`;
    let locationName = 'Your Location';
    
    try {
      const geoResponse = await fetch(geoUrl);
      const geoData = await geoResponse.json();
      if (geoData.results && geoData.results.length > 0) {
        const result = geoData.results[0];
        locationName = result.name + (result.admin1 ? `, ${result.admin1}` : '');
      }
    } catch (e) {
      console.error('Geocoding error:', e);
    }

    const current = weatherData.current;
    const daily = weatherData.daily;

    const response: WeatherData = {
      current: {
        temp: Math.round(current.temperature_2m),
        feelsLike: Math.round(current.apparent_temperature),
        humidity: current.relative_humidity_2m,
        windSpeed: Math.round(current.wind_speed_10m),
        uvIndex: Math.round(daily.uv_index_max[0]),
        condition: getCondition(current.weather_code),
      },
      forecast: daily.time.map((date: string, index: number) => ({
        day: getDayName(date, index),
        temp: Math.round((daily.temperature_2m_max[index] + daily.temperature_2m_min[index]) / 2),
        tempMin: Math.round(daily.temperature_2m_min[index]),
        tempMax: Math.round(daily.temperature_2m_max[index]),
        condition: getCondition(daily.weather_code[index]),
        humidity: Math.round(daily.relative_humidity_2m_mean[index]),
        windSpeed: Math.round(daily.wind_speed_10m_max[index]),
        uvIndex: Math.round(daily.uv_index_max[index]),
        precipitationMm: typeof daily.precipitation_sum?.[index] === "number" ? daily.precipitation_sum[index] : 0,
        precipitationProbability:
          typeof daily.precipitation_probability_max?.[index] === "number"
            ? Math.round(daily.precipitation_probability_max[index])
            : 0,
        sunrise: daily.sunrise?.[index] || null,
        sunset: daily.sunset?.[index] || null,
      })),
      location: locationName,
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching weather:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to fetch weather data" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
