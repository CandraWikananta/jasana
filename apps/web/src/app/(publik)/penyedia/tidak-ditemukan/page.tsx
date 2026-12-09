import { notFound } from "next/navigation"

// Tujuan rewrite proxy berstatus 404 (usulan D388, H126). Tanpa data, jadi aman diprerender; isinya dari
// not-found.tsx di sebelahnya.
export default function PenyediaMissingPage() {
  notFound()
}
