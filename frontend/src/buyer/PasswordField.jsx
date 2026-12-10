import { useState } from 'react'
import { Button, Field } from '../components/UI.jsx'

export function PasswordField({ label, error, ...input }) {
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label} error={error}>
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
            aria-label={(visible ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
            aria-pressed={visible}
            aria-controls={props.id}
            onClick={() => setVisible(!visible)}
          >
            {visible ? 'Ẩn' : 'Hiện'}
          </Button>
        </div>
      )}
    </Field>
  )
}
