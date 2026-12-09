# abisguide

UK medical-cannabis directory: clinics, pharmacies, products, strains and brands. abisguide is a local forwarding client for the hosted MCP service at findabis.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`find_clinics`** — Find UK clinics that can prescribe cannabis-based medicines.
- **`find_pharmacies`** — Find UK pharmacies that dispense cannabis-based medicines against a prescription a clinic has already issued.
- **`find_products`** — Find cannabis-based medicines on the UK market by product, brand or strain name, or by dose form.
- **`get_product`** — Everything public about one product, by its slug from find_products or search_findabis: dose form and strength, strain and brand, terpenes, what it contains (carrier oil, allergens, capsule shell), dosage and storage notes, patient leaflets and FAQs, and its price range across UK pharmacies when ... Required: `slug`.
- **`find_strains`** — Find cannabis strain profiles by name or genetics (Indica, Sativa or Hybrid).
- **`find_brands`** — Find the brands (makers) of cannabis-based medicines listed on Findabis, by name or by the dose forms they make.
- **`get_listing`** — The public facts on one clinic, pharmacy, strain or brand page, by `kind` and the page `slug` from find_clinics, find_pharmacies, find_strains, find_brands or search_findabis. Required: `kind`, `slug`.
- **`compare_providers`** — Two to six clinics, or two to six pharmacies, side by side by slug. Required: `kind`, `slugs`.
- **`search_findabis`** — One text search across clinics, pharmacies, products, strains and brands. Required: `query`.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/abisguide mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "abisguide": {
      "command": "npx",
      "args": ["-y", "@reneturcios/abisguide", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/abisguide
docker run --rm ghcr.io/cloudcorprecords/abisguide find_clinics '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
abisguide find_clinics '{}'
abisguide find_pharmacies '{}'
abisguide --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `ABISGUIDE_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://findabis.com/api/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so abisguide sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `abisguide error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The full captured surface is 9 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
