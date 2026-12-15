"""Build the directory from the GeoNames India dump, CC BY 4.0. See DIRECTORY.md."""
import hashlib
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

states = dict(zip("02 30 03 34 37 33 09 10 11 38 19 13 35 16 17 18 31 20 21 23 24 29 25 40 26 36 39 28 01 05 52 07 12 41 14 22".split(),
    "Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Andaman and Nicobar Islands|Chandigarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Jammu and Kashmir|Ladakh|Lakshadweep|Puducherry".split("|"),strict=True))
# Factual name and locality references. Do not assign approximate town coordinates to a hotel.
supplements = [
    ("17","Imphal","Classic Grande Imphal","https://www.radissonhotels.com/en-us/hotels/radisson-individuals-classic-grande-imphal"),
    ("17","Imphal","Sangai Continental","https://www.thesangaicontinental.com/"),
    ("17","Imphal","The Classic Hotel","https://www.theclassichotel.in/"),
    ("20","Kohima","Hotel Vivor","https://vivor.niathugroup.com/"),
    ("20","Kohima","Hotel Lavisto","https://hotellavisto.in/"),
    ("31","Aizawl","Hotel Regency","https://regencyaizawl.com/"),
    ("31","Aizawl","Hotel Floria","https://hotelfloria.com/"),
    ("30","Itanagar","Hotel Arun Subansiri","Itanagar"),
    ("30","Itanagar","Hotel Donyi Polo Ashok","Itanagar"),
    ("41","Leh","Hotel Asia Ladakh","Leh"),
    ("41","Leh","Hotel Naro","Leh"),
    ("41","Leh","Hotel Singge Palace","Leh"),
    ("14","Kadmat","Kadmat Island Resort","Lakshadweep"),
    ("14","Agatti","Agatti Island Beach Resort","Lakshadweep"),
    ("52","Daman","Sandy Resort","Daman_(India)"),
    ("52","Daman","Hotel Jazira","Daman_(India)"),
]
# Exclude known duplicate aliases, incomplete names, and miscoded foreign listings.
excluded_ids = ['10055161', '10097544', '10097602', '10114002', '10117010', '10126963', '10128963', '10243942', '10246128', '10282757', '10339692', '10942521', '11001582', '1429638', '6470873', '6471921', '6472272', '6473050', '6489347', '6489350', '6490330', '6492235', '6501642', '6504981', '6506215', '6640085', '6948063', '9882369', '9882446', '9882508', '9887025', '9887071', '9887435', '9956876', '9956882', '9956884', '9956892', '9956920', '9956990', '9957037', '9957040', '9957173', '9957189', '9959112', '9959338', '9959367', '9963892', '9963955', '9964316', '9964322', '9970366', '9971600', '9971604', '9971656']
def normalize(name):
    plain = unicodedata.normalize("NFKD", name).encode("ascii","ignore").decode().lower()
    return re.sub("[^a-z0-9]", "", re.sub(r"\b(the|hotel|hotels|by|vivanta|and)\b", "", plain))

def location(row):
    return [float(row[4]), float(row[5])]

def main(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != "0dba3367bfd204677554672eb591f8711b6ee388fe242e6661db2024a24d6121":
        raise ValueError("Source changed. Review the snapshot before updating the checksum and attribution.")
    districts, towns, candidates = {}, defaultdict(list), []
    with path.open(encoding="utf-8") as source:
        for line in source:
            row = line.rstrip("\n").split("\t")
            region = row[10]
            if region not in states or row[8] != "IN":
                continue
            if row[7] == "ADM2":
                districts[region,row[11]] = row[2]
            elif row[7] == "HTL":
                candidates.append(row)
            elif row[7] in ("PPL","PPLA","PPLA2","PPLC") and int(row[14] or 0) >= 10000:
                towns[region].append((*location(row),row[2]))
    records = []
    for region, town, name, src in supplements:
        link = src if src.startswith("https:") else "https://en.wikivoyage.org/wiki/"+src
        records.append(dict(id=region+"-"+normalize(name),region=region,name=name,near=town,source=link))
    preferred = "6505860 6494480 6480605 6462018 6501690 6504442 6505389 6505576 6462579 6464288 6467860 6473763 6468612 6494663 6496931 6501404 6480894".split()
    def rank(row):
        return (preferred.index(row[0]) if row[0] in preferred else 99,
                not bool(re.search(r"\b(hotel|resort|palace|oberoi|taj|marriott|hyatt|radisson|sheraton|hilton|leela|inn|lodge|heritage)\b",row[2],re.I)),
                -int(row[18].replace("-","")), int(row[0]))
    used, locations = set(), Counter()
    buckets = defaultdict(list)
    for row in sorted(candidates,key=rank):
        if row[0] in excluded_ids:
            continue
        region = row[10]
        name = " ".join(row[1].split())
        lat, lon = location(row)
        key = normalize(name)
        coords = (round(lat,4),round(lon,4))
        if key in ("countryinnsuites","oberoi","gatewayummed","istaroyal","istapremier","eroshilton","lemontreevembanadlresort") or len(key)<5 or key in used or locations[coords] or not 6<lat<38 or not 68<lon<98 or (22.67098,79.144)==(lat,lon):
            continue
        if re.search(r"\b(opening|hostel|park inn manali|the anglers|deshadan cliff|lemon tree hotel aerocity|novotel visakhapatnam varun|park hyatt goa resort and spa|test|closed|demo|undefined|unknown|duplicate|removed|airport only)\b|https?:|[<>]",name,re.I):
            continue
        dist, town = min(((((lat-x)**2+((lon-y)*math.cos(math.radians(lat)))**2)**0.5*111,n)
                         for x,y,n in towns[region]),default=(999,""))
        near = town if dist<18 else districts.get((region,row[11]),"")
        near = {"Uran":"Mumbai","Bagrana":"Jaipur","Powai":"Mumbai","Nerkunram":"Chennai","Saint Thomas Mount":"Chennai","Darjiling":"Darjeeling","Rasapudipalem":"Visakhapatnam","Bangalore":"Bengaluru","Bombay":"Mumbai","Madras":"Chennai","Calcutta":"Kolkata"}.get(near, near)
        if not near:
            continue
        used.add(key)
        locations[coords] += 1
        buckets[region].append(dict(id=row[0],name=name,region=region,near=near,point=[lat,lon],updated=row[18]))
    # Round robin so smaller states remain visible.
    while len(records)<800:
        available = sorted((r for r in buckets if buckets[r]),key=lambda r: preferred.index(buckets[r][0]["id"]) if buckets[r][0]["id"] in preferred else 99)
        if not available:
            raise ValueError("Insufficient distinct hotels")
        for region in available[:800-len(records)]:
            records.append(buckets[region].pop(0))
    records.sort(key=lambda h: preferred.index(h["id"]) if h["id"] in preferred else 99)
    # Manually reviewed facts from the 2016 Wikivoyage export. Keep the
    # original 800 IDs and order intact for existing bookmarks and galleries.
    for item in json.loads(Path(__file__).with_name("india-wikivoyage.json").read_text(encoding="utf-8")):
        item["id"] = "wv-" + item["region"] + "-" + normalize(item["name"])
        records.append(item)
    assert len(records) == 1000
    assert {x["region"] for x in records} == set(states)
    assert len(set(x["id"] for x in records))==len(records)
    Path("src/india.json").write_text(json.dumps(dict(regions=states,hotels=records),ensure_ascii=False,indent=1)+"\n", encoding="utf-8")
    print(Counter(x["region"] for x in records))
if __name__ == "__main__":
    main(Path(sys.argv[1]))
