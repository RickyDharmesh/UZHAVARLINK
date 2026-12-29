import type { DeliveryDetails } from "./api";
import { crops, guide, type CropKey } from "./catalog";
import {
  changeCart,
  submitCart,
  submitPickup,
  submitEnquiry,
  setPickupStatus,
  type RemoteMarket,
  type ActivityRecord,
  fetchFarmerListings,
  listingFromApi,
  saveRemoteListing,
  saveContactPhone,
  setRemoteListingAvailability,
} from "./api";

export type Role = "farmer" | "customer";
export type Account = {
  id: string;
  name: string;
  role: Role;
  email?: string;
  phone?: string;
  contact?: string;
  demo?: boolean;
  uid?: string;
  backendId?: number;
  verified?: boolean;
  salt?: string;
  hash?: string;
  banned?: boolean;
};
export type Listing = {
  id: string;
  owner: string;
  apiId?: number;
  crop: CropKey;
  place: string;
  price: number;
  stock: number;
  minimum?: number;
  photo?: string;
  pin?: string;
  variety?: string;
  harvest?: string;
  grade?: string;
  paused?: boolean;
};
export type Interaction = {
  id: string;
  kind: "order" | "call" | "bulk" | "offer";
  apiId?: number;
  total?: number;
  orderNo?: string;
  paymentStatus?: ActivityRecord["paymentStatus"];
  paymentMethod?: string;
  paymentRef?: string;
  paymentProvider?: string;
  testPayment?: boolean;
  paidAt?: number;
  offerId?: number;
  offerStatus?: string;
  awaitingRole?: "FARMER" | "BUYER";
  orderId?: number;
  parentId?: number;
  listing: string;
  crop: CropKey;
  farmer: string;
  customer: string;
  created: number;
  qty: number;
  price: number;
  place: string;
  sampleCall?: boolean;
  delivery?: DeliveryDetails;
  pickup?: number;
  status?: "requested" | "confirmed" | "ready" | "preparing" | "dispatched" | "cancelled" | "delivered";
};
export type Report = {
  id: string;
  interaction: string;
  by: string;
  against: string;
  note: string;
  at: number;
};
export type CartItem = { listingId: string; qty: number };
export type MarketData = {
  accounts: Account[];
  listings: Listing[];
  activity: Interaction[];
  reports: Report[];
  carts: Record<string, CartItem[]>;
  gateway?: RemoteMarket["gateway"];
  testPayment?: boolean;
};

export const DATA_KEY = "uzhavar2.market.dry.v2";
export const SESSION_KEY = "uzhavar2.session.v1";
export const DEMO_IDS = { farmer: "UL-F001", customer: "UL-C001" };
const validMobile = /^[6-9]\d{9}$/;
export const isPhone = (number: string) => validMobile.test(number);
export const normalizePhone = (number: string) =>
  number
    .trim()
    .replace(/[\s()-]/g, "")
    .replace(/^\+91/, "");

function initial(): MarketData {
  const prices = [36, 70, 100, 48, 32, 95];
  return {
    accounts: [
      {
        id: DEMO_IDS.farmer,
        name: "K. Selvi",
        email: "farmer@uzhavarlink.test",
        role: "farmer",
        demo: true,
      },
      {
        id: DEMO_IDS.customer,
        name: "Arun",
        email: "customer@uzhavarlink.test",
        role: "customer",
        demo: true,
      },
    ],
    listings: guide.map(({ key: crop }, i) => ({
      id: crop,
      crop,
      owner: DEMO_IDS.farmer,
      place: "Pollachi",
      price: prices[i],
      stock: [24, 16, 20, 45, 18, 30][i],
    })),
    activity: [],
    reports: [],
    carts: {},
  };
}
let remote: { accountId: string | null; market: RemoteMarket } | undefined;

export function setRemoteMarket(accountId: string | null, market?: RemoteMarket) {
  remote = market ? { accountId, market } : undefined;
  window.dispatchEvent(new Event(DATA_KEY));
}

export function readMarket(): MarketData {
  const data = readLocalMarket();
  data.listings = data.listings.filter(item => !item.apiId);
  const sessionId = sessionStorage.getItem(SESSION_KEY);
  const me = data.accounts.find(a => a.id === sessionId);
  if (me && !me.backendId) return data;
  if (!remote || remote.accountId !== sessionId) {
    if (me?.backendId) {
      data.listings = [];
      data.activity = [];
      data.carts = {};
    }
    return data;
  }
  const market = remote.market;
  data.gateway = market.gateway;
  data.testPayment = market.testPayment;
  const accounts = new Map<number, Account>();
  if (me?.backendId) accounts.set(me.backendId, me);
  function person(id: number, name: string, role: Role) {
    let account = accounts.get(id);
    if (!account) {
      account = data.accounts.find(a => a.backendId === id || a.id === "DB-" + id);
      if (!account) {
        account = { id: "DB-" + id, name, role, backendId: id };
        data.accounts.push(account);
      }
      account.name = name;
      account.backendId = id;
      accounts.set(id, account);
    }
    return account;
  }
  data.listings = [];
  for (const row of market.listings) {
    const owner = person(row.farmerId, row.farmerName || "Farmer", "farmer");
    owner.demo = !!row.demoData;
    owner.contact = row.farmerPhone?.replace(/^\+91/, "") || undefined;
    owner.verified = row.farmerVerificationStatus === "VERIFIED";
    const item = listingFromApi(row, owner.id);
    if (item) data.listings.push(item);
  }
  const statuses: Record<string, Interaction["status"]> = {
    PENDING_CONFIRMATION: "requested", ACCEPTED: "confirmed", PREPARING: "preparing",
    DISPATCHED: "dispatched", READY_FOR_PICKUP: "preparing", CANCELLED: "cancelled", DELIVERED: "delivered",
  };
  function record(row: ActivityRecord, kind: Interaction["kind"]): Interaction {
    const farmer = person(row.farmerId, row.farmerName, "farmer");
    const customer = person(row.buyerId, row.buyerName, "customer");
    return {
      id: kind + "-DB-" + row.id, apiId: row.id, kind, listing: "API-" + row.listingId,
      farmer: farmer.id, customer: customer.id, crop: row.crop, place: row.place,
      created: Number(row.created), qty: Number(row.quantity), price: Number(row.price),
      total: row.total == null ? undefined : Number(row.total),
      delivery: typeof row.delivery === "string" ? JSON.parse(row.delivery) : row.delivery,
      orderNo: row.orderNo, paymentStatus: row.paymentStatus, paymentMethod: row.paymentMethod,
      paymentProvider: row.paymentProvider, paymentRef: row.paymentRef, testPayment: !!row.testPayment,
      paidAt: row.paidAt ? Number(row.paidAt) : undefined,
      pickup: row.pickup ? Number(row.pickup) : undefined, sampleCall: !!row.sampleCall,
      status: row.status ? statuses[row.status] : undefined, offerId: row.offerId,
      offerStatus: kind === "offer" ? row.status : undefined, awaitingRole: row.awaitingRole,
      orderId: row.orderId, parentId: row.parentId,
    };
  }
  data.activity = [
    ...market.orders.filter(r => Object.hasOwn(crops, r.crop)).map(r => record(r, "order")),
    ...market.enquiries.filter(r => Object.hasOwn(crops, r.crop)).map(r => record(r, r.kind!)),
    ...market.offers.filter(r => Object.hasOwn(crops, r.crop)).map(r => record(r, "offer")),
  ].sort((a, b) => b.created - a.created);
  data.carts = me ? { [me.id]: market.cart.map(line => ({
    listingId: "API-" + line.listingId, qty: Number(line.quantity),
  })) } : {};
  return data;
}

function readLocalMarket(): MarketData {
  const saved = localStorage.getItem(DATA_KEY);
  if (saved) {
    const parsed = JSON.parse(saved) as Partial<MarketData>;
    return { ...initial(), ...parsed, carts: parsed.carts || {} };
  }
  const fresh = initial();
  const previous = localStorage.getItem("uzhavar2.market.v1");
  if (!previous) return fresh;
  const old = JSON.parse(previous) as MarketData;
  return {
    ...fresh,
    accounts: old.accounts,
    reports: old.reports,
    activity: old.activity,
  };
}
export type Failure =
  | "banned"
  | "signin"
  | "role"
  | "stock"
  | "price"
  | "invalid"
  | "missing"
  | "duplicate"
  | "credentials"
  | "profile"
  | "reported"
  | "storage"
  | "network";
export class Problem extends Error {
  constructor(readonly reason: Failure) {
    super(reason);
  }
}

export async function writeMarket<T>(
  work: (data: MarketData) => T | Promise<T>,
): Promise<Awaited<T>> {
  async function commit(): Promise<Awaited<T>> {
    const data = readLocalMarket();
    const result = await work(data);
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch {
      throw new Problem("storage");
    }
    window.dispatchEvent(new Event(DATA_KEY));
    return result;
  }
  return navigator.locks ? navigator.locks.request(DATA_KEY, commit) : commit();
}
export function actor(data: MarketData, id: string, role?: Role) {
  const a = data.accounts.find((p) => p.id === id);
  if (!a || id !== sessionStorage.getItem(SESSION_KEY))
    throw new Problem("signin");
  if (a.banned) throw new Problem("banned");
  if (role && a.role !== role) throw new Problem("role");
  return a;
}
export function visible(data: MarketData, item: Listing) {
  return (
    !item.paused &&
    data.accounts.some((person) => person.id === item.owner && !person.banned)
  );
}
export function newId(prefix: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return (
    prefix +
    "-" +
    Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("")
  );
}
export function transact(
  id: string,
  listingId: string,
  kind: "order" | "call" | "bulk",
  qty: number,
  price: number,
  expectedContact = "",
  pickup?: number,
  delivery?: DeliveryDetails,
) {
  const data = readMarket();
  const buyer = actor(data, id, "customer");
  const listing = data.listings.find(s => s.id === listingId);
  if (buyer.backendId || listing?.apiId) {
    if (!buyer.backendId || !listing?.apiId) throw new Problem("network");
    if (kind !== "call" && (!pickup || pickup <= Date.now())) throw new Problem("invalid");
    const when = pickup ? new Date(pickup).toISOString() : undefined;
    const result = kind === "order"
      ? submitPickup(listing.apiId, qty, price, when!, delivery)
      : submitEnquiry(listing.apiId, kind, qty, when);
    return result.then(row => kind + "-DB-" + row.id);
  }
  return writeMarket((data) => {
    actor(data, id, "customer");
    const item = data.listings.find((s) => s.id === listingId);
    if (!item || item.owner === id || !visible(data, item))
      throw new Problem("missing");
    if (
      kind !== "call" &&
      (!Number.isSafeInteger(qty) ||
        qty < 1 ||
        qty > 100000 ||
        !pickup ||
        !Number.isFinite(pickup) ||
        pickup <= Date.now())
    )
      throw new Problem("invalid");
    if (kind === "order") {
      if (item.price !== price) throw new Problem("price");
      if (!Number.isInteger(qty) || qty < 1 || qty > item.stock)
        throw new Problem("stock");
      item.stock -= qty;
    }
    const seller = data.accounts.find((a) => a.id === item.owner)!;
    if (kind === "call" && (seller.contact || "") !== expectedContact)
      throw new Problem("missing");
    const entry: Interaction = {
      id: newId(kind),
      kind,
      listing: item.id,
      crop: item.crop,
      farmer: item.owner,
      customer: id,
      created: Date.now(),
      qty,
      price: item.price,
      place: item.place,
      pickup,
      status: kind === "order" ? "requested" : undefined,
      sampleCall: kind === "call" && !seller.contact,
    };
    if (kind === "call" && !seller.contact && !seller.demo)
      throw new Problem("missing");
    data.activity.unshift(entry);
    return entry.id;
  });
}
function remoteCart(customerId: string, listingId: string, quantity: number, add = false) {
  const data = readMarket();
  const buyer = actor(data, customerId, "customer");
  const listing = data.listings.find(item => item.id === listingId);
  if (!buyer.backendId && !listing?.apiId) return;
  if (!buyer.backendId) throw new Problem("network");
  const id = listing?.apiId ?? Number(listingId.replace(/^API-/, ""));
  if (!Number.isSafeInteger(id) || id < 1) throw new Problem("missing");
  return changeCart(id, quantity, add);
}

export function addToCart(
  customerId: string,
  listingId: string,
  quantity: number,
) {
  const remote = remoteCart(customerId, listingId, quantity, true);
  if (remote) return remote;
  return writeMarket((data) => {
    actor(data, customerId, "customer");
    const listing = data.listings.find((item) => item.id === listingId);
    if (!listing || listing.owner === customerId || !visible(data, listing))
      throw new Problem("missing");
    if (!Number.isSafeInteger(quantity) || quantity < 1)
      throw new Problem("invalid");
    const cart = data.carts[customerId] || (data.carts[customerId] = []);
    const current = cart.find((item) => item.listingId === listingId);
    if (quantity + (current?.qty || 0) > listing.stock)
      throw new Problem("stock");
    if (current) current.qty += quantity;
    else cart.push({ listingId, qty: quantity });
  });
}
export function setCartQuantity(
  customerId: string,
  listingId: string,
  quantity: number,
) {
  const remote = remoteCart(customerId, listingId, quantity);
  if (remote) return remote;
  return writeMarket((data) => {
    actor(data, customerId, "customer");
    const item = (data.carts[customerId] || []).find(
      (entry) => entry.listingId === listingId,
    );
    const listing = data.listings.find((entry) => entry.id === listingId);
    if (!item || !listing || !visible(data, listing))
      throw new Problem("missing");
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > listing.stock
    )
      throw new Problem("stock");
    item.qty = quantity;
  });
}
export function removeFromCart(customerId: string, listingId: string) {
  const remote = remoteCart(customerId, listingId, 0);
  if (remote) return remote;
  return writeMarket((data) => {
    actor(data, customerId, "customer");
    data.carts[customerId] = (data.carts[customerId] || []).filter(
      (item) => item.listingId !== listingId,
    );
  });
}
export function placeCartOrders(customerId: string, pickup: number, delivery?: DeliveryDetails) {
  const current = readMarket();
  const buyer = actor(current, customerId, "customer");
  if (buyer.backendId) {
    if (!Number.isFinite(pickup) || pickup <= Date.now()) throw new Problem("invalid");
    const items = (current.carts[customerId] || []).map(line => {
      const listing = current.listings.find(item => item.id === line.listingId);
      if (!listing?.apiId) throw new Problem("missing");
      return { listingId: listing.apiId, quantity: line.qty, expectedPrice: listing.price };
    });
    return submitCart(items, new Date(pickup).toISOString(), delivery).then(ids => ids.map(id => "order-DB-" + id));
  }
  return writeMarket((data) => {
    actor(data, customerId, "customer");
    const cart = data.carts[customerId] || [];
    if (!cart.length) throw new Problem("missing");
    if (!Number.isFinite(pickup) || pickup <= Date.now())
      throw new Problem("invalid");
    const lines = cart.map((line) => {
      const listing = data.listings.find((item) => item.id === line.listingId);
      if (!listing || listing.owner === customerId || !visible(data, listing))
        throw new Problem("missing");
      if (
        !Number.isSafeInteger(line.qty) ||
        line.qty < 1 ||
        line.qty > listing.stock
      )
        throw new Problem("stock");
      return { line, listing };
    });
    const orderIds: string[] = [];
    for (const { line, listing } of lines) {
      listing.stock -= line.qty;
      const orderId = newId("order");
      data.activity.unshift({
        id: orderId,
        kind: "order",
        listing: listing.id,
        crop: listing.crop,
        farmer: listing.owner,
        customer: customerId,
        created: Date.now(),
        qty: line.qty,
        price: listing.price,
        place: listing.place,
        pickup,
        status: "requested",
      });
      orderIds.push(orderId);
    }
    data.carts[customerId] = [];
    return orderIds;
  });
}
export function advancePickup(id: string, orderId: string) {
  const data = readMarket();
  const farmer = actor(data, id, "farmer");
  if (farmer.backendId) {
    const order = data.activity.find(item => item.id === orderId && item.farmer === id);
    if (!order?.apiId || !["requested", "confirmed", "preparing", "ready", "dispatched"].includes(order.status || "")) throw new Problem("invalid");
    return setPickupStatus(order.apiId, order.status === "requested" ? "ACCEPTED" : order.status === "confirmed" ? "PREPARING" : order.status === "dispatched" ? "DELIVERED" : "DISPATCHED").then(() => {});
  }
  return writeMarket((data) => {
    actor(data, id, "farmer");
    const order = data.activity.find(
      (entry) =>
        entry.id === orderId && entry.farmer === id && entry.kind === "order",
    );
    if (
      !order?.pickup ||
      (order.status !== "requested" && order.status !== "confirmed")
    )
      throw new Problem("invalid");
    order.status = order.status === "requested" ? "confirmed" : "ready";
  });
}
export async function updateAvailability(
  id: string,
  listingId: string,
  change: { stock: number } | { paused: boolean },
) {
  const current = readMarket();
  const owner = actor(current, id, "farmer");
  if (owner.backendId) {
    const listing = current.listings.find(item => item.id === listingId && item.owner === id);
    if (!listing?.apiId) throw new Problem("missing");
    const row = (await fetchFarmerListings()).find(item => item.id === listing.apiId);
    if (!row) throw new Problem("missing");
    await setRemoteListingAvailability(row, change, !!owner.verified);
    window.dispatchEvent(new Event("market-refresh"));
    return;
  }
  return writeMarket(async (data) => {
    const farmer = actor(data, id, "farmer");
    const listing = data.listings.find(
      (item) => item.id === listingId && item.owner === id,
    );
    if (!listing) throw new Problem("missing");
    if (
      "stock" in change &&
      (!Number.isInteger(change.stock) ||
        change.stock < 0 ||
        change.stock > 100000)
    )
      throw new Problem("invalid");
    Object.assign(listing, change);
  });
}
export function fileReport(id: string, activityId: string, note: string) {
  return writeMarket((data) => {
    actor(data, id);
    const current = readMarket();
    const entry = current.activity.find(
      (e) => e.id === activityId && (e.farmer === id || e.customer === id),
    );
    if (!entry || note.trim().length < 5 || note.trim().length > 500)
      throw new Problem("invalid");
    const targetId = entry.farmer === id ? entry.customer : entry.farmer;
    const target = current.accounts.find((a) => a.id === targetId);
    if (
      !target ||
      target.banned ||
      data.reports.some((r) => r.interaction === activityId && r.by === id)
    )
      throw new Problem("reported");
    data.reports.push({
      id: newId("report"),
      by: id,
      interaction: entry.id,
      against: targetId,
      note: note.trim(),
      at: Date.now(),
    });
    const saved = data.accounts.find(a => a.id === target.id);
    if (saved) saved.banned = true;
    else data.accounts.push({ ...target, banned: true });
  });
}
export async function saveListing(
  id: string,
  values: Omit<Listing, "id" | "owner" | "apiId">,
  listingId?: string,
  contact?: string,
) {
  const currentMarket = readMarket();
  const owner = actor(currentMarket, id, "farmer");
  if (owner.backendId) {
    const existing = currentMarket.listings.find(item => item.id === listingId && item.owner === id);
    if (listingId && !existing?.apiId) throw new Problem("missing");
    if (!contact || !isPhone(contact)) throw new Problem("invalid");
    await saveContactPhone(contact);
    const saved = await saveRemoteListing(
      { ...values, minimum: existing?.minimum }, existing?.apiId, !!owner.verified,
    );
    window.dispatchEvent(new Event("market-refresh"));
    return "API-" + saved.id;
  }
  return writeMarket(async (data) => {
    const farmer = actor(data, id, "farmer");
    if (contact !== undefined) {
      if (!isPhone(contact)) throw new Problem("invalid");
      farmer.contact = contact;
    }
    if (!farmer.demo && !farmer.contact) throw new Problem("invalid");
    if (
      !Object.hasOwn(crops, values.crop) ||
      (values.pin && !/^[1-9][0-9]{5}$/.test(values.pin)) ||
      !values.place.trim() ||
      values.place.length > 80 ||
      !Number.isFinite(values.price) ||
      values.price <= 0 ||
      values.price > 100000 ||
      !Number.isInteger(values.stock) ||
      values.stock < 0 ||
      values.stock > 100000 ||
      (!listingId && values.stock < 1)
    )
      throw new Problem("invalid");
    const current = listingId
      ? data.listings.find((v) => v.id === listingId && v.owner === id)
      : undefined;
    if (listingId && !current) throw new Problem("missing");
    const entry: Listing = {
      ...values,
      place: values.place.trim(),
      price: Math.round(values.price * 100) / 100,
      owner: id,
      id: listingId || newId("crop"),
      apiId: current?.apiId,
    };
    if (listingId)
      data.listings[
        data.listings.findIndex((v) => v.id === listingId && v.owner === id)
      ] = entry;
    else data.listings.unshift(entry);
    return entry.id;
  });
}
export async function passwordHash(password: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: encoder.encode(salt),
      iterations: 160000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
