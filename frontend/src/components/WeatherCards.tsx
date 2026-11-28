import type { Weather } from "../types";

// Whole numbers read faster on a phone: 27.6 becomes 28.
const round = (n: number) => Math.round(n);

// Today's date in the Philippines as YYYY-MM-DD (the same format the server uses for each day).
function todayInManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

// "Today", "Tomorrow", or a short date like "Tue, Dec 2".
function dayName(date: string, today: string, tomorrow: string): string {
  if (date === today) return "Today";
  if (date === tomorrow) return "Tomorrow";
  // Noon Philippine time, so the date never shifts to the day before or after.
  return new Date(`${date}T12:00:00+08:00`).toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Manila",
  });
}

export function WeatherCards({ weather }: { weather: Weather }) {
  const now = weather.current;
  const today = todayInManila();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Manila",
  });

  return (
    <>
      <section className="wx-now" aria-label="Weather now">
        <p className="wx-now-temp">{round(now.temperature_c)}°C</p>
        <p className="wx-now-cond">{now.condition}</p>
        <dl className="wx-facts">
          {now.feels_like_c !== null && (
            <div>
              <dt>Feels like</dt>
              <dd>{round(now.feels_like_c)}°C</dd>
            </div>
          )}
          {now.humidity_percent !== null && (
            <div>
              <dt>Humidity</dt>
              <dd>{round(now.humidity_percent)}%</dd>
            </div>
          )}
          <div>
            <dt>Wind</dt>
            <dd>
              {round(now.wind_kph)} km/h
              {now.wind_gust_kph !== null && `, gusts ${round(now.wind_gust_kph)}`}
            </dd>
          </div>
          <div>
            <dt>Rain, last hour</dt>
            <dd>{now.rain_mm.toFixed(1)} mm</dd>
          </div>
        </dl>
      </section>

      <section aria-label="Forecast">
        <h3 className="wx-heading">Next days</h3>
        <ul className="wx-days">
          {weather.daily.map((day) => (
            <li className="wx-day" key={day.date}>
              <span className="wx-day-name">{dayName(day.date, today, tomorrow)}</span>
              <span className="wx-day-cond">
                {day.condition}
                {day.rain_chance_percent !== null && ` · ${round(day.rain_chance_percent)}% chance of rain`}
              </span>
              <span className="wx-day-temp">
                {round(day.temp_max_c)}° / {round(day.temp_min_c)}°
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}