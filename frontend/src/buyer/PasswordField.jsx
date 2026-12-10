import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { Button, Field } from '../components/UI.jsx'

export function PasswordField({ label, error, ...input }) {
  useLanguage()
  const [visible, setVisible] = useState(false)
  return (
    <Field label={localize(label)} error={localize(error)}>
      {(props) => (
        <div className="buyerPassword">
          <input
            {...props}
            {...input}
            id={props.id}
            type={visible ? 'text' : 'password'}
            required
          />
          <Button
            variant="secondary"
            aria-label={localize(
              (visible ? t('buyerUpgrade.hide') : t('buyerUpgrade.show')) + label.toLowerCase(),
            )}
            aria-pressed={visible}
            aria-controls={props.id}
            onClick={() => setVisible(!visible)}
          >
            {localize(visible ? t('products.hidden') : t('buyerUpgrade.show2'))}
          </Button>
        </div>
      )}
    </Field>
  )
}
