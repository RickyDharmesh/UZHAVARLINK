import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Mail, Phone, Sprout } from "lucide-react";
import type {
  Auth,
  ConfirmationResult,
  RecaptchaVerifier,
} from "firebase/auth";
import * as cloud from "./cloud";
import { backendLogin, backendUserAccount } from "./api";
import { hasNativePhone, phoneCommand } from "./nativePhone";
import {
  isPhone,
  newId,
  normalizePhone,
  passwordHash,
  Problem,
  readMarket,
  writeMarket,
  type Account,
  type Role,
} from "./store";
import { Back, ErrorLine, safeNext, useAction, useMarket } from "./ui";

type Challenge = {
  phone: string;
  expires: number;
  retryAt: number;
  attempts: number;
  proof?: ConfirmationResult;
};
export default function AuthPage({ signup }: { signup: boolean }) {
  const { lang, t, login } = useMarket(),
    nav = useNavigate(),
    [query] = useSearchParams();
  const next = safeNext(query.get("next")),
    suffix = next === "/" ? "" : "?next=" + encodeURIComponent(next);
  const [mode, setMode] = useState<"phone" | "email">("phone"),
    [name, setName] = useState(""),
    [role, setRole] = useState<Role>(
      next.startsWith("/sell") ? "farmer" : "customer",
    );
  const [phone, setPhone] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  const [otp, setOtp] = useState(""),
    [challenge, setChallenge] = useState<Challenge | null>(null),
    [now, setNow] = useState(Date.now);
  const [provider, setProvider] = useState<Auth | null | undefined>(),
    [setupFailed, setSetupFailed] = useState(false),
    [notice, setNotice] = useState("");
  const container = useRef<HTMLDivElement>(null),
    verifier = useRef<RecaptchaVerifier | null>(null);
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const action = useAction(),
    live = hasNativePhone
      ? nativeAvailable
      : !!provider && cloud.canSendSmsHere();
  useEffect(() => {
    if (hasNativePhone)
      void phoneCommand<boolean>("available")
        .then(setNativeAvailable)
        .catch(() => {});
  }, []);
  const seconds = challenge
    ? Math.max(0, Math.ceil((challenge.retryAt - now) / 1000))
    : 0;
  useEffect(() => {
    let active = true;
    void cloud
      .getProvider()
      .then((p) => {
        if (active) setProvider(p);
      })
      .catch(() => {
        if (active) setSetupFailed(true);
      });
    return () => {
      active = false;
      verifier.current?.clear();
      verifier.current = null;
    };
  }, []);
  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);
  function resetChallenge() {
    verifier.current?.clear();
    verifier.current = null;
    setChallenge(null);
    setOtp("");
    setNotice("");
    action.setError("");
  }
  function switchMode(value: "phone" | "email") {
    resetChallenge();
    setMode(value);
    setPassword("");
    setShow(false);
  }
  function succeed(account: Account | string) {
    if (typeof account !== "string" && account.banned)
      throw new Problem("banned");
    const id = typeof account === "string" ? account : account.id;
    login(id);
    const profile = readMarket().accounts.find((a) => a.id === id);
    nav(next === "/" && profile?.role === "farmer" ? "/farmer" : next, {
      replace: true,
    });
  }
  async function send() {
    const mobile = normalizePhone(phone);
    if (!isPhone(mobile) || (signup && !name.trim()))
      throw new Problem("invalid");
    setNotice("");
    if (!live) throw new Problem("network");
    let proof: ConfirmationResult | undefined;
    if (hasNativePhone) {
      const automatic = await phoneCommand<boolean>("send", {
        phone: "+91" + mobile,
        lang,
      });
      if (automatic) {
        await verifyNative(mobile, "");
        return;
      }
    } else {
      if (!provider || !container.current) throw new Problem("network");
      verifier.current?.clear();
      const captcha = cloud.makeVerifier(provider, container.current, lang);
      verifier.current = captcha;
      try {
        proof = await cloud.requestPhone(provider, mobile, captcha);
      } finally {
        captcha.clear();
        verifier.current = null;
      }
    }
    const start = Date.now();
    setNow(start);
    setOtp("");
    setChallenge({
      phone: mobile,
      proof,
      attempts: 0,
      expires: start + 5 * 60000,
      retryAt: start + 30000,
    });
  }
  async function verifyNative(mobile: string, code: string) {
    const user = await phoneCommand<
      Parameters<typeof cloud.acceptNativeIdentity>[0]
    >("verify", { code, phone: "+91" + mobile });
    succeed(
      await cloud.acceptNativeIdentity(
        user,
        signup ? { name: name.trim(), role } : undefined,
      ),
    );
  }
  async function verify() {
    if (!challenge) return;
    if (Date.now() >= challenge.expires || challenge.attempts >= 5) {
      action.setError(
        t(
          "This code expired. Request a new code.",
          "குறியீடு காலாவதியானது. புதிய குறியீட்டைக் கோரவும்.",
        ),
      );
      return;
    }
    setChallenge({ ...challenge, attempts: challenge.attempts + 1 });
    if (hasNativePhone) {
      await verifyNative(challenge.phone, otp);
      return;
    }
    if (!provider || !challenge.proof) throw new Problem("network");
    const { user } = await challenge.proof.confirm(otp);
    succeed(
      await cloud.acceptIdentity(
        provider,
        user,
        signup ? { name: name.trim(), role } : undefined,
      ),
    );
  }
  async function emailSubmit() {
    const address = email.trim().toLowerCase();
    const local = readMarket().accounts.find(
      (a) => !a.uid && a.email === address,
    );
    if (!signup && local) {
      const valid = local.demo
        ? password === "ricky"
        : local.salt &&
          (await passwordHash(password, local.salt)) === local.hash;
      if (!valid) throw new Problem("credentials");
      if (local.demo) {
        const remote = await backendLogin(address, password);
        if (!remote) throw new Problem("network");
        await writeMarket((data) => {
          const account = data.accounts.find((item) => item.id === local.id);
          if (!account) throw new Problem("credentials");
          Object.assign(account, backendUserAccount(remote.user), {
            id: local.id,
            demo: true,
          });
        });
      }
      succeed(local);
      return;
    }
    if (signup && local) throw new Problem("duplicate");
    if (signup && (!name.trim() || password.length < 8))
      throw new Problem("invalid");
    if (provider) {
      if (signup) {
        await cloud.registerEmail(
          provider,
          address,
          password,
          { name: name.trim(), role },
          lang,
        );
      } else {
        const id = await cloud.emailLogin(provider, address, password, lang);
        if (id) {
          succeed(id);
          return;
        }
      }
      setNotice(
        t(
          "Check your email for a verification link, then log in.",
          "மின்னஞ்சலில் வந்த இணைப்பைத் திறந்து உறுதிப்படுத்திய பின் உள்நுழையவும்.",
        ),
      );
      setPassword("");
      return;
    }
    if (setupFailed) throw new Problem("network");
    if (!signup) throw new Problem("credentials");
    const salt = newId("salt"),
      hash = await passwordHash(password, salt);
    const id = await writeMarket((data) => {
      if (data.accounts.some((a) => a.email === address))
        throw new Problem("duplicate");
      const id = newId(role === "farmer" ? "UL-F" : "UL-C");
      data.accounts.push({
        id,
        name: name.trim(),
        role,
        email: address,
        salt,
        hash,
      });
      return id;
    });
    succeed(id);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(mode === "email" ? emailSubmit : challenge ? verify : send);
  }
  const unavailable = provider === undefined && !setupFailed;
  const phoneHelp = live
    ? t(
        "Requesting a code shares this number with Google Firebase for verification. SMS rates may apply.",
        "குறியீட்டைக் கோரும்போது உறுதிப்படுத்த உங்கள் எண் Google Firebase உடன் பகிரப்படும். குறுஞ்செய்திக் கட்டணம் பொருந்தலாம்.",
      )
    : hasNativePhone
      ? t(
          "SMS is unavailable. This Android build needs Firebase configuration.",
          "குறுஞ்செய்தி சேவை கிடைக்கவில்லை. இந்த Android செயலிக்கு Firebase அமைப்பு தேவை.",
        )
      : unavailable
        ? t(
            "Checking SMS availability…",
            "குறுஞ்செய்தி சேவை சரிபார்க்கப்படுகிறது…",
          )
        : t(
            "SMS sign-in requires a configured Firebase project on an authorized HTTPS domain.",
            "குறுஞ்செய்தி மூலம் உள்நுழைய அங்கீகரிக்கப்பட்ட HTTPS தளமும் Firebase அமைப்பும் தேவை.",
          );
  return (
    <div className="page-width inner-page">
      <Back />
      <div className="auth-layout">
        <aside className="auth-photo">
          <img src="/images/dry-harvest.webp" alt="" />
          <div>
            <Sprout size={29} />
            <p>{t("Your farm market", "உங்கள் உழவர் சந்தை")}</p>
          </div>
        </aside>
        <section className="auth-panel">
          <div className="auth-tabs">
            <Link className={!signup ? "chosen" : ""} to={"/login" + suffix}>
              {t("Log in", "உள்நுழைக")}
            </Link>
            <Link className={signup ? "chosen" : ""} to={"/signup" + suffix}>
              {t("Sign up", "பதிவு செய்க")}
            </Link>
          </div>
          <h1>
            {challenge
              ? t("Enter your code", "குறியீட்டை உள்ளிடுக")
              : signup
                ? t("Create your account", "கணக்கை உருவாக்குக")
                : t("Welcome back", "மீண்டும் வருக")}
          </h1>
          {challenge && (
            <p className="subtext">
              {t("For mobile number", "கைபேசி எண்")} +91 {challenge.phone}.
            </p>
          )}
          <form className="form-stack" onSubmit={submit}>
            {signup && !challenge && (
              <>
                <label>
                  {t("Name", "பெயர்")}
                  <input
                    className="form-control"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                    maxLength={60}
                    pattern=".*\S.*"
                  />
                </label>
                <fieldset>
                  <legend>{t("Account type", "கணக்கு வகை")}</legend>
                  <div className="role-options">
                    {(["customer", "farmer"] as const).map((value) => (
                      <label key={value}>
                        <input required
                          type="radio"
                          name="role"
                          checked={role === value}
                          onChange={() => setRole(value)}
                        />
                        {value === "farmer"
                          ? t("Farmer", "விவசாயி")
                          : t("Customer", "வாடிக்கையாளர்")}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            {mode === "phone" ? (
              challenge ? (
                <>
                  <label>
                    {t("6-digit code", "6 இலக்கக் குறியீடு")}
                    <input
                      className="form-control otp"
                      autoFocus
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={otp}
                      onChange={(e) =>
                        setOtp(e.target.value.replace(/\D/g, ""))
                      }
                      required
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    {t("Mobile number", "கைபேசி எண்")}
                    <span className="phone-field">
                      <span>+91</span>
                      <input
                        className="form-control"
                        type="tel"
                        autoComplete="tel-national"
                        inputMode="tel"
                        placeholder="9876543210"
                        pattern="[6-9][0-9]{9}"
                        title={t("Enter a 10-digit Indian mobile number.", "10 இலக்க இந்திய கைபேசி எண்ணை உள்ளிடவும்.")}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                        maxLength={10}
                        required
                      />
                    </span>
                  </label>
                  <p className="field-note">{phoneHelp}</p>
                </>
              )
            ) : (
              <>
                <label>
                  {t("Email address", "மின்னஞ்சல் முகவரி")}
                  <input
                    className="form-control"
                    type="email"
                    maxLength={254}
                    pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
                    title={t("Enter a valid email address.", "சரியான மின்னஞ்சலை உள்ளிடவும்.")}
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  {t("Password", "கடவுச்சொல்")}
                  <span className="password-field">
                    <input
                      className="form-control"
                      type={show ? "text" : "password"}
                      autoComplete={
                        signup ? "new-password" : "current-password"
                      }
                      value={password}
                      minLength={signup ? 8 : 1}
                      maxLength={200}
                      required
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={
                        show
                          ? t("Hide password", "கடவுச்சொல்லை மறைக்க")
                          : t("Show password", "கடவுச்சொல்லைக் காட்ட")
                      }
                      onClick={() => setShow(!show)}
                    >
                      {show ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </span>
                </label>
                {signup && (
                  <small className="field-note">
                    {t(
                      "Use at least 8 characters.",
                      "குறைந்தது 8 எழுத்துகளைப் பயன்படுத்தவும்.",
                    )}{" "}
                    {!provider &&
                      t(
                        "This preview account stays in this browser.",
                        "இந்த முன்னோட்டக் கணக்கு இந்த உலாவியில் சேமிக்கப்படும்.",
                      )}
                  </small>
                )}
                {!signup && provider && (
                  <button
                    type="button"
                    className="link-btn align-start"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                          throw new Problem("invalid");
                        await cloud.resetEmail(provider, email.trim(), lang);
                        setNotice(
                          t(
                            "Check your inbox for a reset link.",
                            "கடவுச்சொல் மீட்டமைப்பு இணைப்பிற்கு உங்கள் மின்னஞ்சலைப் பார்க்கவும்.",
                          ),
                        );
                      })
                    }
                  >
                    {t("Forgot password?", "கடவுச்சொல் மறந்துவிட்டதா?")}
                  </button>
                )}
              </>
            )}
            <div ref={container} className="captcha-box" />
            <ErrorLine message={action.error} />
            {notice && (
              <p className="soft-note" role="status">
                {notice}
              </p>
            )}
            <button
              type="submit"
              className="btn btn-green full"
              disabled={action.busy || (mode === "email" ? unavailable : !live)}
            >
              {action.busy
                ? t("Please wait…", "காத்திருக்கவும்…")
                : challenge
                  ? t("Verify and continue", "உறுதிப்படுத்தித் தொடர்க")
                  : mode === "phone"
                    ? t("Send SMS code", "குறுஞ்செய்திக் குறியீடு அனுப்புக")
                    : signup
                      ? t("Create account", "கணக்கை உருவாக்குக")
                      : t("Log in", "உள்நுழைக")}
            </button>
            {setupFailed && (
              <p className="field-note">
                {t(
                  "Could not check authentication settings. Reload to retry, or use a demo email below.",
                  "அங்கீகார அமைப்பைச் சரிபார்க்க முடியவில்லை. மீண்டும் ஏற்றவும் அல்லது மாதிரி மின்னஞ்சலைப் பயன்படுத்தவும்.",
                )}
              </p>
            )}
            {challenge && (
              <div className="between">
                <button
                  type="button"
                  className="link-btn"
                  disabled={action.busy}
                  onClick={resetChallenge}
                >
                  {t("Change number", "எண்ணை மாற்றுக")}
                </button>
                <button
                  type="button"
                  className="link-btn"
                  disabled={action.busy || seconds > 0}
                  onClick={() => void action.run(send)}
                >
                  {t("Resend code", "மீண்டும் பெறுக")}
                  {seconds > 0 && " (" + seconds + "s)"}
                </button>
              </div>
            )}
            <button
              type="button"
              className="btn btn-outline full"
              disabled={action.busy}
              onClick={() => switchMode(mode === "phone" ? "email" : "phone")}
            >
              {mode === "phone" ? <Mail size={17} /> : <Phone size={17} />}
              {mode === "phone"
                ? t("Use email instead", "மின்னஞ்சலைப் பயன்படுத்துக")
                : t("Use mobile number", "கைபேசி எண்ணைப் பயன்படுத்துக")}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
