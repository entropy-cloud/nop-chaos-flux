import { NavigationMenu as NavigationMenuPrimitive } from '@base-ui/react/navigation-menu';
import { cva } from 'class-variance-authority';

import { cn } from '../../lib/utils.js';
import { ChevronDownIcon } from 'lucide-react';
import { useGlobalZIndex } from '../../hooks/use-global-z-index.js';
import { usePortalContainer } from './theme-scope.js';

function NavigationMenu({
  align = 'start',
  className,
  children,
  container,
  ...props
}: NavigationMenuPrimitive.Root.Props &
  Pick<NavigationMenuPrimitive.Positioner.Props, 'align'> & {
    container?: NavigationMenuPrimitive.Portal.Props['container'];
  }) {
  return (
    <NavigationMenuPrimitive.Root
      data-slot="navigation-menu"
      className={cn('nop-navigation-menu nop-ui-navigation-menu-root group/navigation-menu', className)}
      {...props}
    >
      {children}
      <NavigationMenuPositioner align={align} container={container} />
    </NavigationMenuPrimitive.Root>
  );
}

function NavigationMenuList({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.List>) {
  return (
    <NavigationMenuPrimitive.List
      data-slot="navigation-menu-list"
      className={cn('nop-ui-navigation-menu-list group', className)}
      {...props}
    />
  );
}

function NavigationMenuItem({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Item>) {
  return (
    <NavigationMenuPrimitive.Item
      data-slot="navigation-menu-item"
      className={cn('nop-ui-navigation-menu-item', className)}
      {...props}
    />
  );
}

const navigationMenuTriggerStyle = cva(
  'nop-ui-navigation-menu-trigger group group/navigation-menu-trigger',
);

function NavigationMenuTrigger({
  className,
  children,
  ...props
}: NavigationMenuPrimitive.Trigger.Props) {
  return (
    <NavigationMenuPrimitive.Trigger
      data-slot="navigation-menu-trigger"
      className={cn(navigationMenuTriggerStyle(), className)}
      {...props}
    >
      {children}{' '}
      <ChevronDownIcon aria-hidden="true" />
    </NavigationMenuPrimitive.Trigger>
  );
}

function NavigationMenuContent({ className, ...props }: NavigationMenuPrimitive.Content.Props) {
  return (
    <NavigationMenuPrimitive.Content
      data-slot="navigation-menu-content"
      className={cn('nop-ui-navigation-menu-content', className)}
      {...props}
    />
  );
}

function NavigationMenuPositioner({
  className,
  side = 'bottom',
  sideOffset = 8,
  align = 'start',
  alignOffset = 0,
  container,
  ...props
}: NavigationMenuPrimitive.Positioner.Props & {
  container?: NavigationMenuPrimitive.Portal.Props['container'];
}) {
  const zIndex = useGlobalZIndex();
  const scopeContainer = usePortalContainer();
  return (
    <NavigationMenuPrimitive.Portal
      container={container !== undefined ? container : scopeContainer}
    >
      <NavigationMenuPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        className={cn('nop-navigation-menu nop-ui-navigation-menu-positioner', className)}
        style={{ zIndex }}
        {...props}
      >
        <NavigationMenuPrimitive.Popup className="nop-ui-navigation-menu-popup shadow">
          <NavigationMenuPrimitive.Viewport className="nop-ui-navigation-menu-viewport" />
        </NavigationMenuPrimitive.Popup>
      </NavigationMenuPrimitive.Positioner>
    </NavigationMenuPrimitive.Portal>
  );
}

function NavigationMenuLink({ className, ...props }: NavigationMenuPrimitive.Link.Props) {
  return (
    <NavigationMenuPrimitive.Link
      data-slot="navigation-menu-link"
      className={cn('nop-ui-navigation-menu-link', className)}
      {...props}
    />
  );
}

function NavigationMenuIndicator({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Icon>) {
  return (
    <NavigationMenuPrimitive.Icon
      data-slot="navigation-menu-indicator"
      className={cn('nop-ui-navigation-menu-indicator', className)}
      {...props}
    >
      <div className="nop-ui-navigation-menu-arrow" />
    </NavigationMenuPrimitive.Icon>
  );
}

export {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
  NavigationMenuPositioner,
};
