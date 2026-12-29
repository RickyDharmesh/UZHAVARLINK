import { DeliveryFields } from "./DeliveryFields";
import { riceVarietyName } from "./riceVarieties";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Leaf,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Sprout,
  UserRound,
} from "lucide-react";
import { categories, crops, historyName, imageFor } from "./catalog";
import { addToCart, advancePickup, transact, visible } from "./store";
import { submitOffer } from "./api";
import { OrderPayment } from "./OrderPayment";
import {
  Back,
  Empty,
  ErrorLine,
  Gate,
  locationLabel,
  money,
  personName,
  useAction,
  useLoginUrl,
  useMarket,
} from "./ui";

export function CropPage() {
  const { id } = useParams(),
    { data, account, lang, t } = useMarket();
  const item = data.listings.find((l) => l.id === id && visible(data, l));
  const loginUrl = useLoginUrl(),
    navigate = useNavigate(),
    action = useAction();
  const [qty, setQty] = useState(String(item?.minimum ?? 1)),
    [contact, setContact] = useState(false),
    [logged, setLogged] = useState(false),
    [added, setAdded] = useState(false);
  if (!item) return <Missing />;
  const crop = crops[item.crop],
    farmer = data.accounts.find((a) => a.id === item.owner)!,
    signed = !!account && !account.banned;
  const canBuy = signed && account?.role === "customer";
  const amount = Number(qty),
    validQty = Number.isInteger(amount) && amount >= (item.minimum ?? 1) && amount <= item.stock;
  function buy(e: FormEvent) {
    e.preventDefault();
    const to = "/checkout/" + item!.id + "?qty=" + amount;
    if (validQty)
      navigate(canBuy ? to : "/login?next=" + encodeURIComponent(to));
  }
  async function addCartItem() {
    if (!account || account.role !== "customer") {
      navigate("/login?next=" + encodeURIComponent("/crop/" + item!.id));
      return;
    }
    await addToCart(account.id, item!.id, amount);
    setAdded(true);
  }
  async function beginCall() {
    if (!account) return;
    await transact(
      account.id,
      item!.id,
      "call",
      0,
      item!.price,
      farmer.contact || "",
    );
    setLogged(true);
    if (farmer.contact) window.location.href = "tel:+91" + farmer.contact;
  }
  return (
    <div className="page-width inner-page">
      <Back />
      <div className="crop-layout">
        <div className="crop-visual">
          <img
            src={item.photo || imageFor(item.crop)}
            alt={crop.name[lang]}
            width="448"
            height="336"
          />
          <div className="prep-note">
            <Leaf size={20} />
            <div>
              <h2>{t("Crop use", "பயிரின் பயன்பாடு")}</h2>
              <p>{crop.prep[lang]}</p>
            </div>
          </div>
        </div>
        <section className="crop-info">
          <p className="kicker">{categories[crop.category][lang]}</p>
          <h1>{crop.name[lang]}</h1>
          <p className="loc">
            <MapPin size={16} />
            {locationLabel(item.place, lang)} {item.pin}
          </p>
          <p className="detail-price">
            {money(item.price)} <small>/ {t("kg", "கிலோ")}</small>
          </p>
          <p className="subtext">
            {item.stock} {t("kg available", "கிலோ இருப்பு")}
            {item.minimum && item.minimum > 1 && (
              <> · {t("Minimum", "குறைந்தபட்சம்")} {item.minimum} {t("kg", "கிலோ")}</>
            )}
          </p>
          <dl className="facts">
            {item.variety && (
              <div>
                <dt>{t("Variety", "பயிர் வகை")}</dt>
                <dd>{item.crop === "paddy" ? riceVarietyName(item.variety, lang) : item.variety}</dd>
              </div>
            )}
            {item.grade && (
              <div>
                <dt>{t("Cleaning or grade", "சுத்தம் அல்லது தரம்")}</dt>
                <dd>{item.grade}</dd>
              </div>
            )}
          </dl>
          {(!signed || canBuy) && (
            <Link
              className="btn btn-outline"
              to={
                canBuy
                  ? "/checkout/" + item.id + "?bulk=1"
                  : "/login?next=" +
                    encodeURIComponent("/checkout/" + item.id + "?bulk=1")
              }
            >
              {t("Request a bulk purchase", "மொத்தக் கொள்முதல் கோரிக்கை")}
            </Link>
          )}
          {!!item.stock && (!signed || canBuy) && (
            <form className="buy-row" onSubmit={buy}>
              <label>
                {t("Quantity (kg)", "அளவு (கிலோ)")}
                <span className="stepper">
                  <button
                    type="button"
                    disabled={amount <= (item.minimum ?? 1)}
                    aria-label={t("Decrease quantity", "அளவைக் குறைக்க")}
                    onClick={() => setQty(String(Math.max(item.minimum ?? 1, amount - 1)))}
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    type="number"
                    min={item.minimum ?? 1}
                    max={item.stock}
                    step="1"
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={amount >= item.stock}
                    aria-label={t("Increase quantity", "அளவை அதிகரிக்க")}
                    onClick={() =>
                      setQty(String(Math.min(item.stock, amount + 1)))
                    }
                  >
                    <Plus size={15} />
                  </button>
                </span>
              </label>
              <div className="buy-actions">
                <button className="btn btn-green" disabled={!validQty}>
                  <ShoppingBag size={18} />
                  {t("Buy now", "இப்போது வாங்குக")}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={!validQty || action.busy}
                  onClick={() => void action.run(addCartItem)}
                >
                  <ShoppingBag size={18} />
                  {t("Add to cart", "கூடையில் சேர்க்க")}
                </button>
                {canBuy && item.apiId && account?.backendId && (
                  <Link className="btn btn-outline" to={"/checkout/" + item.id + "?offer=1&qty=" + (validQty ? amount : item.minimum ?? 1)}>
                    {t("Make an offer", "விலை முன்மொழியுங்கள்")}
                  </Link>
                )}
              </div>
            </form>
          )}
          {added && (
            <p className="soft-note" role="status">
              {t("Added to your cart.", "உங்கள் கூடையில் சேர்க்கப்பட்டது.")}{" "}
              <Link to="/cart">{t("View cart", "கூடையைப் பார்க்க")}</Link>
            </p>
          )}
          <ErrorLine message={action.error} />
          {!item.stock && (
            <p className="soft-note">{t("Sold out", "இருப்பு இல்லை")}</p>
          )}
          {signed && account?.id === farmer.id && (
            <Link to={"/sell/" + item.id} className="btn btn-outline">
              {t("Edit your listing", "உங்கள் பதிவைத் திருத்துக")}
            </Link>
          )}
          <div className="farmer-panel">
            <div className="grower-head">
              <span className="farmer-icon">
                <Sprout size={24} />
              </span>
              <div>
                <small>{t("Your farmer", "உங்கள் விவசாயி")}</small>
                <strong>{personName(farmer, lang)}</strong>
              </div>
            </div>
            {!signed ? (
              <Link to={loginUrl} className="btn btn-outline">
                <Phone size={16} />
                {t("Log in to call the farmer", "விவசாயியை அழைக்க உள்நுழைக")}
              </Link>
            ) : canBuy ? (
              <>
                {farmer.contact ? (
                  <p className="number">+91 {farmer.contact}</p>
                ) : (
                  <p className="field-note">
                    {farmer.demo
                      ? t(
                          "Sample farmer. A practice call lets you try both sides without dialing a number.",
                          "மாதிரி விவசாயி. பயிற்சி அழைப்பில் எண் அழைக்கப்படாது. இரு தரப்பின் செயலையும் பார்க்கலாம்.",
                        )
                      : t(
                          "This farmer has not shared a phone number yet.",
                          "இந்த விவசாயி இன்னும் தொடர்பு எண்ணைப் பகிரவில்லை.",
                        )}
                  </p>
                )}
                {(farmer.contact || farmer.demo) && !contact && (
                  <button
                    className="btn btn-outline"
                    onClick={() => setContact(true)}
                  >
                    <Phone size={16} />
                    {farmer.contact
                      ? t("Negotiate by phone", "அழைத்து விலை பேசுக")
                      : t("Try a practice call", "பயிற்சி அழைப்பை முயல்க")}
                  </button>
                )}
                {contact && !logged && (
                  <div className="contact-confirm">
                    <p>
                      {t(
                        "Your name and account ID will appear in the farmer’s contact history. Either person can report abusive language.",
                        "உங்கள் பெயரும் கணக்கு எண்ணும் விவசாயியின் தொடர்புப் பட்டியலில் தெரியும். தவறான பேச்சைப் பற்றி இருவரும் புகாரளிக்கலாம்.",
                      )}
                    </p>
                    <button
                      className="btn btn-green"
                      disabled={action.busy}
                      onClick={() => void action.run(beginCall)}
                    >
                      <Phone size={16} />
                      {farmer.contact
                        ? t("Open dialer", "அழைப்பைத் தொடங்குக")
                        : t(
                            "Record practice contact",
                            "பயிற்சித் தொடர்பைப் பதிவு செய்க",
                          )}
                    </button>{" "}
                    <button
                      className="link-btn"
                      onClick={() => setContact(false)}
                    >
                      {t("Cancel", "ரத்து")}
                    </button>
                  </div>
                )}
                {logged && (
                  <p className="soft-note" role="status">
                    {t(
                      "Contact added to your activity.",
                      "உங்கள் செயல்பாட்டில் தொடர்பு சேர்க்கப்பட்டது.",
                    )}{" "}
                    {farmer.contact && (
                      <a href={"tel:+91" + farmer.contact}>
                        {t("Dial number", "எண்ணை அழைக்க")} ·{" "}
                      </a>
                    )}
                    <Link to="/activity">
                      {t("View activity or report", "செயல்பாடு / புகார்")}
                    </Link>
                  </p>
                )}
                <ErrorLine message={action.error} />
              </>
            ) : (
              farmer.contact && <p className="number">+91 {farmer.contact}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
export function Missing() {
  const { t } = useMarket();
  return (
    <div className="page-width inner-page">
      <Back />
      <Empty>
        {t(
          "This page or listing is unavailable.",
          "இந்தப் பக்கம் அல்லது பதிவு கிடைக்கவில்லை.",
        )}{" "}
        <Link to="/market">{t("Browse the market", "சந்தையைப் பார்க்க")}</Link>
      </Empty>
    </div>
  );
}
export function Checkout() {
  return (
    <Gate role="customer">
      <OrderReview />
    </Gate>
  );
}
function OrderReview() {
  const { id } = useParams(),
    { data, account, lang, t } = useMarket(),
    action = useAction(),
    navigate = useNavigate();
  const [quantity, setQuantity] = useState(
    () =>
      new URLSearchParams(window.location.hash.split("?")[1] || "").get(
        "qty",
      ) || "1",
  );
  const bulk = new URLSearchParams(
    window.location.hash.split("?")[1] || "",
  ).has("bulk");
  const [delivery, setDelivery] = useState({address: "", phone: account?.phone || ""});
  const pickup = new Date(Date.now()+86400000).toISOString();
  const [offerPrice, setOfferPrice] = useState("");
  const offer = new URLSearchParams(window.location.hash.split("?")[1] || "").has("offer") && !bulk;
  const item = data.listings.find((l) => l.id === id && visible(data, l));
  if (!item) return <Missing />;
  const crop = crops[item.crop],
    farmer = data.accounts.find((a) => a.id === item.owner)!,
    qty = Number(quantity);
  const valid =
    Number.isInteger(qty) && qty >= (bulk ? 1 : item.minimum ?? 1) && qty <= (bulk ? 100000 : item.stock);
  return (
    <div className="page-width inner-page">
      <Back to={"/crop/" + id}>{crop.name[lang]}</Back>
      <div className="compact-panel">
        <ShoppingBag size={26} />
        <h1>
          {offer
            ? t("Make an offer", "விலை முன்மொழியுங்கள்")
            : bulk
            ? t("Request a bulk purchase", "மொத்தக் கொள்முதல் கோரிக்கை")
            : t("Checkout", "வாங்கும் விவரங்கள்")}
        </h1>
        <div className="mini-item">
          <img
            src={item.photo || imageFor(item.crop)}
            alt=""
            width="80"
            height="68"
          />
          <div>
            <b>{crop.name[lang]}</b>
            <span>
              {money(item.price)} / {t("kg", "கிலோ")}
            </span>
          </div>
        </div>
        <dl className="facts">
          <div>
            <dt>{t("Farmer", "விவசாயி")}</dt>
            <dd>{personName(farmer, lang)}</dd>
          </div>
          <div>
            <dt>{t("Farm location", "பண்ணை அமைந்துள்ள இடம்")}</dt>
            <dd>{locationLabel(item.place, lang)}</dd>
          </div>
        </dl>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(async () => {
              if (offer) {
                if (!item.apiId || !account?.backendId) throw new Error("Market unavailable");
                await submitOffer(item.apiId, qty, Number(offerPrice), "", delivery);
                navigate("/activity", { replace: true });
                return;
              }
              const result = await transact(
                account!.id,
                item.id,
                bulk ? "bulk" : "order",
                qty,
                item.price,
                "",
                new Date(pickup).getTime(),
                delivery,
              );
              navigate(bulk ? "/activity" : "/order/" + result, {
                replace: true,
              });
            });
          }}
        >
          <label>
            {t("Quantity (kg)", "அளவு (கிலோ)")}
            <input
              type="number"
              className="form-control"
              min={bulk ? 1 : item.minimum ?? 1}
              max={bulk ? 100000 : item.stock}
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          {offer && (
            <label>
              {t("Your price (₹ per kg)", "உங்கள் விலை (₹ / கிலோ)")}
              <input type="number" className="form-control" required min="0.01" step="0.01"
                max="100000" value={offerPrice} onChange={e => setOfferPrice(e.target.value)} />
            </label>
          )}
          <DeliveryFields value={delivery} onChange={setDelivery} />
          {!bulk && (
            <div className="total-line">
              <b>{t("Total", "மொத்தம்")}</b>
              <strong>{money(valid ? qty * (offer ? Number(offerPrice) : item.price) : 0)}</strong>
            </div>
          )}
          <p className="soft-note">
            {offer
              ? t("Accepting the offer creates a delivery order at this price.", "விலையை ஏற்றால் இந்த விலையில் விநியோக ஆர்டர் உருவாகும்.")
              : item.apiId
                ? t("The farmer delivers to your address. Pay after order confirmation.", "விவசாயி உங்கள் முகவரிக்கு விநியோகிப்பார். ஆர்டர் உறுதியான பின் பணம் செலுத்தவும்.")
                : t("Preview request. Saved in this browser.", "முன்னோட்டக் கோரிக்கை இந்த உலாவியில் சேமிக்கப்படும்.")}
          </p>
          <ErrorLine message={action.error} />
          <button className="btn btn-green" disabled={action.busy || !valid}>
            {offer ? t("Send offer", "விலையை அனுப்புக") : t("Place order", "ஆர்டர் செய்யவும்")}
          </button>
        </form>
      </div>
    </div>
  );
}
export function Receipt() {
  const { id } = useParams(),
    { data, account, lang, t } = useMarket();
  const action = useAction();
  const order = data.activity.find(
    (a) =>
      a.id === id &&
      a.kind === "order" &&
      (a.customer === account?.id || a.farmer === account?.id),
  );
  if (!account || account.banned)
    return (
      <Gate>
        <></>
      </Gate>
    );
  if (!order) return <Missing />;
  const grower = data.accounts.find((a) => a.id === order.farmer)!,
    buyer = data.accounts.find((a) => a.id === order.customer)!;
  return (
    <div className="page-width inner-page">
      <div className="compact-panel receipt">
        <CheckCircle2 size={40} />
        <h1>{order.apiId ? t("Delivery order", "விநியோக ஆர்டர்") : t("Practice order saved", "பயிற்சி ஆர்டர் சேமிக்கப்பட்டது")}</h1>
        {order.orderNo && <p className="subtext">{order.orderNo}</p>}
        {order.offerId && <p>{t("Agreed price", "ஒப்புக்கொண்ட விலை")}</p>}
        <h2>{historyName(order.crop, lang)}</h2>
        <dl className="facts">
          <div>
            <dt>{t("Farmer", "விவசாயி")}</dt>
            <dd>{personName(grower, lang)}</dd>
          </div>
          <div>
            <dt>{t("Customer", "வாடிக்கையாளர்")}</dt>
            <dd>{personName(buyer, lang)}</dd>
          </div>
          <div>
            <dt>{t("Delivery address", "விநியோக முகவரி")}</dt>
            <dd style={{whiteSpace:"pre-wrap"}}>{order.delivery?.address || t("Address unavailable for this older order", "பழைய ஆர்டரில் முகவரி இல்லை")}</dd>
          </div>
          <div>
            <dt>{t("Customer phone", "வாடிக்கையாளர் கைபேசி")}</dt>
            <dd>{order.delivery?.phone || "—"}</dd>
          </div>
          <div>
            <dt>{t("Quantity", "அளவு")}</dt>
            <dd>
              {order.qty} {t("kg", "கிலோ")} × {money(order.price)}
            </dd>
          </div>
          <div>
            <dt>{t("Total", "மொத்தம்")}</dt>
            <dd>{money(order.total ?? order.qty * order.price)}</dd>
          </div>
        </dl>
        <div className="form-stack">
          <h2>{t("Delivery status", "விநியோக நிலை")}</h2>
          <p role="status">{({
            requested: t("Awaiting farmer confirmation", "விவசாயியின் உறுதிக்காகக் காத்திருக்கிறது"),
            confirmed: t("Order confirmed", "ஆர்டர் உறுதி செய்யப்பட்டது"),
            preparing: t("Preparing goods", "பொருட்கள் தயாராகின்றன"),
            ready: t("Preparing goods", "பொருட்கள் தயாராகின்றன"),
            dispatched: t("Out for delivery", "விநியோகத்திற்கு புறப்பட்டது"),
            delivered: t("Delivered", "விநியோகிக்கப்பட்டது"),
            cancelled: t("Cancelled", "ரத்து செய்யப்பட்டது"),
          })[order.status || "requested"]}</p>
          {account.id === order.farmer && ["requested","confirmed","preparing","ready","dispatched"].includes(order.status || "") && (
            <button className="btn btn-green" disabled={action.busy}
              onClick={() => void action.run(() => advancePickup(account.id, order.id))}>
              {order.status === "requested" ? t("Confirm order", "ஆர்டரை உறுதிசெய்க")
                : order.status === "confirmed" ? t("Start preparing", "தயாரிக்கத் தொடங்குக")
                : order.status === "dispatched" ? t("Mark delivered", "விநியோகிக்கப்பட்டதாகக் குறிக்க")
                : t("Start delivery", "விநியோகத்தைத் தொடங்குக")}
            </button>
          )}
          <ErrorLine message={action.error} />
        </div>
        {order.apiId && <OrderPayment key={order.id} order={order} buyer={account.id === order.customer} />}
        <Link className="btn btn-green" to="/activity">
          <UserRound size={16} />
          {t("My activity", "என் செயல்பாடுகள்")}
        </Link>{" "}
        <Link className="back-link" to="/market">
          <ArrowLeft size={15} />
          {t("Market", "சந்தை")}
        </Link>
      </div>
    </div>
  );
}
