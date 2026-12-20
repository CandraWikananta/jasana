import { describe, expect, it } from "vitest"
import type { OwnerOptionPrice } from "@/types/api/listing"
import { editorSteps, initialStep, stepDone, stepOf } from "./editor-steps"
import { DEFS, ownerListing } from "./fixtures"
import { publishRules } from "./publish-rules"

const offered: OwnerOptionPrice = {
  attribute_key: "jenis_pekerjaan",
  label: "Jenis pekerjaan",
  data_type: "SELECT",
  pricing_mode: "FLAT_PER_OPTION",
  unit: null,
  option_value: "Ganti MCB",
  price_delta: 0,
  duration_minutes: null,
  is_offered: true,
}
const worker = { id: "w1", display_name: "Pemilik" }
const rulesOf = (listing: ReturnType<typeof ownerListing>) => publishRules({ listing, defs: DEFS, providerType: "BUSINESS", dirty: [] })

describe("editorSteps (usulan D437)", () => {
  it("usaha dengan pekerja punya langkah Pekerja, perorangan tidak", () => {
    expect(editorSteps("BUSINESS")).toEqual(["info", "pilihan", "foto", "pekerja", "tayang"])
    expect(editorSteps("INDIVIDUAL")).toEqual(["info", "pilihan", "foto", "tayang"])
  })

  it("FAQ ada di langkah Foto dan FAQ", () => {
    expect(stepOf("faq")).toBe("foto")
    expect(stepOf("pekerja")).toBe("pekerja")
  })
})

describe("initialStep", () => {
  const steps = editorSteps("BUSINESS")

  it("draf baru dibuka di langkah wajib pertama yang belum lengkap", () => {
    const fresh = ownerListing()
    expect(initialStep(steps, fresh, rulesOf(fresh))).toBe("pilihan")
    const priced = ownerListing({ option_prices: [offered] })
    expect(initialStep(steps, priced, rulesOf(priced))).toBe("pekerja")
  })

  it("Foto dan FAQ opsional dilewati; semua syarat terpenuhi membuka Tayangkan", () => {
    const ready = ownerListing({ option_prices: [offered], workers: [worker] })
    expect(initialStep(steps, ready, rulesOf(ready))).toBe("tayang")
    expect(initialStep(steps, { ...ready, status: "INACTIVE" }, rulesOf(ready))).toBe("tayang")
  })

  it("jasa yang tayang atau ditangguhkan dibuka di Info jasa", () => {
    const active = ownerListing({ option_prices: [offered], workers: [worker], status: "ACTIVE" })
    expect(initialStep(steps, active, rulesOf(active))).toBe("info")
    expect(initialStep(steps, { ...active, status: "SUSPENDED" }, rulesOf(active))).toBe("info")
  })
})

describe("stepDone", () => {
  it("Foto dan FAQ lengkap kalau ada foto atau FAQ; Tayangkan lengkap kalau ACTIVE", () => {
    const base = ownerListing()
    expect(stepDone("foto", base, rulesOf(base))).toBe(false)
    const withFaq = ownerListing({ faqs: [{ id: "f1", question: "Q?", answer: "A.", display_order: 1 }] })
    expect(stepDone("foto", withFaq, rulesOf(withFaq))).toBe(true)
    expect(stepDone("tayang", base, rulesOf(base))).toBe(false)
    expect(stepDone("tayang", { ...base, status: "ACTIVE" }, rulesOf(base))).toBe(true)
  })
})
