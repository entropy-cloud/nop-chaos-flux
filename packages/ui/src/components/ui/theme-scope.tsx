'use client';

import * as React from 'react';
import { GLOBAL_Z_INDEX_BASELINE_VALUE } from '../../hooks/use-global-z-index.js';

export type PortalContainer = HTMLElement | ShadowRoot | null;

type ScopeRegistration = (owner: symbol, host: HTMLDivElement | null) => void;

const PortalScopeContext = React.createContext<PortalContainer | undefined>(undefined);
const ScopeRegistrationContext = React.createContext<ScopeRegistration | undefined>(undefined);

function assignRef(ref: React.Ref<HTMLDivElement> | undefined, value: HTMLDivElement | null) {
  if (typeof ref === 'function') {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

function selectOutermostHost(
  registrations: Map<symbol, HTMLDivElement>,
): HTMLDivElement | undefined {
  const entries = [...registrations.entries()];
  for (const [owner, host] of entries) {
    const root = host.parentElement;
    const nestedInsideAnother =
      root !== null &&
      entries.some(([otherOwner, otherHost]) => {
        if (otherOwner === owner) {
          return false;
        }
        const otherRoot = otherHost.parentElement;
        return otherRoot !== null && otherRoot !== root && otherRoot.contains(root);
      });
    if (!nestedInsideAnother) {
      return host;
    }
  }
  return undefined;
}

export type ThemeScopeProps = React.ComponentPropsWithRef<'div'> & {
  as?: 'div' | 'section';
  portalScopeRoot?: boolean;
};

function ThemeScope({
  as: Tag = 'div',
  portalScopeRoot = false,
  children,
  ref,
  ...props
}: ThemeScopeProps) {
  const [portalContainer, setPortalContainer] = React.useState<HTMLDivElement | null>(null);
  const rootRef = React.useRef<HTMLElement | null>(null);
  const [owner] = React.useState(() => Symbol('theme-scope'));
  const registration = React.useContext(ScopeRegistrationContext);
  const registers = portalScopeRoot && registration !== undefined;

  const setRootRef = React.useCallback<(node: HTMLElement | null) => void>(
    (node) => {
      rootRef.current = node;
      assignRef(ref, node as HTMLDivElement | null);
    },
    [ref],
  );

  const setHostRef = React.useCallback<(node: HTMLDivElement | null) => void>(
    (node) => {
      setPortalContainer(node);
      if (registers && registration) {
        registration(owner, node);
      }
    },
    [owner, registers, registration],
  );

  return (
    <Tag ref={setRootRef} data-slot="theme-scope" {...props}>
      <PortalScopeContext value={portalContainer}>
        {children}
        <div
          ref={setHostRef}
          data-slot="theme-scope-portal-host"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            overflow: 'visible',
            zIndex: GLOBAL_Z_INDEX_BASELINE_VALUE - 1,
          }}
        />
      </PortalScopeContext>
    </Tag>
  );
}

interface PortalContainerProviderProps {
  container: PortalContainer | undefined;
  children: React.ReactNode;
}

function PortalContainerProvider({ container, children }: PortalContainerProviderProps) {
  return <PortalScopeContext value={container}>{children}</PortalScopeContext>;
}

interface PortalScopeBridgeProps {
  children: React.ReactNode;
  portal: React.ReactNode;
}

function PortalScopeBridge({ children, portal }: PortalScopeBridgeProps) {
  const [container, setContainer] = React.useState<HTMLDivElement | null | undefined>(null);
  const registrationsRef = React.useRef(new Map<symbol, HTMLDivElement>());
  const hasEverRegisteredRef = React.useRef(false);

  const register = React.useCallback<ScopeRegistration>((owner, node) => {
    const registrations = registrationsRef.current;
    if (node === null) {
      registrations.delete(owner);
    } else {
      registrations.set(owner, node);
      hasEverRegisteredRef.current = true;
    }
    const selected = selectOutermostHost(registrations);
    setContainer((previous) => {
      const next = selected ?? (hasEverRegisteredRef.current ? undefined : null);
      return Object.is(previous, next) ? previous : next;
    });
  }, []);

  const fallbackPendingContainer = React.useEffectEvent(() => {
    setContainer((previous) => (previous === null ? undefined : previous));
  });

  React.useEffect(() => {
    fallbackPendingContainer();
  }, []);

  return (
    <>
      <ScopeRegistrationContext value={register}>{children}</ScopeRegistrationContext>
      <PortalContainerProvider container={container}>{portal}</PortalContainerProvider>
    </>
  );
}

function usePortalContainer(): PortalContainer | undefined {
  return React.useContext(PortalScopeContext);
}

export { ThemeScope, PortalContainerProvider, PortalScopeBridge, usePortalContainer };
