// Curated name variants, verified against article coordinates at request time.
const titles = {
  6505860: "Taj Mahal Palace Hotel",
  6494480: "Lake Palace",
  6480605: "Grand Hotel (Kolkata)",
  6462018: "Taj Bengal",
  6501690: "Taj Connemara",
  6504442: "Taj Lands End",
  6505389: "Taj West End",
  6505576: "Taj Coromandel",
  6462579: "The Oberoi Udaivilas",
  6464288: "The Oberoi Amarvilas",
  6467860: "The Oberoi Cecil",
  6473763: "The Oberoi Rajvilas",
  6468612: "Taj Palace, New Delhi",
  6494663: "Taj Exotica Resort & Spa, Goa",
  6496931: "Taj Deccan",
  6501404: "Taj Krishna",
  6480894: "The Oberoi, Mumbai",
};
export function km([a, b], [x, y]) {
  const rad = Math.PI / 180;
  const hav =
    Math.sin(((x - a) * rad) / 2) ** 2 +
    Math.cos(a * rad) * Math.cos(x * rad) * Math.sin(((y - b) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, hav)));
}
async function pages(host, params) {
  const res = await fetch(
    "https://" +
      host +
      "/w/api.php?" +
      new URLSearchParams({
        origin: "*",
        action: "query",
        format: "json",
        formatversion: 2,
        ...params,
      }),
    {
      signal: AbortSignal.timeout(8000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    },
  );
  if (!res.ok) throw Error("Photo service unavailable");
  const data = await res.json();
  if (!data.query) throw Error("No matching pages");
  return data.query.pages;
}
export function licensed(info) {
  const meta = info?.extmetadata;
  const license = meta?.LicenseShortName?.value;
  if (
    !/^(CC BY(-SA)? [1-4]\.0|CC BY(-SA)? 2\.5|CC0|Public domain)$/i.test(
      license,
    )
  )
    return;
  const credit = meta.Artist?.value
    ?.replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !credit ||
    credit.length > 180 ||
    (meta.Attribution?.value && meta.Attribution.value !== meta.Artist.value)
  )
    return;
  const rights =
    meta.LicenseUrl?.value?.replace(/^http:/, "https:") ||
    {
      CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
      "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
    }[license];
  if (
    !/^https:\/\/creativecommons.org\/(licenses\/by(-sa)?|publicdomain\/(mark|zero))\//.test(
      rights,
    ) ||
    !/^https:\/\/upload.wikimedia.org\/wikipedia\/commons\//.test(
      info.thumburl,
    ) ||
    !/^https:\/\/commons.wikimedia.org\/wiki\/File:/.test(info.descriptionurl)
  )
    return;
  return {
    credit,
    license,
    rights,
    url: info.thumburl,
    source: info.descriptionurl,
  };
}
export async function photos(list) {
  const requested = list.filter(
    (h) => h.point && (titles[h.id] || /hotel|resort|palace|inn/i.test(h.name)),
  );
  if (!requested.length) return {};
  const title = (h) => titles[h.id] || h.name;
  const articles = await pages("en.wikipedia.org", {
    titles: requested.map(title).join("|"),
    prop: "pageimages|coordinates",
    pilicense: "free",
    piprop: "name",
  });
  const files = new Map();
  for (const h of requested) {
    const article = articles.find(
      (a) => a.title?.toLowerCase() === title(h).toLowerCase(),
    );
    const point = article?.coordinates?.[0];
    if (
      point &&
      article.pageimage &&
      km(h.point, [point.lat, point.lon]) < (titles[h.id] ? 5 : 0.8)
    )
      files.set(("File:" + article.pageimage).replaceAll("_", " "), h.id);
  }
  if (!files.size) return {};
  const images = await pages("commons.wikimedia.org", {
    titles: [...files.keys()].join("|"),
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: 500,
  });
  const result = {};
  for (const file of images) {
    const photo = licensed(file.imageinfo?.[0]);
    if (photo && files.has(file.title)) result[files.get(file.title)] = photo;
  }
  return result;
}
