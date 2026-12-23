type City = [string, number, number];
let cached: Promise<City[]> | undefined;

export function cities(): Promise<City[]> {
  return cached ??= Promise.resolve((window as any).loonaCities?.() ??
    fetch("/cities.json").then(r => {
      if (!r.ok) throw Error("City list unavailable");
      return r.json();
    })).catch(error => {
      cached = undefined;
      throw error;
    });
}

// A nearby settlement is an approximation, not a municipal boundary lookup.
export async function nearbyPlace({lat, lon}: {lat:number; lon:number}) {
  const scale = Math.cos(lat * Math.PI / 180);
  let closest = 25 ** 2;
  let label = "";
  for (const [name, y, x] of await cities()) {
    const dy = (y - lat) * 111.2;
    if (dy * dy >= closest) continue;
    const dx = ((x - lon + 540) % 360 - 180) * scale * 111.2;
    const distance = dx * dx + dy * dy;
    if (distance < closest) {
      closest = distance;
      label = name.split(", ")[0];
    }
  }
  return label ? "Near " + label : "";
}
