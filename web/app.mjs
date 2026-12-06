import { by, options, row, read, node } from "./ui.mjs";
import { clock, chooseDate, localToday, mins } from "./schedule.mjs";
import { departures, connections, delayImpact, carvolthEvening } from "./model.mjs";
import { startReplay } from "./replay.mjs";
try {
  const data = await read("schedule"),
    date = by("date");
  date.min = data.start;
  date.max = data.end;
  date.value = chooseDate(data);
  by("edition").textContent =
    "Timetable " +
    data.start +
    " – " +
    data.end +
    " · retrieved " +
    data.retrieved +
    " · Pacific time";
  function routeOptions() {
    const arriving555 = by("orientation").value === "from555",
      hub = by("hub").value;
    for (const [id, role, focus] of [
      ["in", "in", arriving555],
      ["out", "out", !arriving555],
    ]) {
      const choices = data.labels
        .map(([h, line, name, bay, type], index) => ({
          h,
          line,
          name,
          bay,
          type,
          index,
        }))
        .filter(
          (v) => v.h === hub && v.type === role && (v.line === "555") === focus,
        )
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true }),
        );
      const current = choices.find((v) => String(v.index) === by(id).value);
      const typical = choices.find(
        (v) =>
          v.name === "Millennium Line To VCC-Clark" ||
          v.name === "501 Langley Centre",
      );
      options(
        by(id),
        choices.map((v) => [String(v.index), v.name + " · " + v.bay]),
        String((current || typical || choices[0])?.index),
      );
    }
  }
  // All arrival times in the window belong to exactly one group.
  // The two unknown cases stay visible, including at the end of a feed.
  function showOutcome(impact, total, delay) {
    const groups = [
      ["kept", "Keep connection", impact.kept],
      ["shifted", "Leave later", impact.shifted],
      ["unknown", "No later service in feed", impact.missingLater],
      ["baseline", "No onward service even on time", impact.missingBaseline],
    ];
    by("outcome-title").textContent = total + (total === 1 ? " arrival" : " arrivals") +
      (delay ? " with a " + delay + "-minute delay" : " with no delay");
    by("split").replaceChildren();
    by("counts").replaceChildren();
    for (const [key, label, count] of groups) {
      if (!count && (key === "unknown" || key === "baseline")) continue;
      const bar = node("span", null, key);
      bar.style.flex = String(count);
      by("split").append(bar);
      const item = node("li", null, key);
      item.append(node("b", count), " " + label);
      by("counts").append(item);
    }
    by("outcome").hidden = false;
  }

  function draw() {
    const day = date.value,
      walk = Number(by("walk").value),
      delay = Number(by("delay").value);
    by("journey").hidden = by("outcome").hidden = true;
    by("first-title").textContent = by("hub").selectedOptions[0].text;
    by("rows").replaceChildren();
    by("impacts").replaceChildren();
    by("worst").textContent = "";
    by("window-summary").textContent = "";
    if (!day || day < data.start || day > data.end || !by("time").value) {
      by("window-summary").textContent = by("finding").textContent =
        "Choose a date within this timetable and an arrival time.";
      return;
    }
    const arr = departures(data, day, by("in").value),
      dep = departures(data, day, by("out").value, true);
    const from = mins(by("time").value);
    const until = Math.min(1440, from + Number(by("duration").value));
    const forDelay = (minutes) => connections(arr, dep, from, walk, minutes, until);
    const windows = forDelay(delay);
    const fmt = (t) => (t == null ? "No later service in snapshot" : clock(t));
    if (!windows.length) {
      by("finding").textContent =
        "No scheduled arrivals for this service in the selected window.";
      by("window-summary").textContent = "There are no arrival times to compare.";
      return;
    }
    const selected = delayImpact(windows);
    const minutes = (value) => value == null ? "—" : value + " min";
    by("window-summary").textContent = windows.length + (windows.length === 1 ? " scheduled arrival from " : " scheduled arrivals from ") +
      clock(from) + " to before " + clock(until) + ". " +
      "With a " + walk + "-minute walk and no delay, " + (windows.length - selected.missingBaseline) +
      " of " + windows.length + " connect. Arrivals without this baseline connection (" +
      selected.missingBaseline + ") are excluded from the table.";
    for (const choice of by("delay").options) {
      const simulated = Number(choice.value);
      if (simulated === 0) continue;
      const impact = simulated === delay ? selected : delayImpact(forDelay(simulated));
      const tr = row([choice.text, impact.kept, impact.shifted, impact.missingLater,
        minutes(impact.median), minutes(impact.worst)]);
      const button = node("button", choice.text, "tablelink");
      button.type = "button";
      button.setAttribute("aria-label", "Apply a " + simulated + "-minute arrival delay");
      button.setAttribute("aria-pressed", String(simulated === delay));
      button.addEventListener("click", () => {
        by("delay").value = choice.value;
        draw();
        by("impacts").querySelector('[aria-pressed="true"]').focus();
      });
      tr.firstChild.replaceChildren(button);
      by("impacts").append(tr);
    }
    if (selected.worst != null) {
      const times = selected.worstArrivals;
      by("worst").textContent = "The largest shift with a " + delay + "-minute delay is " +
        minutes(selected.worst) + ". It affects " + times.length +
        (times.length === 1 ? " arrival" : " arrivals") + ", " +
        (times.length === 1 ? "at " : "starting at ") + clock(times[0]) + ".";
    }
    showOutcome(selected, windows.length, delay);
    const first = windows[0];
    by("arriving").textContent = by("in").selectedOptions[0].text;
    by("leaving").textContent = by("out").selectedOptions[0].text;
    by("arrival").textContent = clock(first.arrive);
    by("departure").textContent = first.usable == null ? "Unavailable" : clock(first.usable);
    by("change").textContent = walk + " min walk · " + delay + " min delay" +
      (first.first != null && first.first !== first.usable ? " · Original departure " + clock(first.first) : "");
    by("journey").hidden = false;
    by("finding").textContent =
      first.usable == null
        ? "No onward departure found after the first arrival and selected allowance."
        : "Scheduled to arrive at " +
          clock(first.arrive) +
          ", connect at " +
          clock(first.usable) +
          ". " +
          (first.usable - first.arrive - walk - delay) +
          " min to spare after walking and delay.";
    by("rows").replaceChildren(
      ...windows.map((r) =>
        row([
          clock(r.arrive),
          fmt(r.first),
          fmt(r.usable),
          r.usable == null ? "Unknown" : r.first === r.usable ? "Same" : "+" + (r.usable - r.first) + " min",
          r.later == null ? "—" : r.later - r.usable + " min",
        ]),
      ),
    );
  }
  for (const id of ["hub", "orientation"])
    by(id).addEventListener("change", () => {
      routeOptions();
      draw();
    });
  for (const id of ["in", "out", "date", "time", "duration", "walk", "delay"])
    by(id).addEventListener("change", draw);
  const requested = new URLSearchParams(location.search).get("connection");
  const example = requested === "carvolth-555-to-501" && carvolthEvening(data, localToday());
  if (example) {
    by("hub").value = "Carvolth";
    by("orientation").value = "from555";
    date.value = example.day;
    by("time").value = "16:00";
    by("duration").value = "60";
    by("walk").value = "5";
    by("delay").value = "5";
  } else if (requested === "carvolth-555-to-501") {
    by("preset-note").textContent = "This timetable has no matching upcoming weekday 555-to-501 connection at Carvolth from 4 to 5 p.m. Select another trip below.";
    by("preset-note").hidden = false;
  }
  routeOptions();
  if (example) {
    by("in").value = String(example.incoming);
    by("out").value = String(example.onward);
  }
  draw();
  try {
    startReplay(data,(route,trip,walk,delay)=>{
      by("hub").value=route.hub;
      by("orientation").value="from555";
      routeOptions();
      by("in").value=String(route.incoming);
      by("out").value=String(route.onward);
      date.value=route.day;
      by("time").value=[Math.floor(trip.arrive/60),trip.arrive%60].map(n=>String(n).padStart(2,"0")).join(":");
      by("duration").value="60";
      for (const [id,n] of [["walk",walk],["delay",delay]]) {
        const select=by(id);
        select.querySelector("[data-replay]")?.remove();
        if (![...select.options].some(o=>+o.value===n)) {
          const option=new Option(n+" min",String(n));
          option.dataset.replay="";
          select.add(option,[...select.options].find(o=>+o.value>n) || null);
        }
        select.value=String(n);
      }
      by("preset-note").hidden=true;
      draw();
      by("planner").focus();
      by("planner").scrollIntoView({block:"start"});
    });
  } catch {
    by("game").hidden=true;
    by("replay-date").textContent="Replay unavailable. Use the schedule planner below.";
  }
} catch {
  by("replay-date").textContent="The timetable could not be loaded.";
  by("journey").hidden = by("outcome").hidden = true;
  by("finding").textContent =
    "The timetable could not be loaded. Use the source link below.";
  by("window-summary").textContent = by("finding").textContent;
}
