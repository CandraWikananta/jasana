"use client"

import { useQuery } from "@tanstack/react-query"
import { qk } from "@/lib/query-keys"
import { getPublicSettings } from "./api"

/** Admin bisa mengubah nilainya kapan saja, tapi jarang; server tetap penentu lewat 422. */
export function usePublicSettings() {
  return useQuery({ queryKey: qk.publicSettings, queryFn: getPublicSettings, staleTime: 5 * 60_000 })
}
