import { initializeApp, type FirebaseOptions } from "firebase/app";
import {
  getAuth,
  browserSessionPersistence,
  setPersistence,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  type Auth,
  type User,
} from "firebase/auth";
import { hasNativePhone, phoneCommand } from "./nativePhone";
import type { Lang } from "./catalog";
import { newId, Problem, writeMarket, type Role } from "./store";
import {
  backendAccountId,
  backendUserAccount,
  clearBackendToken,
  exchangeFirebaseIdentity,
} from "./api";

let pending: Promise<Auth | null> | undefined;
async function initialize() {
  let options: FirebaseOptions = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (
    !options.apiKey ||
    !options.authDomain ||
    !options.projectId ||
    !options.appId
  ) {
    // Firebase Hosting serves the actual public web configuration on this origin.
    const response = await fetch("/__/firebase/init.json", {
      cache: "no-cache",
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/json")
    )
      return null;
    options = await response.json();
    if (
      !options.apiKey ||
      !options.authDomain ||
      !options.projectId ||
      !options.appId
    )
      return null;
  }
  const auth = getAuth(initializeApp(options, "uzhavar-market"));
  await setPersistence(auth, browserSessionPersistence);
  return auth;
}
export function getProvider() {
  if (!pending)
    pending = initialize().catch((e) => {
      pending = undefined;
      throw e;
    });
  return pending;
}
export function canSendSmsHere() {
  return (
    location.protocol === "https:" &&
    !/^(localhost|127\.|\[::1\])/.test(location.hostname)
  );
}
export function makeVerifier(auth: Auth, container: HTMLElement, lang: Lang) {
  auth.languageCode = lang;
  return new RecaptchaVerifier(auth, container, { size: "normal" });
}
export function requestPhone(
  auth: Auth,
  phone: string,
  verifier: RecaptchaVerifier,
) {
  return signInWithPhoneNumber(auth, "+91" + phone, verifier);
}
type Profile = { name: string; role: Role };
type VerifiedIdentity = Pick<
  User,
  "uid" | "phoneNumber" | "email" | "displayName"
> & { idToken?: string };
function decodeProfile(user: VerifiedIdentity): Profile | undefined {
  try {
    const p = JSON.parse(user.displayName || "{}");
    if (
      (p.role === "farmer" || p.role === "customer") &&
      typeof p.name === "string" &&
      p.name.trim()
    )
      return p;
  } catch {
    /* A Firebase account may predate this storefront. */
  }
}
export async function acceptIdentity(auth: Auth, user: User, signup?: Profile) {
  return storeIdentity(
    { ...user, idToken: await user.getIdToken() },
    (profile) => updateProfile(user, { displayName: profile }),
    () => signOut(auth),
    signup,
  );
}
export async function acceptNativeIdentity(
  user: VerifiedIdentity,
  signup?: Profile,
) {
  return storeIdentity(
    user,
    (profile) => phoneCommand("profile", { profile }),
    () => phoneCommand("logout"),
    signup,
  );
}
async function storeIdentity(
  user: VerifiedIdentity,
  update: (profile: string) => Promise<unknown>,
  logout: () => Promise<unknown>,
  signup?: Profile,
) {
  try {
    let profile = decodeProfile(user);
    if (signup && profile) throw new Problem("duplicate");
    if (!profile && signup) {
      await update(JSON.stringify(signup));
      profile = signup;
    }
    if (!profile) throw new Problem("profile");
    const resolved = profile;
    const remote = user.idToken
      ? await exchangeFirebaseIdentity(user.idToken, resolved)
      : null;
    if (!remote) clearBackendToken();
    return await writeMarket((data) => {
      const existing = data.accounts.find((a) => a.uid === user.uid);
      if (existing?.banned) throw new Problem("banned");
      if (existing) {
        if (remote)
          Object.assign(existing, backendUserAccount(remote.user), {
            id: existing.id,
            uid: user.uid,
          });
        return existing.id;
      }
      const id = remote
        ? backendAccountId(remote.user)
        : newId(resolved.role === "farmer" ? "UL-F" : "UL-C");
      const account = remote
        ? backendUserAccount(remote.user)
        : { id, ...resolved };
      data.accounts.push({
        ...account,
        id,
        uid: user.uid,
        phone: user.phoneNumber?.replace(/^\+91/, ""),
        email: user.email?.toLowerCase(),
      });
      return id;
    });
  } catch (error) {
    await logout();
    throw error;
  }
}
export async function endCloudSession() {
  if (hasNativePhone) await phoneCommand("logout");
  const auth = await pending;
  if (auth?.currentUser) await signOut(auth);
}
export async function observeCloudSession(
  expectedUid: string,
  expired: () => void,
) {
  if (
    hasNativePhone &&
    (await phoneCommand<string | null>("session")) === expectedUid
  )
    return () => {};
  const auth = await getProvider();
  if (!auth) {
    expired();
    return () => {};
  }
  return auth.onAuthStateChanged((user) => {
    if (user?.uid !== expectedUid) expired();
  });
}
export async function registerEmail(
  auth: Auth,
  email: string,
  password: string,
  profile: Profile,
  lang: Lang,
) {
  auth.languageCode = lang;
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  try {
    await updateProfile(user, { displayName: JSON.stringify(profile) });
    await sendEmailVerification(user);
  } finally {
    await signOut(auth);
  }
}
export async function emailLogin(
  auth: Auth,
  email: string,
  password: string,
  lang: Lang,
) {
  auth.languageCode = lang;
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  if (user.emailVerified) return acceptIdentity(auth, user);
  try {
    await sendEmailVerification(user);
  } finally {
    await signOut(auth);
  }
  return null;
}
export function resetEmail(auth: Auth, email: string, lang: Lang) {
  auth.languageCode = lang;
  return sendPasswordResetEmail(auth, email);
}
