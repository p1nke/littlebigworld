#!/usr/bin/env bash
# Fetches one country's OpenStreetMap file and its border:  tools/fetch-country.sh europe/croatia /tmp/hr   → /tmp/hr.pbf /tmp/hr.poly
# Geofabrik first, with patience. If it cannot be reached, OpenStreetMap France has the same countries.
set -euo pipefail
get() { curl -fsSL --connect-timeout 30 --retry 4 --retry-delay 20 --retry-all-errors "$1" -o "$2"; }
if get "https://download.geofabrik.de/$1.poly" "$2.poly" && get "https://download.geofabrik.de/$1-latest.osm.pbf" "$2.pbf"; then echo "$1 from Geofabrik"
else echo "Geofabrik could not be reached, trying OpenStreetMap France"; get "https://download.openstreetmap.fr/polygons/$1.poly" "$2.poly"; get "https://download.openstreetmap.fr/extracts/$1.osm.pbf" "$2.pbf"; echo "$1 from OpenStreetMap France"; fi
head -c 200 "$2.poly" | grep -q '^[A-Za-z0-9_-]' && [ "$(stat -c %s "$2.pbf")" -gt 1000000 ] || { echo "What arrived is not a country."; exit 1; }
