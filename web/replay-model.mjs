import { departures } from "./model.mjs";

// Each target stays fixed while a visitor experiments with arrival and walking.
// It is the first departure reachable on time with a five-minute walk.
const pairs = [
  ["Carvolth", "501 Langley Centre"],
  ["Carvolth", "595 Maple Meadows Station"],
  ["Lougheed", "Millennium Line To VCC-Clark"],
  ["Lougheed", "Expo Line To Waterfront"],
];

export function examples(data, today) {
  const dates = Object.keys(data.calendar).sort();
  const upcoming = dates.filter(d => d >= today);
  const past = dates.filter(d => d < today).reverse();
  const weekday = d => ![0,6].includes(new Date(d+"T12:00Z").getUTCDay());
  const candidates = [...upcoming.filter(weekday), ...upcoming.filter(d=>!weekday), ...past];
  const routes = [];
  for (const [hub, destination] of pairs) {
    const incoming = data.labels.findIndex(([h,line,,,role]) => h===hub && line==="555" && role==="in");
    const onward = data.labels.findIndex(([h,,name,,role]) => h===hub && name===destination && role==="out");
    if (incoming<0 || onward<0) continue;
    for (const day of candidates) {
      const arrivals = departures(data,day,incoming).filter(t=>t>=960 && t<1080);
      if (!arrivals.length) continue;
      const outgoing = departures(data,day,onward,true);
      const trips = arrivals.map(arrive=>({arrive,target:outgoing.find(t=>t>=arrive+5)}))
        .filter(t=>t.target!=null && t.target-t.arrive<=24);
      if (!trips.length) continue;
      const [,line,,bay] = data.labels[onward];
      routes.push({hub, destination, day, incoming, onward, trips, outgoing, line, bay,
        fromBay:data.labels[incoming][3].replace(/ Unloading Only$/,"")});
      break;
    }
  }
  return routes;
}

export function result(trip, outgoing, delay, walk) {
  const arrival = trip.arrive + delay;
  const ready = arrival + walk;
  const margin = trip.target - ready;
  const next = outgoing.find(t=>t>=ready);
  return {arrival,ready,margin,next,start:trip.arrive-2,end:Math.max(ready,trip.target)+2};
}

const unit = v => Math.min(1,Math.max(0,v));
export function frame(trip, r, fraction) {
  const time = r.start + unit(fraction)*(r.end-r.start);
  const walking = unit((time-r.arrival)/(r.ready-r.arrival));
  return {
    time, walking,
    approaching:unit((r.arrival-time)/(r.arrival-r.start)),
    leaving:unit((time-trip.target)/2),
    aboard:r.margin>=0 && time>=r.ready,
    phase:time<r.arrival ? "On the 555" :
      time<r.ready ? (time>trip.target ? "Walking · connection gone" : "Walking to the connection") :
      r.margin<0 ? "Missed the connection" : "On board",
  };
}
