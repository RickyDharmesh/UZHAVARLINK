export type DeliveryDetails = { address: string; phone: string };
import { crops, cropKeys } from "./catalog";
import type { Account, Listing } from "./store";
import type { Role } from "./store";

export const API_TOKEN_KEY = "uzhavarlink.api-token.v1";
const apiBase = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080"
).replace(/\/$/, "");

type ApiFailure = Error & { code?: string; status?: number };
export type BackendUser = {
  id: number;
  email?: string | null;
  full_name: string;
  phone?: string | null;
  role: string;
  status?: string;
  farmerProfile?: { verification_status?: string };
};
export type BackendSession = { token: string; user: BackendUser };
export type BackendListing = {
  id: number;
  farmerId: number;
  categoryId: number;
  dryCropCode: string;
  title: string;
  variety?: string | null;
  description?: string | null;
  pricePerUnit: number | string;
  unit: string;
  stockQty: number | string;
  minOrderQty: number | string;
  district: string;
  status: string;
  attributes?: Record<string, unknown> | string | null;
  demoData?: boolean;
  farmerName?: string;
  farmerPhone?: string | null;
  farmerVerificationStatus?: string;
  images?: Array<{ url: string }>;
};
type ApiPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
};
type Category = { id: number; slug: string };

async function request<T>(
  path: string,
  options: RequestInit = {},
  useToken = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const token = useToken ? sessionStorage.getItem(API_TOKEN_KEY) : null;
  const requiresSession = useToken && !path.startsWith("/api/categories");
  if (requiresSession && !token) throw new Error("Sign in again to continue.");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(apiBase + path, { ...options, headers });
  } catch {
    throw new TypeError("The Uzhavar Link API could not be reached.");
  }
  if (!response.ok) {
    let data: { code?: string; message?: string } = {};
    try {
      data = await response.json();
    } catch {
      /* An empty server response is still reportable. */
    }
    const error = new Error(
      data.message || `API request failed (${response.status}).`,
    ) as ApiFailure;
    error.code = data.code || `HTTP_${response.status}`;
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return undefined as T;
  const body = await response.text();
  return body ? JSON.parse(body) as T : undefined as T;
}

export async function exchangeFirebaseIdentity(
  idToken: string,
  profile: { name: string; role: Role },
): Promise<BackendSession | null> {
  try {
    const session = await request<BackendSession>(
      "/api/auth/firebase",
      {
        method: "POST",
        body: JSON.stringify({
          idToken,
          fullName: profile.name,
          role: profile.role === "farmer" ? "FARMER" : "CONSUMER",
        }),
      },
      false,
    );
    sessionStorage.setItem(API_TOKEN_KEY, session.token);
    return session;
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
}

export async function backendLogin(
  email: string,
  password: string,
): Promise<BackendSession | null> {
  try {
    const session = await request<BackendSession>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false,
    );
    sessionStorage.setItem(API_TOKEN_KEY, session.token);
    return session;
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
}
export function clearBackendToken() {
  sessionStorage.removeItem(API_TOKEN_KEY);
}
export function backendAccountId(user: BackendUser) {
  return `DB-${user.id}`;
}
export function backendUserAccount(user: BackendUser): Account {
  return {
    id: backendAccountId(user),
    backendId: user.id,
    name: user.full_name,
    role: user.role === "FARMER" ? "farmer" : "customer",
    email: user.email || undefined,
    phone: user.phone?.replace(/^\+91/, ""),
    verified: user.farmerProfile?.verification_status === "VERIFIED",
  };
}
export function listingFromApi(
  row: BackendListing,
  owner: string,
): Listing | null {
  if (row.unit !== "KG") return null;
  const code = row.dryCropCode as Listing["crop"];
  if (
    !cropKeys.includes(code)
  )
    return null;
  let attrs: Record<string, unknown> = {};
  if (typeof row.attributes === "string") {
    try {
      attrs = JSON.parse(row.attributes) as Record<string, unknown>;
    } catch {
      attrs = {};
    }
  } else if (row.attributes) attrs = row.attributes;
  const firstImage = row.images?.[0]?.url;
  return {
    id: `API-${row.id}`,
    apiId: row.id,
    owner,
    crop: code,
    place: row.district,
    price: Number(row.pricePerUnit),
    stock: Number(row.stockQty),
    minimum: Math.ceil(Number(row.minOrderQty)),
    variety: row.variety || undefined,
    pin: typeof attrs.pin === "string" ? attrs.pin : undefined,
    
    grade: typeof attrs.grade === "string" ? attrs.grade : undefined,
    photo: firstImage,
    paused: row.status !== "PUBLISHED",
  };
}

export type ActivityRecord = {
  delivery?: DeliveryDetails | string;
  id: number;
  listingId: number;
  buyerId: number;
  farmerId: number;
  buyerName: string;
  farmerName: string;
  crop: Listing["crop"];
  place: string;
  quantity: number;
  price: number;
  pickup: number | null;
  created: number;
  status?: string;
  total?: number;
  orderNo?: string;
  paymentStatus?: "CREATED" | "PAID" | "FAILED" | "REFUNDED";
  paymentMethod?: string;
  paymentRef?: string;
  paidAt?: number;
  paymentProvider?: string;
  testPayment?: boolean;
  kind?: "call" | "bulk";
  sampleCall?: boolean;
  offerId?: number;
  orderId?: number;
  parentId?: number;
  awaitingRole?: "FARMER" | "BUYER";
};

export type RemoteMarket = {
  listings: BackendListing[];
  gateway: "mock" | "razorpay" | "disabled";
  testPayment: boolean;
  orders: ActivityRecord[];
  enquiries: ActivityRecord[];
  offers: ActivityRecord[];
  cart: { listingId: number; quantity: number }[];
};

export async function fetchMarket(farmer: boolean, signedIn: boolean): Promise<RemoteMarket> {
  const [published, own, activity] = await Promise.all([
    fetchPublicListings(),
    farmer ? fetchFarmerListings() : [],
    signedIn
      ? request<Omit<RemoteMarket, "listings">>("/api/market/activity")
      : { orders: [], enquiries: [], offers: [], cart: [], gateway: "disabled" as const, testPayment: false },
  ]);
  return { ...activity, listings: [...new Map([...published, ...own].map(row => [row.id, row])).values()] };
}

export function hasBackendToken() {
  return !!sessionStorage.getItem(API_TOKEN_KEY);
}

async function post<T>(path: string, body: unknown = {}) {
  const result = await request<T>(path, { method: "POST", body: JSON.stringify(body) });
  window.dispatchEvent(new Event("market-refresh"));
  return result;
}

export function submitPickup(listingId: number, quantity: number, expectedPrice: number, pickupAt: string, delivery?: DeliveryDetails) {
  return post<{ id: number }>("/api/orders", {
    items: [{ listingId, quantity, expectedPrice }], fulfilment: "DELIVERY", delivery,
  });
}

export function submitEnquiry(listingId: number, kind: "call" | "bulk", quantity: number, pickupAt?: string) {
  return post<{ id: number }>("/api/market/enquiries", { listingId, kind, quantity, pickupAt });
}

export function submitOffer(listingId: number, quantity: number, offeredPrice: number, pickupAt: string, delivery?: DeliveryDetails) {
  return post("/api/offers", { listingId, quantity, offeredPrice, delivery });
}

export function respondToOffer(id: number, action: "counter" | "accept" | "reject", terms?: {
  quantity: number;
  offeredPrice: number;
}) {
  return post("/api/offers/" + id + "/" + action, terms);
}

export function changeCart(listingId: number, quantity: number, add = false) {
  return post<void>("/api/market/cart", { listingId, quantity, add });
}

export function submitCart(items: { listingId: number; quantity: number; expectedPrice: number }[], pickupAt: string, delivery?: DeliveryDetails) {
  return post<number[]>("/api/market/cart/checkout", { items, delivery });
}

export type PaymentSession = {
  provider: "razorpay" | "mock";
  keyId: string;
  providerRef: string;
  amount: number;
  paise: number;
  testPayment: boolean;
};

export function startPayment(orderId: number, method: "upi" | "card") {
  return post<PaymentSession>("/api/payments/create", { orderId, method });
}

export function finishDemo(providerRef: string, outcome: "PAID" | "FAILED") {
  return post<void>("/api/payments/mock/complete", { providerRef, outcome });
}

export function verifyPayment(providerRef: string, paymentId: string, signature: string) {
  return post<void>("/api/payments/verify", { providerRef, paymentId, signature });
}

export function recordPickupPayment(orderId: number) {
  return post<void>("/api/payments/" + orderId + "/pickup");
}

export function setPickupStatus(id: number, status: "ACCEPTED" | "PREPARING" | "DISPATCHED" | "DELIVERED") {
  return post("/api/orders/" + id + "/status", { status });
}

async function fetchListings(path: string, authenticated: boolean) {
  const rows: BackendListing[] = [];
  for (let page = 0; ; page++) {
    const result = await request<ApiPage<BackendListing>>(
      path + "?size=50&sort=newest&page=" + page, {}, authenticated,
    );
    rows.push(...result.items);
    if (!result.items.length || rows.length >= result.totalItems) return rows;
  }
}
export function fetchPublicListings() {
  return fetchListings("/api/listings", false);
}
export function fetchFarmerListings() {
  return fetchListings("/api/farmers/me/listings", true);
}
let categoriesPromise: Promise<Category[]> | null = null;
async function categories() {
  if (!categoriesPromise)
    categoriesPromise = request<Category[]>("/api/categories", {}, false).catch(
      (error) => {
        categoriesPromise = null;
        throw error;
      },
    );
  return categoriesPromise;
}
const categoryByCrop = (crop: Listing["crop"]) => {
  if (crop === "paddy") return "paddy";
  if (crop === "wheat") return "wheat";
  return {millet: "millets", grain: "wheat", nut: "oilseeds", fibre: "fibre",
    pulse: "pulses", dryfruit: "dry-fruits"}[crops[crop].category];
};
export async function saveRemoteListing(
  values: Omit<Listing, "id" | "owner" | "apiId">,
  apiId: number | undefined,
  verified: boolean,
): Promise<BackendListing> {
  const all = await categories(),
    category = all.find((item) => item.slug === categoryByCrop(values.crop));
  if (!category)
    throw new Error("This crop category is not available in the database yet.");
  const body = {
    categoryId: category.id,
    dryCropCode: values.crop,
    title: crops[values.crop].name.en,
    variety: values.variety || null,
    description: "Dry farm produce listed directly by the farmer.",
    pricePerUnit: values.price,
    unit: "KG",
    stockQty: values.stock,
    minOrderQty: values.minimum ?? 1,
    district: values.place,
    attributes: {
      pin: values.pin || null,
      
      grade: values.grade || null,
    },
  };
  let saved: BackendListing;
  if (apiId)
    saved = await request<BackendListing>(`/api/listings/${apiId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  else
    saved = await request<BackendListing>("/api/listings", {
      method: "POST",
      body: JSON.stringify(body),
    });
  if (verified && saved.status !== "PUBLISHED")
    saved = await request<BackendListing>(`/api/listings/${saved.id}/publish`, {
      method: "POST",
      body: "{}",
    });
  return saved;
}
export async function setRemoteListingAvailability(
  row: BackendListing,
  change: { stock: number } | { paused: boolean },
  verified: boolean,
): Promise<BackendListing> {
  const attrs =
    typeof row.attributes === "string"
      ? (JSON.parse(row.attributes || "{}") as Record<string, unknown>)
      : row.attributes || {};
  const body = {
    categoryId: row.categoryId,
    dryCropCode: row.dryCropCode,
    title: row.title,
    variety: row.variety || null,
    description: row.description || null,
    pricePerUnit: Number(row.pricePerUnit),
    unit: row.unit,
    stockQty: "stock" in change ? change.stock : Number(row.stockQty),
    minOrderQty: Number(row.minOrderQty || 1),
    district: row.district,
    attributes: attrs,
  };
  let saved = await request<BackendListing>(`/api/listings/${row.id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  if ("paused" in change) {
    if (change.paused && saved.status === "PUBLISHED")
      saved = await request<BackendListing>(
        `/api/listings/${row.id}/unpublish`,
        { method: "POST", body: "{}" },
      );
    if (!change.paused && verified && saved.status !== "PUBLISHED")
      saved = await request<BackendListing>(`/api/listings/${row.id}/publish`, {
        method: "POST",
        body: "{}",
      });
  }
  return saved;
}

export async function saveContactPhone(phone: string) {
  await request<void>("/api/me/phone", {method:"PUT",body:JSON.stringify({phone})});
  window.dispatchEvent(new Event("market-refresh"));
}
