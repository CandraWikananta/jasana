"use client"

import { useQueryClient } from "@tanstack/react-query"
import { MapPin, MapPinCheck } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { RowMenu } from "@/components/shared/row-menu"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { FormAlert } from "@/features/auth/components/form-alert"
import { ACTION_ICON } from "@/lib/action-icons"
import { ApiError } from "@/lib/api-error"
import { getErrorMessage, UNKNOWN_ERROR_MESSAGE } from "@/lib/error-messages"
import { qk } from "@/lib/query-keys"
import type { AddressDto } from "@/types/api/address"
import { deleteAddress, updateAddress } from "../api"
import { useAddresses } from "../queries"
import { AddressDialog } from "./address-dialog"
import { SettingsSection } from "./settings-section"

const ADD_ID = "tambah-alamat"
const menuId = (id: string) => `menu-alamat-${id}`
const focusById = (id: string) => document.getElementById(id)?.focus()

const GONE_MESSAGE = "Alamat ini sudah tidak ada."
const isGone = (error: unknown) => error instanceof ApiError && error.status === 404
const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : UNKNOWN_ERROR_MESSAGE)
/** Alamat tanpa nama dikenali dari teksnya. */
const nameOf = (address: AddressDto) => address.label ?? address.address_line

/** Daftar alamat (usulan D430). Tambah dan ubah lewat modal (usulan D438, menggantikan halaman D429). */
export function AddressesView() {
  const queryClient = useQueryClient()
  const { data, error, isPending, refetch } = useAddresses()
  const reload = () => queryClient.invalidateQueries({ queryKey: qk.addresses })
  // undefined = tertutup, null = alamat baru.
  const [editing, setEditing] = useState<AddressDto | null | undefined>(undefined)
  // Pemicu terakhir, karena saat fokus dikembalikan modal sudah tertutup dan `editing` sudah kosong.
  const opener = useRef<string>(ADD_ID)
  const open = (address: AddressDto | null) => {
    opener.current = address ? menuId(address.id) : ADD_ID
    setEditing(address)
  }

  const addButton = (
    <Button id={ADD_ID} icon={ACTION_ICON.tambah} onClick={() => open(null)}>
      Tambah alamat
    </Button>
  )

  return (
    <SettingsSection title="Alamat tersimpan" description="Pilih salah satunya saat memesan jasa.">
      {isPending ? (
        <AddressSkeleton />
      ) : !data ? (
        <ErrorState
          message={getErrorMessage(error instanceof ApiError ? error.code : null)}
          onRetry={() => void refetch()}
        />
      ) : data.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Belum ada alamat"
          description="Simpan alamat rumah atau kantormu, jadi tidak perlu diisi lagi saat memesan."
          action={addButton}
        />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {data.map((address) => (
              <li key={address.id} className="p-4 md:px-6">
                <AddressRow address={address} isOnly={data.length === 1} onChanged={reload} onEdit={() => open(address)} />
              </li>
            ))}
          </ul>
          <div className="border-t border-border p-4 md:px-6">{addButton}</div>
        </>
      )}
      <AddressDialog
        open={editing !== undefined}
        onOpenChange={(open) => !open && setEditing(undefined)}
        address={editing ?? null}
        // Dibuka dari menu baris yang sudah tertutup: fokus kembali ke pemicu menunya, atau ke Tambah alamat.
        returnFocus={() => document.getElementById(opener.current) ?? document.getElementById(ADD_ID)}
      />
    </SettingsSection>
  )
}

function AddressRow({
  address,
  isOnly,
  onChanged,
  onEdit,
}: {
  address: AddressDto
  isOnly: boolean
  onChanged: () => Promise<void>
  onEdit: () => void
}) {
  const [pending, setPending] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const name = nameOf(address)
  const area = [address.district, address.city, address.province, address.postal_code].filter(Boolean).join(", ")

  async function makeDefault() {
    setPending(true)
    try {
      await updateAddress(address.id, { is_default: true })
      await onChanged()
      toast.success(`${address.label ?? "Alamat ini"} jadi alamat utama.`)
    } catch (error) {
      toast.error(isGone(error) ? GONE_MESSAGE : messageOf(error))
      if (isGone(error)) void onChanged()
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="min-w-0 text-base font-semibold break-words">{name}</h3>
          {address.is_default && (
            <Badge tone="outline">
              <MapPinCheck aria-hidden />
              Alamat utama
            </Badge>
          )}
        </div>
        {address.label && <p className="max-w-lg text-sm break-words">{address.address_line}</p>}
        {area && <p className="max-w-lg text-sm break-words text-muted-foreground">{area}</p>}
      </div>
      <RowMenu
        id={menuId(address.id)}
        label={`Aksi alamat ${name}`}
        busy={pending}
        items={[
          { label: "Ubah", icon: ACTION_ICON.ubah, run: onEdit },
          ...(address.is_default
            ? []
            : [{ label: "Jadikan utama", icon: ACTION_ICON.jadikanUtama, run: () => void makeDefault() }]),
          { label: "Hapus", icon: ACTION_ICON.hapus, run: () => setDeleting(true) },
        ]}
      />
      <DeleteDialog address={address} isOnly={isOnly} open={deleting} setOpen={setDeleting} onDeleted={onChanged} />
    </div>
  )
}

function DeleteDialog({
  address,
  isOnly,
  open,
  setOpen,
  onDeleted,
}: {
  address: AddressDto
  isOnly: boolean
  open: boolean
  setOpen: (open: boolean) => void
  onDeleted: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  const deleted = useRef(false)

  useEffect(() => {
    if (failure) failureRef.current?.focus()
  }, [failure])

  async function confirm() {
    setFailure(null)
    setPending(true)
    try {
      await deleteAddress(address.id)
      toast.success("Alamat dihapus.")
    } catch (error) {
      if (!isGone(error)) {
        setFailure(messageOf(error))
        setPending(false)
        return
      }
      toast.error(GONE_MESSAGE)
    }
    deleted.current = true
    setOpen(false)
    await onDeleted()
    setPending(false)
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        // Toast tidak lagi menutupi dialog bawah di HP: Toaster memindahkannya ke atas (usulan D393).
        setFailure(null)
        setOpen(next)
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          // Dibuka dari menu, jadi dialog tidak punya pemicu sendiri. Setelah terhapus, barisnya ikut hilang.
          event.preventDefault()
          focusById(deleted.current ? ADD_ID : menuId(address.id))
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus alamat {address.label ?? "ini"}?</AlertDialogTitle>
          <AlertDialogDescription>
            {address.is_default && !isOnly
              ? "Alamat terbarumu yang lain jadi alamat utama. Pesanan yang sudah dibuat tidak berubah."
              : "Alamat ini tidak bisa dipilih lagi saat memesan. Pesanan yang sudah dibuat tidak berubah."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure && (
          <FormAlert tone="destructive" ref={failureRef}>
            {failure}
          </FormAlert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
          <Button icon={ACTION_ICON.hapus} variant="destructive" loading={pending} onClick={() => void confirm()}>
            {pending ? "Menghapus…" : "Hapus alamat"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function AddressSkeleton() {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-label="Memuat alamat">
      {[0, 1].map((i) => (
        <div key={i} className="flex items-start justify-between gap-2 p-4 md:px-6">
          <div className="flex flex-1 flex-col gap-0.5">
            <Skeleton className="my-2 h-7 w-32" />
            <Skeleton className="h-5 w-full max-w-72" />
            <Skeleton className="h-5 w-full max-w-64" />
          </div>
          <Skeleton className="size-11" />
        </div>
      ))}
    </div>
  )
}
