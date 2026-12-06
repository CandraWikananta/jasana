import { beforeEach, describe, expect, it, vi } from "vitest"

const incoming = vi.hoisted(() => ({ headers: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => incoming.headers }))

import { visitorHeaders } from "./visitor-headers"

describe("visitorHeaders (W9b Bagian 2 butir 0)", () => {
  beforeEach(() => {
    incoming.headers = new Headers()
  })

  it("meneruskan entri X-Forwarded-For paling kanan, sama dengan route sesi (D232)", async () => {
    incoming.headers = new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.7", "user-agent": "Mozilla/5.0" })
    expect(await visitorHeaders()).toEqual({ "X-Forwarded-For": "203.0.113.7" })
  })

  it("tanpa X-Forwarded-For masuk, tidak ada yang dikarang", async () => {
    expect(await visitorHeaders()).toEqual({})
    incoming.headers = new Headers({ "x-forwarded-for": " , " })
    expect(await visitorHeaders()).toEqual({})
  })
})
