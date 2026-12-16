const db = require('../config/database');

const geocodeCache = new Map();
const weatherCache = new Map();

const weatherCodeText = (code) => {
  if ([0].includes(code)) return 'Ciel dégagé';
  if ([1, 2, 3].includes(code)) return 'Peu nuageux à couvert';
  if ([45, 48].includes(code)) return 'Brouillard';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Bruine';
  if ([61, 63, 65, 66, 67].includes(code)) return 'Pluie';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Neige ou grésil';
  if ([80, 81, 82].includes(code)) return 'Averses';
  if ([95, 96, 99].includes(code)) return 'Orage';
  return 'Conditions variables';
};

async function geocode(commune) {
  const key = commune.toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && cached.until > Date.now()) return cached.value;

  const url = 'https://geocoding-api.open-meteo.com/v1/search?' +
    new URLSearchParams({ name: commune, countryCode: 'SN', count: '5', language: 'fr', format: 'json' });
  const response = await fetch(url, { headers: { 'User-Agent': 'Signal-Moi-Vert/1.0 (https://signal-moi.sn)' } });
  if (!response.ok) throw new Error('Service de localisation climatique indisponible (HTTP ' + response.status + ').');

  const data = await response.json();
  const place = (data.results || []).find(item => item.country_code === 'SN');
  if (!place) throw new Error('Localité introuvable dans le service météorologique.');

  const value = { latitude: place.latitude, longitude: place.longitude, name: place.name };
  geocodeCache.set(key, { value, until: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  return value;
}

function openMeteoDays(data) {
  return (data.daily?.time || []).map((date, index) => ({
    date,
    weatherCode: data.daily.weather_code?.[index],
    condition: weatherCodeText(data.daily.weather_code?.[index]),
    temperatureMax: data.daily.temperature_2m_max?.[index],
    temperatureMin: data.daily.temperature_2m_min?.[index],
    precipitationMm: data.daily.precipitation_sum?.[index],
    precipitationProbability: data.daily.precipitation_probability_max?.[index],
    windMaxKmh: data.daily.wind_speed_10m_max?.[index]
  }));
}

function metNoCode(symbol) {
  const value = String(symbol || '').toLowerCase();
  if (value.includes('thunder')) return 95;
  if (value.includes('heavyrainshowers') || value.includes('heavyrain')) return 82;
  if (value.includes('rainshowers') || value.includes('sleetshowers')) return 80;
  if (value.includes('lightrain')) return 61;
  if (value.includes('rain')) return 63;
  if (value.includes('fog')) return 45;
  if (value.includes('snow')) return 71;
  if (value.includes('sleet')) return 66;
  if (value.includes('clearsky')) return 0;
  if (value.includes('fair')) return 1;
  if (value.includes('partlycloudy')) return 2;
  if (value.includes('cloudy')) return 3;
  return null;
}

async function forecastFromMetNo(place) {
  const url = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?' +
    new URLSearchParams({ lat: String(place.latitude), lon: String(place.longitude) });
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Signal-Moi/1.0 (https://signal-moi.sn)',
      'Accept': 'application/json'
    }
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error('Fournisseur météo de secours indisponible (HTTP ' + response.status + '): ' + body.slice(0, 180));
  }

  const payload = await response.json();
  const series = payload.properties?.timeseries || [];
  if (!series.length) throw new Error('Le fournisseur météo de secours n’a retourné aucune prévision.');

  const byDate = new Map();
  for (const entry of series) {
    const date = String(entry.time || '').slice(0, 10);
    if (!date) continue;
    if (!byDate.has(date)) {
      byDate.set(date, {
        date, weatherCode: null, temperatureMax: -Infinity, temperatureMin: Infinity,
        precipitationMm: 0, precipitationProbability: null, windMaxKmh: 0
      });
    }
    const day = byDate.get(date);
    const details = entry.data?.instant?.details || {};
    const temperature = Number(details.air_temperature);
    const wind = Number(details.wind_speed);
    if (Number.isFinite(temperature)) {
      day.temperatureMax = Math.max(day.temperatureMax, temperature);
      day.temperatureMin = Math.min(day.temperatureMin, temperature);
    }
    if (Number.isFinite(wind)) day.windMaxKmh = Math.max(day.windMaxKmh, wind * 3.6);

    const hourly = entry.data?.next_1_hours;
    const precipitation = Number(hourly?.details?.precipitation_amount);
    if (Number.isFinite(precipitation)) day.precipitationMm += precipitation;
    const symbol = hourly?.summary?.symbol_code ||
      entry.data?.next_6_hours?.summary?.symbol_code ||
      entry.data?.next_12_hours?.summary?.symbol_code;
    const code = metNoCode(symbol);
    if (code !== null && (day.weatherCode === null || code >= 60 || code >= 45)) day.weatherCode = code;
  }

  return Array.from(byDate.values()).slice(0, 3).map(day => ({
    ...day,
    temperatureMax: Number.isFinite(day.temperatureMax) ? Math.round(day.temperatureMax * 10) / 10 : null,
    temperatureMin: Number.isFinite(day.temperatureMin) ? Math.round(day.temperatureMin * 10) / 10 : null,
    precipitationMm: Math.round(day.precipitationMm * 10) / 10,
    windMaxKmh: Math.round(day.windMaxKmh * 10) / 10,
    condition: weatherCodeText(day.weatherCode)
  }));
}

function buildAlerts(days) {
  const alerts = [];
  for (const day of days) {
    if ((Number(day.precipitationProbability) >= 70 && Number(day.precipitationMm) >= 5) ||
        Number(day.precipitationMm) >= 30) {
      alerts.push({
        code: 'pluie_forte',
        level: Number(day.precipitationMm) >= 50 ? 'elevee' : 'moderee',
        date: day.date,
        title: 'Risque de fortes pluies',
        message: 'Pluie prévue : ' + day.precipitationMm + ' mm' +
          (day.precipitationProbability == null ? '.' : ', probabilité maximale ' + day.precipitationProbability + ' %.')
      });
    }
    if (Number(day.windMaxKmh) >= 50) {
      alerts.push({
        code: 'vent_fort',
        level: Number(day.windMaxKmh) >= 70 ? 'elevee' : 'moderee',
        date: day.date,
        title: 'Vents soutenus',
        message: 'Vents maximum prévus : ' + day.windMaxKmh + ' km/h.'
      });
    }
    if (Number(day.temperatureMax) >= 40) {
      alerts.push({
        code: 'chaleur',
        level: Number(day.temperatureMax) >= 43 ? 'elevee' : 'moderee',
        date: day.date,
        title: 'Vigilance chaleur',
        message: 'Température maximale prévue : ' + day.temperatureMax + ' °C.'
      });
    }
  }
  return alerts;
}

async function forecast(commune) {
  const key = commune.toLowerCase();
  const cached = weatherCache.get(key);
  if (cached && cached.until > Date.now()) return cached.value;

  const place = await geocode(commune);
  let days;
  let source = 'Open-Meteo';

  try {
    const params = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
      timezone: 'Africa/Dakar',
      forecast_days: '3'
    });
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params.toString(), {
      headers: { 'User-Agent': 'Signal-Moi-Vert/1.0 (https://signal-moi.sn)' }
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error('[VERT CLIMATE OPEN-METEO]', response.status, body.slice(0, 300));
      throw new Error('Open-Meteo HTTP ' + response.status);
    }
    days = openMeteoDays(await response.json());
    if (!days.length) throw new Error('Open-Meteo n’a retourné aucune journée.');
  } catch (primaryError) {
    console.warn('[VERT CLIMATE FALLBACK] Open-Meteo indisponible, bascule vers MET Norway:', primaryError.message);
    days = await forecastFromMetNo(place);
    source = 'MET Norway';
  }

  const value = {
    commune: place.name,
    coordinates: place,
    days,
    alerts: buildAlerts(days),
    source,
    retrievedAt: new Date().toISOString(),
    notice: 'Prévisions indicatives automatisées. Elles ne remplacent pas les bulletins et alertes officielles de l’ANACIM.'
  };
  // Les tâches tournent toutes les 3 h : conserver la prévision au moins 6 h
  // évite de solliciter inutilement Open-Meteo à chaque cycle et amortit les quotas.
  weatherCache.set(key, { value, until: Date.now() + 6 * 60 * 60 * 1000 });
  return value;
}

async function runClimateNotifications() {
  const subscriptions = await db.query(
    'SELECT DISTINCT commune FROM signal_moi.environmental_climate_subscriptions WHERE enabled=true'
  );
  for (const row of subscriptions.rows) {
    try {
      const data = await forecast(row.commune);
      for (const alert of data.alerts) {
        const saved = await db.query(`INSERT INTO signal_moi.environmental_climate_alerts
          (commune,alert_code,level,title,message,forecast_date,source)
          VALUES($1,$2,$3,$4,$5,$6,$7)
          ON CONFLICT (LOWER(commune),alert_code,forecast_date) DO UPDATE SET
            level=EXCLUDED.level,title=EXCLUDED.title,message=EXCLUDED.message,source=EXCLUDED.source
          RETURNING id`,
        [row.commune, alert.code, alert.level, alert.title, alert.message, alert.date, data.source]);
        const alertId = saved.rows[0]?.id;
        if (!alertId) continue;
        await db.query(`INSERT INTO signal_moi.notifications
          (id,user_id,type,titre,message,lien,reference_id,est_lu,created_at)
          SELECT gen_random_uuid(),s.user_id,'climat',$2,$3,'/vert/operations',$4,false,NOW()
          FROM signal_moi.environmental_climate_subscriptions s
          WHERE s.enabled=true AND LOWER(s.commune)=LOWER($1)
          ON CONFLICT (user_id,reference_id) WHERE type='climat' AND reference_id IS NOT NULL DO NOTHING`,
        [
          row.commune,
          'Alerte climatique · ' + row.commune,
          alert.title + ' — ' + alert.message + ' Date prévue : ' + alert.date +
            '. Source : ' + data.source + ' (prévision automatique, non bulletin officiel).',
          alertId
        ]);
      }
    } catch (error) {
      console.error('[VERT CLIMATE NOTIFIER]', row.commune, error.message);
    }
  }
}

module.exports = { forecast, runClimateNotifications };
