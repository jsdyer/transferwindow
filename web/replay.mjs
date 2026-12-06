import { by, options } from "./ui.mjs";
import { clock, localToday } from "./schedule.mjs";
import { examples, result, frame } from "./replay-model.mjs";

export function startReplay(data, inspect) {
  by("capture").textContent="Schedule retrieved "+data.retrieved+" · covers "+data.start+" to "+data.end+".";
  const routes = examples(data,localToday());
  if (!routes.length) {
    by("replay-date").textContent = "No matching afternoon connections in this timetable. Try the full planner.";
    return;
  }
  const text = (id,value) => { by(id).textContent=value; };
  const move = (id,x,y) => by(id).setAttribute("transform","translate("+x+" "+y+")");
  const show = (id,visible) => { by(id).style.display=visible ? "" : "none"; };
  const minutes = n => n+" min";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let route, trip, r, fraction=0, animation=0;
  for (let i=0;i<32;i++) {
    const tree = document.createElementNS("http://www.w3.org/2000/svg","use");
    tree.setAttribute("href","#fir");
    const size=.55+(i*13%9)/13;
    tree.setAttribute("transform","translate("+i*23+" "+(153-52*size)+") scale("+size+")");
    by("trees").append(tree);
  }
  function paint(value) {
    fraction=Math.max(0,Math.min(1,value));
    const f=frame(trip,r,fraction);
    const train=route.line.includes("Line");
    const now=clock(Math.floor(f.time+1e-8));
    text("scene-time",now);
    text("scene-phase",f.phase);
    by("scrub").value=Math.round(fraction*1000);
    by("scrub").setAttribute("aria-valuetext",now+" · "+f.phase);
    // Frame zero previews both vehicles. Playback shows the 555 approaching,
    // then the rider crossing and the target pulling out at its scheduled time.
    move("incoming",10-(fraction ? 265*f.approaching**2 : 0),129);
    move("outgoing",482+260*f.leaving**2,129);
    const walking=f.walking>0 && f.walking<1;
    const stride=walking ? Math.sin(f.walking*16*Math.PI)*9 : 4;
    move("rider",139+f.walking*(train ? 411 : 522),227-(walking ? Math.abs(stride)*.25 : 0));
    by("legs").setAttribute("d","M0-20L"+stride+"-2M0-20L"+(-stride)+"-2");
    show("rider",f.time>=r.arrival && !f.aboard);
  }
  function pause() {
    cancelAnimationFrame(animation);
    animation=0;
    text("run",fraction===1 ? "↻ Replay" : fraction ? "▶ Resume" : "▶ Play transfer");
  }
  function play() {
    if (animation) return pause();
    if (fraction===1) paint(0);
    const start=performance.now()-fraction*8000;
    text("run","Ⅱ Pause");
    function tick(now) {
      paint((now-start)/8000);
      if (fraction===1) pause();
      else animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
  }
  function reset() {
    const delay=+by("late").value, walk=+by("cross").value;
    r=result(trip,route.outgoing,delay,walk);
    for (const [id,n] of [["late",delay],["cross",walk]]) {
      text(id+"-value",minutes(n));
      by(id).setAttribute("aria-valuetext",minutes(n));
    }
    text("arrival-sim",clock(r.arrival));
    text("ready-sim",clock(r.ready));
    text("target-sim",clock(trip.target));
    by("play").dataset.outcome=r.margin<0 ? "miss" : "catch";
    const margin=Math.abs(r.margin);
    text("decision",r.margin<0 ? "Missed by "+minutes(margin) :
      r.margin===0 ? "Just made it!" : minutes(margin)+" to spare");
    text("cost",r.next==null ? "No later departure appears in this timetable." :
      r.margin<0 ? "Next departure "+clock(r.next)+". You leave "+minutes(r.next-trip.target)+" later and wait "+minutes(r.next-r.ready)+" after walking." :
      r.next<trip.target ? "You can even take the earlier "+clock(r.next)+" departure." :
      r.margin===0 ? "You arrive exactly at departure. The timetable counts a tie, but there is no buffer." :
      "You can catch the "+clock(trip.target)+" departure.");
    paint(0);
    pause();
  }
  function challenge(extra) {
    const budget=trip.target-trip.arrive+extra;
    const walk=Math.min(budget,Math.max(+by("cross").value,budget-20));
    by("cross").value=walk;
    by("late").value=budget-walk;
    reset();
    if (!motion.matches) play();
  }
  function selectTrip() {
    trip=route.trips[+by("scene-trip").value];
    reset();
  }
  function selectRoute() {
    route=routes[+by("scene-route").value];
    const train=route.line.includes("Line");
    const date=new Date(route.day+"T12:00Z").toLocaleDateString("en-CA",
      {weekday:"short",month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
    text("replay-date",date+" · Pacific time · Simulated trip");
    text("scene-hub",route.hub);
    text(train ? "route-sign" : "bus-sign",train ? (route.line.startsWith("Expo") ? "Expo" : "M") : route.line);
    show("train-shape",train);
    show("bus-shape",!train);
    show("rails",train);
    show("towers",train);
    text("start-bay","Arrive · "+route.fromBay);
    text("end-bay","Leave · "+route.bay.replace("Platform ","Plat. "));
    options(by("scene-trip"),route.trips.map((t,i)=>[String(i),clock(t.arrive)+" → "+clock(t.target)]),"0");
    selectTrip();
  }
  options(by("scene-route"),routes.map((a,i)=>[String(i),a.hub+" → "+a.destination.replace("Millennium Line To ","M · ").replace("Expo Line To ","Expo · ")]),"0");
  by("scene-route").onchange=selectRoute;
  by("scene-trip").onchange=selectTrip;
  by("late").oninput=by("cross").oninput=reset;
  by("catch").onclick=()=>challenge(0);
  by("miss").onclick=()=>challenge(1);
  by("run").onclick=play;
  by("scrub").oninput=()=>{paint(+by("scrub").value/1000);pause();};
  by("inspect").onclick=()=>inspect(route,trip,+by("cross").value,+by("late").value);
  document.addEventListener("visibilitychange",()=>{if(document.hidden) pause();});
  addEventListener("pagehide",pause);
  selectRoute();
  by("game").hidden=false;
}
