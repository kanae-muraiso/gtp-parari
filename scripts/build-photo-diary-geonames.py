#!/usr/bin/env python3
"""Create a compact global city index from official GeoNames exports.
Data: GeoNames (https://www.geonames.org/), CC BY 4.0.
Run offline with downloaded cities5000.txt and admin1CodesASCII.txt.
No photo coordinates are used during the build.
"""
import argparse
import json
import pathlib
import re

def clean(value):
    return re.sub(r"[\x00-\x1f\x7f]", " ", value).strip()[:120]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cities", type=pathlib.Path)
    parser.add_argument("admin1", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"\d{8}", args.version):
        raise ValueError("Version must be a date")
    admins = {}
    for line in args.admin1.read_text(encoding="utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) >= 2:
            admins[fields[0]] = clean(fields[1])
    regions, region_ids, cities = [], {}, []
    for line in args.cities.read_text(encoding="utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) != 19 or fields[6] != "P" or not re.fullmatch(r"[A-Z]{2}", fields[8]):
            continue
        name = clean(fields[1])
        lat, lon, country = float(fields[4]), float(fields[5]), fields[8]
        if not name or not -90 <= lat <= 90 or not -180 <= lon <= 180:
            continue
        region = admins.get(country + "." + fields[10], "")
        key = (country, region)
        if key not in region_ids:
            region_ids[key] = len(regions)
            regions.append(key)
        cities.append([round(lat, 4), round(lon, 4), name, region_ids[key]])
    if not 50000 <= len(cities) <= 100000:
        raise ValueError("Unexpected worldwide record count")
    args.output.mkdir(parents=True, exist_ok=True)
    # Fixed global partitions, NOT geographic queries. The client downloads
    # every shard the same way, regardless of the photo's capture location.
    shard_count = 12
    shard_size = (len(cities) + shard_count - 1) // shard_count
    def write(name, value):
        (args.output / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    write("index.json", {"version": args.version, "pointCount": len(cities), "shardCount": shard_count, "regions": regions})
    for i in range(shard_count):
        write(f"cities-{i:02}.json", cities[i * shard_size:(i + 1) * shard_size])
    print(f"{len(cities)} cities, {len(regions)} regions, {shard_count} shards")
if __name__ == "__main__":
    main()
