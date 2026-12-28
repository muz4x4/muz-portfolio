import { useState, type ComponentProps } from 'react';
import { Field, FieldAction } from '../../ui';

/**
 * Where a passphrase is typed. It must sit in a form that is submitted: that is when the device's password
 * manager offers to save it, so Face ID or a fingerprint can fill it in next time, here or on another device.
 */
export function PassphraseField(field: Omit<ComponentProps<typeof Field>, 'type' | 'autoComplete' | 'name' | 'action'>) {
  const [isShown, setIsShown] = useState(false);
  return (
    <div>
      {/* Password managers file by web address, which several apps share. This gives the entry the app's name. */}
      <input className="off-screen" type="text" name="username" autoComplete="username" value="Muz Portfolio" readOnly tabIndex={-1} aria-hidden="true" />
      {/* Never "new-password", because an iPhone would then put a password of its own in the box. */}
      <Field
        {...field} type={isShown ? 'text' : 'password'} name="password" autoComplete="current-password" autoCapitalize="none"
        action={<FieldAction label={isShown ? 'Hide the passphrase' : 'Show the passphrase'} onClick={() => setIsShown(!isShown)}>{isShown ? 'Hide' : 'Show'}</FieldAction>}
      />
    </div>
  );
}
