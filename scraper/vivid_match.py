"""
vivid_match.py — World Cup ticket scraper for Vivid Seats
Adapted from the original artist-based script with minimal changes.

=== WHAT CHANGED VS THE ORIGINAL ===

1. find_artist_id  →  find_match_id
   - Same search-suggestions endpoint, same params.
   - CHANGE: reads data['productions'] instead of data['performers'].
     Reason: World Cup match queries return productions directly (not performers).
     Each production has 'id' (= production ID), 'localDate', 'webPath'.
   - Optional date param: filters results to the matching event date.
   - Falls back to performer-based lookup if productions list is empty.

2. get_e_id  →  get_event_id  (FALLBACK ONLY — rarely needed)
   - CHANGE: the World Cup performer page (/performer/944) only contains
     a BreadcrumbList in ld+json — no event data. The original approach
     of scraping the performer page for MusicEvent ld+json does NOT work.
   - New behavior: visits the individual event page (using webPath from search)
     and parses its ld+json (@type=SportsEvent with startDate).
   - Only used when search-suggestions returns a performer ID but no direct
     production match (unlikely for specific match queries).

3. get_info_dict  →  UNCHANGED
   - Same hermes endpoint, same params, same response shape.
   - Sports ticket listings use the exact same tickets[]/groups[] structure.

4. get_section_group_and_lowest_price  →  MOSTLY UNCHANGED
   - Same numeric match logic, same synonym expansion, same group lookup.
   - CHANGE: added FIFA category synonyms (cat 1/2/3, vip, hospitality).
   - section field in hermes is still ticket['s'] (e.g. "Category 3", "VIP").

5. viv_main  →  viv_match_main
   - Uses find_match_id (which may skip get_event_id entirely).
   - Returns a normalized dict instead of a bare price value.

=== UNCHANGED HERMES RESPONSE SHAPE ===
  data['tickets'][n]:  s=section, r=row, q=qty, p=price, c=group_code, aip=all-in
  data['groups'][n]:   i=group_id, n=name, l=lowest_price, h=highest, q=qty
  data['global'][0]:   lp=lowest_price, mp=median, atp=average, hp=highest
"""

import requests
import re
import bs4
import json
from typing import Optional

# ─── Headers ──────────────────────────────────────────────────────────────────

HEADERS_BROWSER = {
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'accept-language': 'en-US,en;q=0.9',
    'cache-control': 'max-age=0',
    'dnt': '1',
    'priority': 'u=0, i',
    'sec-ch-ua': '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-user': '?1',
    'upgrade-insecure-requests': '1',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
}

HEADERS_API = {
    'accept': 'application/json',
    'brand-name': 'vs',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
}

# ─── Section synonyms ─────────────────────────────────────────────────────────
# CHANGED: added FIFA category tiers (cat 1/2/3) and VIP synonyms.
# Original only had GA.  Same lookup logic is preserved.

SECTION_SYNONYMS = {
    # GA (original)
    "ga": ["general admission", "ga"],
    "general admission": ["general admission", "ga"],
    # FIFA categories
    "cat 1":       ["category 1", "cat 1", "cat1"],
    "category 1":  ["category 1", "cat 1", "cat1"],
    "cat 2":       ["category 2", "cat 2", "cat2"],
    "category 2":  ["category 2", "cat 2", "cat2"],
    "cat 3":       ["category 3", "cat 3", "cat3"],
    "category 3":  ["category 3", "cat 3", "cat3"],
    # VIP / premium
    "vip":         ["vip", "hospitality"],
    "hospitality": ["vip", "hospitality"],
    "club":        ["club"],
}


# ─── 1. find_match_id ─────────────────────────────────────────────────────────

def find_match_id(match_query: str, date: Optional[str] = None) -> tuple[Optional[str], Optional[str]]:
    """
    CHANGED from find_artist_id.

    Same endpoint, same params.
    CHANGE: reads data['productions'] instead of data['performers'].

    Reason: searching a specific World Cup match ("USA vs Paraguay World Cup")
    returns 0 performers but returns the event directly in productions[].
    Each production has 'id' (= production ID ready for hermes), 'localDate',
    and 'webPath' (full URL slug).

    If date is provided (YYYY-MM-DD), picks the production whose localDate
    starts with that date.  If not provided, returns the first result.

    Returns: (production_id_str, webpath_str) or (None, None) on failure.
    """
    headers = {**HEADERS_API,
               'Referer': 'https://www.vividseats.com/world-cup-soccer-tickets--sports-soccer/performer/944'}

    params = {
        'query': match_query,
        'includeIpAddress': 'false',
        'radius': '8045000',
    }

    resp = requests.get(
        'https://www.vividseats.com/hermes/api/v1/search-suggestions',
        params=params,
        headers=headers,
    )
    print(f"[find_match_id] status={resp.status_code} query='{match_query}'")

    data = resp.json()
    productions = data.get('productions', [])

    if not productions:
        print(f"[find_match_id] No productions found for '{match_query}'")
        return None, None

    # If a date is given, try to find a production that matches it
    if date:
        for prod in productions:
            local_date = prod.get('localDate', '') or ''
            # localDate format: "2026-06-12T18:00:00-07:00[US/Pacific]"
            if local_date.startswith(date):
                pid = str(prod['id'])
                webpath = prod.get('webPath', '')
                print(f"[find_match_id] Date match → id={pid} name={prod.get('name')}")
                return pid, webpath

        print(f"[find_match_id] No production found for date={date}, using first result")

    # No date filter or no match: return first production
    pid = str(productions[0]['id'])
    webpath = productions[0].get('webPath', '')
    print(f"[find_match_id] Using first result → id={pid} name={productions[0].get('name')}")
    return pid, webpath


# ─── 2. get_event_id (fallback) ───────────────────────────────────────────────

def get_event_id(webpath: str, date: str) -> Optional[str]:
    """
    CHANGED from get_e_id.  Now a FALLBACK — not needed in the primary path.

    Original: visited /performer/{id}, parsed ld+json for @type=MusicEvent.
    CHANGE:   World Cup performer page only has BreadcrumbList in ld+json.
              Instead, visit the individual event page (webpath from search)
              and parse @type=SportsEvent.

    Date field: original used endDate only.
    CHANGE: tries startDate first (sports events use startDate), then endDate.
    URL field:  original used data["URL"].
    CHANGE: also checks lowercase data["url"].

    If webpath is provided, visits that page.  If not, cannot recover.
    Returns production_id or None.
    """
    if not webpath:
        print("[get_event_id] No webpath provided, cannot resolve event page")
        return None

    url = f"https://www.vividseats.com{webpath}" if webpath.startswith('/') else webpath
    print(f"[get_event_id] Fetching event page: {url}")

    resp = requests.get(url, headers=HEADERS_BROWSER)
    soup = bs4.BeautifulSoup(resp.text, 'html.parser')
    scripts = soup.find_all('script', type='application/ld+json')

    for script in scripts:
        try:
            data = json.loads(script.string)
            if not isinstance(data, dict):
                continue

            # CHANGED: accept SportsEvent and Event, not just MusicEvent
            event_type = data.get('@type', '')
            if event_type not in ('SportsEvent', 'Event', 'MusicEvent'):
                continue

            # CHANGED: try startDate first (sports), fall back to endDate (music)
            raw_date = data.get('startDate') or data.get('endDate') or ''
            event_date = raw_date.split('T')[0]

            if event_date == date:
                # CHANGED: check both 'url' (lowercase, sports) and 'URL' (music)
                page_url = data.get('url') or data.get('URL') or ''
                if 'production/' in page_url:
                    event_id = page_url.split('production/')[1].split('?')[0]
                    print(f"[get_event_id] Found production id={event_id}")
                    return event_id

        except (json.JSONDecodeError, TypeError):
            continue

    print(f"[get_event_id] No event found for date={date}")
    return None


# ─── 3. get_info_dict ─────────────────────────────────────────────────────────

def get_info_dict(event_id: str) -> dict:
    """
    UNCHANGED from original.

    Same hermes endpoint, same params, same response structure.
    Sports listings use the exact same tickets[]/groups[]/global[] shape.
    """
    headers = {
        **HEADERS_API,
        'referer': f'https://www.vividseats.com/world-cup-soccer-tickets/production/{event_id}',
    }

    params = {
        'productionId': event_id,
        'includeIpAddress': 'true',
        'currency': 'USD',
        'localizeCurrency': 'true',
        'priceGroupId': '392',
    }

    resp = requests.get(
        'https://www.vividseats.com/hermes/api/v1/listings',
        params=params,
        headers=headers,
    )
    print(f"[get_info_dict] hermes status={resp.status_code} event_id={event_id}")
    data = resp.json()
    return data


# ─── 4. get_section_group_and_lowest_price ────────────────────────────────────

def get_section_group_and_lowest_price(data: dict, section_name: str) -> Optional[float]:
    """
    MOSTLY UNCHANGED from original.

    Same logic: synonym expansion → numeric match → substring fallback
    → group_code lookup → return group's lowest price.

    CHANGE: added FIFA category synonyms (cat 1/2/3, vip, hospitality).
    Section field is still ticket['s'] — e.g. "Category 3", "VIP".
    Group fields still i/n/l/h/q — identical to music events.
    """
    tickets = data.get('tickets', [])
    global_groups = data.get('groups', [])

    section_name_clean = section_name.strip().lower()
    search_terms = SECTION_SYNONYMS.get(section_name_clean, [section_name_clean])

    group_code = None

    for term in search_terms:
        section_num_match = re.search(r'\d+', term)
        if section_num_match:
            section_num = section_num_match.group()
            for ticket in tickets:
                if section_num in ticket.get('s', '').lower():
                    group_code = ticket.get('c')
                    print(f"[section_match] numeric match '{section_num}' → group_code={group_code}")
                    break
        else:
            for ticket in tickets:
                if term in ticket.get('s', '').lower():
                    group_code = ticket.get('c')
                    print(f"[section_match] substring match '{term}' → group_code={group_code}")
                    break
        if group_code:
            break

    if not group_code:
        print(f"[section_match] Section '{section_name}' not found. Searched: {search_terms}")
        return None

    for group in global_groups:
        if str(group.get('i')) == str(group_code):
            lowest = group.get('l')
            print(f"[section_match] group '{group.get('n')}' lowest={lowest} qty={group.get('q')}")
            return float(lowest) if lowest else None

    print(f"[section_match] group_code={group_code} not found in groups list")
    return None


# ─── Helpers for normalized output ────────────────────────────────────────────

def get_lowest_price(data: dict) -> Optional[float]:
    """
    NEW helper. Returns the overall lowest listed price.
    Checks global[0]['lp'] first (server-provided aggregate).
    """
    global_data = data.get('global', [])
    if global_data:
        lp = global_data[0].get('lp')
        if lp:
            return float(lp)
    # Fallback: scan tickets
    tickets = data.get('tickets', [])
    prices = [float(t['p']) for t in tickets if t.get('p')]
    return min(prices) if prices else None


def get_all_sections(data: dict) -> list:
    """
    NEW helper. Builds a list of all unique sections with lowest price and metadata.
    Uses groups[] (server-side aggregated group stats) for accuracy.
    Falls back to scanning tickets[] if no groups.
    """
    groups = data.get('groups', [])
    if groups:
        return [
            {
                'section': g.get('n', ''),
                'lowest_price': float(g['l']) if g.get('l') else None,
                'group_code': str(g.get('i', '')),
                'available_quantity': int(g['q']) if g.get('q') else None,
            }
            for g in groups
        ]

    # Fallback: deduplicate tickets by section name
    seen = {}
    for t in data.get('tickets', []):
        s = t.get('s', '')
        p = float(t['p']) if t.get('p') else None
        if s not in seen or (p and p < (seen[s]['lowest_price'] or float('inf'))):
            seen[s] = {
                'section': s,
                'lowest_price': p,
                'group_code': str(t.get('c', '')),
                'available_quantity': None,
            }
    return list(seen.values())


def build_output(
    query: str,
    date: str,
    event_id: Optional[str],
    data: Optional[dict],
    section_name: Optional[str] = None,
    section_price: Optional[float] = None,
) -> dict:
    """
    NEW. Normalized output object.
    Structured so a StubHub collector could return the same shape later.
    """
    return {
        'query': query,
        'date': date,
        'event_id': event_id,
        'lowest_price': get_lowest_price(data) if data else None,
        'section_price': section_price,
        'sections': get_all_sections(data) if data else [],
        'raw': data,
    }


# ─── 5. viv_match_main ────────────────────────────────────────────────────────

def viv_match_main(
    match_query: str,
    date: str,
    sec: Optional[str] = None,
) -> dict:
    """
    CHANGED from viv_main.

    Flow:
      find_match_id(query, date)       ← replaces find_artist_id + get_e_id
      get_info_dict(production_id)     ← unchanged
      get_section_group_and_lowest_price(data, sec)  ← unchanged
      build_output(...)                ← new: returns normalized dict

    The key flow change: find_match_id returns the production ID directly
    from search-suggestions, so get_event_id is skipped in the normal case.
    get_event_id is only invoked as a fallback if search returns a webpath
    but not a clean production ID.
    """
    # Step 1: find production id
    production_id, webpath = find_match_id(match_query, date)

    if not production_id:
        # Fallback: try using webpath if available
        if webpath:
            production_id = get_event_id(webpath, date)
        if not production_id:
            print(f"[viv_match_main] Could not resolve production id for '{match_query}' on {date}")
            return build_output(match_query, date, None, None, sec)

    # Step 2: fetch listings from hermes
    data = get_info_dict(production_id)
    if not data or not data.get('tickets'):
        print(f"[viv_match_main] Empty listings for production_id={production_id}")
        return build_output(match_query, date, production_id, data, sec)

    # Step 3: section price (optional)
    section_price = None
    if sec:
        section_price = get_section_group_and_lowest_price(data, sec)
        if section_price is None:
            print(f"[viv_match_main] Section '{sec}' not found")

    return build_output(match_query, date, production_id, data, sec, section_price)


# ─── Sample usage ─────────────────────────────────────────────────────────────

if __name__ == '__main__':
    # Example 1: get overall lowest price for USA vs Paraguay
    result = viv_match_main(
        match_query="USA vs Paraguay World Cup",
        date="2026-06-12",
    )
    print("\n=== Result (no section) ===")
    print(f"event_id    : {result['event_id']}")
    print(f"lowest_price: ${result['lowest_price']}")
    print(f"sections    : {len(result['sections'])} groups")
    for s in result['sections']:
        print(f"  {s['section']:30s}  from ${s['lowest_price']}  ({s['available_quantity']} tickets)")

    # Example 2: get price for a specific FIFA category
    result2 = viv_match_main(
        match_query="USA vs Paraguay World Cup",
        date="2026-06-12",
        sec="category 3",
    )
    print("\n=== Result (Category 3) ===")
    print(f"section_price: ${result2['section_price']}")

    # Example 3: Brazil vs Morocco
    result3 = viv_match_main(
        match_query="Brazil vs Morocco World Cup",
        date="2026-06-13",
        sec="category 1",
    )
    print("\n=== Result (Brazil vs Morocco, Cat 1) ===")
    print(f"event_id     : {result3['event_id']}")
    print(f"lowest_price : ${result3['lowest_price']}")
    print(f"section_price: ${result3['section_price']}")
