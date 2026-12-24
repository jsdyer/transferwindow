"""Extract scheduled service from the agency feed and preserve date exceptions."""
import argparse
import csv
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from io import BytesIO, TextIOWrapper
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
URL = "https://gtfs-static.translink.ca/gtfs/google_transit.zip"

def rows(archive, name):
    with archive.open(name + ".txt") as stream:
        yield from csv.DictReader(TextIOWrapper(stream, encoding="utf-8-sig"))

def minute(value):
    h, m, s = map(int, value.split(":"))
    if s != 0:
        raise ValueError("Schedule gained sub-minute times")
    return h * 60 + m

def optional_rows(archive, name):
    if name + ".txt" in archive.namelist():
        yield from rows(archive, name)


def gtfs_date(value):
    if len(value) != 8 or not value.isdecimal():
        raise ValueError(f"Invalid GTFS date: {value!r}")
    return datetime.strptime(value, "%Y%m%d").date()


def calendar(archive, active):
    # Merged TransLink timetables can omit feed_info and span several signups.
    feed = next(optional_rows(archive, "feed_info"), {})
    services = defaultdict(set)
    for row in optional_rows(archive, "calendar"):
        service = row["service_id"]
        if service not in active:
            continue
        low, high = gtfs_date(row["start_date"]), gtfs_date(row["end_date"])
        if high < low:
            raise ValueError("Reversed GTFS calendar range")
        for offset in range((high - low).days + 1):
            day = low + timedelta(days=offset)
            if row[day.strftime("%A").lower()] == "1":
                services[day].add(service)
    for row in optional_rows(archive, "calendar_dates"):
        day = gtfs_date(row["date"])
        service = row["service_id"]
        if row["exception_type"] not in ("1", "2"):
            raise ValueError("Unknown GTFS service exception")
        if service not in active:
            continue
        if row["exception_type"] == "1":
            services[day].add(service)
        else:
            services[day].discard(service)

    # Infer only missing bounds, after applying holiday additions and removals.
    dates = [day for day, ids in services.items() if ids]
    if not dates:
        raise ValueError("No matching scheduled service")
    start = gtfs_date(feed["feed_start_date"]) if feed.get("feed_start_date") else min(dates)
    end = gtfs_date(feed["feed_end_date"]) if feed.get("feed_end_date") else max(dates)
    if not any(start <= day <= end for day in dates):
        raise ValueError("No matching scheduled service in GTFS feed range")
    result = {}
    for offset in range((end - start).days + 1):
        day = start + timedelta(days=offset)
        result[day.isoformat()] = sorted(services[day])
    return dict(calendar=result, start=start.isoformat(), end=end.isoformat(),
                version=feed.get("feed_version") or "unversioned")


def snapshot(archive):
    data = extract(archive)
    data.update(calendar(archive, data["events"]),
                retrieved=datetime.now(timezone.utc).date().isoformat(), source=URL)
    return data

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--feed",type=Path,help="Existing official GTFS ZIP for offline validation")
    args = parser.parse_args()
    raw = args.feed.read_bytes() if args.feed else urlopen(URL,timeout=100).read()
    with ZipFile(BytesIO(raw)) as archive:
        data = snapshot(archive)
    output = ROOT/"web/data"
    output.mkdir(parents=True,exist_ok=True)
    for file,obj in [("schedule",data),("status",{**{k:data[k] for k in ("start","end","version","retrieved")},"routes":len({label[1] for label in data["labels"]})})]:
        stage = output/(file+".tmp")
        stage.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n")
        stage.replace(output/(file+".json"))

def extract(archive):
    hubs = {}
    for row in rows(archive, "stops"):
        name = row["stop_name"]
        for prefix, hub in (("Carvolth Exchange @ ", "Carvolth"), ("Lougheed Station @ ", "Lougheed"), ("Lougheed Town Centre Station @ Platform ", "Lougheed")):
            if name.startswith(prefix):
                hubs[row["stop_id"]] = [hub, name.split(" @ ")[-1]]
    routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in rows(archive,"routes")}
    trips = {r["trip_id"]: r for r in rows(archive,"trips")}
    bounds, visits = {}, []
    for row in rows(archive,"stop_times"):
        trip, seq = row["trip_id"], int(row["stop_sequence"])
        low, high = bounds.get(trip,(seq,seq))
        bounds[trip] = min(low,seq), max(high,seq)
        if row["stop_id"] in hubs:
            hub = hubs[row["stop_id"]][0]
            if hub == "Carvolth" or routes[trips[trip]["route_id"]] in ("555","Expo Line","Millennium Line"):
                visits.append(row)
    labels, events = [], defaultdict(lambda: defaultdict(set))
    for row in visits:
        trip = trips[row["trip_id"]]
        hub, bay = hubs[row["stop_id"]]
        route = routes[trip["route_id"]]
        low, high = bounds[row["trip_id"]]
        seq = int(row["stop_sequence"])
        for role, timefield, usable in (("in","arrival_time",seq>low and row["drop_off_type"] in ("","0")),("out","departure_time",seq<high and row["pickup_type"] in ("","0"))):
            if usable:
                label = [hub, route, trip["trip_headsign"], bay, role]
                if label not in labels:
                    labels.append(label)
                events[trip["service_id"]][str(labels.index(label))].add(minute(row[timefield]))
    if not all(any(r[0]==hub and r[1]=="555" and r[-1]==role for r in labels) for hub in ("Carvolth","Lougheed") for role in ("in","out")):
        raise ValueError("Route 555 coverage incomplete")
    return {"events":{k:{label: sorted(times) for label,times in v.items()} for k,v in events.items()},"labels":labels}

if __name__ == "__main__":
    main()
