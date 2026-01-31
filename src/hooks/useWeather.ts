import { useState, useEffect } from 'react';

export interface CurrentWeather {
  temp: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  uvIndex: number;
  condition: 'sunny' | 'cloudy' | 'rainy' | 'snowy';
}

export interface ForecastDay {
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
}

export interface WeatherData {
  current: CurrentWeather;
  forecast: ForecastDay[];
  location: string;
}

function getCondition(weatherCode: number): 'sunny' | 'cloudy' | 'rainy' | 'snowy' {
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

async function fetchWeatherDirect(latitude: number, longitude: number): Promise<WeatherData> {
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,wind_speed_10m_max,uv_index_max,precipitation_sum,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=5`;
  const res = await fetch(weatherUrl);
  if (!res.ok) throw new Error('Failed to fetch weather');
  const data = await res.json();
  if (data?.error) throw new Error(data?.reason || 'Failed to fetch weather');

  const locationName = `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;

  const current = data.current;
  const daily = data.daily;

  const forecast: ForecastDay[] = Array.isArray(daily?.time)
    ? daily.time.map((date: string, index: number) => ({
        day: getDayName(date, index),
        temp: Math.round((daily.temperature_2m_max[index] + daily.temperature_2m_min[index]) / 2),
        tempMin: Math.round(daily.temperature_2m_min[index]),
        tempMax: Math.round(daily.temperature_2m_max[index]),
        condition: getCondition(daily.weather_code[index]),
        humidity: Math.round(daily.relative_humidity_2m_mean[index]),
        windSpeed: Math.round(daily.wind_speed_10m_max[index]),
        uvIndex: Math.round(daily.uv_index_max[index]),
        precipitationMm: typeof daily.precipitation_sum?.[index] === 'number' ? daily.precipitation_sum[index] : 0,
        precipitationProbability:
          typeof daily.precipitation_probability_max?.[index] === 'number'
            ? Math.round(daily.precipitation_probability_max[index])
            : 0,
        sunrise: daily.sunrise?.[index] || null,
        sunset: daily.sunset?.[index] || null,
      }))
    : [];

  return {
    current: {
      temp: Math.round(current.temperature_2m),
      feelsLike: Math.round(current.apparent_temperature),
      humidity: current.relative_humidity_2m,
      windSpeed: Math.round(current.wind_speed_10m),
      uvIndex: Math.round(daily.uv_index_max[0]),
      condition: getCondition(current.weather_code),
    },
    forecast,
    location: locationName,
  };
}

interface UseWeatherResult {
  weather: WeatherData | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  scanLocation: () => void;
  coords: { latitude: number; longitude: number } | null;
}

export function useWeather(): UseWeatherResult {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const scanLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('Geolocation not supported on this device');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (err) => {
        console.error('Geolocation error:', err);
        setCoords(null);
        setWeather(null);
        setLoading(false);
        setError('Location access is required for accurate weather. Please allow location access and try again.');
      },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 }
    );
  };

  useEffect(() => {
    scanLocation();
  }, []);

  const fetchWeather = async () => {
    if (!coords) return;

    setLoading(true);
    setError(null);

    try {
      const next = await fetchWeatherDirect(coords.latitude, coords.longitude);
      setWeather(next);
    } catch (err) {
      console.error('Weather fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch weather data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (coords) {
      fetchWeather();
    }
  }, [coords]);

  return { weather, loading, error, refetch: fetchWeather, scanLocation, coords };
}
