/**
 * Responsive dialog component that renders as AlertDialog on desktop
 * and Drawer on mobile devices.
 *
 * By Kunal Das
 */

import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";

interface ResponsiveDialogProps {
  children: ReactNode;
  description: string;
  dismissible?: boolean;
  footer: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
}

export const ResponsiveDialog = ({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  footer,
  dismissible = false,
}: ResponsiveDialogProps) => {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  if (isDesktop) {
    return (
      <AlertDialog onOpenChange={onOpenChange} open={isOpen}>
        <AlertDialogContent
          autoFocus={false}
          className="flex h-[min(90dvh,720px)] max-h-[90dvh] flex-col gap-4 sm:max-w-2xl"
        >
          <AlertDialogHeader className="flex-shrink-0 space-y-0 text-left">
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <AlertDialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:gap-2">
            {footer}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Drawer dismissible={dismissible} onOpenChange={onOpenChange} open={isOpen}>
      <DrawerContent className="first:[&>div]:mt-0 first:[&>div]:bg-transparent">
        <div className="flex h-[88dvh] max-h-[90dvh] flex-col">
          <DrawerHeader className="flex-shrink-0 text-left">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4">
            {children}
          </div>
          <DrawerFooter className="flex-shrink-0 flex-row flex-wrap justify-end gap-2">{footer}</DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
