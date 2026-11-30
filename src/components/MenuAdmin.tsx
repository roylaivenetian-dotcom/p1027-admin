import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react'
import type { MenuPhotoDoc } from '../types'
import { DRINK_PRICE, MEAL_PRICE } from '../lib/pricing'
import { compressMenuImage } from '../lib/menuImage'
import { todayIsoHkt } from '../lib/dates'
import { pickMenuPhotoForDate } from '../lib/menuCoverage'
import { dayBeforeIso, formatMenuRange } from '../lib/menuDates'

interface Props {
  photos: MenuPhotoDoc[]
  onRefresh: () => Promise<void>
  onSavePhoto: (input: {
    id?: string
    effectiveFrom: string
    effectiveTo: string | null
    imageDataUrl: string
    note?: string | null
  }) => Promise<void>
  onCloseOpenEndedBefore: (newStart: string) => Promise<void>
  onDeletePhoto: (id: string) => Promise<void>
}

type Step = 'idle' | 'ready' | 'edit-dates'

export function MenuAdmin({
  photos,
  onRefresh,
  onSavePhoto,
  onCloseOpenEndedBefore,
  onDeletePhoto,
}: Props) {
  const [effectiveFrom, setEffectiveFrom] = useState(todayIsoHkt())
  const [effectiveTo, setEffectiveTo] = useState('')
  const [note, setNote] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [step, setStep] = useState<Step>('idle')
  const [pasteFocus, setPasteFocus] = useState(false)
  const [lightbox, setLightbox] = useState<{ src: string; label: string } | null>(null)
  const pasteRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!lightbox) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [lightbox])

  const sortedPhotos = useMemo(
    () => [...photos].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [photos],
  )
  const activeToday = useMemo(() => pickMenuPhotoForDate(photos, todayIsoHkt()), [photos])

  useEffect(() => {
    void onRefresh()
  }, [onRefresh])

  const resetForm = useCallback(() => {
    setEditingId(null)
    setEffectiveFrom(todayIsoHkt())
    setEffectiveTo('')
    setNote('')
    setPreview(null)
    setStatus(null)
    setError(null)
    setStep('idle')
  }, [])

  const ingestImageFile = useCallback(async (file: File) => {
    setEditingId(null)
    setBusy(true)
    setStatus('壓縮緊… Compressing…')
    setError(null)
    try {
      const { dataUrl, bytes } = await compressMenuImage(file)
      setPreview(dataUrl)
      setStep('ready')
      setStatus(`Ready to save · ${Math.round(bytes / 1024)} KB — set dates, then Save`)
    } catch (err) {
      setPreview(null)
      setStep('idle')
      setError(err instanceof Error ? err.message : String(err))
      setStatus(null)
    } finally {
      setBusy(false)
    }
  }, [])

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await ingestImageFile(file)
  }

  function onPaste(e: ClipboardEvent) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault()
        const file = item.getAsFile()
        if (file) void ingestImageFile(file)
        return
      }
    }
  }

  function startEditDates(photo: MenuPhotoDoc) {
    setEditingId(photo.id)
    setEffectiveFrom(photo.effectiveFrom)
    setEffectiveTo(photo.effectiveTo ?? '')
    setNote(photo.note ?? '')
    setPreview(photo.imageDataUrl ?? photo.imageUrl)
    setStep('edit-dates')
    setError(null)
    setStatus('Editing dates / note only — photo history stays')
  }

  async function savePhoto() {
    if (!preview) {
      setError('缺少菜單相 Missing menu photo')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) {
      setError('Start date is required (YYYY-MM-DD)')
      return
    }
    const end = effectiveTo.trim() || null
    if (end && end < effectiveFrom) {
      setError('End date must be on or after the start date')
      return
    }

    setBusy(true)
    setError(null)
    setStatus('Saving menu photo…')
    try {
      if (!editingId) await onCloseOpenEndedBefore(effectiveFrom)
      await onSavePhoto({
        id: editingId ?? undefined,
        effectiveFrom,
        effectiveTo: end,
        imageDataUrl: preview,
        note: note.trim() || null,
      })
      await onRefresh()
      resetForm()
      setStatus('Saved menu photo. Grok bot will match WhatsApp orders to this photo by date.')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setStatus(null)
    } finally {
      setBusy(false)
    }
  }

  async function removePhoto(id: string) {
    if (photos.length <= 1) {
      if (
        !confirm(
          'This is the only menu photo. Delete it anyway? Prefer uploading a new menu with a start date instead of wiping history.',
        )
      ) {
        return
      }
    } else if (
      !confirm(
        'Remove this menu from the list? Prefer leaving it dated for earlier days. Upload a new menu to cover later days.',
      )
    ) {
      return
    }
    setBusy(true)
    try {
      await onDeletePhoto(id)
      await onRefresh()
      if (editingId === id) resetForm()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const willCloseHint = useMemo(() => {
    if (step === 'edit-dates' || !effectiveFrom || !preview) return null
    const openPrior = photos.filter((p) => !p.effectiveTo && p.effectiveFrom < effectiveFrom)
    if (!openPrior.length) return null
    return `On save, ${openPrior.length} open-ended menu(s) will end on ${dayBeforeIso(effectiveFrom)} (kept for earlier days).`
  }, [step, effectiveFrom, photos, preview])

  return (
    <section className="menu-admin" onPaste={onPaste}>
      <header className="menu-admin-head">
        <div>
          <h2>Fixed menu · 固定菜單</h2>
          <p className="form-hint">
            貼上／上載菜單<strong>相</strong> + 開始／結束日期即可。唔使 OCR、唔使確認菜名。Grok bot 會用相嚟對
            WhatsApp 落單。Mid-week uploads keep older menus for earlier days. Meals HK${MEAL_PRICE} · soup free ·
            drinks +HK${DRINK_PRICE}.
          </p>
        </div>
        {activeToday && (
          <span className="menu-active-pill">
            Active today · {formatMenuRange(activeToday.effectiveFrom, activeToday.effectiveTo)}
          </span>
        )}
      </header>

      <div className="menu-photo-layout">
        <div className="menu-photo-form">
          {step !== 'edit-dates' && (
            <div
              ref={pasteRef}
              className={`menu-paste-zone${pasteFocus ? ' focused' : ''}${busy ? ' busy' : ''}`}
              tabIndex={0}
              onFocus={() => setPasteFocus(true)}
              onBlur={() => setPasteFocus(false)}
              onPaste={onPaste}
              role="button"
              aria-label="Paste menu photo"
            >
              <strong>Paste menu photo here</strong>
              <span className="form-hint">Ctrl/Cmd+V · or choose a file below. No OCR — photo + dates only.</span>
            </div>
          )}
          {step !== 'edit-dates' && (
            <label className="menu-file-label">
              <span>Or upload file</span>
              <input type="file" accept="image/*" onChange={(e) => void onFile(e)} disabled={busy} />
            </label>
          )}

          {(step === 'ready' || step === 'edit-dates') && (
            <>
              {willCloseHint && <p className="menu-status">{willCloseHint}</p>}
              {step === 'edit-dates' && (
                <p className="menu-status">Adjust dates / note for this entry. Image is not replaced.</p>
              )}
              <div className="menu-date-row">
                <label>
                  Starts (required)
                  <input
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label>
                  Ends (optional)
                  <input
                    type="date"
                    value={effectiveTo}
                    onChange={(e) => setEffectiveTo(e.target.value)}
                    disabled={busy}
                  />
                </label>
              </div>
              <label>
                Note (optional)
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Week of 25 Nov"
                  disabled={busy}
                />
              </label>
              <div className="menu-photo-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void savePhoto()}
                  disabled={busy || !preview || !effectiveFrom}
                >
                  {step === 'edit-dates' ? 'Save dates' : 'Save menu photo'}
                </button>
                <button type="button" className="btn-ghost" onClick={resetForm} disabled={busy}>
                  Cancel
                </button>
              </div>
            </>
          )}

          {status && <p className="menu-status">{status}</p>}
          {error && <p className="menu-error">{error}</p>}
        </div>

        <div className="menu-photo-preview">
          {preview ? (
            <img src={preview} alt="Menu preview" />
          ) : (
            <div className="menu-photo-empty">{busy ? 'Working…' : 'Paste or upload a menu photo'}</div>
          )}
        </div>
      </div>

      <h3 className="menu-section-title">All menus (by start date) · cross-reference</h3>
      <p className="form-hint">
        {sortedPhotos.length} menu{sortedPhotos.length === 1 ? '' : 's'} stored. Older entries remain so past orders
        still match the correct photo.
      </p>
      <ul className="menu-photo-list">
        {sortedPhotos.length === 0 && (
          <li className="form-hint">No menu photos yet — paste or upload the first set menu.</li>
        )}
        {sortedPhotos.map((p) => {
          const src = p.imageDataUrl || p.imageUrl
          const isActive = activeToday?.id === p.id
          const rangeLabel = formatMenuRange(p.effectiveFrom, p.effectiveTo)
          return (
            <li key={p.id} className={isActive ? 'menu-photo-active' : undefined}>
              {src ? (
                <button
                  type="button"
                  className="menu-photo-thumb menu-photo-thumb-btn"
                  onClick={() => setLightbox({ src, label: rangeLabel })}
                  aria-label={`Enlarge menu photo ${rangeLabel}`}
                  title="Click to enlarge"
                >
                  <img src={src} alt="" />
                </button>
              ) : (
                <div className="menu-photo-thumb">
                  <span>—</span>
                </div>
              )}
              <div className="menu-photo-meta">
                <strong>{rangeLabel}</strong>
                {isActive && <span className="menu-active-tag">covers today</span>}
                {p.note && <span className="form-hint">{p.note}</span>}
                <span className="form-hint">id {p.id}</span>
              </div>
              <span className="menu-actions">
                <button type="button" className="btn-ghost" onClick={() => startEditDates(p)} disabled={busy}>
                  Edit dates
                </button>
                <button type="button" className="btn-ghost" onClick={() => void removePhoto(p.id)} disabled={busy}>
                  Remove
                </button>
              </span>
            </li>
          )
        })}
      </ul>

      {lightbox && (
        <div
          className="menu-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.label}
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className="menu-lightbox-close"
            aria-label="Close"
            onClick={() => setLightbox(null)}
          >
            ×
          </button>
          <img
            src={lightbox.src}
            alt={lightbox.label}
            className="menu-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="menu-lightbox-caption">{lightbox.label} · Esc / click outside to close</p>
        </div>
      )}
    </section>
  )
}
