import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';

import { cn } from '../../lib/utils.js';
import { t } from '../../lib/i18n.js';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog.js';
import { InputGroup, InputGroupAddon } from './input-group.js';
import { SearchIcon, CheckIcon } from 'lucide-react';

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn('nop-command nop-ui-command', className)}
      {...props}
    />
  );
}

function CommandDialog({
  title = t('flux.command.title'),
  description = t('flux.command.searchPlaceholder'),
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, 'children'> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        // Cross-component consumer override of the WI9 DialogContent skin
        // (registered in the WI8 audit): the palette owns its own inset/radius.
        className={cn(
          'top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0',
          className,
        )}
        showCloseButton={showCloseButton}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div data-slot="command-input-wrapper" className="nop-ui-command-input-wrapper">
      <InputGroup
        // Cross-component consumer override of the WI7 InputGroup skin
        // (registered in the WI8 audit): compact palette search field.
        className="h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-2!"
      >
        <CommandPrimitive.Input
          // [G6-R4-视角3-01] slot fix: the group-level focus ring matches
          // [data-slot=input-group-control]:focus-visible — the previous
          // "command-input" marker never matched, so keyboard focus was
          // invisible inside the ⌘K palette. The nop-ui-command-input marker
          // carries only the input's own default text/disabled skin; it must
          // never carry the WI7 nop-input marker.
          data-slot="input-group-control"
          className={cn('nop-ui-command-input', className)}
          {...props}
        />
        <InputGroupAddon>
          <SearchIcon className="nop-ui-command-search-icon" />
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      // no-scrollbar is an app-level inert utility (not compiled by the carrier
      // reference set); registered in the WI8 contract allowlist.
      className={cn('nop-ui-command-list no-scrollbar', className)}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn('nop-ui-command-empty', className)}
      {...props}
    >
      {/* cmdk hardcodes role="presentation" after its props spread, so the live
          semantics ride on an inner node: role="status" (implicit polite live
          region) makes "no results" perceivable to assistive tech (20-02). */}
      <span role="status" aria-live="polite">
        {children}
      </span>
    </CommandPrimitive.Empty>
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn('nop-ui-command-group', className)}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn('nop-ui-command-separator', className)}
      {...props}
    />
  );
}

function CommandItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      // In-dialog radius override is a cross-component consumer override of the
      // command item skin (registered in the WI8 audit), kept in TSX.
      className={cn(
        'nop-ui-command-item group/command-item in-data-[slot=dialog-content]:rounded-lg!',
        className,
      )}
      {...props}
    >
      {children}
      <CheckIcon className="nop-ui-command-item-indicator" />
    </CommandPrimitive.Item>
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn('nop-ui-command-shortcut', className)}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
