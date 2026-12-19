import { forwardRef, useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { groupRupiahDigits, parseRupiahInput } from '@/lib/formatRupiahInput';
import { cn } from '@/lib/utils';

type NativeInputProps = ComponentProps<typeof Input>;

interface RupiahInputProps extends Omit<NativeInputProps, 'value' | 'onChange' | 'type' | 'inputMode'> {
  /** numeric value from the parent; always stored without separators */
  value: number | string | null | undefined;
  /** receives a plain number, or null when the field is empty */
  onValueChange: (value: number | null) => void;
}

/** Text input that groups rupiah digits in threes while keeping the model numeric. */
const RupiahInput = forwardRef<HTMLInputElement, RupiahInputProps>(
  ({ value, onValueChange, className, ...props }, forwardedRef) => {
    const [display, setDisplay] = useState(() => groupRupiahDigits(value));
    const inputRef = useRef<HTMLInputElement | null>(null);

    // Sync when the parent changes the value from outside (e.g. opening edit mode).
    useEffect(() => {
      setDisplay((current) => {
        const currentDigits = current.replace(/\D/g, '');
        const nextDigits = groupRupiahDigits(value).replace(/\D/g, '');
        return currentDigits === nextDigits ? current : groupRupiahDigits(nextDigits);
      });
    }, [value]);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      const element = event.target;
      const caret = element.selectionStart ?? element.value.length;
      const digitsBeforeCaret = element.value.slice(0, caret).replace(/\D/g, '').length;
      const nextDisplay = groupRupiahDigits(element.value);

      setDisplay(nextDisplay);
      onValueChange(parseRupiahInput(nextDisplay));

      // Re-inserting separators moves the caret; restore it by digit count.
      requestAnimationFrame(() => {
        const input = inputRef.current;
        if (!input) return;
        let seenDigits = 0;
        let position = 0;
        for (let index = 0; index < nextDisplay.length; index += 1) {
          if (/\d/.test(nextDisplay[index])) seenDigits += 1;
          if (seenDigits === digitsBeforeCaret) {
            position = index + 1;
            break;
          }
        }
        input.setSelectionRange(position, position);
      });
    };

    return (
      <Input
        {...props}
        ref={(node) => {
          inputRef.current = node;
          if (typeof forwardedRef === 'function') forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={cn('tabular-nums', className)}
        value={display}
        onChange={handleChange}
      />
    );
  },
);
RupiahInput.displayName = 'RupiahInput';

export { RupiahInput };
