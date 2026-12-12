import { useId, useState } from 'react';
import { moneyInput, parseMoney } from './editorValues';

interface TextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  hint?: string;
  disabled?: boolean;
  maxLength?: number;
}
export function EditorField({
  label,
  value,
  onChange,
  multiline,
  hint,
  disabled,
  maxLength = 300,
}: TextProps) {
  const id = useId();
  const props = {
    id,
    value,
    disabled,
    maxLength,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(event.target.value);
    },
    'aria-describedby': hint ? `${id}-hint` : undefined,
  };
  return (
    <div className="ps-field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea {...props} rows={5} /> : <input {...props} />}
      {hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}
export function MoneyField({
  label,
  cents,
  onChange,
  disabled,
}: {
  label: string;
  cents: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState('');
  return (
    <div className="ps-field">
      <label htmlFor={id}>{label}</label>
      <div className="ps-money-input">
        <span>$</span>
        <input
          key={cents}
          id={id}
          inputMode="decimal"
          defaultValue={moneyInput(cents)}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onBlur={(event) => {
            try {
              const value = parseMoney(event.target.value);
              onChange(value);
              setError('');
            } catch {
              event.target.value = moneyInput(cents);
              setError('Price unchanged. Use up to two decimal places, or leave blank if unknown.');
            }
          }}
        />
      </div>
      {error && (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
