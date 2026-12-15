import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Xem, tải PNG/SVG và in một nhãn QR của lô.
// Ai gọi file này: Route QR trong khu vực nghệ nhân.
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { batchPath } from './BatchList.jsx'
import styles from './BatchQr.module.css'

// Chỉ cho in khi ảnh đã tải, để tránh in ra nhãn trắng lúc mạng chậm.
function Label({ batch }) {
  useLanguage()
  const [imageState, setImageState] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  const url = '/api/me/batches/' + encodeURIComponent(batch.id) + '/qr'
  return (
    <div className={styles.printPage + ' stack'}>
      <div className={styles.label}>
        <h1>{localize(batch.name)}</h1>
        <p>
          {' '}
          {t('common.batchCode')} <strong>{localize(batch.batchCode)}</strong>
        </p>
        {localize(
          imageState !== 'error' && (
            <img
              key={attempt}
              className={styles.code}
              src={url + '?format=png&size=512&_retry=' + attempt}
              width="320"
              height="320"
              alt={localize(t('common.traceabilityQrForBatch') + batch.batchCode)}
              onLoad={() => setImageState('ready')}
              onError={() => setImageState('error')}
            />
          ),
        )}
        <p>{t('common.scanToViewThisBatchSProductionJournal')}</p>
      </div>
      <div className={styles.noPrint + ' stack'}>
        {localize(
          !batch.isPublic && <p>{t('common.thisBatchIsPrivatePublishItToAllowVisitors')}</p>,
        )}
        {localize(imageState === 'loading' && <p role="status">{t('common.loadingQr')}</p>)}
        {localize(
          imageState === 'error' && (
            <div className="actions">
              <p className="error" role="alert">
                {' '}
                {t('common.unableToLoadQr')}{' '}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setImageState('loading')
                  setAttempt((value) => value + 1)
                }}
              >
                {' '}
                {t('auth.retry')}{' '}
              </Button>
            </div>
          ),
        )}
        <div className="actions">
          {localize(
            batch.isPublic && (
              <Button variant="secondary" to={'/truy-xuat/' + encodeURIComponent(batch.batchCode)}>
                {' '}
                {t('common.openTraceabilityPage')}{' '}
              </Button>
            ),
          )}
          <div className={styles.downloads}>
            <a className={linkStyles.download} href={url + '?format=png&download=1'}>
              {t('common.downloadPng')}
            </a>
            <a className={linkStyles.download} href={url + '?format=svg&download=1'}>
              {t('common.downloadSvg')}
            </a>
          </div>
          <Button disabled={imageState !== 'ready'} onClick={() => window.print()}>
            {' '}
            {t('common.printQrLabel')}{' '}
          </Button>
          <Button variant="secondary" to={batchPath + '/' + batch.id}>
            {' '}
            {t('common.backToBatchManagement')}{' '}
          </Button>
        </div>
      </div>
    </div>
  )
}

// Dùng API lô riêng để kiểm quyền trước khi hiển thị nhãn.
export function BatchQr() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/me/batches/' + encodeURIComponent(id))
  return (
    <div className="container narrow section">
      <Resource state={state}>{(batch) => <Label key={id} batch={batch} />}</Resource>
    </div>
  )
}
