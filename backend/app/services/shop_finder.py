"""
shop_finder.py
Finds real, work-related local repair shops and service centers near a user's city or
GPS coordinates using OpenStreetMap Nominatim + Overpass API.
Enforces strict relevance filtering, valid contact numbers, and verified street/area addresses.
"""

from __future__ import annotations

import math
import re
from typing import Any
import ssl
from urllib.parse import quote_plus

import certifi
import httpx

def _make_http_client(headers: dict[str, str], timeout: float) -> httpx.Client:
    """Creates an httpx.Client that bypasses broken local proxy env vars and uses certifi."""
    return httpx.Client(
        headers=headers,
        timeout=timeout,
        trust_env=False,
        verify=ssl.create_default_context(cafile=certifi.where()),
    )

NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
OVERPASS_URLS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
USER_AGENT = "FieldFixAI/1.0 (local-repair-finder)"

EXCLUDED_NAME_TERMS = (
    "driving school",
    "motor school",
    "training",
    "academy",
    "institute",
    "computer",
    "laptop",
    "mobile",
    "smartphone",
    "iphone",
    "telecom",
    "tv ",
    "television",
    "camera",
    "furniture",
    "kitchen",
    "interior",
    "hettich",
    "clothing",
    "fashion",
    "boutique",
    "jewel",
    "bakery",
    "restaurant",
    "cafe",
    "hotel",
    "hospital",
    "clinic",
    "pharmacy",
    "medical",
    "school",
    "college",
    "bank",
    "atm",
    "salon",
    "spa",
    "gym",
    "supermarket",
    "grocery",
)


class ShopFinderError(RuntimeError):
    """Raised when geocoding or local shop lookup fails."""


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _is_valid_phone(raw_phone: str | None) -> str | None:
    """Validates and normalizes a phone number; returns None if missing or invalid."""
    if not raw_phone:
        return None
    cleaned = str(raw_phone).split(";")[0].split(",")[0].strip()
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) < 7 or len(digits) > 15 or len(set(digits)) <= 1:
        return None
    return cleaned


def _classify_problem(problem_summary: str) -> dict[str, Any]:
    """
    Maps a diagnosed fault or machine summary into strict OpenStreetMap shop/craft
    filters, name keywords, and a Google Maps specialty query.
    """
    text = problem_summary.lower()

    if any(k in text for k in ("motor", "electric", "wiring", "voltage", "breaker", "stator", "winding", "coil", "fuse", "switch", "bearing")):
        return {
            "shop_regex": "^(electrical|hardware|trade)$",
            "craft_regex": "^(electrician|machinist|electronics_repair)$",
            "name_regex": "(electrical|electric|winding|motor|armature|switchgear|transformer|engineering|bearing)",
            "relevance_terms": ("electric", "electrical", "winding", "motor", "armature", "switchgear", "power", "bearing", "engineering", "hardware"),
            "specialty_query": "electrical & motor repair shop",
        }
    if any(k in text for k in ("pump", "water", "suction", "cavitation", "pipe", "plumb", "valve", "seal")):
        return {
            "shop_regex": "^(hardware|plumbing|pumps|trade)$",
            "craft_regex": "^(plumber|machinist|metal_construction)$",
            "name_regex": "(pump|borewell|plumb|valve|pipe|hydraulic|submersible|hardware|engineering)",
            "relevance_terms": ("pump", "borewell", "plumb", "valve", "pipe", "hydraulic", "submersible", "water", "hardware", "engineering"),
            "specialty_query": "water pump & plumbing repair shop",
        }
    if any(k in text for k in ("diesel", "generator", "genset", "engine", "tractor", "hydraulic", "fuel", "injector")):
        return {
            "shop_regex": "^(agricultural_engines|hardware|trade|machinery)$",
            "craft_regex": "^(machinist|welder|agricultural_machinery|electrician)$",
            "name_regex": "(generator|genset|diesel|engine|tractor|hydraulic|machinery|engineering|agro)",
            "relevance_terms": ("generator", "genset", "diesel", "engine", "tractor", "hydraulic", "machinery", "engineering", "agro", "hardware"),
            "specialty_query": "diesel generator & machinery repair shop",
        }
    if any(k in text for k in ("compressor", "pneumatic", "hvac", "air", "blower", "fan", "refriger")):
        return {
            "shop_regex": "^(hardware|hvac|electrical|trade)$",
            "craft_regex": "^(hvac|electrician|machinist)$",
            "name_regex": "(compressor|pneumatic|hvac|air|cooling|refriger|blower|electrical|engineering)",
            "relevance_terms": ("compressor", "pneumatic", "hvac", "cooling", "refriger", "blower", "electrical", "engineering", "hardware"),
            "specialty_query": "compressor & HVAC repair shop",
        }

    return {
        "shop_regex": "^(hardware|electrical|trade|machinery)$",
        "craft_regex": "^(electrician|machinist|plumber|hvac|welder)$",
        "name_regex": "(repair|machinery|engineering|electrical|pump|motor|workshop|industrial|hardware)",
        "relevance_terms": ("repair", "machinery", "engineering", "electrical", "pump", "motor", "workshop", "industrial", "hardware"),
        "specialty_query": "machinery & equipment repair shop",
    }


def _resolve_location(
    city: str | None,
    latitude: float | None,
    longitude: float | None,
) -> tuple[float, float, str]:
    """Resolves either a city name or GPS coordinates into (lat, lon, human_label)."""
    headers = {"User-Agent": USER_AGENT}
    with _make_http_client(headers=headers, timeout=12.0) as client:
        if latitude is not None and longitude is not None:
            try:
                resp = client.get(
                    f"{NOMINATIM_BASE}/reverse",
                    params={"lat": latitude, "lon": longitude, "format": "jsonv2"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    addr = data.get("address", {})
                    label = (
                        addr.get("city")
                        or addr.get("town")
                        or addr.get("suburb")
                        or addr.get("state_district")
                        or data.get("display_name")
                        or f"{latitude:.4f}, {longitude:.4f}"
                    )
                    return float(latitude), float(longitude), str(label)
            except Exception:
                pass
            return float(latitude), float(longitude), f"{latitude:.4f}, {longitude:.4f}"

        resp = client.get(
            f"{NOMINATIM_BASE}/search",
            params={"q": city or "", "format": "jsonv2", "limit": 1},
        )
        if resp.status_code != 200:
            raise ShopFinderError(f"Location lookup failed with status {resp.status_code}.")
        results = resp.json()
        if not results:
            raise ShopFinderError(
                f"Could not find location '{city}'. Try adding state or country (e.g., 'Pune, India')."
            )
        top = results[0]
        return float(top["lat"]), float(top["lon"]), str(top.get("display_name", city))


def _reverse_geocode_address(client: httpx.Client, lat: float, lon: float) -> str | None:
    """Fetches a real street/area address from Nominatim for a shop's coordinates."""
    try:
        resp = client.get(
            f"{NOMINATIM_BASE}/reverse",
            params={"lat": lat, "lon": lon, "format": "jsonv2"},
        )
        if resp.status_code == 200:
            data = resp.json()
            display = str(data.get("display_name") or "").strip()
            if display:
                parts = [p.strip() for p in display.split(",") if p.strip()]
                return ", ".join(parts[:4])
    except Exception:
        pass
    return None


def _format_address(tags: dict[str, Any]) -> str | None:
    if tags.get("addr:full"):
        return str(tags["addr:full"]).strip()
    parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city") or tags.get("addr:town"),
        tags.get("addr:postcode"),
    ]
    cleaned = [str(p).strip() for p in parts if p and str(p).strip()]
    if len(cleaned) >= 1:
        return ", ".join(cleaned)
    return None


def _query_overpass(query: str) -> list[dict[str, Any]]:
    headers = {"User-Agent": USER_AGENT}
    last_error: Exception | None = None
    for endpoint in OVERPASS_URLS:
        try:
            with _make_http_client(headers=headers, timeout=22.0) as client:
                resp = client.post(endpoint, data={"data": query})
                if resp.status_code == 200 and "json" in resp.headers.get("content-type", ""):
                    return resp.json().get("elements", [])
        except Exception as exc:
            last_error = exc
            continue
    if last_error is not None:
        raise ShopFinderError(f"Local shop directory service is temporarily unavailable: {last_error}")
    raise ShopFinderError("Local shop directory returned no valid response.")


def _is_relevant_shop(name: str, tags: dict[str, Any], relevance_terms: tuple[str, ...]) -> bool:
    """Ensures the business is genuinely work-related and not an unrelated store or school."""
    lower_name = name.lower()
    if any(bad in lower_name for bad in EXCLUDED_NAME_TERMS):
        return False

    shop_tag = str(tags.get("shop") or "").lower()
    craft_tag = str(tags.get("craft") or "").lower()

    if shop_tag in {"car", "car_repair", "car_parts", "motorcycle", "motorcycle_repair", "tyres"}:
        return False

    if shop_tag in {"electronics"}:
        return any(term in lower_name for term in relevance_terms)

    if craft_tag in {"electrician", "machinist", "plumber", "hvac", "welder", "agricultural_machinery"}:
        return True
    if shop_tag in {"electrical", "pumps", "plumbing", "machinery", "agricultural_engines", "hardware", "trade"}:
        return True

    return any(term in lower_name for term in relevance_terms)


def find_local_shops(
    problem_summary: str,
    city: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
    radius_km: float = 15.0,
) -> dict[str, Any]:
    """
    Finds real, work-related nearby repair shops & service providers using OpenStreetMap.
    Only returns shops with a valid contact phone number and verified address.
    """
    lat, lon, location_label = _resolve_location(city, latitude, longitude)
    profile = _classify_problem(problem_summary)
    radius_m = int(max(2000, min(50000, radius_km * 1000)))

    overpass_query = f"""
[out:json][timeout:20];
(
  node["shop"~"{profile['shop_regex']}"]["name"](around:{radius_m},{lat},{lon});
  way["shop"~"{profile['shop_regex']}"]["name"](around:{radius_m},{lat},{lon});
  node["craft"~"{profile['craft_regex']}"]["name"](around:{radius_m},{lat},{lon});
  way["craft"~"{profile['craft_regex']}"]["name"](around:{radius_m},{lat},{lon});
  node["name"~"{profile['name_regex']}",i]["name"](around:{radius_m},{lat},{lon});
  way["name"~"{profile['name_regex']}",i]["name"](around:{radius_m},{lat},{lon});
);
out center 80;
"""
    elements = _query_overpass(overpass_query)

    seen_names: set[str] = set()
    candidates: list[dict[str, Any]] = []
    short_city = location_label.split(",")[0].strip()

    for el in elements:
        tags = el.get("tags") or {}
        name = str(tags.get("name") or "").strip()
        if not name:
            continue
        norm_key = name.lower()
        if norm_key in seen_names:
            continue

        phone = _is_valid_phone(
            tags.get("phone")
            or tags.get("contact:phone")
            or tags.get("contact:mobile")
            or tags.get("mobile")
        )
        if not phone:
            continue

        if not _is_relevant_shop(name, tags, profile["relevance_terms"]):
            continue

        center = el.get("center") or {}
        el_lat = el.get("lat") if el.get("lat") is not None else center.get("lat")
        el_lon = el.get("lon") if el.get("lon") is not None else center.get("lon")
        if el_lat is None or el_lon is None:
            continue

        seen_names.add(norm_key)
        el_lat_f = float(el_lat)
        el_lon_f = float(el_lon)
        raw_cat = tags.get("craft") or tags.get("shop") or "repair"
        category = str(raw_cat).replace("_", " ").title()
        address = _format_address(tags)
        maps_url = f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{name} {short_city}')}"

        # Rank direct specialty/craft matches above generic hardware
        lower_name = name.lower()
        relevance_score = sum(1 for term in profile["relevance_terms"][:6] if term in lower_name)

        candidates.append(
            {
                "name": name,
                "category": category,
                "address": address,
                "phone": phone,
                "website": str(tags.get("website") or tags.get("contact:website")).strip()
                if (tags.get("website") or tags.get("contact:website"))
                else None,
                "opening_hours": str(tags.get("opening_hours")).strip() if tags.get("opening_hours") else None,
                "distance_km": _haversine_km(lat, lon, el_lat_f, el_lon_f),
                "latitude": el_lat_f,
                "longitude": el_lon_f,
                "maps_url": maps_url,
                "_score": relevance_score,
            }
        )

    candidates.sort(key=lambda item: (-item["_score"], item["distance_km"] or 999.0))
    top_shops = candidates[:8]

    # Ensure every returned shop has a verified street/area address via Nominatim reverse lookup if missing
    missing_addr = [s for s in top_shops if not s["address"]]
    if missing_addr:
        with _make_http_client(headers={"User-Agent": USER_AGENT}, timeout=10.0) as client:
            for s in missing_addr:
                s["address"] = _reverse_geocode_address(client, s["latitude"], s["longitude"])

    verified_shops: list[dict[str, Any]] = []
    for s in top_shops:
        if not s["address"]:
            continue
        s.pop("_score", None)
        verified_shops.append(s)

    specialty_query = profile["specialty_query"]
    google_maps_search_url = (
        f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{specialty_query} near {short_city}')}"
    )

    return {
        "location_label": location_label,
        "latitude": lat,
        "longitude": lon,
        "specialty_query": specialty_query,
        "shops": verified_shops,
        "google_maps_search_url": google_maps_search_url,
        "source": "OpenStreetMap (Verified Phone & Address)",
    }
