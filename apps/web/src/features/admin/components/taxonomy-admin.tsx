"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Lightbulb } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useId, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { EmptyState } from "@/components/shared/empty-state"
import { MoneyText } from "@/components/shared/money-text"
import { ResetOnLeave } from "@/components/shared/reset-on-leave"
import { EnumBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Pagination } from "@/components/ui/pagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { errorView, pagesOf, TableSkeleton, When } from "@/features/wallet/components/wallet-tables"
import { ApiError } from "@/lib/api-client"
import { ATTRIBUTE_ROLE_LABEL, ATTRIBUTE_TYPE_LABEL, TAXONOMY_REQUEST_STATUS_META, TAXONOMY_REQUEST_TYPE_LABEL } from "@/lib/enum-labels"
import { formatAngka } from "@/lib/format"
import { formatTanggalJam } from "@/lib/time"
import type { TaxonomyRequest } from "@/types/api/admin"
import type { AdminCategory, AdminSubcategory, Attribute } from "@/types/api/catalog"
import type { TaxonomyRequestStatus, TaxonomyRequestType } from "@/types/api/enums"
import { DURATION_MAX, DURATION_MIN, hasValueList, isTimedAttribute } from "../catalog-rules"
import { useAdminCatalog, useDecideTaxonomyRequest, useTaxonomyRequests } from "../queries"
import { DecisionDialog, DetailRow, ReasonField, reasonError, StatusFilter, useQueueParams, type PendingDecision } from "./admin-shared"
import { AttributeForm } from "./attribute-form"
import { Field, FormFailure, SubcategoryForm, useServerError } from "./catalog-forms"

const STATUSES = ["PENDING", "APPROVED", "REJECTED", "MERGED"] as const satisfies readonly TaxonomyRequestStatus[]
const STATUS_OPTIONS = STATUSES.map((s) => ({ value: s, label: TAXONOMY_REQUEST_STATUS_META[s].label }))
const TYPES = ["NEW_SUBCATEGORY", "NEW_ATTRIBUTE", "NEW_ATTRIBUTE_OPTION"] as const satisfies readonly TaxonomyRequestType[]
const ALL_TYPES = "SEMUA"
const BOOKING_MODE_LABEL = { SCHEDULED: "Terjadwal", AVAILABLE_NOW: "Sekarang", BOTH: "Terjadwal dan Sekarang" } as const

interface Lookup {
  sub: AdminSubcategory | null
  attribute: Attribute | null
}

function lookup(catalog: AdminCategory[] | undefined, r: TaxonomyRequest): Lookup {
  const sub = (r.subcategory && catalog?.flatMap((c) => c.subcategories).find((s) => s.id === r.subcategory!.id)) || null
  const attribute = (r.attribute_key && sub?.attributes.find((a) => a.attribute_key === r.attribute_key)) || null
  return { sub, attribute }
}

function target(r: TaxonomyRequest, l: Lookup): string {
  if (r.request_type === "NEW_SUBCATEGORY") return r.category?.name ?? "–"
  if (r.request_type === "NEW_ATTRIBUTE") return r.subcategory?.name ?? "–"
  return `${r.subcategory?.name ?? "–"} · ${l.attribute?.label ?? r.attribute_label ?? r.attribute_key ?? "–"}`
}

/** /admin/usulan (PRD Frontend 4.2, W7b). Sheet, isian alasan, dan formulir definisi di dalam ResetOnLeave. */
export function TaxonomyAdmin() {
  return (
    <ResetOnLeave>
      <TaxonomyView />
    </ResetOnLeave>
  )
}

function TaxonomyView() {
  // Backend memakai PENDING kalau status kosong, jadi tidak ada pilihan "Semua status" (D339: yang menunggu dulu).
  const { status, page, href, setStatus } = useQueueParams(STATUSES, "PENDING")
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const rawType = params.get("jenis")
  const type = TYPES.includes(rawType as TaxonomyRequestType) ? (rawType as TaxonomyRequestType) : null
  const { data, error, isPending, refetch } = useTaxonomyRequests(status, type, page)
  const catalog = useAdminCatalog()
  const [selected, setSelected] = useState<TaxonomyRequest | null>(null)
  const typeId = useId()

  function setType(next: TaxonomyRequestType | null) {
    const query = new URLSearchParams(params)
    query.delete("halaman")
    if (next) query.set("jenis", next)
    else query.delete("jenis")
    const qs = query.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1 font-bold text-balance">Usulan</h1>
        <p className="text-sm text-muted-foreground">Usulan jenis jasa, isian, dan nilai pilihan dari penyedia.</p>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row">
        <StatusFilter value={status} options={STATUS_OPTIONS} onChange={setStatus} allowAll={false} />
        <div className="flex flex-col gap-2 sm:w-64">
          <Label htmlFor={typeId}>Jenis</Label>
          <Select value={type ?? ALL_TYPES} onValueChange={(v) => setType(v === ALL_TYPES ? null : (v as TaxonomyRequestType))}>
            <SelectTrigger id={typeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {TAXONOMY_REQUEST_TYPE_LABEL[t]}
                </SelectItem>
              ))}
              <SelectItem value={ALL_TYPES}>Semua jenis</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {isPending ? (
        <TableSkeleton label="Memuat usulan" columns={6} />
      ) : !data ? (
        errorView(error, () => void refetch())
      ) : (data.meta?.total ?? data.data.length) === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title="Tidak ada usulan"
          description={`Belum ada usulan berstatus ${TAXONOMY_REQUEST_STATUS_META[status ?? "PENDING"].label.toLowerCase()}${type ? ` untuk jenis ${TAXONOMY_REQUEST_TYPE_LABEL[type].toLowerCase()}` : ""}.`}
          className="rounded-lg border border-dashed border-border"
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Table label="Antrean usulan">
            <TableHeader>
              <TableRow>
                <TableHead>Diajukan</TableHead>
                <TableHead>Penyedia</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Usulan</TableHead>
                <TableHead>Untuk</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <When iso={r.created_at} />
                  </TableCell>
                  <TableCell>{r.provider.name}</TableCell>
                  <TableCell>{TAXONOMY_REQUEST_TYPE_LABEL[r.request_type]}</TableCell>
                  <TableCell className="min-w-40 font-medium whitespace-normal">{r.proposed_name}</TableCell>
                  <TableCell className="min-w-48 whitespace-normal">{target(r, lookup(catalog.data, r))}</TableCell>
                  <TableCell>
                    <EnumBadge meta={TAXONOMY_REQUEST_STATUS_META[r.status]} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setSelected(r)}>
                      Periksa<span className="sr-only">{` usulan ${r.proposed_name}`}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} totalPages={pagesOf(data.meta?.total)} href={(p) => href({ page: p })} />
        </div>
      )}
      <TaxonomySheet request={selected} catalog={catalog.data} onChange={setSelected} />
    </div>
  )
}

type Mode = "view" | "approve" | "reject"

function TaxonomySheet({
  request: r,
  catalog,
  onChange,
}: {
  request: TaxonomyRequest | null
  catalog: AdminCategory[] | undefined
  onChange: (r: TaxonomyRequest | null) => void
}) {
  const decide = useDecideTaxonomyRequest()
  const formId = useId()
  const [mode, setMode] = useState<Mode>("view")
  const [reason, setReason] = useState("")
  const [reasonErr, setReasonErr] = useState<string | null>(null)
  const [serverError, setServerError] = useState<unknown>(null)
  const [decision, setDecision] = useState<PendingDecision | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)

  function reset() {
    setMode("view")
    setReason("")
    setReasonErr(null)
    setServerError(null)
  }
  function close() {
    onChange(null)
    reset()
  }

  if (!r) return <Sheet open={false} />
  const l = lookup(catalog, r)
  const busy = decide.isPending

  /** Konfirmasi setiap putusan (D338). Galat 422 dikembalikan ke formulir, dialog ditutup. */
  const askApprove = (definition: Record<string, unknown>) =>
    setDecision({
      title: "Setujui usulan ini?",
      description: <ApproveSummary request={r} lookup={l} definition={definition} />,
      confirmLabel: "Setujui",
      pendingLabel: "Menyetujui…",
      run: async () => {
        setServerError(null)
        try {
          const next = await decide.mutateAsync([r.id, { decision: "APPROVED", definition }])
          onChange(next)
          setMode("view")
          toast.success("Usulan disetujui")
        } catch (err) {
          if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
            setServerError(err)
            return
          }
          throw err
        }
      },
    })

  function askReject() {
    const err = reasonError(reason)
    setReasonErr(err)
    if (err) {
      reasonRef.current?.focus()
      return
    }
    setDecision({
      title: "Tolak usulan ini?",
      description: <p>{`Alasan penolakan dikirim ke ${r!.provider.name}.`}</p>,
      confirmLabel: "Tolak usulan",
      pendingLabel: "Menolak…",
      destructive: true,
      run: async () => {
        onChange(await decide.mutateAsync([r!.id, { decision: "REJECTED", admin_note: reason.trim() }]))
        reset()
        toast.success("Usulan ditolak")
      },
    })
  }

  const approveBlocked =
    !catalog ? "Memuat katalog…" : r.request_type !== "NEW_SUBCATEGORY" && !l.sub ? "Sub-kategori tujuan sudah tidak ada." : r.request_type === "NEW_ATTRIBUTE_OPTION" && !l.attribute ? "Isian tujuan sudah tidak ada." : null

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !busy && close()}>
        <SheetContent className="w-full sm:max-w-lg">
          <SheetHeader className="pr-14">
            <SheetTitle>{r.proposed_name}</SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-wrap items-center gap-2">
                <EnumBadge meta={TAXONOMY_REQUEST_STATUS_META[r.status]} />
                <span>{TAXONOMY_REQUEST_TYPE_LABEL[r.request_type]}</span>
              </div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 pb-4">
            {mode === "approve" ? (
              <ApproveForm formId={formId} request={r} lookup={l} serverError={serverError} onValid={askApprove} />
            ) : (
              <RequestDetail request={r} lookup={l} />
            )}
            {mode === "reject" && (
              <ReasonField
                inputRef={reasonRef}
                value={reason}
                onChange={(v) => {
                  setReason(v)
                  if (reasonErr && !reasonError(v)) setReasonErr(null)
                }}
                error={reasonErr}
                disabled={busy}
                hint="Alasan dikirim ke penyedia yang mengusulkan."
              />
            )}
            {mode === "view" && r.status === "PENDING" && approveBlocked && catalog && (
              <p className="text-sm text-muted-foreground">{`Belum bisa disetujui: ${approveBlocked}`}</p>
            )}
          </div>
          {r.status === "PENDING" && (
            <SheetFooter className="flex-row flex-wrap justify-end border-t border-border">
              {mode === "view" ? (
                <>
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => setMode("reject")}>
                    Tolak
                  </Button>
                  <Button size="sm" disabled={busy || approveBlocked !== null} onClick={() => setMode("approve")}>
                    Setujui
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" disabled={busy} onClick={reset}>
                    Batal
                  </Button>
                  {mode === "reject" ? (
                    <Button size="sm" disabled={busy} onClick={askReject}>
                      Tolak usulan
                    </Button>
                  ) : (
                    // key: tanpa ini React memakai ulang node tombol "Setujui", sehingga klik yang membuka formulir
                    // langsung mengirimnya (aksi bawaan klik dibaca setelah tombol berubah jadi type=submit).
                    <Button key="kirim-setujui" type="submit" form={formId} size="sm" disabled={busy}>
                      Setujui usulan
                    </Button>
                  )}
                </>
              )}
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </>
  )
}

const range = (min: number | null, max: number | null, unit: (n: number) => React.ReactNode) =>
  min == null && max == null ? null : (
    <>
      {min == null ? "…" : unit(min)} sampai {max == null ? "…" : unit(max)}
    </>
  )

function RequestDetail({ request: r, lookup: l }: { request: TaxonomyRequest; lookup: Lookup }) {
  const duration = range(r.duration_min_minutes, r.duration_max_minutes, (n) => `${formatAngka(n)} menit`)
  const market = range(r.market_price_min, r.market_price_max, (n) => <MoneyText amount={n} />)
  const resultHref =
    r.status === "APPROVED"
      ? r.request_type === "NEW_SUBCATEGORY"
        ? r.resulting_id && `/admin/katalog/${r.resulting_id}`
        : r.subcategory && `/admin/katalog/${r.subcategory.id}`
      : null
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-col gap-4">
        <DetailRow label="Penyedia">{r.provider.name}</DetailRow>
        <DetailRow label="Diajukan">{formatTanggalJam(r.created_at)}</DetailRow>
        {r.request_type === "NEW_SUBCATEGORY" ? (
          <>
            <DetailRow label="Kategori">{r.category?.name ?? "–"}</DetailRow>
            {r.work_description && <DetailRow label="Gambaran pekerjaan">{r.work_description}</DetailRow>}
            {r.price_factors && <DetailRow label="Yang memengaruhi harga">{r.price_factors}</DetailRow>}
            {r.common_questions && <DetailRow label="Pertanyaan yang sering muncul">{r.common_questions}</DetailRow>}
            {duration && <DetailRow label="Lama pengerjaan">{duration}</DetailRow>}
            {r.booking_mode_suggestion && <DetailRow label="Cara pesan">{BOOKING_MODE_LABEL[r.booking_mode_suggestion]}</DetailRow>}
            {market && <DetailRow label="Harga pasaran">{market}</DetailRow>}
          </>
        ) : (
          <DetailRow label="Sub-kategori">{r.subcategory?.name ?? "–"}</DetailRow>
        )}
        {r.request_type === "NEW_ATTRIBUTE" && (
          <>
            {r.proposed_role && <DetailRow label="Peran yang diusulkan">{ATTRIBUTE_ROLE_LABEL[r.proposed_role]}</DetailRow>}
            {r.proposed_data_type && <DetailRow label="Tipe yang diusulkan">{ATTRIBUTE_TYPE_LABEL[r.proposed_data_type]}</DetailRow>}
            {r.affects_price !== null && <DetailRow label="Memengaruhi harga">{r.affects_price ? "Ya" : "Tidak"}</DetailRow>}
            {r.proposed_options && <DetailRow label="Nilai yang diusulkan">{r.proposed_options}</DetailRow>}
          </>
        )}
        {r.request_type === "NEW_ATTRIBUTE_OPTION" && (
          <>
            <DetailRow label="Isian">{l.attribute?.label ?? r.attribute_label ?? r.attribute_key}</DetailRow>
            {l.attribute?.options && (
              <DetailRow label="Nilai yang sudah ada">
                {l.attribute.options.map((o) => (o.is_active ? o.value : `${o.value} (nonaktif)`)).join(", ")}
              </DetailRow>
            )}
          </>
        )}
        {r.reason && <DetailRow label="Alasan penyedia">{r.reason}</DetailRow>}
        {r.reviewed_at && <DetailRow label="Diputus">{formatTanggalJam(r.reviewed_at)}</DetailRow>}
        {r.admin_note && <DetailRow label={r.status === "REJECTED" ? "Alasan penolakan" : "Catatan admin"}>{r.admin_note}</DetailRow>}
      </dl>
      {r.status === "APPROVED" && r.request_type === "NEW_SUBCATEGORY" && (
        <p className="text-sm text-muted-foreground">Sub-kategori dibuat nonaktif. Lengkapi isiannya, lalu aktifkan (D88).</p>
      )}
      {resultHref && (
        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href={resultHref}>{r.request_type === "NEW_SUBCATEGORY" ? "Lengkapi isian" : "Buka sub-kategori"}</Link>
        </Button>
      )}
    </div>
  )
}

/** Formulir definisi sesuai jenis usulan, terisi dari usulan penyedia. */
function ApproveForm({
  formId,
  request: r,
  lookup: l,
  serverError,
  onValid,
}: {
  formId: string
  request: TaxonomyRequest
  lookup: Lookup
  serverError: unknown
  onValid: (definition: Record<string, unknown>) => void
}) {
  if (r.request_type === "NEW_SUBCATEGORY")
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{`Sub-kategori baru di ${r.category?.name ?? "kategori usulan"}, dibuat nonaktif (D88).`}</p>
        <SubcategoryForm
          formId={formId}
          initial={{
            name: r.proposed_name,
            description: r.work_description,
            suggested_price_min: r.market_price_min,
            suggested_price_max: r.market_price_max,
            estimated_duration_minutes: r.duration_max_minutes ?? r.duration_min_minutes,
          }}
          editing={false}
          serverError={serverError}
          onValid={onValid}
        />
      </div>
    )
  if (r.request_type === "NEW_ATTRIBUTE") {
    const listType = r.proposed_data_type && hasValueList(r.proposed_data_type)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{`Isian baru di ${r.subcategory?.name ?? "sub-kategori usulan"}.`}</p>
        <AttributeForm
          formId={formId}
          attribute={null}
          draft={{
            label: r.proposed_name,
            attribute_role: r.proposed_role,
            data_type: r.proposed_data_type,
            values: listType ? (r.proposed_options ?? "").split(/[,;\n]/).map((v) => v.trim()).filter(Boolean) : undefined,
          }}
          siblings={l.sub?.attributes ?? []}
          fromProposal
          serverError={serverError}
          onValid={onValid}
        />
      </div>
    )
  }
  return <OptionApproveForm formId={formId} request={r} attribute={l.attribute} serverError={serverError} onValid={onValid} />
}

const OPTION_FIELDS = {
  option_value: { path: "option_value", label: "Nilai" },
  duration_minutes: { path: "duration_minutes", label: "Durasi" },
} as const

function OptionApproveForm({
  formId,
  request: r,
  attribute,
  serverError,
  onValid,
}: {
  formId: string
  request: TaxonomyRequest
  attribute: Attribute | null
  serverError: unknown
  onValid: (definition: Record<string, unknown>) => void
}) {
  const timed = attribute ? isTimedAttribute(attribute) : false
  const existing = new Set(attribute?.options?.map((o) => o.value) ?? [])
  const schema = z.object({
    option_value: z
      .string()
      .trim()
      .min(1, "Isi nilai")
      .max(100, "Nilai paling panjang 100 karakter")
      .refine((v) => !existing.has(v), "Nilai ini sudah ada di isian ini"),
    duration_minutes: z
      .string()
      .trim()
      .refine((v) => !timed || (/^\d+$/.test(v) && Number(v) >= DURATION_MIN && Number(v) <= DURATION_MAX), `Isi durasi ${DURATION_MIN} sampai ${DURATION_MAX} menit`),
  })
  type Values = z.infer<typeof schema>
  const { register, handleSubmit, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { option_value: r.proposed_name, duration_minutes: "" },
  })
  const failure = useServerError(serverError, OPTION_FIELDS, setError)
  const e = formState.errors

  return (
    <form
      id={formId}
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((v) => onValid({ option_value: v.option_value, ...(timed ? { duration_minutes: Number(v.duration_minutes) } : {}) }))}
    >
      <FormFailure message={failure} />
      <p className="text-sm text-muted-foreground">{`Nilai baru untuk ${attribute?.label ?? r.attribute_label ?? r.attribute_key} di ${r.subcategory?.name ?? "sub-kategori usulan"}.`}</p>
      <Field label="Nilai" hint="Rapikan ejaannya supaya seragam dengan nilai yang sudah ada." error={e.option_value?.message}>
        {(p) => <Input {...p} {...register("option_value")} autoComplete="off" />}
      </Field>
      {timed && (
        <Field label="Durasi (menit)" hint="Isian ini menentukan durasi pesanan, jadi nilai baru wajib punya durasi (D100)." error={e.duration_minutes?.message}>
          {(p) => <Input {...p} {...register("duration_minutes")} inputMode="numeric" autoComplete="off" className="tabular-nums sm:w-40" />}
        </Field>
      )}
    </form>
  )
}

function ApproveSummary({ request: r, lookup: l, definition }: { request: TaxonomyRequest; lookup: Lookup; definition: Record<string, unknown> }) {
  if (r.request_type === "NEW_SUBCATEGORY")
    return <p>{`Sub-kategori “${String(definition.name)}” dibuat nonaktif di ${r.category?.name ?? "kategori usulan"}. Lengkapi isiannya sebelum diaktifkan.`}</p>
  if (r.request_type === "NEW_ATTRIBUTE")
    return <p>{`Isian “${String(definition.label)}” ditambahkan ke ${r.subcategory?.name ?? "sub-kategori"} sebagai isian opsional dan langsung tampil di formulir.`}</p>
  return <p>{`Nilai “${String(definition.option_value)}” ditambahkan ke ${l.attribute?.label ?? "isian"} dan langsung bisa dipilih.`}</p>
}
