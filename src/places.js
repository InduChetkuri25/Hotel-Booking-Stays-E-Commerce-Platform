// Keep vowel signs in Indic scripts. Transliteration is deliberately explicit.
const translations = {
  Mumbai: "मुंबई मुम्बई ముంబై மும்பை મુંબઈ মুম্বাই",
  Hyderabad: "హైదరాబాద్ హైదరాబాదు హైద‌రాబాద్ हैदराबाद ஹைதராபாத்",
  Goa: "गोवा గోవా கோவா গোৱা",
  Bengaluru: "ಬೆಂಗಳೂರು बैंगलोर बेंगलुरु బెంగళూరు பெங்களூரு",
  Chennai: "சென்னை चेन्नई చెన్నై",
  Delhi: "दिल्ली ఢిల్లీ டெல்லி",
  Visakhapatnam: "విశాఖపట్నం విశాఖ వైజాగ్ विशाखापट्टनम விசாகப்பட்டினம்",
  Vijayawada: "విజయవాడ विजयवाड़ा விஜயவாடா",
  Tirupati: "తిరుపతి तिरुपति திருப்பதி",
  Kerala: "കേരളം केरल కేరళ கேரளா",
  Telangana: "తెలంగాణ तेलंगाना தெலங்கானா",
  Jaipur: "जयपुर జైపూర్ ஜெய்ப்பூர்",
  Kochi: "കൊച്ചി कोच्चि కొచ్చి கொச்சி",
  Pune: "पुणे పుణె புனே",
  Kolkata: "কলকাতা कोलकाता కోల్‌కతా கொல்கத்தா",
  Darjeeling: "दार्जिलिंग డార్జిలింగ్",
  Puducherry: "புதுச்சேரி पुदुचेरी పుదుచ్చేరి",
  Ooty: "ஊட்டி ऊटी ఊటీ",
  Agra: "आगरा ఆగ్రా ஆக்ரா",
  Kashmir: "कश्मीर కాశ్మీర్ காஷ்மீர்",
  Varanasi: "वाराणसी काशी కాశీ వారణాసి வாரணாசி",
  Udaipur: "उदयपुर ఉదయపూర్",
  Munnar: "மூணாறு മൂന്നാർ मुन्नार మున్నార్",
  Shimla: "शिमला సిమ్లా షిమ్లా",
  Manali: "मनाली మనాలి",
  Madurai: "மதுரை मदुरै మధురై",
  Lucknow: "लखनऊ లక్నో",
  Ahmedabad: "અમદાવાદ अहमदाबाद",
  BengaluruRural: "ಬೆಂಗಳೂರುಗ್ರಾಮಾಂತರ",
  Karnataka: "ಕರ್ನಾಟಕ कर्नाटक కర్ణాటక",
  Maharashtra: "महाराष्ट्र మహారాష్ట్ర",
  Rajasthan: "राजस्थान రాజస్థాన్",
  AndhraPradesh: "ఆంధ్రప్రదేశ్ आंध्रप्रदेश",
  TamilNadu: "தமிழ்நாடு तमिलनाडु తమిళనాడు",
};
const norm = (value) =>
  String(value)
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
const local = new Map(
  Object.entries(translations).flatMap(([name, words]) =>
    words.split(" ").map((w) => [norm(w), name.toLowerCase()]),
  ),
);
export function clean(s) {
  const key = norm(s);
  return (
    local.get(key) ||
    key
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace("bangalore", "bengaluru")
      .replace("bombay", "mumbai")
      .replace("madras", "chennai")
      .replace("calcutta", "kolkata")
      .replace("vizag", "visakhapatnam")
      .replace("cochin", "kochi")
      .replace("gurgaon", "gurugram")
      .replace("pondicherry", "puducherry")
      .replace("mysore", "mysuru")
      .replace("alleppey", "alappuzha")
      .replace("trivandrum", "thiruvananthapuram")
      .replace("banaras", "varanasi")
      .replace("dharamshala", "dharamsala")
      .replace("newdelhi", "delhi")
      .replace("ootacamund", "ooty")
      .replace("panjim", "panaji")
  );
}
export const nearMe = (value) =>
  /^(?:hotels?|stays?|rooms?)?(?:near(?:by)?me|nearby|aroundme|mylocation|मेरेपास|నాదగ్గర|என்அருகில்)$/.test(
    norm(value),
  );
const stop = new Set([
  "hotel",
  "hotels",
  "in",
  "near",
  "stays",
  "india",
  "at",
  "new",
  "होटल",
  "में",
  "హోటల్స్",
  "లో",
  "ஹோட்டல்",
  "ஹோட்டல்கள்",
]);
export function placeWords(term) {
  if (!term.trim() || /^india$/i.test(term.trim())) return [];
  if (nearMe(term)) return null;
  const words = term
    .split(/[\s,]+/)
    .map(clean)
    .filter((w) => w && !stop.has(w));
  if (!words.length) return null;
  const translated = clean(words.join(""));
  return translated !== words.join("") ? [translated] : words;
}
export function matchesPlace(term, fields) {
  const words = placeWords(term);
  if (!words) return false;
  const values = fields.map(clean);
  return words.every((w) => values.some((v) => v.includes(w)));
}
