"""Location intelligence dataset and postal lookup service for Indian locations.

Provides:
1. Curated dataset of all 28 Indian States & 8 Union Territories with comprehensive districts/cities.
2. PIN-code lookup service with:
   - Embedded dataset for major PIN codes to ensure fast and offline/sandboxed operation.
   - Live Postal PIN Code API integration (https://api.postalpincode.in) with caching and timeout.
   - Dependent state-to-city resolution.
   - Locality extraction with multiple post-office support.
"""

from __future__ import annotations

import json
import logging
import re
import urllib.error
import urllib.request
from typing import Any

from django.core.cache import cache

from apps.core.validators import normalize_pin_code, normalize_text

logger = logging.getLogger(__name__)

# Complete list of 28 Indian States and 8 Union Territories
INDIAN_STATES = [
    "Andaman and Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Ladakh",
    "Lakshadweep",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Puducherry",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
]

# Comprehensive mapping of State -> Cities / Districts
INDIAN_STATES_AND_CITIES: dict[str, list[str]] = {
    "Andaman and Nicobar Islands": [
        "Port Blair",
        "Diglipur",
        "Mayabunder",
        "Rangat",
        "Havelock Island",
        "Car Nicobar",
    ],
    "Andhra Pradesh": [
        "Visakhapatnam",
        "Vijayawada",
        "Guntur",
        "Nellore",
        "Kurnool",
        "Rajahmundry",
        "Tirupati",
        "Kakinada",
        "Kadapa",
        "Anantapur",
        "Eluru",
        "Vizianagaram",
        "Ongole",
        "Nandyal",
        "Machilipatnam",
        "Adoni",
        "Tenali",
        "Proddatur",
        "Chittoor",
        "Hindupur",
        "Bhimavaram",
        "Madanapalle",
        "Guntakal",
        "Srikakulam",
        "Dharmavaram",
        "Gudivada",
        "Narasaraopet",
    ],
    "Arunachal Pradesh": [
        "Itanagar",
        "Naharlagun",
        "Pasighat",
        "Tawang",
        "Ziro",
        "Bomdila",
        "Along",
        "Tezu",
        "Roing",
        "Namsai",
        "Changlang",
        "Khonsa",
    ],
    "Assam": [
        "Guwahati",
        "Silchar",
        "Dibrugarh",
        "Jorhat",
        "Nagaon",
        "Tinsukia",
        "Tezpur",
        "Bongaigaon",
        "Dhubri",
        "Diphu",
        "North Lakhimpur",
        "Karimganj",
        "Sivasagar",
        "Goalpara",
        "Barpeta",
        "Mangaldai",
        "Haflong",
    ],
    "Bihar": [
        "Patna",
        "Gaya",
        "Bhagalpur",
        "Muzaffarpur",
        "Purnia",
        "Darbhanga",
        "Bihar Sharif",
        "Arrah",
        "Begusarai",
        "Katihar",
        "Munger",
        "Chhapra",
        "Danapur",
        "Bettiah",
        "Saharsa",
        "Sasaram",
        "Hajipur",
        "Dehri",
        "Siwan",
        "Motihari",
        "Nawada",
        "Bagaha",
        "Buxar",
        "Kishanganj",
        "Sitamarhi",
        "Jamalpur",
        "Jehanabad",
        "Aurangabad",
    ],
    "Chandigarh": [
        "Chandigarh",
    ],
    "Chhattisgarh": [
        "Raipur",
        "Bhilai",
        "Bilaspur",
        "Korba",
        "Rajnandgaon",
        "Raigarh",
        "Jagdalpur",
        "Ambikapur",
        "Dhamtari",
        "Mahasamund",
        "Durg",
        "Kanker",
        "Champa",
        "Bhatapara",
    ],
    "Dadra and Nagar Haveli and Daman and Diu": [
        "Daman",
        "Diu",
        "Silvassa",
        "Amli",
    ],
    "Delhi": [
        "New Delhi",
        "Central Delhi",
        "North Delhi",
        "South Delhi",
        "East Delhi",
        "West Delhi",
        "North East Delhi",
        "North West Delhi",
        "South East Delhi",
        "South West Delhi",
        "Shahdara",
        "Dwarka",
        "Rohini",
        "Saket",
        "Connaught Place",
        "Karol Bagh",
        "Vasant Kunj",
    ],
    "Goa": [
        "Panaji",
        "Margao",
        "Vasco da Gama",
        "Mapusa",
        "Ponda",
        "Bicholim",
        "Curchorem",
        "Cuncolim",
        "Canacona",
        "Calangute",
        "Candolim",
        "Porvorim",
    ],
    "Gujarat": [
        "Ahmedabad",
        "Surat",
        "Vadodara",
        "Rajkot",
        "Bhavnagar",
        "Jamnagar",
        "Junagadh",
        "Gandhinagar",
        "Anand",
        "Navsari",
        "Morbi",
        "Nadiad",
        "Surendranagar",
        "Bharuch",
        "Mehsana",
        "Bhuj",
        "Porbandar",
        "Palanpur",
        "Valsad",
        "Vapi",
        "Gondal",
        "Veraval",
        "Godhra",
        "Patan",
        "Dahod",
        "Botad",
        "Amreli",
        "Deesa",
        "Jetpur",
    ],
    "Haryana": [
        "Gurugram",
        "Faridabad",
        "Panipat",
        "Ambala",
        "Yamunanagar",
        "Rohtak",
        "Hisar",
        "Karnal",
        "Sonipat",
        "Panchkula",
        "Bhiwani",
        "Sirsa",
        "Bahadurgarh",
        "Jind",
        "Thanesar",
        "Kaithal",
        "Rewari",
        "Palwal",
        "Hansi",
        "Narnaul",
    ],
    "Himachal Pradesh": [
        "Shimla",
        "Dharamshala",
        "Solan",
        "Mandi",
        "Palampur",
        "Baddi",
        "Nahan",
        "Paonta Sahib",
        "Sundernagar",
        "Chamba",
        "Kullu",
        "Manali",
        "Hamirpur",
        "Una",
        "Bilaspur",
    ],
    "Jammu and Kashmir": [
        "Srinagar",
        "Jammu",
        "Anantnag",
        "Baramulla",
        "Kathua",
        "Udhampur",
        "Sopore",
        "Rajouri",
        "Poonch",
        "Kupwara",
        "Pulwama",
        "Ganderbal",
        "Budgam",
    ],
    "Jharkhand": [
        "Ranchi",
        "Jamshedpur",
        "Dhanbad",
        "Bokaro Steel City",
        "Deoghar",
        "Phusro",
        "Hazaribagh",
        "Giridih",
        "Ramgarh",
        "Medininagar",
        "Chirkunda",
        "Jhumri Telaiya",
        "Sahibganj",
        "Chaibasa",
        "Dumka",
    ],
    "Karnataka": [
        "Bengaluru",
        "Mysuru",
        "Hubballi-Dharwad",
        "Mangaluru",
        "Belagavi",
        "Kalaburagi",
        "Davanagere",
        "Ballari",
        "Vijayapura",
        "Shivamogga",
        "Tumakuru",
        "Raichur",
        "Bidar",
        "Hosapete",
        "Gadag-Betageri",
        "Robertsonpet",
        "Hassan",
        "Bhadravati",
        "Chitradurga",
        "Udupi",
        "Kolar",
        "Mandya",
        "Chikkamagaluru",
        "Bagalkote",
        "Gangavathi",
        "Ranebennuru",
        "Sirsi",
    ],
    "Kerala": [
        "Thiruvananthapuram",
        "Kochi",
        "Kozhikode",
        "Kollam",
        "Thrissur",
        "Alappuzha",
        "Palakkad",
        "Malappuram",
        "Kannur",
        "Kottayam",
        "Kasaragod",
        "Pathanamthitta",
        "Idukki",
        "Wayanad",
        "Thalassery",
        "Ponnani",
        "Vatakara",
    ],
    "Ladakh": [
        "Leh",
        "Kargil",
        "Diskit",
    ],
    "Lakshadweep": [
        "Kavaratti",
        "Agatti",
        "Amini",
        "Andrott",
        "Minicoy",
    ],
    "Madhya Pradesh": [
        "Indore",
        "Bhopal",
        "Jabalpur",
        "Gwalior",
        "Ujjain",
        "Sagar",
        "Dewas",
        "Satna",
        "Ratlam",
        "Rewa",
        "Katni",
        "Singrauli",
        "Burhanpur",
        "Khandwa",
        "Bhind",
        "Chhindwara",
        "Guna",
        "Shivpuri",
        "Vidisha",
        "Damoh",
        "Mandsaur",
        "Khargone",
        "Neemuch",
        "Pithampur",
        "Hoshangabad",
        "Itarsi",
        "Sehore",
    ],
    "Maharashtra": [
        "Mumbai",
        "Pune",
        "Nagpur",
        "Thane",
        "Nashik",
        "Kalyan-Dombivli",
        "Vasai-Virar",
        "Aurangabad (Chhatrapati Sambhajinagar)",
        "Navi Mumbai",
        "Solapur",
        "Mira-Bhayandar",
        "Bhiwandi",
        "Amravati",
        "Nanded",
        "Kolhapur",
        "Akola",
        "Panvel",
        "Ulhasnagar",
        "Sangli-Miraj-Kupwad",
        "Malegaon",
        "Jalgaon",
        "Latur",
        "Dhule",
        "Ahmednagar",
        "Chandrapur",
        "Parbhani",
        "Ichalkaranji",
        "Jalna",
        "Ambarnath",
        "Bhusawal",
        "Ratnagiri",
        "Satara",
        "Wardha",
    ],
    "Manipur": [
        "Imphal",
        "Thoubal",
        "Bishnupur",
        "Churachandpur",
        "Ukhrul",
        "Senapati",
        "Kakching",
    ],
    "Meghalaya": [
        "Shillong",
        "Tura",
        "Nongstoin",
        "Jowai",
        "Baghmara",
        "Williamnagar",
        "Cherrapunji",
    ],
    "Mizoram": [
        "Aizawl",
        "Lunglei",
        "Champhai",
        "Serchhip",
        "Kolasib",
        "Lawngtlai",
        "Saiha",
    ],
    "Nagaland": [
        "Kohima",
        "Dimapur",
        "Mokokchung",
        "Tuensang",
        "Wokha",
        "Zunheboto",
        "Mon",
        "Phek",
    ],
    "Odisha": [
        "Bhubaneswar",
        "Cuttack",
        "Rourkela",
        "Berhampur",
        "Sambalpur",
        "Puri",
        "Balasore",
        "Bhadrak",
        "Baripada",
        "Jharsuguda",
        "Jeypore",
        "Bargarh",
        "Rayagada",
        "Angul",
        "Dhenkanal",
        "Kendujhar",
    ],
    "Puducherry": [
        "Puducherry",
        "Karaikal",
        "Mahe",
        "Yanam",
        "Ozhukarai",
    ],
    "Punjab": [
        "Ludhiana",
        "Amritsar",
        "Jalandhar",
        "Patiala",
        "Bathinda",
        "Mohali (SAS Nagar)",
        "Hoshiarpur",
        "Batala",
        "Pathankot",
        "Moga",
        "Abohar",
        "Malerkotla",
        "Khanna",
        "Phagwara",
        "Muktsar",
        "Barnala",
        "Firozpur",
        "Kapurthala",
        "Rajpura",
    ],
    "Rajasthan": [
        "Jaipur",
        "Jodhpur",
        "Kota",
        "Bikaner",
        "Ajmer",
        "Udaipur",
        "Bhilwara",
        "Alwar",
        "Bharatpur",
        "Sikar",
        "Pali",
        "Sri Ganganagar",
        "Kishangarh",
        "Barmer",
        "Beawar",
        "Hanumangarh",
        "Dholpur",
        "Sawai Madhopur",
        "Churu",
        "Chittorgarh",
        "Jhunjhunu",
        "Bara",
    ],
    "Sikkim": [
        "Gangtok",
        "Namchi",
        "Gyalshing",
        "Mangan",
        "Singtam",
        "Rangpo",
    ],
    "Tamil Nadu": [
        "Chennai",
        "Coimbatore",
        "Madurai",
        "Tiruchirappalli",
        "Salem",
        "Tirunelveli",
        "Tiruppur",
        "Erode",
        "Vellore",
        "Thoothukudi",
        "Dindigul",
        "Thanjavur",
        "Ranipet",
        "Sivakasi",
        "Karur",
        "Udhagamandalam (Ooty)",
        "Hosur",
        "Nagercoil",
        "Kanchipuram",
        "Kumakonam",
        "Cuddalore",
        "Tiruvannamalai",
        "Pollachi",
        "Rajapalayam",
        "Pudukkottai",
        "Ambur",
        "Nagapattinam",
    ],
    "Telangana": [
        "Hyderabad",
        "Warangal",
        "Nizamabad",
        "Khammam",
        "Karimnagar",
        "Ramagundam",
        "Mahbubnagar",
        "Nalgonda",
        "Adilabad",
        "Suryapet",
        "Miryalaguda",
        "Siddipet",
        "Jagtial",
        "Mancherial",
        "Kothagudem",
        "Kamareddy",
        "Sangareddy",
        "Bodhan",
        "Palwancha",
    ],
    "Tripura": [
        "Agartala",
        "Dharmanagar",
        "Udaipur",
        "Kailashahar",
        "Belonia",
        "Khowai",
        "Teliamura",
    ],
    "Uttar Pradesh": [
        "Lucknow",
        "Kanpur",
        "Ghaziabad",
        "Agra",
        "Meerut",
        "Varanasi",
        "Prayagraj (Allahabad)",
        "Bareilly",
        "Aligarh",
        "Moradabad",
        "Saharanpur",
        "Gorakhpur",
        "Noida",
        "Greater Noida",
        "Firozabad",
        "Jhansi",
        "Muzaffarnagar",
        "Mathura",
        "Budaun",
        "Rampur",
        "Shahjahanpur",
        "Farrukhabad",
        "Ayodhya",
        "Hapur",
        "Etawah",
        "Mirzapur",
        "Bulandshahr",
        "Sambhal",
        "Amroha",
        "Hardoi",
        "Fatehpur",
        "Raebareli",
        "Orai",
        "Sitapur",
        "Bahraich",
        "Modinagar",
        "Unnao",
        "Jaunpur",
        "Lakhimpur",
        "Hathras",
        "Banda",
        "Pilibhit",
        "Barabanki",
    ],
    "Uttarakhand": [
        "Dehradun",
        "Haridwar",
        "Roorkee",
        "Haldwani",
        "Rudrapur",
        "Kashipur",
        "Rishikesh",
        "Kotdwar",
        "Pithoragarh",
        "Ramnagar",
        "Mussoorie",
        "Nainital",
        "Almora",
        "Tehri",
    ],
    "West Bengal": [
        "Kolkata",
        "Howrah",
        "Asansol",
        "Siliguri",
        "Durgapur",
        "Bardhaman",
        "Malda",
        "Baharampur",
        "Habra",
        "Kharagpur",
        "Shantipur",
        "Dankuni",
        "Dhulian",
        "Ranaghat",
        "Haldia",
        "Raiganj",
        "Krishnanagar",
        "Nabadwip",
        "Medinipur",
        "Jalpaiguri",
        "Balurghat",
        "Basirhat",
        "Bankura",
        "Chakdaha",
        "Darjeeling",
        "Alipurduar",
        "Purulia",
    ],
}

# Embedded PIN code database for major hubs to guarantee instantaneous, offline, and unit-testable performance
MAJOR_PIN_CODES: dict[str, dict[str, Any]] = {
    # Bengaluru (Karnataka)
    "560001": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Bangalore G.P.O.", "Raj Bhavan", "Vidhana Soudha"],
    },
    "560034": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Koramangala", "Agara", "St. Johns Medical College"],
    },
    "560038": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Indiranagar", "HAL 2nd Stage", "Defence Colony"],
    },
    "560076": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Bannerghatta Road", "Hulimavu", "BTM 4th Stage"],
    },
    "560100": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Electronic City", "Konappana Agrahara", "Veerasandra"],
    },
    "560105": {
        "state": "Karnataka",
        "city": "Bengaluru",
        "district": "Bangalore",
        "localities": ["Jigani", "Jigani I.A.", "Haragadde"],
    },
    # Mysuru (Karnataka)
    "570001": {
        "state": "Karnataka",
        "city": "Mysuru",
        "district": "Mysore",
        "localities": ["Mysore Head Post Office", "Agrahara", "Devaraja Market"],
    },
    # Mumbai (Maharashtra)
    "400001": {
        "state": "Maharashtra",
        "city": "Mumbai",
        "district": "Mumbai",
        "localities": ["Mumbai G.P.O.", "Fort", "Stock Exchange", "Bazargate"],
    },
    "400050": {
        "state": "Maharashtra",
        "city": "Mumbai",
        "district": "Mumbai Suburban",
        "localities": ["Bandra West", "Bandra Talao", "Hill Road"],
    },
    "400051": {
        "state": "Maharashtra",
        "city": "Mumbai",
        "district": "Mumbai Suburban",
        "localities": ["Bandra East", "Bandra Kurla Complex (BKC)", "Kalanagar"],
    },
    "400053": {
        "state": "Maharashtra",
        "city": "Mumbai",
        "district": "Mumbai Suburban",
        "localities": ["Andheri West", "Lokhandwala", "Versova Link Road"],
    },
    # Pune (Maharashtra)
    "411001": {
        "state": "Maharashtra",
        "city": "Pune",
        "district": "Pune",
        "localities": ["Pune Head Post Office", "Camp", "Pune Railway Station"],
    },
    "411004": {
        "state": "Maharashtra",
        "city": "Pune",
        "district": "Pune",
        "localities": ["Deccan Gymkhana", "Fergusson College", "Shivajinagar"],
    },
    # Delhi
    "110001": {
        "state": "Delhi",
        "city": "New Delhi",
        "district": "Central Delhi",
        "localities": ["Connaught Place", "Barakhamba Road", "Janpath", "Bengali Market"],
    },
    "110016": {
        "state": "Delhi",
        "city": "New Delhi",
        "district": "South Delhi",
        "localities": ["Hauz Khas", "Green Park", "IIT Delhi"],
    },
    "110024": {
        "state": "Delhi",
        "city": "New Delhi",
        "district": "South Delhi",
        "localities": ["Defence Colony", "Lajpat Nagar", "Amar Colony"],
    },
    # Hyderabad (Telangana)
    "500001": {
        "state": "Telangana",
        "city": "Hyderabad",
        "district": "Hyderabad",
        "localities": ["Hyderabad G.P.O.", "Abids", "Koti", "Moazzam Jahi Market"],
    },
    "500081": {
        "state": "Telangana",
        "city": "Hyderabad",
        "district": "Hyderabad",
        "localities": ["HITEC City", "Madhapur", "Cyberabad"],
    },
    # Chennai (Tamil Nadu)
    "600001": {
        "state": "Tamil Nadu",
        "city": "Chennai",
        "district": "Chennai",
        "localities": ["Chennai G.P.O.", "George Town", "Parrys", "Mannady"],
    },
    "600018": {
        "state": "Tamil Nadu",
        "city": "Chennai",
        "district": "Chennai",
        "localities": ["Teynampet", "Alwarpet", "Eldams Road"],
    },
    # Kolkata (West Bengal)
    "700001": {
        "state": "West Bengal",
        "city": "Kolkata",
        "district": "Kolkata",
        "localities": ["Kolkata G.P.O.", "BBD Bagh", "Dalhousie Square", "Council House"],
    },
}


def get_all_states() -> list[str]:
    """Return all 28 Indian States & 8 Union Territories in alphabetical order."""
    return sorted(INDIAN_STATES)


def get_cities_for_state(state: str) -> list[str]:
    """Return list of cities/districts for the given state name (case-insensitive)."""
    if not state:
        return []
    clean_state = normalize_text(state).lower()
    for state_name, cities in INDIAN_STATES_AND_CITIES.items():
        if state_name.lower() == clean_state:
            return sorted(cities)
    return []


def is_valid_state_city(state: str, city: str) -> bool:
    """Validate that the given city belongs to the state, or return True if 'Other'."""
    if not state or not city:
        return False
    if city.strip().lower() in ("other", "others"):
        return True
    cities = get_cities_for_state(state)
    if not cities:
        # If state is custom or not in dataset, do not strictly block
        return True
    clean_city = normalize_text(city).lower()
    return any(c.lower() == clean_city for c in cities)


def lookup_pincode(pincode: str) -> dict[str, Any]:
    """Look up location details for a six-digit Indian PIN code.

    Strategy:
    1. Check validation format (6 digits).
    2. Check Django cache (24 hours).
    3. Check embedded dataset of major Indian PIN codes.
    4. Call Postal PIN Code API (https://api.postalpincode.in/pincode/{pincode}) with 3.5s timeout.
    5. Handle network timeouts and errors gracefully without breaking user flow.

    Returns dict with keys:
    - found: bool
    - pincode: str
    - state: str (or '')
    - city: str (or '')
    - district: str (or '')
    - localities: list of str
    - source: 'embedded' | 'cache' | 'postal_api' | 'none'
    - is_service_error: bool (True if lookup failed due to network/service outage)
    - error: str (human-readable error message, if any)
    """
    clean_pin = normalize_pin_code(pincode)

    if not clean_pin:
        return {
            "found": False,
            "pincode": pincode,
            "error": "PIN code is required.",
            "source": "none",
        }

    if len(clean_pin) != 6 or not clean_pin.isdigit() or clean_pin.startswith("0"):
        return {
            "found": False,
            "pincode": clean_pin,
            "error": "Enter a valid six-digit Indian PIN code (cannot start with 0).",
            "source": "none",
        }

    # 1. Check Django Cache
    cache_key = f"location_pincode_{clean_pin}"
    cached_data = cache.get(cache_key)
    if cached_data is not None:
        cached_data["source"] = "cache"
        return cached_data

    # 2. Check Embedded Dataset
    if clean_pin in MAJOR_PIN_CODES:
        entry = MAJOR_PIN_CODES[clean_pin]
        result = {
            "found": True,
            "pincode": clean_pin,
            "state": entry["state"],
            "city": entry["city"],
            "district": entry.get("district", entry["city"]),
            "localities": entry.get("localities", []),
            "source": "embedded",
            "is_verified": True,
        }
        cache.set(cache_key, result, timeout=86400)  # 24 hours
        return result

    # 3. Call External Postal PIN Code API
    api_url = f"https://api.postalpincode.in/pincode/{clean_pin}"
    req = urllib.request.Request(
        api_url,
        headers={
            "User-Agent": "HiddenStage-Location-Service/1.0",
            "Accept": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=3.5) as response:
            if response.status == 200:
                body = response.read().decode("utf-8")
                data = json.loads(body)
                if isinstance(data, list) and len(data) > 0:
                    status_str = data[0].get("Status")
                    post_offices = data[0].get("PostOffice")

                    if status_str == "Success" and post_offices:
                        first_po = post_offices[0]
                        state = first_po.get("State") or ""
                        district = first_po.get("District") or ""
                        division = first_po.get("Division") or ""
                        city = district or division or state

                        # Collect all distinct locality names
                        localities = []
                        seen_localities = set()
                        for po in post_offices:
                            po_name = po.get("Name")
                            if po_name and po_name.strip() and po_name.lower() not in seen_localities:
                                seen_localities.add(po_name.lower())
                                localities.append(po_name.strip())

                        result = {
                            "found": True,
                            "pincode": clean_pin,
                            "state": state,
                            "city": city,
                            "district": district,
                            "localities": localities,
                            "source": "postal_api",
                            "is_verified": True,
                        }
                        cache.set(cache_key, result, timeout=86400)
                        return result
                    else:
                        return {
                            "found": False,
                            "pincode": clean_pin,
                            "error": f"No postal records found for PIN code {clean_pin}.",
                            "source": "postal_api",
                            "is_service_error": False,
                        }
    except urllib.error.URLError as e:
        logger.warning("External postal PIN code lookup failed for %s: %s", clean_pin, e)
        return {
            "found": False,
            "pincode": clean_pin,
            "error": "Postal lookup service is currently unreachable. You can enter your location manually.",
            "source": "postal_api",
            "is_service_error": True,
        }
    except Exception as e:
        logger.warning("Unexpected error during PIN lookup for %s: %s", clean_pin, e)
        return {
            "found": False,
            "pincode": clean_pin,
            "error": "Location lookup timed out. You can enter your location manually.",
            "source": "postal_api",
            "is_service_error": True,
        }

    return {
        "found": False,
        "pincode": clean_pin,
        "error": f"No postal records found for PIN code {clean_pin}.",
        "source": "postal_api",
        "is_service_error": False,
    }
