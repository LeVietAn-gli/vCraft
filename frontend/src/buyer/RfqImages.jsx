import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { MediaUpload } from '../components/MediaUpload.jsx'
import { Button, Dialog, Gallery, Resource } from '../components/UI.jsx'

export function RfqImages({ rfqId, editable = false }) {
  useLanguage()
  const path = '/rfqs/' + rfqId + '/images'
  const state = useResource(path)
  const [pending, setPending] = useState(false)
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  async function mutate(method, imageId, body, onSuccess) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await apiFetch(path + (imageId ? '/' + imageId : ''), { method, body })
      onSuccess?.()
      state.reload()
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(false)
    }
  }
  if (!editable && state.data?.length === 0) return null
  return (
    <section className="panel stack">
      <h2>{t('buyerUpgrade.rfqReferencePhotos')}</h2>
      <Resource state={state}>
        {(images) => (
          <>
            {localize(
              images.length ? (
                <Gallery images={images} />
              ) : (
                <p>{t('buyerUpgrade.noReferencePhotosYet')}</p>
              ),
            )}
            {localize(
              editable && images.length > 0 && (
                <ul>
                  {localize(
                    images.map((image, index) => (
                      <li key={image.id}>
                        <Button
                          variant="secondary"
                          disabled={pending}
                          onClick={() => {
                            setError('')
                            setSelected(image)
                          }}
                        >
                          {' '}
                          {t('community.deletePhoto2')} {localize(index + 1)}
                          {localize(image.altText && ' · ' + image.altText)}
                        </Button>
                      </li>
                    )),
                  )}
                </ul>
              ),
            )}
          </>
        )}
      </Resource>
      {localize(
        editable && (
          <MediaUpload
            busy={pending}
            maximumMb={state.meta?.maxUploadMb}
            label={t('buyerUpgrade.chooseRFQReferencePhotos')}
            run={(body, complete) => mutate('POST', null, body, complete)}
          />
        ),
      )}
      {localize(!selected && error && <p role="alert">{localize(error)}</p>)}
      {localize(
        selected && (
          <Dialog
            title={t('buyerUpgrade.deleteThisReferencePhoto')}
            close={(event) => {
              if (pending) event.preventDefault()
              else setSelected(null)
            }}
          >
            {localize(error && <p role="alert">{localize(error)}</p>)}
            <Button
              disabled={pending}
              onClick={() => mutate('DELETE', selected.id, undefined, () => setSelected(null))}
            >
              {' '}
              {t('community.confirmPhotoDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </section>
  )
}
