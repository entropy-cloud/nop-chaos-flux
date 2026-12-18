import * as React from 'react';

import { cn } from '../../lib/utils.js';
import { Button } from './button.js';
import { type InputProps } from './input.js';
import { Input } from './input.js';
import { Textarea } from './textarea.js';

// WA-ui-006: the addon's focus delegation addresses controls by registration
// (the module-owned control components self-register here), falling back to
// the `input-group-control` slot contract for foreign controls (command-style
// raw inputs). It must never address controls by tag name — that silently
// missed InputGroupTextarea.
// External refs are forwarded at mount only (React 19 ref-callback semantics:
// the registry delete is the detach — refs are not re-called with null on
// unmount), so consumers must not rely on unmount null-calls.
type InputGroupControlsRegistry = { current: Set<HTMLElement> };

const InputGroupControlsContext = React.createContext<InputGroupControlsRegistry | null>(null);

function focusFirstInputGroupControl(registry: InputGroupControlsRegistry | null, group: HTMLElement | null): void {
  const first = registry?.current.values().next().value;
  if (first) {
    first.focus();
    return;
  }
  group?.querySelector<HTMLElement>('[data-slot="input-group-control"]')?.focus();
}

function InputGroup({ className, ...props }: React.ComponentProps<'div'>) {
  const controlsRef = React.useRef<Set<HTMLElement>>(new Set());
  return (
    <InputGroupControlsContext value={controlsRef}>
      <div
        data-slot="input-group"
        role="group"
        className={cn('nop-input-group group/input-group', className)}
        {...props}
      />
    </InputGroupControlsContext>
  );
}

type InputGroupAddonAlign = 'inline-start' | 'inline-end' | 'block-start' | 'block-end';

function InputGroupAddon({
  className,
  align = 'inline-start',
  ...props
}: React.ComponentProps<'div'> & { align?: InputGroupAddonAlign }) {
  const controlsRef = React.useContext(InputGroupControlsContext);
  return (
    <div
      role="group"
      tabIndex={0}
      data-slot="input-group-addon"
      data-align={align}
      className={cn('nop-input-group-addon', className)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) {
          return;
        }
        focusFirstInputGroupControl(controlsRef, e.currentTarget.parentElement);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          focusFirstInputGroupControl(controlsRef, e.currentTarget.parentElement);
        }
      }}
      {...props}
    />
  );
}

type InputGroupButtonSize = 'xs' | 'sm' | 'icon-xs' | 'icon-sm';

function InputGroupButton({
  className,
  type = 'button',
  variant = 'ghost',
  size = 'xs',
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'size' | 'type'> & {
  size?: InputGroupButtonSize;
  type?: 'button' | 'submit' | 'reset';
}) {
  return (
    <Button
      type={type}
      variant={variant}
      className={cn('nop-input-group-button', className)}
      {...props}
      data-input-group-size={size}
    />
  );
}

function InputGroupText({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="input-group-text"
      className={cn('nop-input-group-text', className)}
      {...props}
    />
  );
}

function InputGroupInput({ className, ref, ...props }: InputProps) {
  const controlsRef = React.useContext(InputGroupControlsContext);
  return (
    <Input
      ref={(node) => {
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
        if (!node || !controlsRef) return;
        controlsRef.current.add(node);
        return () => {
          controlsRef.current.delete(node);
        };
      }}
      data-slot="input-group-control"
      className={className}
      {...props}
    />
  );
}

function InputGroupTextarea({
  className,
  ref,
  ...props
}: React.ComponentPropsWithRef<'textarea'>) {
  const controlsRef = React.useContext(InputGroupControlsContext);
  return (
    <Textarea
      ref={(node) => {
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
        if (!node || !controlsRef) return;
        controlsRef.current.add(node);
        return () => {
          controlsRef.current.delete(node);
        };
      }}
      data-slot="input-group-control"
      className={className}
      {...props}
    />
  );
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
  type InputGroupAddonAlign,
  type InputGroupButtonSize,
};
