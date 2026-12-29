import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CircleUserRound,
  LogOut,
  Menu,
  ShoppingBag,
  ShoppingCart,
  Store,
  UserRound,
  X,
} from "lucide-react";
import {
  DATA_KEY,
  DEMO_IDS,
  Problem,
  readMarket,
  SESSION_KEY,
  setRemoteMarket,
  type Account,
  type Failure,
  type MarketData,
  type Role,
} from "./store";
import { seedName, seedPlace, type Lang } from "./catalog";
import {
  fetchMarket,
  hasBackendToken,
  clearBackendToken,
} from "./api";

type Translate = (en: string, ta: string) => string;
type State = {
  data: MarketData;
  account?: Account;
  lang: Lang;
  t: Translate;
  setLang: (v: Lang) => void;
  login: (id: string) => void;
  logout: () => void;
  connection: "checking" | "online" | "offline";
};
const Context = createContext<State | null>(null);
export function useMarket() {
  return useContext(Context)!;
}
export function MarketProvider({ children }: { children: ReactNode }) {
  const [lang, setLanguage] = useState<Lang>(() =>
    localStorage.getItem("uzhavar2.lang") === "ta" ? "ta" : "en",
  );
  const [data, setData] = useState(readMarket);
  const [connection, setConnection] = useState<"checking" | "online" | "offline">("checking");
  const [id, setId] = useState(() => sessionStorage.getItem(SESSION_KEY));
  const account = data.accounts.find((a) => a.id === id);
  useEffect(() => {
    if (!account?.uid) return;
    let active = true;
    let stop: (() => void) | undefined;
    const expired = () => {
      if (active) {
        sessionStorage.removeItem(SESSION_KEY);
        setId(null);
      }
    };
    void import("./cloud")
      .then((cloud) => cloud.observeCloudSession(account.uid!, expired))
      .then((unsubscribe) => {
        if (active) stop = unsubscribe;
        else unsubscribe();
      })
      .catch(expired);
    return () => {
      active = false;
      stop?.();
    };
  }, [account?.uid]);
  useEffect(() => {
    let active = true;
    let running = false;
    let refreshAgain = false;
    const backend = !!account?.backendId;
    if (backend && !hasBackendToken()) {
      sessionStorage.removeItem(SESSION_KEY);
      setId(null);
      return;
    }
    if (account && !backend) {
      setRemoteMarket(null);
      setConnection("offline");
      return;
    }
    setConnection("checking");
    async function refreshRemote() {
      if (running) {
        refreshAgain = true;
        return;
      }
      running = true;
      try {
        const market = await fetchMarket(account?.role === "farmer", backend);
        if (active) {
          setRemoteMarket(id, market);
          setConnection("online");
        }
      } catch (error) {
        if (!active) return;
        if (backend && [401, 403].includes((error as { status?: number }).status ?? 0)) {
          clearBackendToken();
          sessionStorage.removeItem(SESSION_KEY);
          setId(null);
        } else setConnection("offline");
      } finally {
        running = false;
        if (active && refreshAgain) {
          refreshAgain = false;
          void refreshRemote();
        }
      }
    }
    void refreshRemote();
    const timer = window.setInterval(refreshRemote, 10000);
    window.addEventListener("market-refresh", refreshRemote);
    window.addEventListener("focus", refreshRemote);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("market-refresh", refreshRemote);
      window.removeEventListener("focus", refreshRemote);
    };
  }, [id, account?.backendId, account?.role]);
  useEffect(() => {
    function update() {
      setData(readMarket());
    }
    function onStorage(e: StorageEvent) {
      if (e.key === DATA_KEY || e.key === null) update();
    }
    window.addEventListener(DATA_KEY, update);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(DATA_KEY, update);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (v: Lang) => {
    localStorage.setItem("uzhavar2.lang", v);
    setLanguage(v);
  };
  const login = (value: string) => {
    sessionStorage.setItem(SESSION_KEY, value);
    setConnection("checking");
    setId(value);
    setRemoteMarket(null);
  };
  const logout = () => {
    clearBackendToken();
    sessionStorage.removeItem(SESSION_KEY);
    setId(null);
    setConnection("checking");
    setRemoteMarket(null);
    if (account?.uid)
      void import("./cloud").then((cloud) => cloud.endCloudSession());
  };
  return (
    <Context.Provider
      value={{
        data,
        account,
        lang,
        t: (en, ta) => (lang === "ta" ? ta : en),
        setLang,
        login,
        logout,
        connection,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function personName(a: Account, lang: Lang) {
  if (a.id === DEMO_IDS.farmer) return seedName[lang];
  if (a.id === DEMO_IDS.customer && lang === "ta") return "அருண்";
  return a.name;
}
export const locationLabel = (s: string, lang: Lang) =>
  s === "Pollachi" ? seedPlace[lang] : s;
export const money = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const safeNext = (next: string | null) =>
  next &&
  /^\/(market|crop|checkout|order|activity|cart|sell|guide)(\/|\?|$)/.test(next)
    ? next
    : "/";
export function useLoginUrl() {
  const where = useLocation();
  return "/login?next=" + encodeURIComponent(where.pathname + where.search);
}

const failures: Record<Failure, [string, string]> = {
  banned: [
    "This account is banned in this preview.",
    "இந்த முன்னோட்டத்தில் இந்தக் கணக்கு தடை செய்யப்பட்டுள்ளது.",
  ],
  signin: ["Sign in to continue.", "தொடர உள்நுழையவும்."],
  role: [
    "This action needs the other account type.",
    "இந்தச் செயலுக்கு உரிய கணக்கு வகையைப் பயன்படுத்தவும்.",
  ],
  stock: [
    "The available quantity changed. Check the stock and choose again.",
    "இருப்பு மாறியுள்ளது. அளவைச் சரிபார்த்து மீண்டும் தேர்ந்தெடுக்கவும்.",
  ],
  price: [
    "The farmer updated the price. Review the new total before confirming.",
    "விவசாயி விலையை மாற்றியுள்ளார். புதிய மொத்தத்தைப் பார்த்து உறுதிப்படுத்தவும்.",
  ],
  invalid: [
    "Check the values you entered and try again.",
    "உள்ளிட்ட விவரங்களைச் சரிபார்த்து மீண்டும் முயலவும்.",
  ],
  missing: [
    "This listing or contact is no longer available.",
    "இந்த விளைபொருள் அல்லது தொடர்பு தற்போது கிடைக்கவில்லை.",
  ],
  duplicate: [
    "An account already uses these details. Choose Log in.",
    "இந்த விவரங்களுக்கு ஏற்கெனவே கணக்கு உள்ளது. உள்நுழையவும்.",
  ],
  credentials: [
    "Check your email and password and try again.",
    "மின்னஞ்சல் மற்றும் கடவுச்சொல்லைச் சரிபார்த்து மீண்டும் முயலவும்.",
  ],
  profile: [
    "Create an account with this number first.",
    "முதலில் இந்த எண்ணைப் பயன்படுத்திப் பதிவு செய்யவும்.",
  ],
  reported: [
    "This account has already been reported and banned here.",
    "இந்தக் கணக்கு ஏற்கெனவே புகாரளிக்கப்பட்டுத் தடை செய்யப்பட்டுள்ளது.",
  ],
  storage: [
    "Your browser could not save this change. Check available storage or use a smaller photo.",
    "மாற்றத்தைச் சேமிக்க முடியவில்லை. சேமிப்பிடத்தைச் சரிபார்க்கவும் அல்லது சிறிய படத்தைப் பயன்படுத்தவும்.",
  ],
  network: [
    "The market service could not be reached. Check the connection and try again.",
    "சேவையை அணுக முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்.",
  ],
};
export function errorText(e: unknown, t: Translate) {
  if (e instanceof Problem) return t(...failures[e.reason]);
  const code =
    typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
  if (code === "INVALID_CREDENTIALS") return t(...failures.credentials);
  if (code === "ALREADY_PAID") return t("This order is already paid.", "இந்த ஆர்டருக்குப் பணம் செலுத்தப்பட்டுள்ளது.");
  if (code === "PAYMENT_PENDING") return t("Payment confirmation is pending. Check the order before paying again.", "பணம் செலுத்தியதற்கான உறுதி நிலுவையில் உள்ளது. மீண்டும் செலுத்தும் முன் ஆர்டரைச் சரிபார்க்கவும்.");
  if (code === "PAYMENT_UNAVAILABLE") return t("Payment is unavailable. Check your order and try again.", "பணம் செலுத்த முடியவில்லை. ஆர்டரைச் சரிபார்த்து மீண்டும் முயலவும்.");
  if (code === "PAYMENT_MISMATCH" || code === "INVALID_PAYMENT_SIGNATURE")
    return t("Payment could not be verified. Check your order before paying again.", "பணப்பரிவர்த்தனையை உறுதி செய்ய முடியவில்லை. மீண்டும் செலுத்தும் முன் ஆர்டரைச் சரிபார்க்கவும்.");
  if (code === "PRICE_CHANGED") return t(...failures.price);
  if (code === "INSUFFICIENT_STOCK") return t(...failures.stock);
  if (code === "MINIMUM_ORDER") return t("Check the minimum order quantity.", "குறைந்தபட்ச ஆர்டர் அளவைச் சரிபார்க்கவும்.");
  if (code === "CART_CHANGED") return t("Your cart changed. Review it and try again.", "உங்கள் கூடை மாறியுள்ளது. சரிபார்த்து மீண்டும் முயலவும்.");
  if (code === "OFFER_STATE_CONFLICT" || code === "NOT_YOUR_TURN" || code === "OFFER_EXPIRED" || code === "PICKUP_EXPIRED")
    return t("This offer is no longer available. Check your activity.", "இந்த விலை முன்மொழிவு இனி கிடைக்காது. உங்கள் செயல்பாடுகளைச் சரிபார்க்கவும்.");
  if (/invalid-verification-code/.test(code))
    return t(
      "That code is incorrect. Check the six digits.",
      "குறியீடு தவறானது. ஆறு இலக்கங்களையும் சரிபார்க்கவும்.",
    );
  if (/code-expired|session-expired/.test(code))
    return t(
      "This code expired. Request a new one.",
      "குறியீடு காலாவதியானது. புதிய குறியீட்டைக் கோரவும்.",
    );
  if (/too-many-requests|quota-exceeded/.test(code))
    return t(
      "The SMS limit was reached. Try again later.",
      "குறுஞ்செய்தி வரம்பை அடைந்துவிட்டது. பிறகு முயலவும்.",
    );
  if (/email-already-in-use/.test(code)) return t(...failures.duplicate);
  if (/invalid-credential|user-not-found|wrong-password/.test(code))
    return t(...failures.credentials);
  if (/auth\//.test(code))
    return t(
      `Firebase sign-in failed (${code}). Check Phone sign-in, SMS region, and API-key settings.`,
      `Firebase உள்நுழைவு தோல்வியடைந்தது (${code}). Phone sign-in, SMS பகுதி மற்றும் API key அமைப்புகளைச் சரிபார்க்கவும்.`,
    );
  return t(...failures.network);
}
export function useAction() {
  const { t } = useMarket();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const locked = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      if (e instanceof Error && "status" in e) window.dispatchEvent(new Event("market-refresh"));
      setError(errorText(e, t));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}
export function ErrorLine({ message }: { message: string }) {
  return message ? (
    <p className="error-line" role="alert">
      {message}
    </p>
  ) : null;
}
export function Brand() {
  return (
    <span className="brand-unit">
      <img
        className="brand-mark"
        src="/uzhavar-mark.svg"
        alt=""
        width="43"
        height="43"
      />
      <span>Uzhavar Link</span>
    </span>
  );
}
export function Frame({ children }: { children: ReactNode }) {
  const { account, data, t, lang, setLang, logout, connection } = useMarket();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const { pathname, search } = useLocation();
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return (
    <>
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("content")?.focus();
        }}
      >
        {t("Skip to content", "உள்ளடக்கத்திற்குச் செல்லவும்")}
      </a>
      <header className="site-head">
        <div className={account ? "page-width head-row signed-in" : "page-width head-row"}>
          <Link to="/" className="brand-link" aria-label="Uzhavar Link">
            <Brand />
          </Link>
          <nav
            aria-label={t("Main menu", "முதன்மைப் பட்டி")}
            className={"main-links" + (menu ? " menu-open" : "")}
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                isActive || pathname === "/market" ? "active" : ""
              }
            >
              <Store size={17} />
              {t("Market", "சந்தை")}
            </NavLink>
            <NavLink to="/guide">
              <BookOpen size={17} />
              {t("Crop guide", "பயிர் வழிகாட்டி")}
            </NavLink>
            <NavLink to="/sell">
              {t("Sell produce", "விளைபொருள் விற்க")}
            </NavLink>
          </nav>
          <div className="head-tools">
            <button
              type="button"
              className="lang-switch"
              lang={lang === "en" ? "ta" : "en"}
              onClick={() => setLang(lang === "en" ? "ta" : "en")}
            >
              {lang === "en" ? "தமிழ்" : "English"}
            </button>
            {account?.role === "customer" && (
              <Link
                className="cart-head-link"
                to="/cart"
                aria-label={t("Cart", "கூடை")}
              >
                <ShoppingCart size={18} />
                <span>
                  {(data.carts?.[account.id] || []).reduce(
                    (sum, line) => sum + line.qty,
                    0,
                  )}
                </span>
              </Link>
            )}
            <Link
              className="btn btn-green account-link"
              to={
                account && !account.banned
                  ? account.role === "farmer"
                    ? "/farmer"
                    : "/activity"
                  : "/login"
              }
            >
              <UserRound size={17} />
              {account && !account.banned
                ? account.role === "farmer"
                  ? t("Farmer portal", "விவசாயி தளம்")
                  : t("My account", "என் கணக்கு")
                : t("Log in", "உள்நுழைக")}
            </Link>
            {account && (
              <button
                type="button"
                className="btn btn-outline logout-button"
                onClick={() => {
                  setMenu(false);
                  logout();
                  navigate("/", { replace: true });
                }}
              >
                <LogOut size={17} aria-hidden="true" />
                {t("Log out", "வெளியேறு")}
              </button>
            )}
            <button
              className="icon-btn mobile-nav"
              type="button"
              aria-label={t("Menu", "பட்டி")}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      {account?.banned && (
        <div className="ban-notice" role="alert">
          {t(...failures.banned)}
        </div>
      )}
      <main id="content" tabIndex={-1}>
        {connection === "checking" && account?.backendId
          ? <p role="status" className="page-width inner-page">{t("Loading your account…", "கணக்கு திறக்கப்படுகிறது…")}</p>
          : children}
      </main>
      <footer>
        <div className="page-width footer-row">
          <Link className="brand-link" to="/">
            <Brand />
          </Link>
          <span>
            {t("Farmer delivery", "விவசாயி விநியோகம்")}
          </span>
          <Link to="/guide">{t("Crop guide", "பயிர் வழிகாட்டி")}</Link>
        </div>
      </footer>
    </>
  );
}
export function Back({
  to = "/",
  children,
}: {
  to?: string;
  children?: ReactNode;
}) {
  const { t } = useMarket();
  return (
    <Link className="back-link" to={to}>
      <ArrowLeft size={16} />
      {children || t("Market", "சந்தை")}
    </Link>
  );
}
export function Gate({ role, children }: { role?: Role; children: ReactNode }) {
  const { account, t } = useMarket(),
    loginUrl = useLoginUrl();
  if (account && !account.banned && (!role || account.role === role))
    return <>{children}</>;
  const needSwitch = account && !account.banned && role;
  const heading = needSwitch
    ? role === "farmer"
      ? t(
          "Use a farmer account to sell produce",
          "விற்க விவசாயி கணக்கைப் பயன்படுத்தவும்",
        )
      : t(
          "Use a customer account to buy or call",
          "வாங்க அல்லது அழைக்க வாடிக்கையாளர் கணக்கைப் பயன்படுத்தவும்",
        )
    : t("Log in to continue", "தொடர உள்நுழையவும்");
  return (
    <div className="page-width inner-page">
      <Back />
      <div className="plain-panel gate">
        <CircleUserRound size={38} />
        <h1>{heading}</h1>
        <Link className="btn btn-green" to={loginUrl}>
          {t("Log in", "உள்நுழைக")}
        </Link>
      </div>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty-box">
      <ShoppingBag size={24} />
      <p>{children}</p>
    </div>
  );
}
export function SearchForm({ initial = "" }: { initial?: string }) {
  const { t } = useMarket(),
    navigate = useNavigate();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const term = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    navigate("/market" + (term ? "?q=" + encodeURIComponent(term) : ""));
  }
  return (
    <form className="search-form" onSubmit={submit} role="search">
      <input required
        name="q"
        type="search"
        aria-label={t(
          "Search crops, villages or PIN codes",
          "பயிர்களைத் தேடுக",
        )}
        placeholder={t(
          "Search millet, groundnuts…",
          "கம்பு, நிலக்கடலை தேடுங்கள்…",
        )}
        defaultValue={initial}
        maxLength={80}
      />
      <button className="btn btn-gold" type="submit">
        {t("Search", "தேடுக")}
      </button>
    </form>
  );
}
