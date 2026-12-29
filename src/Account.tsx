import { DeliveryFields } from "./DeliveryFields";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  Flag,
  MapPin,
  Minus,
  Package,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Trash2,
} from "lucide-react";
import {
  categories,
  crops,
  cropKeys,
  historyName,
  imageFor,
  type CropKey,
} from "./catalog";
import {
  actor,
  fileReport,
  isPhone,
  normalizePhone,
  placeCartOrders,
  removeFromCart,
  saveListing,
  setCartQuantity,
  updateAvailability,
  visible,
  type Listing,
  Problem,
  writeMarket,
  type Account,
  type Interaction,
} from "./store";
import {
  Back,
  Empty,
  ErrorLine,
  Gate,
  locationLabel,
  money,
  personName,
  useAction,
  useMarket,
} from "./ui";
import { Missing } from "./Crop";
import { saveContactPhone, respondToOffer } from "./api";
import { riceVarieties } from "./riceVarieties";

async function readPhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  )
    throw new Problem("invalid");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const factor = Math.min(1, 720 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * factor));
    canvas.height = Math.max(1, Math.round(image.height * factor));
    const context = canvas.getContext("2d");
    if (!context) throw new Problem("invalid");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.78);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function SellPage() {
  return (
    <Gate role="farmer">
      <ListingForm />
    </Gate>
  );
}
function ListingForm() {
  const { id } = useParams(),
    { data, account, lang, t } = useMarket(),
    nav = useNavigate(),
    action = useAction();
  const existing = data.listings.find(
    (s) => s.id === id && s.owner === account?.id,
  );
  const [crop, setCrop] = useState<CropKey>(existing?.crop || "millet");
  const [price, setPrice] = useState(String(existing?.price ?? "")),
    [stock, setStock] = useState(String(existing?.stock ?? ""));
  const [place, setPlace] = useState(existing?.place || ""),
    [photo, setPhoto] = useState(existing?.photo);
  const [pin, setPin] = useState(existing?.pin || ""),
    [variety, setVariety] = useState(existing?.variety || "");
  const [grade, setGrade] = useState(existing?.grade || "");
  const [contact, setContact] = useState(
      account?.contact || account?.phone || "",
    ),
    [share, setShare] = useState(!!account?.contact);
  if (id && !existing) return <Missing />;
  const needPhone = true;
  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      const number = normalizePhone(contact);
      if (needPhone && (!share || !isPhone(number)))
        throw new Problem("invalid");
      const listingId = await saveListing(
        account!.id,
        {
          crop,
          price: Number(price),
          stock: Number(stock),
          place,
          photo,
          pin,
          variety: variety.trim(),
          grade: grade.trim(),
          paused: existing?.paused,
        },
        id,
        needPhone ? number : undefined,
      );
      nav("/crop/" + listingId);
    });
  }
  function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file)
      void action.run(async () => {
        setPhoto(await readPhoto(file));
      });
  }
  return (
    <div className="page-width inner-page">
      <Back to="/activity">{t("My account", "என் கணக்கு")}</Back>
      <header className="content-intro">
        <h1>
          {id
            ? t("Edit listing", "பதிவைத் திருத்துக")
            : t("Sell your produce", "உங்கள் விளைபொருளை விற்க")}
        </h1>
        <p>
          {t(
            "Choose a fully dried crop, set your price and deliver orders to customers.",
            "விளைபொருளைத் தேர்ந்தெடுத்து விலையை நிர்ணயித்து வாடிக்கையாளருக்கு விநியோகிக்கவும்.",
          )}
        </p>
      </header>
      <form className="sell-layout" onSubmit={submit}>
        <aside className="edit-photo">
          <img src={photo || imageFor(crop)} alt={crops[crop].name[lang]} />
          <label className="btn btn-outline upload">
            <Camera size={17} />
            {t("Choose crop photo", "படத்தைத் தேர்ந்தெடுக்க")}
            <input
              type="file"
              required={!photo}
              accept="image/png,image/jpeg,image/webp"
              onChange={upload}
              disabled={action.busy}
            />
          </label>
          {photo && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setPhoto(undefined)}
            >
              {t("Use crop illustration", "மாதிரி படத்தைப் பயன்படுத்துக")}
            </button>
          )}
          <small>
            {t(
              "JPG, PNG or WebP · up to 8 MB",
              "JPG, PNG அல்லது WebP · 8 MB வரை",
            )}
          </small>
        </aside>
        <div className="plain-panel form-stack">
          <label>
            {t("Crop", "விளைபொருள்")}
            <select
              required
              className="form-select"
              value={crop}
              disabled={!!id}
              onChange={(e) => {
                setCrop(e.target.value as CropKey);
                setVariety("");
                setPhoto(undefined);
              }}
            >
              {Object.entries(categories).map(([category, label]) => (
                <optgroup key={category} label={label[lang]}>
                  {cropKeys
                    .filter((k) => crops[k].category === category)
                    .map((k) => (
                      <option key={k} value={k}>
                        {crops[k].name[lang]}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="two-fields">
            <label>
              {t("Price (₹ per kg)", "விலை (₹ / கிலோ)")}
              <input
                className="form-control"
                type="number"
                inputMode="decimal"
                min=".01"
                max="100000"
                step=".01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label>
              {t("Available stock (kg)", "இருப்பு (கிலோ)")}
              <input
                className="form-control"
                type="number"
                inputMode="numeric"
                min={id ? 0 : 1}
                max="100000"
                step="1"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            </label>
          </div>
          <label>
            {t("Farm village or town", "பண்ணை அமைந்துள்ள ஊர்")}
            <input
              className="form-control"
              value={place}
              required
              pattern=".*\S.*"
              maxLength={80}
              onChange={(e) => setPlace(e.target.value)}
            />
          </label>
          <div className="two-fields">
            <label>
              {t("Farm PIN code", "பண்ணையின் அஞ்சல் குறியீடு")}
              <input
                required
                className="form-control"
                autoComplete="postal-code"
                inputMode="numeric"
                pattern="[1-9][0-9]{5}"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
            </label>
            <label>
              {t("Crop variety", "பயிர் வகை")}
              {crop === "paddy" ? (
                <select
                  className="form-select"
                  value={variety}
                  required
                  onChange={(e) => setVariety(e.target.value)}
                >
                  <option value="">
                    {t(
                      "Select a rice variety",
                      "அரிசி வகையைத் தேர்ந்தெடுக்கவும்",
                    )}
                  </option>
                  {variety && !riceVarieties.some(([en]) => en === variety) && (
                    <option value={variety}>{variety}</option>
                  )}
                  {riceVarieties.map(([en, ta]) => (
                    <option key={en} value={en}>
                      {lang === "ta" ? ta : en}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  className="form-control"
                  maxLength={80}
                  pattern=".*\S.*"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                />
              )}
            </label>
          </div>
          <div className="two-fields">
            <label>
              {t("Cleaning or grade", "சுத்தம் அல்லது தரம்")}
              <input
                required
                className="form-control"
                maxLength={100}
                pattern=".*\S.*"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
              />
            </label>
          </div>
          <label>
            {t("Farmer contact number", "விவசாயியின் தொடர்பு எண்")}
            <input
              className="form-control"
              inputMode="tel"
              type="tel"
              pattern="[6-9][0-9]{9}"
              value={contact}
              maxLength={10}
              required
              onChange={(e) => {
                setContact(e.target.value.replace(/[^0-9]/g, "").slice(0, 10));
                setShare(false);
              }}
            />
          </label>
          {needPhone ? (
            <label className="check-label">
              <input
                type="checkbox"
                required
                checked={share}
                onChange={(e) => setShare(e.target.checked)}
              />
              {t(
                "Show this number to signed-in customers on all my listings so they can call me.",
                "வாடிக்கையாளர்கள் அழைக்க, உள்நுழைந்தவர்களுக்கு என் எல்லாப் பதிவுகளிலும் இந்த எண்ணைக் காட்டவும்.",
              )}
            </label>
          ) : (
            <small className="field-note">
              {t(
                "A blank demo contact uses practice calls.",
                "மாதிரிக் கணக்கில் எண் இல்லையெனில் பயிற்சி அழைப்பு பயன்படுத்தப்படும்.",
              )}
            </small>
          )}
          <ErrorLine message={action.error} />
          <button className="btn btn-green" disabled={action.busy}>
            {id
              ? t("Save changes", "மாற்றங்களைச் சேமிக்க")
              : t("Publish listing", "பதிவை வெளியிடுக")}
          </button>
        </div>
      </form>
    </div>
  );
}
function ContactSettings({ farmer }: { farmer: Account }) {
  const { t } = useMarket(),
    action = useAction();
  const [value, setValue] = useState(farmer.contact || ""),
    [consent, setConsent] = useState(!!farmer.contact),
    [saved, setSaved] = useState(false);
  return (
    <details className="contact-settings">
      <summary>
        <Phone size={17} />
        {t("Farmer phone number", "விவசாயியின் தொடர்பு எண்")}
      </summary>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            const number = normalizePhone(value);
            if (!isPhone(number) || !consent) throw new Problem("invalid");
            if (farmer.backendId) await saveContactPhone(number);
            else
              await writeMarket((data) => {
                actor(data, farmer.id, "farmer").contact = number;
              });
            setSaved(true);
          });
        }}
      >
        <label>
          {t("Contact number (10 digits)", "தொடர்பு எண் (10 இலக்கங்கள்)")}
          <input
            required
            type="tel"
            pattern="[6-9][0-9]{9}"
            inputMode="tel"
            className="form-control"
            autoComplete="tel-national"
            maxLength={10}
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/[^0-9]/g, "").slice(0, 10));
              setConsent(false);
              setSaved(false);
            }}
          />
        </label>
        {value && (
          <label className="check-label">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t(
              "Share this number with signed-in customers on my crop pages.",
              "என் விளைபொருள் பக்கங்களில் உள்நுழைந்த வாடிக்கையாளர்களுக்கு இந்த எண்ணைக் காட்டவும்.",
            )}
          </label>
        )}
        <small>
          {t(
            "Enter a 10-digit mobile number and confirm sharing to save.",
            "10 இலக்க கைபேசி எண்ணை உள்ளிட்டு பகிர்வதை உறுதிசெய்க.",
          )}
        </small>
        <ErrorLine message={action.error} />
        {saved && (
          <p role="status" className="soft-note">
            {t("Contact settings saved.", "தொடர்பு விவரங்கள் சேமிக்கப்பட்டன.")}
          </p>
        )}
        <button className="btn btn-outline align-start" disabled={action.busy}>
          {t("Save contact", "தொடர்பைச் சேமிக்க")}
        </button>
      </form>
    </details>
  );
}
function OfferRow({ entry, me }: { entry: Interaction; me: Account }) {
  const { t, data, lang } = useMarket();
  const action = useAction();
  const [counter, setCounter] = useState("");
  const [editing, setEditing] = useState(false);
  const other = data.accounts.find(
    (a) => a.id === (me.id === entry.farmer ? entry.customer : entry.farmer),
  )!;
  const waiting = entry.offerStatus === "PENDING";
  const myTurn =
    waiting &&
    entry.awaitingRole === (me.role === "farmer" ? "FARMER" : "BUYER");
  const status = {
    ACCEPTED: t("Accepted", "ஏற்கப்பட்டது"),
    REJECTED: t("Declined", "நிராகரிக்கப்பட்டது"),
    COUNTERED: t("Counteroffer sent", "மாற்று விலை அனுப்பப்பட்டது"),
    WITHDRAWN: t("Withdrawn", "திரும்பப் பெறப்பட்டது"),
    EXPIRED: t("Expired", "காலாவதியானது"),
  }[entry.offerStatus || ""];
  function reply(answer: "accept" | "reject" | "counter") {
    void action.run(async () => {
      await respondToOffer(
        entry.apiId!,
        answer,
        answer === "counter"
          ? { quantity: entry.qty, offeredPrice: Number(counter) }
          : undefined,
      );
      setEditing(false);
    });
  }
  return (
    <article className="history-row offer-row">
      <div>
        <b>
          {historyName(entry.crop, lang)} · {personName(other, lang)}
        </b>
        <p>
          {entry.parentId
            ? t("Counteroffer", "மாற்று விலை")
            : t("Offer", "விலை முன்மொழிவு")}
        </p>
        <p>
          {entry.qty} {t("kg", "கிலோ")} × {money(entry.price)} ={" "}
          {money(entry.qty * entry.price)}
        </p>
        <p>
          {waiting
            ? myTurn
              ? t("Your response is needed", "உங்கள் பதில் தேவை")
              : t("Waiting for a response", "பதிலுக்காகக் காத்திருக்கிறது")
            : status}
        </p>
        <ErrorLine message={action.error} />
      </div>
      {entry.orderId && (
        <Link to={"/order/order-DB-" + entry.orderId}>
          {t("View order", "ஆர்டரைப் பார்க்க")}
        </Link>
      )}
      {myTurn && (
        <div className="history-actions">
          <button
            className="btn btn-green"
            disabled={action.busy}
            onClick={() => reply("accept")}
          >
            {t("Accept offer", "விலையை ஏற்கவும்")}
          </button>
          <button
            className="btn btn-outline"
            disabled={action.busy}
            onClick={() => setEditing(!editing)}
          >
            {t("Counteroffer", "மாற்று விலை")}
          </button>
          <button
            className="link-btn"
            disabled={action.busy}
            onClick={() => reply("reject")}
          >
            {t("Decline", "நிராகரிக்கவும்")}
          </button>
        </div>
      )}
      {myTurn && editing && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            reply("counter");
          }}
        >
          <label>
            {t("New price (₹ per kg)", "புதிய விலை (₹ / கிலோ)")}
            <input
              type="number"
              className="form-control"
              required
              min="0.01"
              max="100000"
              step="0.01"
              value={counter}
              onChange={(e) => setCounter(e.target.value)}
            />
          </label>
          <button className="btn btn-green" disabled={action.busy}>
            {t("Send counteroffer", "மாற்று விலையை அனுப்புக")}
          </button>
        </form>
      )}
    </article>
  );
}

function ActivityRow({ entry, me }: { entry: Interaction; me: Account }) {
  if (entry.kind === "offer") return <OfferRow entry={entry} me={me} />;
  return <OrderOrContact entry={entry} me={me} />;
}

function OrderOrContact({ entry, me }: { entry: Interaction; me: Account }) {
  const { data, lang, t } = useMarket();
  const otherId = me.id === entry.farmer ? entry.customer : entry.farmer,
    other = data.accounts.find((a) => a.id === otherId)!;
  const isOrder = entry.kind === "order",
    bulk = entry.kind === "bulk";
  const listing = data.listings.find(
    (item) =>
      item.id === entry.listing && item.stock > 0 && visible(data, item),
  );
  return (
    <article className="history-row">
      <span className="history-icon">
        {isOrder ? <ShoppingBag size={18} /> : <Phone size={18} />}
      </span>
      <div>
        <b>{historyName(entry.crop, lang)}</b>
        <p>
          {isOrder
            ? entry.offerId
              ? t("Negotiated order", "பேசி முடித்த ஆர்டர்")
              : t("Delivery order", "விநியோக ஆர்டர்")
            : bulk
              ? t("Bulk purchase request", "மொத்தக் கொள்முதல் கோரிக்கை")
              : entry.sampleCall
                ? t("Practice call", "பயிற்சி அழைப்பு")
                : t("Call requested", "அழைப்புக் கோரிக்கை")}{" "}
          · {personName(other, lang)}
        </p>
        <small>
          {new Date(entry.created).toLocaleString(
            lang === "ta" ? "ta-IN" : "en-IN",
            { dateStyle: "medium", timeStyle: "short" },
          )}
          {isOrder && (
            <>
              {" "}
              · {entry.qty} {t("kg", "கிலோ")} ·{" "}
              {money(entry.total ?? entry.qty * entry.price)}
            </>
          )}
        </small>
        {isOrder && (
          <p>
            {t("Delivery", "விநியோகம்")} ·{" "}
            {
              {
                requested: t(
                  "Awaiting confirmation",
                  "உறுதிக்காகக் காத்திருக்கிறது",
                ),
                confirmed: t("Confirmed", "உறுதி செய்யப்பட்டது"),
                preparing: t("Preparing", "தயாராகிறது"),
                ready: t("Preparing", "தயாராகிறது"),
                dispatched: t(
                  "Out for delivery",
                  "விநியோகத்திற்கு புறப்பட்டது",
                ),
                delivered: t("Delivered", "விநியோகிக்கப்பட்டது"),
                cancelled: t("Cancelled", "ரத்து செய்யப்பட்டது"),
              }[entry.status || "requested"]
            }
          </p>
        )}
        {isOrder && entry.apiId && (
          <p>
            {entry.paymentStatus === "PAID"
              ? entry.testPayment
                ? t("Test payment complete", "சோதனைப் பணம் செலுத்தப்பட்டது")
                : t("Paid", "பணம் செலுத்தப்பட்டது")
              : entry.paymentStatus === "REFUNDED"
                ? t("Refunded", "பணம் திரும்ப வழங்கப்பட்டது")
                : entry.status === "cancelled"
                  ? t("Cancelled", "ரத்து செய்யப்பட்டது")
                  : entry.paymentStatus === "FAILED"
                    ? t("Payment failed", "பணம் செலுத்த முடியவில்லை")
                    : entry.paymentProvider
                      ? t(
                          "Payment pending",
                          "பணம் செலுத்துதல் நிலுவையில் உள்ளது",
                        )
                      : t("Unpaid", "பணம் செலுத்தப்படவில்லை")}
          </p>
        )}
      </div>
      <div className="history-actions">
        {isOrder && listing && me.id === entry.customer && (
          <Link
            to={
              "/checkout/" +
              listing.id +
              "?qty=" +
              Math.max(listing.minimum ?? 1, Math.min(entry.qty, listing.stock))
            }
          >
            {t("Buy again", "மீண்டும் வாங்குக")}
          </Link>
        )}
        {bulk && (
          <Link to={"/crop/" + entry.listing}>
            {t("View crop and contact", "பயிர் மற்றும் தொடர்பு விவரங்கள்")}
          </Link>
        )}
        {isOrder && (
          <Link to={"/order/" + entry.id}>
            {me.role === "customer" &&
            entry.apiId &&
            (entry.status === "confirmed" || entry.status === "ready") &&
            entry.paymentStatus !== "PAID" &&
            entry.paymentStatus !== "REFUNDED"
              ? t("View order and pay", "ஆர்டரைப் பார்த்துப் பணம் செலுத்தவும்")
              : t("View order", "ஆர்டரைப் பார்க்க")}
          </Link>
        )}
        {other.banned ? (
          <small>
            {t("Account banned here", "கணக்கு இங்கே தடைசெய்யப்பட்டது")}
          </small>
        ) : (
          <Link to={"/report/" + entry.id}>
            <Flag size={14} />
            {t("Report", "புகார்")}
          </Link>
        )}
      </div>
    </article>
  );
}
function StockControls({
  listing,
  farmer,
}: {
  listing: Listing;
  farmer: string;
}) {
  const { t } = useMarket(),
    action = useAction();
  return (
    <div className="form-stack">
      <form
        className="two-fields"
        onSubmit={(e) => {
          e.preventDefault();
          const stock = Number(new FormData(e.currentTarget).get("stock"));
          void action.run(() =>
            updateAvailability(farmer, listing.id, { stock }),
          );
        }}
      >
        <input
          key={listing.stock}
          name="stock"
          type="number"
          className="form-control"
          min="0"
          max="100000"
          step="1"
          required
          defaultValue={listing.stock}
          aria-label={t("Available stock in kg", "இருப்பு கிலோவில்")}
        />
        <button className="btn btn-outline" disabled={action.busy}>
          {t("Update stock", "இருப்பைப் புதுப்பிக்க")}
        </button>
      </form>
      <div>
        <button
          className="btn btn-outline"
          disabled={action.busy}
          onClick={() =>
            void action.run(() =>
              updateAvailability(farmer, listing.id, { stock: 0 }),
            )
          }
        >
          {t("Mark sold out", "இருப்பு தீர்ந்தது")}
        </button>{" "}
        <button
          className="btn btn-outline"
          disabled={action.busy}
          onClick={() =>
            void action.run(() =>
              updateAvailability(farmer, listing.id, {
                paused: !listing.paused,
              }),
            )
          }
        >
          {listing.paused
            ? t("Resume listing", "பதிவை மீண்டும் காட்டுக")
            : t("Pause listing", "பதிவை மறைக்க")}
        </button>
      </div>
      <ErrorLine message={action.error} />
    </div>
  );
}
export function FarmerDashboard() {
  return (
    <Gate role="farmer">
      <FarmerDashboardContent />
    </Gate>
  );
}
function FarmerDashboardContent() {
  const { account, data, lang, t } = useMarket();
  const me = account!;
  const mine = data.listings.filter((item) => item.owner === me.id);
  const orders = data.activity.filter(
    (item) => item.farmer === me.id && item.kind === "order",
  );
  const enquiries = data.activity.filter(
    (item) =>
      item.farmer === me.id &&
      (item.kind === "call" ||
        item.kind === "bulk" ||
        (item.kind === "offer" && item.offerStatus === "PENDING")),
  );
  const recent = data.activity
    .filter((item) => item.farmer === me.id)
    .sort(
      (a, b) =>
        Number(b.offerStatus === "PENDING") -
          Number(a.offerStatus === "PENDING") || b.created - a.created,
    )
    .slice(0, 4);
  const active = mine.filter((item) => !item.paused && item.stock > 0).length;
  const stock = mine.reduce((sum, item) => sum + item.stock, 0);
  return (
    <div className="page-width inner-page farmer-dashboard">
      <section className="farmer-welcome">
        <div>
          <p className="kicker">{t("Farmer portal", "விவசாயி தளம்")}</p>
          <h1>
            {t(
              "Welcome back, " + personName(me, lang),
              "மீண்டும் வரவேற்கிறோம், " + personName(me, lang),
            )}
          </h1>
          <p>
            {t(
              "Manage your produce, stock and buyer requests in one place.",
              "உங்கள் விளைபொருட்கள், இருப்பு மற்றும் வாங்குபவர் கோரிக்கைகளை ஒரே இடத்தில் நிர்வகிக்கவும்.",
            )}
          </p>
        </div>
        <Link className="btn btn-green" to="/sell">
          <Plus size={17} />
          {t("Add produce", "விளைபொருள் சேர்க்க")}
        </Link>
      </section>
      <section
        className="farmer-metrics"
        aria-label={t("Farm overview", "பண்ணைச் சுருக்கம்")}
      >
        <article className="farmer-metric">
          <span className="metric-icon">
            <Sprout size={20} />
          </span>
          <div>
            <small>{t("Active listings", "செயலில் உள்ள பதிவுகள்")}</small>
            <strong>{active}</strong>
          </div>
        </article>
        <article className="farmer-metric">
          <span className="metric-icon">
            <ShoppingBag size={20} />
          </span>
          <div>
            <small>{t("New orders", "புதிய ஆர்டர்கள்")}</small>
            <strong>
              {orders.filter((item) => item.status === "requested").length}
            </strong>
          </div>
        </article>
        <article className="farmer-metric">
          <span className="metric-icon">
            <Package size={20} />
          </span>
          <div>
            <small>{t("Available stock", "கிடைக்கும் இருப்பு")}</small>
            <strong>
              {stock} <small>{t("kg", "கிலோ")}</small>
            </strong>
          </div>
        </article>
        <article className="farmer-metric">
          <span className="metric-icon">
            <Phone size={20} />
          </span>
          <div>
            <small>{t("Buyer enquiries", "வாங்குபவர் விசாரணைகள்")}</small>
            <strong>{enquiries.length}</strong>
          </div>
        </article>
      </section>
      <section className="account-section farmer-section">
        <div className="section-head">
          <div>
            <h2>{t("Your produce", "உங்கள் விளைபொருட்கள்")}</h2>
            <p className="subtext">
              {t(
                "Check prices and available stock.",
                "விலை மற்றும் இருப்பைச் சரிபார்க்கவும்.",
              )}
            </p>
          </div>
          <Link className="farmer-text-link" to="/activity">
            {t("Manage listings", "பதிவுகளை நிர்வகிக்க")}{" "}
            <ArrowRight size={15} />
          </Link>
        </div>
        {mine.length ? (
          <div className="farmer-list-preview">
            {mine.slice(0, 4).map((item) => (
              <article className="farmer-list-card" key={item.id}>
                <img
                  src={item.photo || imageFor(item.crop)}
                  alt=""
                  width="88"
                  height="76"
                />
                <div className="farmer-list-info">
                  <strong>{crops[item.crop].name[lang]}</strong>
                  <span>
                    {money(item.price)}/{t("kg", "கிலோ")}
                  </span>
                  <small>
                    {item.stock} {t("kg available", "கிலோ கிடைக்கும்")} ·{" "}
                    {item.paused
                      ? t("Paused", "இடைநிறுத்தப்பட்டது")
                      : item.stock > 0
                        ? t("Listed", "பட்டியலிடப்பட்டது")
                        : t("Sold out", "விற்றுத் தீர்ந்தது")}
                  </small>
                </div>
                <Link
                  className="icon-btn"
                  aria-label={
                    t("Edit listing", "பதிவைத் திருத்துக") +
                    " " +
                    crops[item.crop].name[lang]
                  }
                  to={"/sell/" + item.id}
                >
                  <Pencil size={17} />
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <Empty>
            {t(
              "No produce listed yet. Add your first crop to get started.",
              "இன்னும் விளைபொருள் இல்லை. தொடங்க முதல் பயிரைச் சேர்க்கவும்.",
            )}{" "}
            <Link className="btn btn-green" to="/sell">
              <Plus size={16} />
              {t("Add produce", "விளைபொருள் சேர்க்க")}
            </Link>
          </Empty>
        )}
      </section>
      <section className="account-section farmer-section">
        <div className="section-head">
          <div>
            <h2>{t("Buyer activity", "வாங்குபவர் செயல்பாடுகள்")}</h2>
            <p className="subtext">
              {t(
                "Recent orders and contact requests.",
                "சமீபத்திய ஆர்டர்கள் மற்றும் தொடர்புக் கோரிக்கைகள்.",
              )}
            </p>
          </div>
          <Link className="farmer-text-link" to="/activity">
            {t("View all activity", "அனைத்து செயல்பாடுகளையும் பார்க்க")}{" "}
            <ArrowRight size={15} />
          </Link>
        </div>
        {recent.length ? (
          <div className="history-list">
            {recent.map((entry) => (
              <ActivityRow key={entry.id} entry={entry} me={me} />
            ))}
          </div>
        ) : (
          <Empty>
            {t(
              "Buyer orders and enquiries will appear here.",
              "வாங்குபவர்களின் ஆர்டர்களும் விசாரணைகளும் இங்கே தோன்றும்.",
            )}
          </Empty>
        )}
      </section>
      <section className="farmer-tip">
        <Sprout size={20} />
        <p>
          <strong>
            {t(
              "Keep your listing up to date.",
              "உங்கள் பதிவைத் தொடர்ந்து புதுப்பிக்கவும்.",
            )}
          </strong>{" "}
          {t(
            "Update stock when it changes so buyers know what is available.",
            "இருப்பு மாறும்போது புதுப்பிக்கவும்; வாங்குபவர்களுக்கு கிடைக்கும் அளவு தெரியும்.",
          )}
        </p>
        <Link to="/activity">
          {t("Update stock", "இருப்பைப் புதுப்பிக்க")} <ArrowRight size={15} />
        </Link>
      </section>
    </div>
  );
}
export function ActivityPage() {
  return (
    <Gate>
      <AccountPage />
    </Gate>
  );
}
function AccountPage() {
  const { account, data, t, lang } = useMarket();
  const me = account!,
    mine = data.listings.filter((l) => l.owner === me.id),
    entries = data.activity.filter(
      (e) => e.farmer === me.id || e.customer === me.id,
    );
  return (
    <div className="page-width inner-page">
      <Back />
      <div className="account-heading">
        <div>
          <p className="kicker">
            {me.role === "farmer"
              ? t("Farmer account", "விவசாயி கணக்கு")
              : t("Customer account", "வாடிக்கையாளர் கணக்கு")}
          </p>
          <h1>{personName(me, lang)}</h1>
          <small className="subtext account-id">
            {t("Account ID", "கணக்கு எண்")} · {me.id}
          </small>
        </div>
      </div>
      {me.role === "farmer" && (
        <>
          <ContactSettings farmer={me} />
          <section className="account-section">
            <div className="section-head">
              <h2>{t("My listings", "என் விளைபொருட்கள்")}</h2>
              <Link className="btn btn-green" to="/sell">
                <Plus size={16} />
                {t("Add listing", "புதிய பதிவு")}
              </Link>
            </div>
            {mine.length ? (
              <div className="my-listings">
                {mine.map((l) => (
                  <div key={l.id}>
                    <article className="my-listing">
                      <img
                        src={l.photo || imageFor(l.crop)}
                        alt=""
                        width="64"
                        height="58"
                      />
                      <div>
                        <Link to={"/crop/" + l.id}>
                          {crops[l.crop].name[lang]}
                        </Link>
                        <small>
                          {money(l.price)}/{t("kg", "கிலோ")} · {l.stock}{" "}
                          {t("kg left", "கிலோ இருப்பு")}
                        </small>
                      </div>
                      <Link
                        className="icon-btn"
                        aria-label={
                          t("Edit", "திருத்துக") +
                          " " +
                          crops[l.crop].name[lang]
                        }
                        to={"/sell/" + l.id}
                      >
                        <Pencil size={16} />
                      </Link>
                    </article>
                    <StockControls listing={l} farmer={me.id} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty>
                {t(
                  "Add your first dry crop to the market.",
                  "உங்கள் முதல் விளைபொருளைச் சந்தையில் சேர்க்கவும்.",
                )}
              </Empty>
            )}
          </section>
        </>
      )}
      {me.role === "customer" && <CustomerCart />}
      <section className="account-section">
        <div className="section-head">
          <h2>
            {t(
              "Orders, offers and contacts",
              "ஆர்டர்கள், விலைகள் மற்றும் தொடர்புகள்",
            )}
          </h2>
        </div>
        {entries.length ? (
          <div className="history-list">
            {entries.map((entry) => (
              <ActivityRow key={entry.id} entry={entry} me={me} />
            ))}
          </div>
        ) : (
          <Empty>
            {t(
              "Your delivery orders and call requests will appear here.",
              "விநியோக ஆர்டர்களும் அழைப்புக் கோரிக்கைகளும் இங்கே தோன்றும்.",
            )}{" "}
            <Link to="/market">
              {t("Browse produce", "விளைபொருட்களைப் பார்க்க")}
            </Link>
          </Empty>
        )}
      </section>
    </div>
  );
}
export function CartPage() {
  const { t } = useMarket();
  return (
    <Gate role="customer">
      <div className="page-width inner-page">
        <Back to="/activity">{t("My account", "என் கணக்கு")}</Back>
        <CustomerCart full />
      </div>
    </Gate>
  );
}
function CustomerCart({ full = false }: { full?: boolean }) {
  const { account, data, lang, t } = useMarket(),
    action = useAction();
  const navigate = useNavigate();
  const me = account!,
    [delivery, setDelivery] = useState({ address: "", phone: me.phone || "" }),
    [placed, setPlaced] = useState(0);
  const cart = data.carts?.[me.id] || [];
  const lines = cart
    .map((line) => ({
      line,
      listing: data.listings.find((item) => item.id === line.listingId),
    }))
    .filter((row) => row.listing) as Array<{
    line: { listingId: string; qty: number };
    listing: Listing;
  }>;
  const unavailable = cart.filter(
    (line) => !lines.some((row) => row.line.listingId === line.listingId),
  );
  const total = lines.reduce(
    (sum, row) => sum + row.line.qty * row.listing.price,
    0,
  );
  const minDate = new Date();
  minDate.setMinutes(minDate.getMinutes() - minDate.getTimezoneOffset());
  async function checkout() {
    const ids = await placeCartOrders(me.id, Date.now() + 86400000, delivery);
    if (ids.length === 1) {
      navigate("/order/" + ids[0]);
      return;
    }
    setPlaced(ids.length);
    setDelivery({ address: "", phone: me.phone || "" });
  }
  return (
    <section
      className={
        full
          ? "account-section cart-section cart-full"
          : "account-section cart-section"
      }
      id="customer-cart"
    >
      <div className="section-head">
        <div>
          <h2>
            <ShoppingCart size={21} /> {t("My cart", "என் கூடை")}
          </h2>
          <p className="subtext">
            {t(
              "Review items, quantities and delivery total.",
              "பொருட்கள், அளவு மற்றும் விநியோகத் தொகையைச் சரிபார்க்கவும்.",
            )}
          </p>
        </div>
        {!full && (
          <Link className="farmer-text-link" to="/cart">
            {t("Cart details", "கூடை விவரங்கள்")} <ArrowRight size={15} />
          </Link>
        )}
      </div>
      {placed > 0 && (
        <p className="soft-note" role="status">
          {t(
            placed === 1
              ? "Delivery order placed."
              : placed + " delivery orders placed.",
            placed === 1
              ? "விநியோக ஆர்டர் அனுப்பப்பட்டது."
              : placed + " விநியோக ஆர்டர்கள் அனுப்பப்பட்டன.",
          )}{" "}
          <Link to="/activity">{t("View orders", "ஆர்டர்களைப் பார்க்க")}</Link>
        </p>
      )}
      {unavailable.map((line) => (
        <p key={line.listingId} className="soft-note">
          {t(
            "A cart item is unavailable.",
            "கூடையில் உள்ள ஒரு பொருள் கிடைக்கவில்லை.",
          )}{" "}
          <button
            className="link-btn"
            disabled={action.busy}
            onClick={() =>
              void action.run(() => removeFromCart(me.id, line.listingId))
            }
          >
            {t("Remove", "நீக்குக")}
          </button>
        </p>
      ))}
      {lines.length ? (
        <>
          <div className="cart-lines">
            {lines.map(({ line, listing }) => {
              const farmer = data.accounts.find(
                (person) => person.id === listing.owner,
              );
              return (
                <article className="cart-line" key={listing.id}>
                  <img
                    src={listing.photo || imageFor(listing.crop)}
                    alt=""
                    width="82"
                    height="72"
                  />
                  <div className="cart-line-main">
                    <Link to={"/crop/" + listing.id}>
                      <strong>{crops[listing.crop].name[lang]}</strong>
                    </Link>
                    <small>
                      {farmer
                        ? personName(farmer, lang)
                        : t("Farmer", "விவசாயி")}{" "}
                      · {locationLabel(listing.place, lang)}
                    </small>
                    <span>
                      {money(listing.price)} / {t("kg", "கிலோ")}
                    </span>
                  </div>
                  <div className="cart-line-controls">
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label={t("Decrease quantity", "அளவைக் குறைக்க")}
                        disabled={
                          action.busy || line.qty <= (listing.minimum ?? 1)
                        }
                        onClick={() =>
                          void action.run(() =>
                            setCartQuantity(me.id, listing.id, line.qty - 1),
                          )
                        }
                      >
                        <Minus size={15} />
                      </button>
                      <span>{line.qty}</span>
                      <button
                        type="button"
                        aria-label={t("Increase quantity", "அளவை அதிகரிக்க")}
                        disabled={action.busy || line.qty >= listing.stock}
                        onClick={() =>
                          void action.run(() =>
                            setCartQuantity(me.id, listing.id, line.qty + 1),
                          )
                        }
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                    <strong>{money(line.qty * listing.price)}</strong>
                    <button
                      type="button"
                      className="link-btn cart-remove"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(() => removeFromCart(me.id, listing.id))
                      }
                    >
                      <Trash2 size={15} />
                      {t("Remove", "நீக்குக")}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="cart-total">
            <span>{t("Cart total", "கூடை மொத்தம்")}</span>
            <strong>{money(total)}</strong>
          </div>
          <form
            className="cart-checkout form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(checkout);
            }}
          >
            <DeliveryFields value={delivery} onChange={setDelivery} />
            <p className="field-note">
              {t(
                "Each item has its own delivery order. The farmer transports the goods to your address.",
                "ஒவ்வொரு பொருளுக்கும் தனி விநியோக ஆர்டர் உருவாகும். விவசாயி உங்கள் முகவரிக்கு கொண்டு வருவார்.",
              )}
            </p>
            <ErrorLine message={action.error} />
            <button
              className="btn btn-green"
              disabled={action.busy || !lines.length || !!unavailable.length}
            >
              {t(
                "Order all items for delivery",
                "அனைத்தையும் விநியோகத்திற்கு ஆர்டர் செய்க",
              )}
            </button>
          </form>
        </>
      ) : (
        <Empty>
          {t(
            "Your cart is empty. Browse the market and add produce to your cart.",
            "கூடை காலியாக உள்ளது. சந்தையில் விளைபொருட்களைத் தேர்ந்தெடுத்து கூடையில் சேர்க்கவும்.",
          )}{" "}
          <Link className="btn btn-green" to="/market">
            {t("Browse market", "சந்தையைப் பார்க்க")}
          </Link>
        </Empty>
      )}
    </section>
  );
}
export function ReportPage() {
  return (
    <Gate>
      <ReportForm />
    </Gate>
  );
}
function ReportForm() {
  const { id } = useParams(),
    { account, data, t, lang } = useMarket(),
    nav = useNavigate(),
    action = useAction();
  const [note, setNote] = useState(""),
    [confirm, setConfirm] = useState(false),
    [done, setDone] = useState(false);
  const entry = data.activity.find(
    (e) =>
      e.id === id && (e.customer === account?.id || e.farmer === account?.id),
  );
  if (!entry) return <Missing />;
  const other = data.accounts.find(
    (a) =>
      a.id === (entry.customer === account?.id ? entry.farmer : entry.customer),
  )!;
  return (
    <div className="page-width inner-page">
      <Back to="/activity">{t("My activity", "என் செயல்பாடுகள்")}</Back>
      <div className="compact-panel">
        <Flag size={28} />
        <h1>
          {done
            ? t("Report saved", "புகார் சேமிக்கப்பட்டது")
            : t("Report abusive behaviour", "தவறான நடத்தை குறித்த புகார்")}
        </h1>
        <p>
          {personName(other, lang)} ·{" "}
          <span className="account-id">{other.id}</span>
        </p>
        {other.banned || done ? (
          <>
            <p className="soft-note">
              {t(
                "This account is banned from this browser’s market.",
                "இந்த உலாவியின் சந்தையில் இந்தக் கணக்கு தடைசெய்யப்பட்டுள்ளது.",
              )}
            </p>
            <button className="btn btn-green" onClick={() => nav("/activity")}>
              {t("Return to activity", "செயல்பாடுகளுக்குத் திரும்புக")}
            </button>
          </>
        ) : (
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (confirm)
                void action.run(async () => {
                  await fileReport(account!.id, entry.id, note);
                  setDone(true);
                });
            }}
          >
            <label>
              {t("What happened?", "என்ன நடந்தது?")}
              <textarea
                className="form-control"
                rows={4}
                minLength={5}
                maxLength={500}
                onInvalid={(e) =>
                  e.currentTarget.setCustomValidity(
                    t(
                      "Enter at least 5 characters.",
                      "குறைந்தது 5 எழுத்துகளை உள்ளிடவும்.",
                    ),
                  )
                }
                required
                value={note}
                onChange={(e) => {
                  e.target.setCustomValidity("");
                  setNote(e.target.value);
                }}
              />
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                required
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              />
              {t(
                "I confirm this report. Submitting it bans this account in this browser’s preview.",
                "இந்தப் புகாரை உறுதிப்படுத்துகிறேன். சமர்ப்பித்தால் இந்த உலாவியின் முன்னோட்டத்தில் இந்தக் கணக்கு தடைசெய்யப்படும்.",
              )}
            </label>
            <ErrorLine message={action.error} />
            <button
              className="btn btn-danger"
              disabled={action.busy || !confirm}
            >
              {t(
                "Submit report and ban account",
                "புகாரளித்துக் கணக்கைத் தடைசெய்க",
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
