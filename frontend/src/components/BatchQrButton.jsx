import { useState } from 'react'
import { QrCode } from 'lucide-react'
import { localize, t, useLanguage } from '../i18n/index.js'
import { Button, Dialog } from './UI.jsx'
import styles from './BatchQrButton.module.css'

export function BatchQrButton({ batchCode }) {
  useLanguage()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  if (!batchCode) return null

  const traceUrl = '/truy-xuat/' + encodeURIComponent(batchCode)
  const imageUrl = '/api/public/batches/' + encodeURIComponent(batchCode) + '/qr?retry=' + attempt

  return (
    <>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setStatus('loading')
          setOpen(true)
        }}
      >
        <QrCode size={18} aria-hidden="true" />
        {localize({ vi: 'Xem mã QR', en: 'View QR code' })}
      </Button>
      {open && (
        <Dialog
          title={localize({ vi: 'Mã QR truy xuất lô', en: 'Batch traceability QR' })}
          close={() => setOpen(false)}
        >
          <div className="stack">
            <p>
              {t('common.batchCode')} <strong>{batchCode}</strong>
            </p>
            {status === 'loading' && <p role="status">{t('common.loadingQr')}</p>}
            {status !== 'error' && (
              <img
                key={attempt}
                className={styles.code}
                style={{ visibility: status === 'loading' ? 'hidden' : 'visible' }}
                src={imageUrl}
                width="320"
                height="320"
                alt={localize({
                  vi: 'Mã QR truy xuất lô ' + batchCode,
                  en: 'Traceability QR for batch ' + batchCode,
                })}
                onLoad={() => setStatus('ready')}
                onError={() => setStatus('error')}
              />
            )}
            {status === 'error' ? (
              <>
                <p className="error" role="alert">
                  {t('common.unableToLoadQr')}
                </p>
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setStatus('loading')
                      setAttempt((value) => value + 1)
                    }}
                  >
                    {t('auth.retry')}
                  </Button>
                </div>
              </>
            ) : (
              <p>{t('common.scanToViewThisBatchSProductionJournal')}</p>
            )}
            <div>
              <Button variant="secondary" to={traceUrl}>
                {t('common.openTraceabilityPage')}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
