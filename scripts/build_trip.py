"""Extract the Frisco trip (Nov 23-28, 2026) from a Google Timeline export into trip.js."""
import json
import sys
from datetime import datetime

SRC, OUT = sys.argv[1], sys.argv[2]
START, END = "2026-11-23T13:00", "2026-11-29"

data = json.load(open(SRC))


def ll(geo):
    a, b = geo.replace("geo:", "").split(",")
    return float(a), float(b)


def area(lat, lng):
    if lat > 40:
        return "Portland"
    if lat < 32.9:
        return "Dallas"
    if lat > 33.33:
        return "Home base"
    if lng > -96.65:
        return "McKinney"
    if -96.70 < lng <= -96.65 and lat < 33.13:
        return "Allen"
    if lat < 33.06:
        return "Plano"
    if lat > 33.24:
        return "Prosper"
    return "Frisco"


def t(s):
    return datetime.fromisoformat(s)


visits, drives = {}, {}
for e in data:
    if not (START <= e["startTime"] < END):
        continue
    day = e["startTime"][:10]
    if "activity" in e:
        a = e["activity"]
        if a.get("topCandidate", {}).get("type") == "in passenger vehicle":
            drives[day] = drives.get(day, 0) + float(a.get("distanceMeters", 0))
        continue
    if "visit" not in e:
        continue
    c = e["visit"]["topCandidate"]
    lat, lng = ll(c["placeLocation"])
    key = (e["startTime"], e["endTime"])
    prob = float(c.get("probability", 0))
    # Overlapping candidates for the same visit: keep the most likely one.
    if key in visits and visits[key]["prob"] >= prob:
        continue
    visits[key] = dict(
        start=t(e["startTime"]), end=t(e["endTime"]), lat=lat, lng=lng,
        placeId=c.get("placeID"), type=c.get("semanticType"), prob=prob,
    )

days = {}
for v in sorted(visits.values(), key=lambda v: v["start"]):
    mins = (v["end"] - v["start"]).total_seconds() / 60
    if mins < 10:
        continue
    where = area(v["lat"], v["lng"])
    overnight = mins > 300 and (v["end"].date() > v["start"].date() or v["start"].hour < 5)
    private = where == "Home base" or overnight or v["type"] == "Searched Address"
    if where in ("Dallas", "Portland"):
        continue  # Love Field arrival is covered in the day text
    stop = {
        "time": f"{v['start']:%-I:%M %p}".lower().replace(" ", ""),
        "mins": round(mins),
        "area": where,
        "name": "Where we stayed" if overnight and where != "Home base" else
                ("Home base" if where == "Home base" else f"Stop in {where}"),
    }
    if not private:
        stop.update(lat=round(v["lat"], 5), lng=round(v["lng"], 5), placeId=v["placeId"])
    d = v["start"].strftime("%Y-%m-%d")
    # Skip a visit that overlaps the previous one (duplicate place candidates).
    if days.get(d) and v["start"] < days[d][-1].get("_end", v["start"]):
        continue
    stop["_end"] = v["end"]
    # Collapse back-to-back home-base / lodging entries into one line per day.
    if private and days.get(d) and days[d][-1]["name"] == stop["name"]:
        continue
    days.setdefault(d, []).append(stop)

for s_ in days.values():
    for st in s_:
        st.pop("_end", None)

out = {
    "days": [
        {"date": d, "driveMiles": round(drives.get(d, 0) / 1609.34), "stops": s}
        for d, s in sorted(days.items())
    ],
}
for d in drives:
    if d not in days:
        out["days"].append({"date": d, "driveMiles": round(drives[d] / 1609.34), "stops": []})
out["days"].sort(key=lambda x: x["date"])

with open(OUT, "w") as f:
    f.write("// Generated from Google Timeline. Edit names/notes freely.\n")
    f.write("window.TRIP_STOPS = ")
    json.dump(out, f, indent=2)
    f.write(";\n")

for day in out["days"]:
    print(day["date"], day["driveMiles"], "mi")
    for s in day["stops"]:
        print("   ", s["time"], s["mins"], s["name"], "(map)" if "lat" in s else "")
