import { useCallback } from 'react'
import { useAvisos } from '@/componentes/interfaz/avisos'

/** Para las pantallas con formularios: `const fijarMensaje = useMensaje()` y `fijarMensaje({ ok, texto })` muestra un aviso flotante.
 *  `fijarMensaje(null)` no hace nada (el aviso se cierra solo o con la ✕). */
export function useMensaje() {
  const avisar = useAvisos()
  return useCallback((m: { ok: boolean; texto: string } | null) => { if (m) avisar(m.ok, m.texto) }, [avisar])
}
