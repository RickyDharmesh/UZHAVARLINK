import { additionalProducts } from "./extraProducts";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, ChevronRight, MapPin, Search, Wheat } from "lucide-react";
import { categories, crops, guide, imageFor, type Category } from "./catalog";
import { visible, type Listing } from "./store";
import {
  Back,
  Empty,
  locationLabel,
  money,
  personName,
  SearchForm,
  useMarket,
} from "./ui";

const tiles = [
  { key: "millet", photo: "millet" },
  { key: "pulse", photo: "chickpea" },
  { key: "grain", photo: "wheat" },
  { key: "nut", photo: "peanut" },
  { key: "dryfruit", photo: "dryfruit-illustration" },
  { key: "fibre", photo: "cotton" },
] as const;
export function ProductCard({ item }: { item: Listing }) {
  const { lang, t, data } = useMarket();
  const crop = crops[item.crop],
    owner = data.accounts.find((a) => a.id === item.owner)!;
  return (
    <Link className="product-card" to={"/crop/" + item.id}>
      <div className="product-photo">
        <img
          src={item.photo || imageFor(item.crop)}
          alt={crop.name[lang]}
          loading="lazy"
          width="448"
          height="336"
        />
      </div>
      <div className="product-copy">
        <small>{categories[crop.category][lang]}</small>
        <h3>{crop.name[lang]}</h3>
        <p className="seller-line">
          {personName(owner, lang)} <span>·</span>{" "}
          {locationLabel(item.place, lang)} {item.pin}
        </p>
        <div className="product-bottom">
          <span className="price">
            {money(item.price)} <small>/ {t("kg", "கிலோ")}</small>
          </span>
          <span className="view-product">
            {t("View crop", "விவரம்")}
            <ChevronRight size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
function CategoryTiles({ items }: { items: Listing[] }) {
  const { lang, t } = useMarket();
  return (
    <section className="category-section" aria-labelledby="category-title">
      <div className="section-head">
        <h2 id="category-title">
          {t("Market categories", "சந்தைப் பிரிவுகள்")}
        </h2>
      </div>
      <div className="category-grid">
        {tiles.map(({ key, photo }) => {
          const n = items.filter(
            (item) => crops[item.crop].category === key,
          ).length;
          return (
            <Link
              key={key}
              className={"category-tile " + key}
              to={"/market?category=" + key}
            >
              <img src={imageFor(photo)} alt="" width="72" height="72" />
              <span>
                <strong>{categories[key][lang]}</strong>
                <small>
                  {n} {t(n === 1 ? "listing" : "listings", "பதிவுகள்")}
                </small>
              </span>
              <ChevronRight className="cat-chevron" size={16} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
export function Market({ home = false }: { home?: boolean }) {
  const { data, lang, t } = useMarket(),
    [params, setParams] = useSearchParams();
  const [sort, setSort] = useState("market");
  const category = home ? "" : params.get("category") || "",
    term = home ? "" : (params.get("q") || "").trim();
  const stock = data.listings.filter(
    (item) => visible(data, item) && item.stock > 0,
  );
  const results = stock.filter((item) => {
    const crop = crops[item.crop];
    const match = [
      crop.name.en,
      crop.name.ta,
      categories[crop.category].en,
      categories[crop.category].ta,
      item.place,
      item.pin,
      locationLabel(item.place, "ta"),
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(term.toLocaleLowerCase());
    return (!category || crop.category === category) && match;
  });
  if (sort === "low") results.sort((a, b) => a.price - b.price);
  if (sort === "high") results.sort((a, b) => b.price - a.price);
  function changeCategory(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set("category", value);
    else next.delete("category");
    setParams(next);
  }
  return (
    <div
      className={
        "page-width market-page " + (home ? "home-page" : "inner-page")
      }
    >
      {home ? (
        <>
          <section className="market-hero">
            <img
              className="hero-img"
              src="/images/dry-harvest.webp"
              alt=""
              fetchPriority="high"
              width="1700"
              height="724"
            />
            <div className="hero-content">
              <p className="hero-locale">
                <MapPin size={15} />
                {t("Tamil Nadu farm market", "தமிழ்நாட்டு உழவர் சந்தை")}
              </p>
              <h1>
                {t("Dry crops,", "உலர் பயிர்கள்,")}
                <br />
                <em>{t("from the farm.", "நேரடியாக.")}</em>
              </h1>
              <p className="hero-desc">
                {t(
                  "Shop local produce at the farmer’s price, or call the grower to negotiate.",
                  "விவசாயி நிர்ணயித்த விலையில் வாங்குங்கள். விலை பேச அவரையே அழையுங்கள்.",
                )}
              </p>
              <div className="hero-search">
                <Search size={18} aria-hidden="true" />
                <SearchForm />
              </div>
            </div>
          </section>
          <CategoryTiles items={stock} />
        </>
      ) : (
        <>
          <Back />
          <h1>{t("Browse the market", "சந்தையைப் பார்வையிடுக")}</h1>
          <div className="market-filter">
            <div className="hero-search">
              <Search size={18} />
              <SearchForm key={term} initial={term} />
            </div>
            <label className="filter-label">
              {t("Category", "பிரிவு")}
              <select required
                className="form-select"
                value={category}
                onChange={(e) => changeCategory(e.target.value)}
              >
                <option value="">
                  {t("All produce", "அனைத்து விளைபொருட்கள்")}
                </option>
                {Object.entries(categories).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value[lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      <section className="products-section" aria-labelledby="produce-title">
        <div className="section-head listing-head">
          <div>
            <h2 id="produce-title">
              {home
                ? t("Dry crop listings", "உலர் விளைபொருட்கள்")
                : category && category in categories
                  ? categories[category as Category][lang]
                  : t("Available produce", "கிடைக்கும் விளைபொருட்கள்")}
            </h2>
            {!home && (
              <p className="subtext">
                {results.length} {t("results", "முடிவுகள்")}
                {term && <> · “{term}”</>}
              </p>
            )}
          </div>
          <label className="sort-label">
            <span>{t("Sort", "வரிசை")}</span>
            <select required
              className="form-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="market">{t("Market order", "சந்தை வரிசை")}</option>
              <option value="low">{t("Lowest price", "குறைந்த விலை")}</option>
              <option value="high">{t("Highest price", "அதிக விலை")}</option>
            </select>
          </label>
        </div>
        {results.length ? (
          <div className="product-grid">
            {results.map((item) => (
              <ProductCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <Empty>
            {t(
              "No crop listings match your filters.",
              "இந்தத் தேர்வுக்கு விளைபொருட்கள் கிடைக்கவில்லை.",
            )}{" "}
            <Link to="/market">
              {t("Clear filters", "வடிகட்டிகளை நீக்குக")}
            </Link>{" "}
            ·{" "}
            <Link to="/guide">
              {t("Look in the crop guide", "பயிர் வழிகாட்டியைப் பார்க்க")}
            </Link>
          </Empty>
        )}
      </section>
    </div>
  );
}
export function Guide() {
  const { t, lang } = useMarket();
  return (
    <div className="page-width inner-page">
      <Back />
      <header className="content-intro">
        <BookOpen size={24} />
        <h1>{t("Crop guide", "பயிர் வழிகாட்டி")}</h1>
        <p>
          {t(
            "Choose fully dried lots and keep them away from moisture and pests. Check each crop’s use before buying.",
            "நன்றாக உலர்ந்த விளைபொருட்களைத் தேர்ந்தெடுத்து ஈரம் மற்றும் பூச்சிகளிலிருந்து பாதுகாக்கவும். வாங்கும் முன் பயனைக் காணவும்.",
          )}
        </p>
      </header>
      <div className="guide-grid">
        {guide.map((g) => (
          <article className="guide-entry" key={g.key}>
            <img
              src={imageFor(g.key)}
              alt={g.name[lang]}
              loading="lazy"
              width="150"
              height="150"
            />
            <div>
              <h2>{g.name[lang]}</h2>
              <p>{g.text[lang]}</p>
              <a href={g.url} target="_blank" rel="noreferrer">
                {t("Source", "ஆதாரம்")} · {g.source}
              </a>
            </div>
          </article>
        ))}
      </div>
      <div className="guide-grid">
        {additionalProducts.map(p => {
          const crop = crops[p.key];
          return <article className="guide-entry" key={p.key}>
            <img src={imageFor(p.key)} alt="" loading="lazy" width="150" height="150" />
            <div><small>{categories[crop.category][lang]}</small>
              <h2>{crop.name[lang]}</h2><p>{crop.prep[lang]}</p>
            </div>
          </article>;
        })}
      </div>
      <Link className="btn btn-green" to="/market">
        <Wheat size={17} />
        {t("Browse dry crops", "விளைபொருட்களைப் பார்க்க")}
      </Link>
    </div>
  );
}
