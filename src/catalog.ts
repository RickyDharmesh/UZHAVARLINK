import { additionalProducts } from "./extraProducts";
export type Lang = "en" | "ta";
export type Copy = { en: string; ta: string };
export const words = (en: string, ta: string): Copy => ({ en, ta });
export const categories = {
  millet: words("Millets", "சிறுதானியங்கள்"),
  grain: words("Grains", "தானியங்கள்"),
  pulse: words("Dry pulses", "உலர் பயறுகள்"),
  nut: words("Dry nuts", "உலர் கொட்டைகள்"),
  dryfruit: words("Dry fruits", "உலர் பழங்கள்"),
  fibre: words("Fibre crops", "நார்ப் பயிர்கள்"),
};
export type Category = keyof typeof categories;
export const guide = [
  {
    key: "millet",
    name: words("Pearl millet", "கம்பு"),
    text: words(
      "Mature grain is usually cooked whole or ground for porridge or flatbread.",
      "முற்றிய கம்பை வேகவைத்தோ, மாவாக்கிக் கூழ் அல்லது ரொட்டியாகச் சமைத்தோ சாப்பிடலாம்.",
    ),
    url: "https://www.millets.res.in/farmer/2024/1Latest-Millet-Production-and-Process-Tech.pdf",
    source: "ICAR–IIMR",
  },
  {
    key: "wheat",
    name: words("Wheat", "கோதுமை"),
    text: words(
      "Whole wheat berries are normally simmered until soft. Flour is used in cooked foods.",
      "முழுக் கோதுமையை மென்மையாகும் வரை வேகவைக்க வேண்டும். கோதுமை மாவைச் சமைத்து உண்பது வழக்கம்.",
    ),
    url: "https://extension.illinois.edu/blogs/simply-nutritious-quick-and-delicious/2018-01-10-wheat-berries-true-whole-grain",
    source: "Illinois Extension",
  },
  {
    key: "peanut",
    name: words("Groundnut", "நிலக்கடலை"),
    text: words(
      "Store dried pods in a cool, dry place. Shell and roast the kernels before eating.",
      "உலர்ந்த காய்களைக் குளிர்ந்த, உலர்ந்த இடத்தில் வைக்கவும். ஓட்டை நீக்கி வறுத்து உண்ணவும்.",
    ),
    url: "https://www.fao.org/fileadmin/user_upload/inpho/docs/Post_Harvest_Compendium_-_Groundnut.pdf",
    source: "FAO",
  },
  {
    key: "paddy",
    name: words("Dried paddy", "உலர் நெல்"),
    text: words(
      "Paddy has a husk. The husk must be removed to obtain rice, which is then cooked.",
      "நெல்லின் உமியை நீக்கினால் அரிசி கிடைக்கும். அந்த அரிசியைச் சமைத்துச் சாப்பிட வேண்டும்.",
    ),
    url: "https://icar-crri.in/faq/",
    source: "ICAR–NRRI",
  },
  {
    key: "cotton",
    name: words("Cotton", "பருத்தி"),
    text: words(
      "Cotton lint is a textile fibre used to make yarn and cloth.",
      "பருத்தி நார் நூல் நூற்கவும் துணி நெய்யவும் பயன்படுகிறது.",
    ),
    url: "https://www.cotton.org/pubs/cottoncounts/story/importance.cfm",
    source: "National Cotton Council",
  },
  {
    key: "chickpea",
    name: words("Bengal Gram", "கொண்டைக்கடலை"),
    text: words(
      "Keep the dry seeds sealed against moisture. Soak and cook thoroughly before eating.",
      "ஈரம் புகாத பாத்திரத்தில் சேமிக்கவும். உண்ணும் முன் ஊறவைத்து நன்றாக வேகவைக்கவும்.",
    ),
    url: "https://www.fao.org/pulses-2016/en/",
    source: "FAO",
  },
] as const;
type BaseCropKey = (typeof guide)[number]["key"];
export type CropKey = BaseCropKey | (typeof additionalProducts)[number]["key"];
const groups: Record<BaseCropKey, Category> = {
  millet: "millet",
  wheat: "grain",
  peanut: "nut",
  paddy: "grain",
  cotton: "fibre",
  chickpea: "pulse",
};
const preparation: Record<Category, Copy> = {
  millet: words("Store dry and cook the grain before eating.", "தானியத்தை உலர்ந்த நிலையில் சேமித்து சமைத்து உண்ணவும்."),
  grain: words("Store dry and cook before eating.", "உலர்ந்த நிலையில் சேமித்து சமைத்து உண்ணவும்."),
  fibre: words("This fibre is used for materials and is not a food product.", "இந்த நார் பொருட்கள் தயாரிக்கப் பயன்படுகிறது. இது உணவுப் பொருள் அல்ல."),
  nut: words("Store in a cool, dry place. Prepare appropriately before eating.", "குளிர்ந்த உலர்ந்த இடத்தில் சேமிக்கவும். உண்பதற்கு முன் பொருளுக்கு ஏற்ற முறையில் தயாரிக்கவும்."),
  dryfruit: words("Store sealed in a cool, dry place.", "குளிர்ந்த உலர்ந்த இடத்தில் மூடி வைத்து சேமிக்கவும்."),
  pulse: words("Store dry and cook pulses thoroughly before eating.", "பயறுகளை உலர்ந்த நிலையில் சேமித்து நன்றாக வேகவைத்து உண்ணவும்."),
};
export const crops = Object.fromEntries([
  ...guide.map(g => [g.key, {name: g.name, category: groups[g.key], prep: g.text}]),
  ...additionalProducts.map(p => [p.key, {name: words(p.en, p.ta), category: p.category, prep: p.key === "areca" ? words("Areca nut poses serious health risks if chewed.", "பாக்கை மெல்லுவது கடுமையான உடல்நல ஆபத்துகளை ஏற்படுத்தும்.") : preparation[p.category]}]),
]) as Record<CropKey, {name: Copy; category: Category; prep: Copy}>;
export const cropKeys: CropKey[] = [...guide.map(g => g.key), ...additionalProducts.map(p => p.key)];
const productPhotos = new Set(["cashew", "almond", "pistachio", "walnut", "raisins", "dates"]);
export const imageFor = (key: string) => productPhotos.has(key) ? "/images/crops/" + key + ".webp" : key.endsWith("-illustration") ? "/images/crops/" + key + ".svg" : additionalProducts.some(p => p.key === key)
  ? "/images/crops/" + (crops[key as CropKey]?.category || "grain") + "-illustration.svg"
  : "/images/crops/" + key + ".webp";
export const seedPlace = words("Pollachi", "பொள்ளாச்சி");
export const seedName = words("K. Selvi", "கே. செல்வி");
export const historyName = (key: CropKey, lang: Lang) =>
  crops[key]?.name[lang] ?? words("Archived crop", "பழைய விளைபொருள்")[lang];
