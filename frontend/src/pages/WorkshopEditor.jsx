import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
import { MediaUpload } from '../components/MediaUpload.jsx'
import { useCallback, useRef, useState } from 'react'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Dialog, Field, Picture, Resource } from '../components/UI.jsx'
import { CoordinateMap } from '../components/WorkshopMap.jsx'
import styles from './WorkshopEditor.module.css'

const path = '/me/workshop'
export const week = Object.entries({
  mon: t('craftVillage.monday'),
  tue: t('craftVillage.tuesday'),
  wed: t('craftVillage.wednesday'),
  thu: t('craftVillage.thursday'),
  fri: t('craftVillage.friday'),
  sat: t('craftVillage.saturday'),
  sun: t('craftVillage.sunday'),
})
const statusText = {
  PENDING: t('craftVillage.pendingApproval'),
  APPROVED: t('craftVillage.approvedPubliclyVisible'),
  REJECTED: t('quotes.rejected'),
}

function Profile({ workshop, categories, save, busy, validation }) {
  useLanguage()
  const [hours, setHours] = useState(workshop.openingHours)
  const [position, setPosition] = useState({
    latitude: workshop.latitude ?? '',
    longitude: workshop.longitude ?? '',
  })
  const choosePosition = useCallback(
    (latitude, longitude) => setPosition({ latitude, longitude }),
    [],
  )
  const form = useRef(null)
  const errors = Object.fromEntries(
    (validation?.details ?? []).map(({ field, message }) => [field, message]),
  )
  function changeDay(day, update) {
    setHours((old) => ({ ...old, [day]: update(old[day] ?? []) }))
  }
  function submit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const number = (name) => (values.get(name) === '' ? null : Number(values.get(name)))
    save(
      {
        name: values.get('name'),
        address: values.get('address'),
        description: values.get('description'),
        history: values.get('history'),
        latitude: number('latitude'),
        longitude: number('longitude'),
        isOpenForVisit: values.has('isOpenForVisit'),
        acceptsOrders: values.has('acceptsOrders'),
        categoryIds: values.getAll('categoryIds'),
        openingHours: hours,
      },
      () =>
        requestAnimationFrame(() => form.current?.querySelector('[aria-invalid="true"]')?.focus()),
    )
  }
  return (
    <form ref={form} className="panel stack" onSubmit={submit}>
      <h2>{t('craftVillage.workshopInformation')}</h2>
      <fieldset className={styles.fields} disabled={busy}>
        <legend className={styles.visuallyHidden}>{t('craftVillage.profileContent')}</legend>
        {localize(
          [
            ['name', t('auth.workshopName'), true, 255],
            ['address', t('craftVillage.address'), true, 300],
            ['description', t('craftVillage.workshopIntroduction'), false, 2000],
            ['history', t('craftVillage.familyHistory'), false, 10000],
          ].map(([name, label, required, maxLength]) => (
            <Field key={name} label={localize(label)} error={localize(errors[name])}>
              {(props) =>
                name === 'name' || name === 'address' ? (
                  <input
                    {...props}
                    name={name}
                    required={required}
                    maxLength={maxLength}
                    defaultValue={workshop[name]}
                  />
                ) : (
                  <textarea
                    {...props}
                    name={name}
                    rows="4"
                    maxLength={maxLength}
                    defaultValue={workshop[name]}
                  />
                )
              }
            </Field>
          )),
        )}
        <div className={styles.pair}>
          {localize(
            [
              ['latitude', t('craftVillage.latitude'), 85],
              ['longitude', t('craftVillage.longitude'), 180],
            ].map(([name, label, max]) => (
              <Field key={name} label={localize(label)} error={localize(errors[name])}>
                {(props) => (
                  <input
                    {...props}
                    name={name}
                    type="number"
                    step="any"
                    min={-max}
                    max={max}
                    value={position[name]}
                    onChange={(event) => {
                      const value = event.target.value
                      setPosition((old) => ({ ...old, [name]: value }))
                    }}
                  />
                )}
              </Field>
            )),
          )}
        </div>
        <p>{t('craftVillage.selectAMapLocationOrEnterLatitudeAndLongitude')}</p>
        <CoordinateMap {...position} onPick={choosePosition} disabled={busy} />
        <fieldset className={styles.group}>
          <legend>{t('craftVillage.workshopCategories')}</legend>
          {localize(
            categories.map((category) => (
              <label className={styles.checkbox} key={category.id}>
                <input
                  type="checkbox"
                  name="categoryIds"
                  value={category.id}
                  defaultChecked={workshop.categoryIds.includes(category.id)}
                />
                {localize(category.name)}
              </label>
            )),
          )}
          {localize(!categories.length && <p>{t('craftVillage.noCategoriesYet')}</p>)}
        </fieldset>
        <label className={styles.checkbox}>
          <input type="checkbox" name="acceptsOrders" defaultChecked={workshop.acceptsOrders} />
          {localize(' ')} {t('craftVillage.acceptOrderRequests')}{' '}
        </label>
        <label className={styles.checkbox}>
          <input type="checkbox" name="isOpenForVisit" defaultChecked={workshop.isOpenForVisit} />
          {localize(' ')} {t('craftVillage.openToVisitors')}{' '}
        </label>
        <fieldset
          className={styles.group}
          aria-invalid={Boolean(errors.openingHours)}
          tabIndex={-1}
          aria-describedby={errors.openingHours ? 'hours-error' : undefined}
        >
          <legend>{t('craftVillage.visitingHoursInVietnamTime')}</legend>
          {localize(
            errors.openingHours && (
              <p id="hours-error" className="error" role="alert">
                {localize(errors.openingHours)}
              </p>
            ),
          )}
          {localize(
            week.map(([day, label]) => {
              const slots = hours[day] ?? []
              const error = errors['openingHours.' + day]
              return (
                <div
                  key={day}
                  className={styles.day}
                  role="group"
                  aria-label={localize(label)}
                  tabIndex={-1}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? day + '-error' : undefined}
                >
                  <strong aria-hidden="true">{localize(label)}</strong>
                  {localize(
                    error && (
                      <p id={day + '-error'} className="error" role="alert">
                        {localize(error)}
                      </p>
                    ),
                  )}
                  {localize(
                    slots.map((slot, index) => (
                      <div key={index} className={styles.slot}>
                        {localize(
                          [t('quotes.started'), t('craftVillage.end')].map((title, position) => (
                            <Field
                              key={title}
                              label={localize(title)}
                              error={localize(
                                errors['openingHours.' + day + '.' + index + '.' + position],
                              )}
                            >
                              {(props) => (
                                <input
                                  {...props}
                                  type="time"
                                  required
                                  value={slot[position]}
                                  onChange={(event) => {
                                    const value = event.target.value
                                    changeDay(day, (current) =>
                                      current.map((row, rowIndex) =>
                                        rowIndex === index
                                          ? row.map((old, cell) =>
                                              cell === position ? value : old,
                                            )
                                          : row,
                                      ),
                                    )
                                  }}
                                />
                              )}
                            </Field>
                          )),
                        )}
                        <Button
                          variant="secondary"
                          aria-label={localize(
                            t('common.removeTimeSlot', { index: index + 1, day: localize(label) }),
                          )}
                          onClick={() =>
                            changeDay(day, (current) => current.filter((_, i) => i !== index))
                          }
                        >
                          {' '}
                          {t('products.remove')}{' '}
                        </Button>
                      </div>
                    )),
                  )}
                  <Button
                    variant="secondary"
                    disabled={slots.length >= 4}
                    onClick={() => changeDay(day, (current) => [...current, ['08:00', '12:00']])}
                  >
                    {' '}
                    {t('craftVillage.addTimeSlot')}{' '}
                  </Button>
                </div>
              )
            }),
          )}
        </fieldset>
        <div>
          <Button type="submit" disabled={busy}>
            {localize(busy ? t('common.saving') : t('craftVillage.saveProfile'))}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

function Editor({ initial, categories }) {
  useLanguage()
  const [workshop, setWorkshop] = useState(initial)
  const [active, setActive] = useState(null)
  const [notice, setNotice] = useState('')
  const [profileError, setProfileError] = useState(null)
  const [mediaErrors, setMediaErrors] = useState({})
  const [deleting, setDeleting] = useState(null)
  const running = useRef(false)
  const locked = workshop.status === 'REJECTED'
  async function operate(kind, request, done, failure) {
    if (running.current) return
    running.current = true
    setActive(kind)
    setNotice('')
    const setError =
      kind === 'profile'
        ? setProfileError
        : (error) => setMediaErrors((previous) => ({ ...previous, [kind]: error }))
    setError(null)
    try {
      await done(await request())
    } catch (error) {
      setError(error)
      failure?.()
    } finally {
      running.current = false
      setActive(null)
    }
  }
  function upload(certificate, body, done) {
    const key = certificate ? 'certificates' : 'images'
    operate(
      key,
      () => apiFetch(path + '/' + key, { method: 'POST', body }),
      ({ data }) => {
        setWorkshop((row) => ({
          ...row,
          [key]: certificate ? [data, ...row[key]] : [...row[key], ...data],
        }))
        done()
      },
    )
  }
  function move(index, direction) {
    const ids = workshop.images.map(({ id }) => id)
    const next = index + direction
    ;[ids[index], ids[next]] = [ids[next], ids[index]]
    operate(
      'images',
      () => apiFetch(path + '/images/order', { method: 'PATCH', body: { ids } }),
      ({ data }) => {
        setWorkshop((row) => ({ ...row, images: data }))
        setNotice(t('craftVillage.photoOrderSaved'))
      },
    )
  }
  function remove() {
    const { key, id } = deleting
    setDeleting(null)
    operate(
      key,
      () => apiFetch(path + '/' + key + '/' + id, { method: 'DELETE' }),
      () => {
        setWorkshop((row) => ({ ...row, [key]: row[key].filter((entry) => entry.id !== id) }))
        setNotice(t('craftVillage.photoDeleted'))
      },
    )
  }
  return (
    <>
      <h1>{t('craftVillage.myWorkshopProfile')}</h1>
      <p>
        <strong>{localize(statusText[workshop.status])}</strong>
      </p>
      {localize(
        workshop.status === 'PENDING' && (
          <p>{t('craftVillage.youCanCompleteYourProfileVisitorsCanViewIt')}</p>
        ),
      )}
      {localize(locked && <p>{localize(workshop.rejectionReason)}</p>)}
      {localize(
        workshop.status === 'APPROVED' && (
          <p>
            <Button to={'/xuong/' + workshop.slug} variant="secondary">
              {' '}
              {t('craftVillage.viewPublicProfile')}{' '}
            </Button>
          </p>
        ),
      )}
      <div className="stack">
        <Profile
          workshop={workshop}
          categories={categories}
          busy={Boolean(active) || locked}
          validation={profileError}
          save={(body, focus) =>
            operate(
              'profile',
              () => apiFetch(path, { method: 'PATCH', body }),
              ({ data }) => {
                setWorkshop(data)
                setNotice(t('craftVillage.workshopProfileSaved'))
              },
              focus,
            )
          }
        />
        {localize(
          profileError && (
            <p className="error" role="alert">
              {localize(profileError.message)}
            </p>
          ),
        )}
        <section className="panel stack">
          <h2>{t('craftVillage.workshopPhotos')}</h2>
          {localize(
            mediaErrors.images && (
              <p className="error" role="alert">
                {localize(mediaErrors.images.message)}
              </p>
            ),
          )}
          {localize(
            !locked && (
              <MediaUpload
                busy={Boolean(active)}
                maximumMb={workshop.maxUploadMb}
                run={(body, done) => upload(false, body, done)}
              />
            ),
          )}
          {localize(workshop.images.length === 0 && <p>{t('craftVillage.noWorkshopPhotosYet')}</p>)}
          <div className={styles.album}>
            {localize(
              workshop.images.map((entry, index) => (
                <article key={entry.id}>
                  <Picture
                    src={entry.thumbUrl}
                    alt={localize(entry.altText)}
                    width="400"
                    height="300"
                    loading="lazy"
                  />
                  <p>{localize(entry.altText)}</p>
                  {localize(
                    !locked && (
                      <div className="actions">
                        <Button
                          variant="secondary"
                          disabled={Boolean(active) || index === 0}
                          aria-label={localize(t('products.movePhotoUp') + (index + 1))}
                          onClick={() => move(index, -1)}
                        >
                          ↑
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={Boolean(active) || index === workshop.images.length - 1}
                          aria-label={localize(t('craftVillage.movePhotoDown') + (index + 1))}
                          onClick={() => move(index, 1)}
                        >
                          ↓
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={Boolean(active)}
                          aria-label={localize(t('community.deletePhoto') + (index + 1))}
                          onClick={() => setDeleting({ key: 'images', id: entry.id })}
                        >
                          {' '}
                          {t('craftVillage.delete')}{' '}
                        </Button>
                      </div>
                    ),
                  )}
                </article>
              )),
            )}
          </div>
        </section>
        <section className="panel stack">
          <h2>{t('craftVillage.qualityCertificates')}</h2>
          {localize(
            mediaErrors.certificates && (
              <p className="error" role="alert">
                {localize(mediaErrors.certificates.message)}
              </p>
            ),
          )}
          {localize(
            !locked && (
              <MediaUpload
                certificate
                busy={Boolean(active)}
                maximumMb={workshop.maxUploadMb}
                run={(body, done) => upload(true, body, done)}
              />
            ),
          )}
          {localize(
            workshop.certificates.length === 0 && <p>{t('craftVillage.noCertificatesYet')}</p>,
          )}
          {localize(
            workshop.certificates.map((entry) => (
              <div className="actions" key={entry.id}>
                <a className={linkStyles.document} href={entry.fileUrl}>
                  {localize(entry.title)} · {localize(entry.issuer)}
                </a>
                {localize(
                  !locked && (
                    <Button
                      variant="secondary"
                      disabled={Boolean(active)}
                      onClick={() => setDeleting({ key: 'certificates', id: entry.id })}
                    >
                      {' '}
                      {t('craftVillage.deleteCertificate')}{' '}
                    </Button>
                  ),
                )}
              </div>
            )),
          )}
        </section>
        <p role="status">{localize(notice)}</p>
      </div>
      {localize(
        deleting && (
          <Dialog title={t('community.confirmPhotoDeletion')} close={() => setDeleting(null)}>
            <p>{t('craftVillage.thePhotoWillBeRemovedFromTheWorkshopProfile')}</p>
            <div className="actions">
              <Button onClick={remove}>{t('community.deletePhoto2')}</Button>
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                {' '}
                {t('craftVillage.cancel')}{' '}
              </Button>
            </div>
          </Dialog>
        ),
      )}
    </>
  )
}

export default function WorkshopEditor() {
  useLanguage()
  const profile = useResource(path)
  const categories = useResource('/categories')
  return (
    <div className="container narrow section">
      <Resource state={profile}>
        {(initial) => (
          <Resource state={categories}>
            {(data) => <Editor key={initial.id} initial={initial} categories={data} />}
          </Resource>
        )}
      </Resource>
    </div>
  )
}
