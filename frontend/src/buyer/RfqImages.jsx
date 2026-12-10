import { useState } from 'react'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { MediaUpload } from '../components/MediaUpload.jsx'
import { Button, Dialog, Gallery, Resource } from '../components/UI.jsx'

export function RfqImages({ rfqId, editable = false }) {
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
      <h2>Ảnh mẫu RFQ</h2>
      <Resource state={state}>
        {(images) => (
          <>
            {images.length ? <Gallery images={images} /> : <p>Chưa có ảnh mẫu.</p>}
            {editable && images.length > 0 && (
              <ul>
                {images.map((image, index) => (
                  <li key={image.id}>
                    <Button
                      variant="secondary"
                      disabled={pending}
                      onClick={() => {
                        setError('')
                        setSelected(image)
                      }}
                    >
                      Xóa ảnh {index + 1}
                      {image.altText && ' · ' + image.altText}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Resource>
      {editable && (
        <MediaUpload
          busy={pending}
          maximumMb={state.meta?.maxUploadMb}
          label="Chọn ảnh mẫu RFQ"
          run={(body, complete) => mutate('POST', null, body, complete)}
        />
      )}
      {!selected && error && <p role="alert">{error}</p>}
      {selected && (
        <Dialog
          title="Xóa ảnh mẫu?"
          close={(event) => {
            if (pending) event.preventDefault()
            else setSelected(null)
          }}
        >
          {error && <p role="alert">{error}</p>}
          <Button
            disabled={pending}
            onClick={() => mutate('DELETE', selected.id, undefined, () => setSelected(null))}
          >
            Xác nhận xóa ảnh
          </Button>
        </Dialog>
      )}
    </section>
  )
}
