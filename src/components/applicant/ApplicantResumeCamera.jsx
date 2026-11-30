import { useEffect, useRef, useState } from 'react'
import './ApplicantResumeCamera.css'

function getCameraError(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
    return 'Camera access was blocked. Allow camera permission in your browser, or select a file instead.'
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No camera was found. Select a resume file instead.'
  }
  if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') {
    return 'The camera could not start. Close other apps using it, or select a file instead.'
  }
  return 'Unable to open the camera. Check your browser permissions or select a file instead.'
}

export default function ApplicantResumeCamera({ onCapture, onClose }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [capturedPhoto, setCapturedPhoto] = useState(null)
  const supportsCamera = Boolean(globalThis.navigator?.mediaDevices?.getUserMedia)

  useEffect(() => {
    let active = true

    if (!supportsCamera) return undefined

    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    }).then((stream) => {
      if (!active) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
    }).catch((error) => {
      if (active) setCameraError(getCameraError(error))
    })

    return () => {
      active = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [supportsCamera])

  useEffect(() => {
    if (!capturedPhoto) return undefined
    return () => URL.revokeObjectURL(capturedPhoto.previewUrl)
  }, [capturedPhoto])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) {
      setCameraError('The camera is not ready yet. Wait for the preview and try again.')
      return
    }

    const scale = Math.min(1, 2400 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setCameraError('The camera image could not be captured. Please try again.')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError('The camera image could not be captured. Please try again.')
        return
      }

      const file = new File([blob], `resume-camera-${Date.now()}.jpg`, { type: 'image/jpeg' })
      setCapturedPhoto({ file, previewUrl: URL.createObjectURL(blob) })
      setCameraError('')
    }, 'image/jpeg', 0.9)
  }

  const retakePhoto = () => {
    setCapturedPhoto(null)
    setCameraError('')
  }

  return (
    <div className="resume-camera-backdrop">
      <section
        className="resume-camera-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resume-camera-title"
      >
        <header className="resume-camera-header">
          <div>
            <span className="eyebrow">RESUME SCANNER</span>
            <h2 id="resume-camera-title">Capture your resume</h2>
            <p>Place the full page in the frame, keep it upright, and use good lighting.</p>
          </div>
          <button type="button" className="secondary-button" onClick={onClose}>Close</button>
        </header>

        {capturedPhoto ? (
          <img className="resume-camera-captured" src={capturedPhoto.previewUrl} alt="Captured resume preview" />
        ) : (
          <div className="resume-camera-preview">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Live camera preview"
              onLoadedMetadata={() => setCameraReady(true)}
            />
            {!cameraReady && !cameraError && supportsCamera ? <span role="status">Starting camera…</span> : null}
          </div>
        )}

        {cameraError || !supportsCamera ? (
          <p className="resume-camera-error" role="alert">
            {cameraError || 'Camera access is not available in this browser. Use HTTPS or localhost, or select a file instead.'}
          </p>
        ) : null}

        <footer className="resume-camera-actions">
          {capturedPhoto ? (
            <>
              <button type="button" className="secondary-button" onClick={retakePhoto}>Retake photo</button>
              <button type="button" className="upload-button" onClick={() => onCapture(capturedPhoto.file)}>
                Use photo and scan
              </button>
            </>
          ) : (
            <button type="button" className="upload-button" onClick={capturePhoto} disabled={!cameraReady}>
              Capture resume
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}
