import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { MediaUpload } from '../components/MediaUpload.jsx'
import { Button, Dialog, Picture, Resource } from '../components/UI.jsx'
import styles from './Products.module.css'

const base = '/nghe-nhan/anh-nhat-ky'

export function MilestoneIndex() {
  useLanguage()
  const state = useResource('/me/milestones')
  return (
    <div className="container narrow section stack">
      <h1>{t('common.productionJournalPhotos')}</h1>
      <Resource state={state}>
        {(items) =>
          items.length ? (
            <ul>
              {localize(
                items.map(({ id, title, batch }) => (
                  <li key={id}>
                    <Link to={base + '/' + id}>
                      {localize(batch.name)} · {localize(title)}
                    </Link>
                  </li>
                )),
              )}
            </ul>
          ) : (
            <p>{t('common.theWorkshopHasNoProductionMilestonesYet')}</p>
          )
        }
      </Resource>
    </div>
  )
}

function Album({ initial, path }) {
  useLanguage()
  const [photos, setPhotos] = useState(initial.images)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(null)
  async function run(action) {
    setBusy(true)
    setFailure('')
    try {
      await action()
    } catch (error) {
      setFailure(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <h1>{localize(initial.title)}</h1>
      <section className="panel stack">
        <h2>{t('common.evidencePhotos')}</h2>
        {localize(
          failure && (
            <p role="alert" className="error">
              {localize(failure)}
            </p>
          ),
        )}
        <MediaUpload
          busy={busy}
          label={t('common.chooseMilestonePhotos')}
          maximumMb={initial.maxUploadMb}
          run={(body, done) =>
            run(async () => {
              const { data } = await apiFetch(path, { method: 'POST', body })
              setPhotos((current) => [...current, ...data])
              done()
            })
          }
        />
        {localize(!photos.length && <p>{t('common.thisMilestoneHasNoPhotosYet')}</p>)}
        <div className={styles.album}>
          {localize(
            photos.map((photo, i) => (
              <div className="stack" key={photo.id}>
                <Picture
                  src={photo.thumbUrl}
                  alt={localize(photo.altText || initial.title)}
                  loading="lazy"
                  width="400"
                  height="300"
                />
                <div>
                  <Button
                    variant="secondary"
                    aria-label={localize(t('common.deleteMilestonePhoto') + (i + 1))}
                    disabled={busy}
                    onClick={() => setDeleting(photo.id)}
                  >
                    {' '}
                    {t('community.deletePhoto2')}{' '}
                  </Button>
                </div>
              </div>
            )),
          )}
        </div>
      </section>
      {localize(
        deleting && (
          <Dialog title={t('common.confirmMilestonePhotoDeletion')} close={() => setDeleting(null)}>
            <Button
              onClick={() => {
                const id = deleting
                setDeleting(null)
                run(async () => {
                  await apiFetch(path + '/' + id, { method: 'DELETE' })
                  setPhotos((items) => items.filter((photo) => photo.id !== id))
                })
              }}
            >
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </>
  )
}

export function MilestoneAlbum() {
  useLanguage()
  const { id } = useParams()
  const [params] = useSearchParams()
  const batchId = params.get('batchId')
  const back = batchId ? '/nghe-nhan/lo-san-xuat/' + encodeURIComponent(batchId) : base
  const path = '/me/milestones/' + encodeURIComponent(id) + '/images'
  const state = useResource(path)
  return (
    <div className="container narrow section stack">
      <p>
        <Link to={back}>
          {localize(batchId ? t('common.backToBatchManagement') : t('common.backToMilestoneList'))}
        </Link>
      </p>
      <Resource state={state}>
        {(initial) => <Album key={id} initial={initial} path={path} />}
      </Resource>
    </div>
  )
}
