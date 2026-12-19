import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/libreria/clases'

interface Aviso { id: number; ok: boolean; texto: string }
type Avisar = (ok: boolean, texto: string) => void

const Contexto = createContext<Avisar>(() => {})

/** Avisar desde cualquier pantalla: `const avisar = useAvisos(); avisar(false, 'No se pudo guardar')`. */
export const useAvisos = () => useContext(Contexto)

const MAX_VISIBLES = 3
const DURACION_OK_MS = 5000
const DURACION_ERROR_MS = 10000 // un error se lee con calma: dura el doble

/** Avisos flotantes arriba de la pantalla: se ven aunque el formulario sea largo y estés abajo de todo. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, fijarAvisos] = useState<Aviso[]>([])
  const siguiente = useRef(0)
  const quitar = useCallback((id: number) => fijarAvisos((a) => a.filter((x) => x.id !== id)), [])
  const avisar = useCallback<Avisar>((ok, texto) => {
    const id = ++siguiente.current
    fijarAvisos((a) => [...a.filter((x) => x.texto !== texto), { id, ok, texto }].slice(-MAX_VISIBLES)) // el mismo texto no se repite
  }, [])
  const valor = useMemo(() => avisar, [avisar])
  return (
    <Contexto.Provider value={valor}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))]">
        {avisos.map((a) => <Tarjeta key={a.id} aviso={a} alCerrar={() => quitar(a.id)} />)}
      </div>
    </Contexto.Provider>
  )
}

function Tarjeta({ aviso, alCerrar }: { aviso: Aviso; alCerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(alCerrar, aviso.ok ? DURACION_OK_MS : DURACION_ERROR_MS)
    return () => clearTimeout(t)
  }, [aviso, alCerrar])
  return (
    <div
      role={aviso.ok ? 'status' : 'alert'}
      className={cn(
        'pointer-events-auto flex w-full max-w-[460px] items-start gap-3 rounded-2xl border border-border border-l-[5px] bg-card py-3 pl-4 pr-2 shadow-[0_10px_30px_-8px_rgba(42,29,33,.35)] motion-safe:animate-[rise_.25s_ease-out]',
        aviso.ok ? 'border-l-success' : 'border-l-destructive',
      )}
    >
      <span aria-hidden="true" className={cn('mt-0.5 grid size-6 flex-none place-items-center rounded-full text-sm font-bold text-white', aviso.ok ? 'bg-success' : 'bg-destructive')}>{aviso.ok ? '✓' : '!'}</span>
      <p className="m-0 flex-1 py-0.5 text-[15px] font-medium leading-snug text-foreground">{aviso.texto}</p>
      <button type="button" onClick={alCerrar} aria-label="Cerrar aviso" className="grid size-9 flex-none place-items-center rounded-full text-muted-foreground">✕</button>
    </div>
  )
}
