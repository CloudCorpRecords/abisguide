/**
 * abisguide core: a forwarding client for the hosted
 * MCP server at https://findabis.com/api/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://findabis.com/api/mcp
 * and may be replaced with the ABISGUIDE_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `abisguide error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://findabis.com/api/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/findabis-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "description": "Find UK clinics that can prescribe cannabis-based medicines. Use `near` (postcode or town) for 'near me' questions: nearest first, with miles. Filter by the conditions a clinic's published policy lists, consultation type (online, in person, phone), CQC rating, first-consultation fee, accepting patients and patient type; sort by distance, year-one clinic fees or rating. Returns up to 25 clinics at a time (page on with `offset`), each with slug, page URL, town, distance, first and follow-up fees, estimated year-one clinic fees (never medicine), consultation types, CQC rating, review score and which patient types it takes. A listed condition is the clinic's referral scope, not a statement that anyone qualifies: only a specialist decides that. It does not return doctors or appointment availability. For one clinic in full, use get_listing; to weigh several, compare_providers.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 120,
          "description": "Clinic name, matched as text. For a place use `near`."
        },
        "near": {
          "type": "string",
          "minLength": 2,
          "maxLength": 64,
          "description": "A UK postcode, outcode or town, e.g. \"M1 1AE\", \"LS6\" or \"Bristol\". Sorts nearest first and adds miles."
        },
        "radiusMiles": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 500,
          "description": "Only within this many miles of `near`. Ignored without `near`."
        },
        "condition": {
          "type": "string",
          "maxLength": 120,
          "description": "Only clinics whose published policy lists this condition. One of: Anxiety / Depression; PTSD; Insomnia / Sleep disorders; Chronic pain; Neuropathic pain; Multiple Sclerosis / Spasticity; Cancer symptoms; IBD (Crohn's / Ulcerative Colitis); Migraine; Arthritis / inflammatory pain; ADHD / Autism spectrum symptoms; Endometriosis / women's health symptoms. A listed condition is the clinic's referral scope, never a statement that anyone qualifies."
        },
        "consultationType": {
          "type": "string",
          "enum": [
            "ONLINE",
            "IN_PERSON",
            "PHONE"
          ],
          "description": "Only clinics offering ONLINE (video), IN_PERSON or PHONE."
        },
        "cqc": {
          "type": "string",
          "enum": [
            "GOOD_OR_BETTER",
            "OUTSTANDING",
            "GOOD",
            "REQUIRES_IMPROVEMENT",
            "NOT_RATED"
          ],
          "description": "CQC rating filter; GOOD_OR_BETTER keeps Good and Outstanding."
        },
        "maxFirstConsultationFee": {
          "type": "number",
          "exclusiveMinimum": 0,
          "description": "Only clinics whose first consultation costs at most this, in GBP."
        },
        "acceptingPatients": {
          "type": "boolean",
          "description": "Only clinics showing 'Accepting patients' (an active published policy)."
        },
        "patientType": {
          "type": "string",
          "enum": [
            "NEW_PATIENT",
            "TRANSFER",
            "ACTIVE_PATIENT"
          ],
          "description": "NEW_PATIENT, TRANSFER or ACTIVE_PATIENT. Drops clinics whose policy does not take it, and prices year one for that route."
        },
        "sort": {
          "type": "string",
          "enum": [
            "distance",
            "az",
            "za",
            "cheapest",
            "dearest",
            "rating"
          ],
          "description": "distance (default with `near`), az (default otherwise), za, cheapest / dearest by year-one clinic fees, rating."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 25,
          "description": "How many to return, 1-25. Default 10."
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 500,
          "description": "Skip this many results, for the next page (the answer says which offset comes next). Default 0."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "find_clinics",
    "title": "Find medical cannabis clinics"
  },
  {
    "description": "Find UK pharmacies that dispense cannabis-based medicines against a prescription a clinic has already issued. Use `near` (postcode or town) for nearest first with miles; filter by delivery, in-person collection and review score. Returns up to 25 pharmacies at a time (page on with `offset`) with slug, page URL, town, distance, delivery and collection, and review score. A pharmacy cannot prescribe. It does not return stock, prices, or which products a pharmacy holds: those are shown only to patients and professionals with access. For delivery prices and GPhC registration use get_listing, or compare_providers for several.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 120,
          "description": "Pharmacy name, matched as text. For a place use `near`."
        },
        "near": {
          "type": "string",
          "minLength": 2,
          "maxLength": 64,
          "description": "A UK postcode, outcode or town, e.g. \"M1 1AE\", \"LS6\" or \"Bristol\". Sorts nearest first and adds miles."
        },
        "radiusMiles": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 500,
          "description": "Only within this many miles of `near`. Ignored without `near`."
        },
        "delivers": {
          "type": "boolean",
          "description": "Only pharmacies that deliver (most dispense UK-wide by post)."
        },
        "collection": {
          "type": "boolean",
          "description": "Only pharmacies offering in-person collection."
        },
        "minRating": {
          "type": "string",
          "enum": [
            "3_plus",
            "4_plus"
          ],
          "description": "Only pharmacies with patient reviews averaging 3+ or 4+."
        },
        "sort": {
          "type": "string",
          "enum": [
            "distance",
            "az",
            "za",
            "city",
            "rating"
          ],
          "description": "distance (default with `near`), az (default otherwise), za, city, rating."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 25,
          "description": "How many to return, 1-25. Default 10."
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 500,
          "description": "Skip this many results, for the next page (the answer says which offset comes next). Default 0."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "find_pharmacies",
    "title": "Find dispensing pharmacies"
  },
  {
    "description": "Find cannabis-based medicines on the UK market by product, brand or strain name, or by dose form. Returns up to 25 products at a time (page on with `offset`) with page URL, slug, brand, dose form, THC and CBD content, and the latest price a UK pharmacy charged (naming no pharmacy) when Findabis publishes one. It does not return stock, pack sizes on offer, per-pharmacy prices or which pharmacies dispense a product: those are shown only to patients and professionals with access. A listing is not a statement that a product suits anyone. For one product in full, use get_product with its slug.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 120,
          "description": "Product, brand or strain name, e.g. \"Pink Kush\" or \"Tilray\". Omit to browse."
        },
        "category": {
          "type": "string",
          "enum": [
            "FLOWER",
            "OIL",
            "CAPSULE",
            "EDIBLE",
            "TOPICAL",
            "CARTRIDGE",
            "HASH"
          ],
          "description": "Dose form. CARTRIDGE is a vape cartridge."
        },
        "sort": {
          "type": "string",
          "enum": [
            "name_asc",
            "name_desc"
          ],
          "description": "Alphabetical, name_asc (default) or name_desc."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 25,
          "description": "How many to return, 1-25. Default 10."
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 500,
          "description": "Skip this many results, for the next page (the answer says which offset comes next). Default 0."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "find_products",
    "title": "Find medical cannabis products"
  },
  {
    "description": "Everything public about one product, by its slug from find_products or search_findabis: dose form and strength, strain and brand, terpenes, what it contains (carrier oil, allergens, capsule shell), dosage and storage notes, patient leaflets and FAQs, and its price range across UK pharmacies when Findabis publishes one. Not returned: stock, pack sizes on offer, and which pharmacies dispense it at what price — the product page shows those only to patients and professionals with access. It describes the product, never who should take it.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "slug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "The product page slug from find_products or search_findabis, e.g. \"demo-kush-t20-c1\"."
        }
      },
      "required": [
        "slug"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "get_product",
    "title": "Get one product in full"
  },
  {
    "description": "Find cannabis strain profiles by name or genetics (Indica, Sativa or Hybrid). Returns up to 25 strains at a time (page on with `offset`) with page URL, slug, genetics and THC and CBD ranges. A strain is a plant lineage, not something a pharmacy dispenses — use find_products for that. Findabis publishes no effects, medical uses or side effects for strains, so none are returned and none should be inferred. For terpenes, flavours and lineage, use get_listing with kind \"strain\".",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 120,
          "description": "Strain name or nickname, e.g. \"Gelato\". Omit to browse."
        },
        "genetics": {
          "type": "string",
          "enum": [
            "Indica",
            "Sativa",
            "Hybrid"
          ],
          "description": "The strain type: Indica, Sativa or Hybrid."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 25,
          "description": "How many to return, 1-25. Default 10."
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 500,
          "description": "Skip this many results, for the next page (the answer says which offset comes next). Default 0."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "find_strains",
    "title": "Find cannabis strains"
  },
  {
    "description": "Find the brands (makers) of cannabis-based medicines listed on Findabis, by name or by the dose forms they make. Returns up to 25 brands at a time (page on with `offset`) with slug, page URL, town and country, website, and how many of their products Findabis lists — a count, never stock or which pharmacies hold them. Sorted by name or by product count, never by sponsorship. A listing is not an endorsement. For one brand in full, use get_listing with kind \"brand\"; for its products, find_products with the brand name as `query`.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 120,
          "description": "Brand name, matched as text. Omit to browse."
        },
        "category": {
          "type": "string",
          "enum": [
            "FLOWER",
            "OIL",
            "CAPSULE",
            "EDIBLE",
            "TOPICAL",
            "CARTRIDGE",
            "HASH"
          ],
          "description": "Only brands with a listed product in this dose form. CARTRIDGE is a vape cartridge."
        },
        "sort": {
          "type": "string",
          "enum": [
            "name_asc",
            "name_desc",
            "products_desc"
          ],
          "description": "name_asc (default), name_desc, or products_desc (most listed products first)."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 25,
          "description": "How many to return, 1-25. Default 10."
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 500,
          "description": "Skip this many results, for the next page (the answer says which offset comes next). Default 0."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "find_brands",
    "title": "Find medical cannabis brands"
  },
  {
    "description": "The public facts on one clinic, pharmacy, strain or brand page, by `kind` and the page `slug` from find_clinics, find_pharmacies, find_strains, find_brands or search_findabis. Clinic: address, consultation types and fees, published price list, CQC rating, which patients its policy takes, partner pharmacies. Pharmacy: address, delivery and collection, delivery prices, GPhC registration, partner clinics. Strain: genetics, cannabinoid ranges, terpenes, flavours, lineage, products made from it. Brand: location, website and products. Not returned: stock, per-pharmacy medicine prices, staff, or anything about patients. For a product, use get_product.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "clinic",
            "pharmacy",
            "strain",
            "brand"
          ],
          "description": "What the slug names: clinic, pharmacy, strain or brand."
        },
        "slug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "pattern": "^[a-z0-9][a-z0-9-]*$",
          "description": "The page slug from a find_* tool or search_findabis, e.g. \"green-leaf-clinic\"."
        }
      },
      "required": [
        "kind",
        "slug"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "get_listing",
    "title": "Get one clinic, pharmacy, strain or brand"
  },
  {
    "description": "Two to six clinics, or two to six pharmacies, side by side by slug. Clinics: first and follow-up fees, estimated year-one and later-year clinic fees with a line-by-line breakdown for the patient type and visit counts you give, consultation types, CQC rating, reviews and whether accepting patients. Pharmacies: delivery and its cheapest price, free-delivery threshold, collection, GPhC registration and inspection outcome, reviews. Use it for 'which is cheapest', 'what's the difference between'. Services only: it never compares medicines or medicine prices, and the figures are each provider's published ones.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "clinic",
            "pharmacy"
          ],
          "description": "Compare clinics or pharmacies (not both at once)."
        },
        "slugs": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200,
            "pattern": "^[a-z0-9][a-z0-9-]*$",
            "description": "The page slug from a find_* tool or search_findabis, e.g. \"green-leaf-clinic\"."
          },
          "minItems": 2,
          "maxItems": 6,
          "description": "2-6 page slugs from find_clinics / find_pharmacies."
        },
        "patientType": {
          "type": "string",
          "enum": [
            "NEW_PATIENT",
            "TRANSFER",
            "ACTIVE_PATIENT"
          ],
          "description": "Clinics: price year one as NEW_PATIENT (default), TRANSFER or ACTIVE_PATIENT."
        },
        "followUpsPerYear": {
          "type": "integer",
          "minimum": 0,
          "maximum": 24,
          "description": "Clinics: follow-up consultations a year. Default 4."
        },
        "prescriptionsPerYear": {
          "type": "integer",
          "minimum": 0,
          "maximum": 24,
          "description": "Clinics: repeat prescriptions a year. Default 12."
        }
      },
      "required": [
        "kind",
        "slugs"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "compare_providers",
    "title": "Compare clinics or pharmacies"
  },
  {
    "description": "One text search across clinics, pharmacies, products, strains and brands. Use it when you do not yet know which kind the question is about, or to turn a name into a slug; then call the specific tool, which returns more detail. Returns names, kinds, slugs and page URLs only — no prices, stock or medical information.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "minLength": 2,
          "maxLength": 120,
          "description": "What to look for: a name, brand, strain, town or postcode."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 20,
          "description": "Most results per kind, 1-20. Default 8."
        }
      },
      "required": [
        "query"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "search_findabis",
    "title": "Search everything"
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `abisguide error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class AbisguideClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).ABISGUIDE_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "abisguide", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): AbisguideClient {
  return new AbisguideClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new AbisguideClient(deps).callTool(name, args);
}
