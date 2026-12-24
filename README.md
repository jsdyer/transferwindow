# Transfer Window

[Open Transfer Window](https://coolcode.ca/transferwindow/) to compare scheduled route 555 connections, walking time and missed-transfer waits at Carvolth and Lougheed.

<!-- coolcode:guide -->
Play a scheduled 555 transfer at Carvolth or Lougheed. Try missing by one minute, then shorten the walk and watch the result change. Carry the trip into the planner to compare a full hour of arrivals.
The opening service date follows Vancouver local time, even if you are travelling.
<!-- /coolcode:guide -->

The timetable uses [B.C. Pacific time](https://news.gov.bc.ca/releases/2026CITZ0009-001073). Since March 8, 2026 at 10:00 UTC, Vancouver stays on UTC−7 through winter. The browser applies this offset even with older time zone data. Earlier instants use the historical America/Vancouver rules. Published schedule times are already local and stay unchanged.

## Play a transfer

[Can you make the transfer?](https://coolcode.ca/transferwindow/#play) starts with an afternoon example. Choose an arrival, change the delay or walking time, and play, pause or scrub through eight seconds of illustrated movement. **Just make it** sets the delay to reach departure exactly. **Miss by 1 min** shows the next reachable departure and the extra time. Either shortcut also adjusts walking time when needed to stay within the slider limits. With reduced motion enabled, press Play to animate. **Compare this trip below** sets the full planner to the same route, date and one-hour window starting with that arrival.

Each replay fixes the target at the first scheduled departure at least five minutes after the original arrival. A shorter walk can open an earlier option. The full planner always recalculates its baseline with the chosen walking allowance. Exact ties count as reachable in both views. The illustrated 555 uses the two decks, three axles and blue, yellow and silver livery of a TransLink Enviro500. The 501 is drawn as a single-deck TransLink city bus with two axles and separate front and rear doors. The timetable does not establish the vehicle assigned to any particular trip. Actual boarding, bay positions, walking distance and vehicle motion cannot be inferred from these times.

The pairs in `web/replay-model.mjs` select arrivals from 4 p.m. to before 6 p.m. with a target within 24 minutes, so the controls can reproduce a narrow miss. They prefer the next available weekday, then other upcoming dates, then a dated historical example if needed. The daily refresh updates the same timetable used by the planner. The compact [embedded replay](https://coolcode.ca/transferwindow/?embed=1#play) hides the separate planner and links back to it. After edits run the checks below and `python3 tests/browser_smoke.py` with Playwright Chromium installed. Publishing to main runs the Pages workflow.

## Reading the records

The importer keeps stop visits at Carvolth Exchange and route 555, Expo Line and Millennium Line calls at Lougheed. The direction selector pairs one 555 leg with a different service. Options identify the trip headsign and bay or platform. The calculation chooses the first departure at or after scheduled arrival plus walking allowance, then repeats with the simulated delay. The transfer board uses the first scheduled arrival in the chosen window. Its coloured bar divides all arrivals into those keeping the same departure, leaving later, lacking a later service in the feed or lacking any baseline departure. Each count appears beside its label. In the individual table, the change compares the delayed departure with the baseline. The final column measures the gap to the next distinct departure if that connection is missed. Only permitted boarding/alighting calls count. Weekly calendars, date-specific exceptions and trips continuing past midnight determine service. Onward searches continue to the end of the feed. A day offset marks the next available departure even when a service takes a weekend break. Walking allowances are personal estimates. Scheduled connections do not measure actual reliability.

The delay comparison includes distinct arrival times in the chosen window on the selected Pacific date. The start is inclusive and the end is exclusive, capped at midnight. Onward departures may occur on later dates. Each delay scenario uses the same arrivals and walking allowance. An arrival keeps its connection if it can still reach its original onward departure. The median and longest extra times use only arrivals with a known later departure and measure the difference between the two departure times. Arrivals without a baseline departure, or with a baseline but no reachable delayed departure before the feed ends, are counted separately.

The [weekday Carvolth connection](https://coolcode.ca/transferwindow/?connection=carvolth-555-to-501) opens the first upcoming Monday–Friday date in the feed with a 4–5 p.m. 555 arrival and a reachable same-day 501 Langley Centre departure. The example starts with a five-minute walk and a five-minute arrival delay. The [worked transfer guide](https://coolcode.ca/field-notes/carvolth-555-to-501-connection/) preserves the November 30, 2026 calculation.

## Sources and maintenance

[TransLink static GTFS schedule, update policy and terms](https://www.translink.ca/about-us/doing-business-with-translink/app-developer-resources/gtfs/gtfs-data). The published snapshot includes retrieval dates in UTC and its source coverage. The page filters the downloaded data on the device and does not transmit selections.

Daily. Run `python3 scripts/refresh.py`. Automatic updates validate before publishing. Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 scripts/build.py`.

To replay an official GTFS download locally, run `python3 scripts/refresh.py --feed /path/to/google_transit.zip`. The importer respects the date limits in `feed_info.txt` when supplied. For merged timetables without those limits, it uses the first and last matching service dates across all periods after applying exceptions. Days without service inside that range stay empty. A missing feed version appears as `unversioned` in the data.

Route and arrival data used in this product or service is provided by permission of TransLink. TransLink assumes no responsibility for the accuracy or currency of the Data used in this product or service.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [refresh.yml](.github/workflows/refresh.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/transferwindow/actions) with the [published freshness data](https://coolcode.ca/transferwindow/data/status.json).
<!-- /schedule-reliability -->
