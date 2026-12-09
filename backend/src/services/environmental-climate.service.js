const db = require('../config/database');

const geocodeCache = new Map();
const weatherCache = new Map();
const weatherCodeText = (code) => {
  if ([0].includes(code)) return 'Ciel dégagé';
  if ([1,2,3].includes(code)) return 'Peu nuageux à couvert';
  if ([45,48].includes(code)) return 'Brouillard';
  if ([51,53,55,56,57].includes(code)) return 'Bruine';
  if ([61,63,65,66,67].includes(code)) return 'Pluie';
  if ([71,73,75,77,85,86].includes(code)) return 'Neige ou grésil';
  if ([80,81,82].includes(code)) return 'Averses';
  if ([95,96,99].includes(code)) return 'Orage';
  return 'Conditions variables';
};
async function geocode(commune){
  const key=commune.toLowerCase();
  const cached=geocodeCache.get(key);if(cached&&cached.until>Date.now())return cached.value;
  const url='https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:commune,countryCode:'SN',count:'5',language:'fr',format:'json'});
  const response=await fetch(url,{headers:{'User-Agent':'Signal-Moi-Vert/1.0'}});
  if(!response.ok)throw new Error('Service de localisation climatique indisponible.');
  const data=await response.json();
  const place=(data.results||[]).find(item=>item.country_code==='SN');
  if(!place)throw new Error('Localité introuvable dans le service météorologique.');
  const value={latitude:place.latitude,longitude:place.longitude,name:place.name};
  geocodeCache.set(key,{value,until:Date.now()+7*24*60*60*1000});return value;
}
async function forecast(commune){
  const key=commune.toLowerCase();const cached=weatherCache.get(key);
  if(cached&&cached.until>Date.now())return cached.value;
  const place=await geocode(commune);
  const params=new URLSearchParams({latitude:String(place.latitude),longitude:String(place.longitude),daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',timezone:'Africa/Dakar',forecast_days:'3'});
  const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params.toString(),{headers:{'User-Agent':'Signal-Moi-Vert/1.0'}});
  if(!response.ok){
    const upstreamBody=await response.text().catch(()=> '');
    console.error('[VERT CLIMATE UPSTREAM]',response.status,upstreamBody.slice(0,500));
    throw new Error('Prévisions météorologiques temporairement indisponibles (service météo HTTP '+response.status+').');
  }
  const data=await response.json();
  const days=(data.daily?.time||[]).map((date,index)=>({
    date,weatherCode:data.daily.weather_code?.[index],condition:weatherCodeText(data.daily.weather_code?.[index]),
    temperatureMax:data.daily.temperature_2m_max?.[index],temperatureMin:data.daily.temperature_2m_min?.[index],
    precipitationMm:data.daily.precipitation_sum?.[index],precipitationProbability:data.daily.precipitation_probability_max?.[index],
    windMaxKmh:data.daily.wind_speed_10m_max?.[index]
  }));
  const alerts=[];
  for(const day of days){
    if((Number(day.precipitationProbability)>=70&&Number(day.precipitationMm)>=5)||Number(day.precipitationMm)>=30)alerts.push({code:'pluie_forte',level:Number(day.precipitationMm)>=50?'elevee':'moderee',date:day.date,title:'Risque de fortes pluies',message:`Pluie prévue : ${day.precipitationMm} mm, probabilité maximale ${day.precipitationProbability} %.`});
    if(Number(day.windMaxKmh)>=50)alerts.push({code:'vent_fort',level:Number(day.windMaxKmh)>=70?'elevee':'moderee',date:day.date,title:'Vents soutenus',message:`Rafales/vents maximum prévus : ${day.windMaxKmh} km/h.`});
    if(Number(day.temperatureMax)>=40)alerts.push({code:'chaleur',level:Number(day.temperatureMax)>=43?'elevee':'moderee',date:day.date,title:'Vigilance chaleur',message:`Température maximale prévue : ${day.temperatureMax} °C.`});
  }
  const value={commune:place.name,coordinates:place,days,alerts,source:'Open-Meteo',retrievedAt:new Date().toISOString(),notice:'Prévisions indicatives automatisées, distinctes des bulletins et alertes officielles de l’ANACIM.'};
  weatherCache.set(key,{value,until:Date.now()+20*60*1000});return value;
}
async function runClimateNotifications(){
  const subscriptions=await db.query(`SELECT DISTINCT commune FROM signal_moi.environmental_climate_subscriptions WHERE enabled=true`);
  for(const row of subscriptions.rows){
    try{
      const data=await forecast(row.commune);
      for(const alert of data.alerts){
        const saved=await db.query(`INSERT INTO signal_moi.environmental_climate_alerts(commune,alert_code,level,title,message,forecast_date,source)
          VALUES($1,$2,$3,$4,$5,$6,'Open-Meteo')
          ON CONFLICT (LOWER(commune),alert_code,forecast_date) DO UPDATE SET
            level=EXCLUDED.level,title=EXCLUDED.title,message=EXCLUDED.message,source=EXCLUDED.source
          RETURNING id`,[row.commune,alert.code,alert.level,alert.title,alert.message,alert.date]);
        const alertId=saved.rows[0]?.id;
        if(!alertId)continue;
        await db.query(`INSERT INTO signal_moi.notifications(id,user_id,type,titre,message,lien,reference_id,est_lu,created_at)
          SELECT gen_random_uuid(),s.user_id,'climat',$2,$3,'/vert/operations',$4,false,NOW()
          FROM signal_moi.environmental_climate_subscriptions s
          WHERE s.enabled=true AND LOWER(s.commune)=LOWER($1)
          ON CONFLICT (user_id,reference_id) WHERE type='climat' AND reference_id IS NOT NULL DO NOTHING`,
          [row.commune,`Alerte climatique · ${row.commune}`,`${alert.title} — ${alert.message} Date prévue : ${alert.date}. Source : Open-Meteo (prévision automatique, non bulletin officiel).`,alertId]);
      }
    }catch(error){console.error('[VERT CLIMATE NOTIFIER]',row.commune,error.message);}
  }
}
module.exports={forecast,runClimateNotifications};
