import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Weather } from "../types";

// The weather is always in one of three situations (same idea as My Reports).
export type WeatherState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; weather: Weather };

// How often the weather is asked again while the map is open. The server keeps a forecast
// for 10 minutes, so asking more often would only get the same answer.
const REFRESH_EVERY_MS = 10 * 60 * 1000;

// Asks the server for the weather. It never crashes: a failure becomes the "error" situation.
async function fetchWeather(): Promise<WeatherState> {
  try {
    const weather = await api.getWeather();
    return { kind: "ready", weather };
  } catch (err) {
  
    const message = err instanceof ApiError ? err.detail : "Could not load the weather. Please try again.";
    return { kind: "error", message };
  }
}

export function useWeather() {
  const [weather, setWeather] = useState<WeatherState>({ kind: "loading" });

  useEffect(() => {
    let stillHere = true; // ignore an answer that comes back after the page is gone
    function load() {
      fetchWeather().then((result) => {
        if (stillHere) setWeather(result);
      });
    }
    load(); // once when the map opens...
    const timer = window.setInterval(load, REFRESH_EVERY_MS); // ...and again every 10 minutes
    return () => {
      stillHere = false;
      window.clearInterval(timer);
    };
  }, []);

  // The Refresh button in the Weather tab.
  function refreshWeather() {
    setWeather({ kind: "loading" });
    fetchWeather().then(setWeather);
  }

  return { weather, refreshWeather };
}