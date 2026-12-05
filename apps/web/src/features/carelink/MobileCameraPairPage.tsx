import * as React from 'react'
import { Link, useParams } from 'react-router'
import { Camera, CheckCircle2, RefreshCw, ShieldAlert, SwitchCamera, Upload } from 'lucide-react'
import { Logo } from '@/components/glass/logo'
import { Button } from '@/components/ui/button'
import { Panel, PanelBody } from '@/components/ui/panel'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'

export function MobileCameraPairPage() {
  const { token = '' } = useParams()
  const [pairStatus, setPairStatus] = React.useState<'loading' | 'pending' | 'uploaded' | 'invalid'>('loading')
  const [error, setError] = React.useState<string | null>(null)
  const [cameraOn, setCameraOn] = React.useState(false)
  const [facing, setFacing] = React.useState<'environment' | 'user'>('environment')
  const [blob, setBlob] = React.useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [uploading, setUploading] = React.useState(false)
  const [sha, setSha] = React.useState<string | null>(null)

  const videoRef = React.useRef<HTMLVideoElement>(null)
  const streamRef = React.useRef<MediaStream | null>(null)

  const stopCamera = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }, [])

  React.useEffect(() => {
    api.camera
      .getPair(token)
      .then((res) => {
        setPairStatus(res.status === 'pending' ? 'pending' : res.status === 'uploaded' ? 'uploaded' : 'invalid')
      })
      .catch(() => setPairStatus('invalid'))
    return () => stopCamera()
  }, [token, stopCamera])

  const startCam = async (mode: 'environment' | 'user' = facing) => {
    setError(null)
    stopCamera()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode }, audio: false })
      streamRef.current = stream
      setCameraOn(true)
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream
      })
    } catch {
      setError('Camera permission denied or HTTPS required. You may upload a photo file below.')
    }
  }

  const capture = () => {
    const v = videoRef.current
    if (!v) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth || 720
    c.height = v.videoHeight || 540
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
    c.toBlob(
      (b) => {
        if (!b) return
        setBlob(b)
        setPreviewUrl(URL.createObjectURL(b))
        stopCamera()
      },
      'image/jpeg',
      0.92,
    )
  }

  const sendToLaptop = async () => {
    if (!blob) return
    setUploading(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('file', blob, `mobile-capture-${Date.now()}.jpg`)
      const res = await api.camera.uploadPair(token, form)
      setSha(res.sha256)
      setPairStatus('uploaded')
    } catch (err) {
      setError(describeError(err))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background px-4 py-6 text-foreground">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/" className="text-xs text-primary hover:underline">Home</Link>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Smartphone photos support wound/document capture only and do not replace medical X-ray, CT, or MRI equipment.
            {!window.isSecureContext && ' Note: Remote HTTP LAN origins restrict live getUserMedia streams — use the File / Camera Sheet button below or serve over HTTPS.'}
          </span>
        </div>

        <Panel>
          <PanelBody className="space-y-4">
            {pairStatus === 'loading' && <p className="text-sm text-muted-foreground">Validating pairing session…</p>}
            {pairStatus === 'invalid' && (
              <p className="text-sm text-danger">This camera pairing token is invalid, expired, or already revoked.</p>
            )}
            {pairStatus === 'uploaded' && (
              <div className="space-y-2 text-center">
                <CheckCircle2 className="mx-auto size-10 text-success" />
                <p className="font-semibold">Image encrypted & sent to your AYUSETHU vault</p>
                {sha && <p className="break-all font-mono text-[11px] text-muted-foreground">SHA-256: {sha}</p>}
              </div>
            )}

            {pairStatus === 'pending' && (
              <>
                <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-dashed border-border-strong bg-muted flex items-center justify-center">
                  {cameraOn ? (
                    <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                  ) : previewUrl ? (
                    <img src={previewUrl} alt="Captured preview" className="h-full w-full object-contain" />
                  ) : (
                    <p className="px-4 text-center text-xs text-muted-foreground">Request camera permission to capture or pick a photo.</p>
                  )}
                </div>

                {error && <p className="text-xs text-danger">{error}</p>}

                <div className="flex flex-wrap gap-2">
                  {!cameraOn ? (
                    <Button type="button" onClick={() => startCam(facing)}>
                      <Camera /> Enable Camera
                    </Button>
                  ) : (
                    <>
                      <Button type="button" onClick={capture}>Capture</Button>
                      <Button type="button" variant="outline" onClick={() => { const n = facing === 'environment' ? 'user' : 'environment'; setFacing(n); startCam(n) }}>
                        <SwitchCamera /> Flip
                      </Button>
                    </>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-xs font-medium">
                    <Upload className="size-3.5" /> File / Camera Sheet
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (!f) return
                        setBlob(f)
                        setPreviewUrl(URL.createObjectURL(f))
                      }}
                    />
                  </label>
                  {previewUrl && (
                    <Button type="button" variant="ghost" onClick={() => { setBlob(null); setPreviewUrl(null) }}>
                      <RefreshCw /> Retake
                    </Button>
                  )}
                </div>

                {blob && (
                  <Button type="button" className="w-full" loading={uploading} onClick={sendToLaptop}>
                    Encrypt & Send to Laptop
                  </Button>
                )}
              </>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
