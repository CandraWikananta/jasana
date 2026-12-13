"use client"

import { useCallback } from "react"

/**
 * Usulan D410: ilustrasi beranda berputar hanya selama terlihat. Di luar layar seluruh animasinya dijeda lewat
 * `data-paused` (CSS module: animation-play-state), sehingga HP tidak menghitung frame yang tidak dilihat dan
 * semua bagian tetap satu jam saat dilanjutkan. Penanda di DOM, bukan state React: tanpa render ulang.
 */
export function IllustrationMotion(props: React.ComponentProps<"div">) {
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) delete el.dataset.paused
      else el.dataset.paused = ""
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return <div ref={ref} {...props} />
}
