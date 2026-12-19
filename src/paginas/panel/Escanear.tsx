import { Navigate, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Boton } from '@/componentes/interfaz/boton'
import { Aviso } from '@/componentes/interfaz/aviso'
import { ApiError } from '@/libreria/api/http'
import { obtenerOrigen } from '@/libreria/datos'
import { errMensaje } from '@/libreria/ganchos'
import { useEscritorio } from '@/libreria/usar-media'
import { useSesion } from '@/libreria/sesion'
import jsQR from 'jsqr'

// API nativa del navegador (Chrome en Android y otros): los nombres `detect`, `formats` y `rawValue` los define el navegador.
interface Detector { detect(origen: CanvasImageSource): Promise<{ rawValue: string }[]> }
declare global { interface Window { BarcodeDetector?: new (o: { formats: string[] }) => Detector } }

/** Devuelve una funcion que lee un cuadro del video y entrega el texto del QR (o null). Usa el detector nativo y, si el
 *  navegador no lo trae (iPhone, Firefox), decodifica los cuadros con jsQR sobre un canvas. */
function crearLector(video: HTMLVideoElement): () => Promise<string | null> {
  if (window.BarcodeDetector) {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    return async () => (await detector.detect(video).catch(() => []))[0]?.rawValue ?? null
  }
  const lienzo = document.createElement('canvas')
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })
  return async () => {
    if (!ctx || !video.videoWidth) return null
    const escala = Math.min(1, 640 / video.videoWidth) // reduce el cuadro: decodifica mas rapido y alcanza para un QR de tarjeta
    lienzo.width = Math.round(video.videoWidth * escala)
    lienzo.height = Math.round(video.videoHeight * escala)
    ctx.drawImage(video, 0, 0, lienzo.width, lienzo.height)
    const { data, width, height } = ctx.getImageData(0, 0, lienzo.width, lienzo.height)
    return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

const esquina = 'absolute size-12 border-primary'

export default function Escanear() {
  const navegar = useNavigate()
  const { sesion } = useSesion()
  const escritorio = useEscritorio()
  const video = useRef<HTMLVideoElement>(null)
  const [camara, fijarCamara] = useState<'idle' | 'on' | 'unsupported'>('idle')
  const [error, fijarError] = useState<string | null>(null)

  // Devuelve true si encontro al cliente (y navega); si el QR no sirve, muestra el motivo y devuelve false para seguir escaneando.
  const identificar = useCallback(async (token: string): Promise<boolean> => {
    fijarError(null)
    try {
      const c = await obtenerOrigen().identificarByQr(sesion!, token)
      navegar(`/panel/registrar?c=${c.id}`)
      return true
    } catch (e) {
      const codigo = e instanceof ApiError ? e.problema.codigo : undefined
      fijarError(codigo === 'QR_VENCIDO' ? 'El QR venció. Pedile al cliente que lo renueve en su celular.' : codigo === 'QR_INVALIDO' ? 'Ese QR no es válido.' : errMensaje(e))
      return false
    }
  }, [navegar, sesion])

  // Camara real: detector nativo si existe, jsQR si no.
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!navigator.mediaDevices?.getUserMedia) { fijarCamara('unsupported'); return }
    let detener = false
    let flujo: MediaStream | undefined
    ;(async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (detener || !video.current) return
        video.current.srcObject = flujo
        await video.current.play()
        fijarCamara('on')
        const leer = crearLector(video.current)
        let ultimo = ''
        while (!detener) {
          const texto = await leer()
          if (texto && texto !== ultimo) {
            ultimo = texto
            if (await identificar(texto)) return
            await new Promise((r) => setTimeout(r, 1500)) // QR que no sirve: deja leer el mensaje y vuelve a escanear
            ultimo = ''
          }
          await new Promise((r) => setTimeout(r, 250))
        }
      } catch { fijarCamara('unsupported') }
    })()
    return () => { detener = true; flujo?.getTracks().forEach((t) => t.stop()) }
  }, [identificar])

  // En computadora no hay cámara para leer el QR: se busca al cliente por nombre o DNI.
  if (escritorio) return <Navigate to="/panel/clientes?elegir=1" replace />

  return (
    <div className="relative mx-auto flex min-h-[calc(100dvh-56px)] w-full flex-col items-center gap-5 overflow-hidden bg-[#1A1214] px-[22px] pb-[30px] pt-[22px] text-[#F8EFF1] lg:my-0 lg:min-h-[calc(100dvh-48px)] lg:max-w-[560px] lg:rounded-[28px]">
      <div className="relative flex w-full items-center justify-between">
        <Boton variante="inverso" tamanio="pastilla" className="!w-auto" onClick={() => navegar('/panel')}>Cancelar</Boton>
        <span className="font-mono text-xs tracking-[.06em] text-[#B3A2A6]">ESCÁNER</span>
        <span className="w-[84px]" />
      </div>
      <h1 className="display relative mt-5 text-center text-[40px] leading-none tracking-[-.035em]">Apuntá al QR<br />de la tarjeta</h1>
      <div className="relative mt-3.5 size-[250px]">
        <video ref={video} muted playsInline className={camara === 'on' ? 'absolute inset-0 size-full rounded-[18px] object-cover' : 'hidden'} aria-label="Cámara" />
        <span className={`${esquina} left-0 top-0 rounded-tl-[18px] border-l-4 border-t-4`} />
        <span className={`${esquina} right-0 top-0 rounded-tr-[18px] border-r-4 border-t-4`} />
        <span className={`${esquina} bottom-0 left-0 rounded-bl-[18px] border-b-4 border-l-4`} />
        <span className={`${esquina} bottom-0 right-0 rounded-br-[18px] border-b-4 border-r-4`} />
        <span aria-hidden="true" className="absolute inset-x-3.5 h-[3px] rounded-[3px] bg-primary shadow-[0_0_24px_4px_var(--primary)] motion-safe:animate-[scan_2.6s_ease-in-out_infinite]" style={{ top: '5%' }} />
      </div>
      {camara === 'unsupported' && <p className="relative max-w-[280px] text-center text-sm text-[#B3A2A6]">Este navegador no puede leer el QR con la cámara. Buscá al cliente por nombre o DNI.</p>}
      {error && <Aviso className="relative !text-[#FFB4A8]">{error}</Aviso>}
      <div className="flex-1" />
      <Boton variante="texto" tamanio="md" className="relative !text-[#B3A2A6]" onClick={() => navegar('/panel/clientes?elegir=1')}>Buscar por nombre</Boton>
    </div>
  )
}
