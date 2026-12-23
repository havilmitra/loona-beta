import { nearbyPlace } from "./cities";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Cloud, CloudRain, CloudSun, MapPin, Moon, RefreshCw, Snowflake, Sun } from "lucide-react";
import { Button } from "./button";

type Point = { lat: number; lon: number };
type Report = {
  degrees:number; high:number; low:number; rain:number | null;
  code:number; daylight:boolean; sunrise:string; sunset:string; time:string;
};
const LocalWeather = createContext<{point:Point; refresh:()=>void; busy:boolean; error:string}>(null);
const interval = 30 * 60 * 1000;

export function LocationAccess({children,logout}: {children:React.ReactNode; logout:()=>void}) {
  const [point, setPoint] = useState<Point>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const sequence = useRef(0);
  const last = useRef(0);
  const pending = useRef(false);
  function block() {
    sequence.current++;
    pending.current = false;
    setPoint(null);
    setBusy(false);
    setError("Location is blocked. Open this site’s permissions, allow Location, then try again. Check that location services are on for your browser.");
  }
  function locate() {
    if (!navigator.geolocation) {
      setError("Open Loona in a browser that supports location access over HTTPS.");
      return;
    }
    if (pending.current) return;
    const ticket = ++sequence.current;
    pending.current = true;
    setBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (sequence.current !== ticket) return;
      pending.current = false;
      last.current = Date.now();
      setPoint({lat:+coords.latitude.toFixed(2),lon:+coords.longitude.toFixed(2)});
      setBusy(false);
    }, e=>{
      if (sequence.current !== ticket) return;
      if (e.code === 1) return block();
      pending.current = false;
      setBusy(false);
      setError("Couldn’t update your location. Check location services and try again.");
    },{timeout:12000,maximumAge:60000,enableHighAccuracy:false});
  }
  useEffect(()=>{
    let disposed = false;
    let status:PermissionStatus;
    localStorage.removeItem("weather");
    function changed(){
      if(disposed) return;
      if(status.state === "denied") block();
      else if(status.state === "granted") locate();
      else if (!pending.current) { setPoint(null); setError(""); last.current=0; }
    }
    navigator.permissions?.query({name:"geolocation"}).then(s=>{
      if(disposed) return;
      status = s;
      status.addEventListener("change",changed);
      changed();
    }).catch(()=>{ /* Browsers without a query API use the button. */ });
    function refresh(){
      if(document.hidden || !last.current) return;
      if(status && status.state !== "granted") { changed(); return; }
      if(Date.now()-last.current >= interval) locate();
    }
    const timer = setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      disposed = true;
      sequence.current++;
      clearInterval(timer);
      status?.removeEventListener("change",changed);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[]);
  if (!point) return <section className="locationGate">
    <MapPin size={34}/>
    <h1>Allow location to use Loona</h1>
    <p>Loona needs your current location for local weather. Your birthplace stays separate.</p>
    <p>Open-Meteo and BigDataCloud receive coordinates rounded to two decimal places. Loona keeps them in memory while you’re signed in.</p>
    {error && <p role="alert">{error}</p>}
    <Button disabled={busy} onClick={locate}>{busy ? "Finding your location…" : error ? "Try again" : "Allow location"}</Button>
    <button className="link" onClick={logout}>Sign out</button>
  </section>;
  return <LocalWeather.Provider value={{point,refresh:locate,busy,error}}>{children}</LocalWeather.Provider>;
}

function conditions(code:number,day:boolean):[typeof Sun,string] {
  if(code===0) return [day ? Sun : Moon,day?"Sunny":"Clear"];
  if(code<3) return [day ? CloudSun : Cloud,"Partly cloudy"];
  if(code===3) return [Cloud,"Overcast"];
  if(code<50) return [Cloud,"Fog"];
  if(code>=95) return [CloudRain,"Thunderstorms"];
  if((code>=71 && code<=77)||code===85||code===86) return [Snowflake,"Snow"];
  return [CloudRain,code<60?"Drizzle":"Rain"];
}

export function Weather() {
  const {point,refresh,busy,error} = useContext(LocalWeather);
  const [place,setPlace] = useState("");
  const [report,setReport] = useState<Report>(null);
  const [failed,fail] = useState(false);
  const [loading,load] = useState(true);
  useEffect(()=>{
    const ctl = new AbortController();
    const signal = AbortSignal.any([ctl.signal,AbortSignal.timeout(12000)]);
    const coords = "latitude="+point.lat+"&longitude="+point.lon;
    async function update(){
      load(true);
      fail(false);
      setReport(null);
      setPlace("");
      async function locatePlace() {
        let region = "";
        try {
          const r = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?"+coords+"&localityLanguage=en", {
            signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(4500)]),
          });
          if (r.ok) {
            const data = await r.json();
            region = data.principalSubdivision?.trim() || data.countryName?.trim() || "";
            const city = data.city?.trim() || data.locality?.trim();
            if (city) return [...new Set([city,region].filter(Boolean))].join(", ");
          }
        } catch { /* Try the bundled GeoNames list. */ }
        if (ctl.signal.aborted) return "";
        return (await nearbyPlace(point).catch(()=>"")) || region;
      }
      void locatePlace().then(name => { if (!ctl.signal.aborted) setPlace(name); });
      try {
        const r = await fetch("https://api.open-meteo.com/v1/forecast?"+coords+
          "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&temperature_unit=fahrenheit&timezone=auto&forecast_days=1",{signal});
        if(!r.ok) throw Error();
        const {current:c,daily:d} = await r.json();
        const high=d.temperature_2m_max[0],low=d.temperature_2m_min[0];
        if(![high,low,c.temperature_2m,c.weather_code].every(Number.isFinite)) throw Error();
        if(ctl.signal.aborted) return;
        setReport({degrees:Math.round(c.temperature_2m),code:c.weather_code,
          daylight:!!c.is_day,high:Math.round(high),low:Math.round(low),
          rain:d.precipitation_probability_max?.[0],sunrise:d.sunrise?.[0]?.slice(-5),
          sunset:d.sunset?.[0]?.slice(-5),time:c.time.slice(-5)});
      } catch { if(!ctl.signal.aborted) fail(true); }
      finally { if(!ctl.signal.aborted) load(false); }
    }
    update();
    return ()=>ctl.abort();
  },[point]);
  const [Icon,summary] = conditions(report?.code ?? 0,report?.daylight);
  return <article className="localWeather" aria-label="Local weather">
    <div className="between">
      <strong><MapPin size={16}/>{place || "Local weather"}</strong>
      <button aria-label="Refresh local weather" disabled={busy||loading} onClick={refresh}><RefreshCw size={16}/></button>
    </div>
    {report && <>
      <div className="weatherNow"><Icon size={30}/><h2>{report.degrees}°F</h2>
        <div>{summary}<small>High {report.high}° · Low {report.low}°</small></div>
      </div>
      <div className="weatherFacts">
        {report.rain != null && <span>Precipitation <b>{report.rain}%</b></span>}
        {report.sunrise && <span>Sunrise <b>{report.sunrise}</b></span>}
        {report.sunset && <span>Sunset <b>{report.sunset}</b></span>}
      </div>
      <small>{failed || error ? "Last available" : "Local time"} · {report.time} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>{place.startsWith("Near ") && " · GeoNames CC BY 4.0"}</small>
    </>}
    <div role="status">{busy || loading ? "Updating weather…" : error || (failed ? "Weather unavailable. Tap refresh to retry." : "")}</div>
  </article>;
}
