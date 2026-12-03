/**
 * Confirmation dialog component for leaving room.
 * Features:
 * - Responsive dialog/drawer based on screen size
 * - Room leaving confirmation
 * - Leave action handling
 *
 * By Kunal Das
 */

import { forwardRef, useCallback, useImperativeHandle, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useRoomActions } from "@/hooks/use-room-actions";

const DEFAULT_TITLE = "Depart From the Olympian Sanctum?";
const DEFAULT_DESCRIPTION =
  "You can return to this sanctum at any time using your Sanctum Key. If all deities depart, the sanctum persists for 5 minutes before retreating into the cosmos. Use Dissolve Sanctum to terminate it immediately.";

interface LeaveDialogRef {
  closeDialog: () => void;
  openDialog: () => void;
}

const LeaveDialog = forwardRef<LeaveDialogRef>((_props, ref) => {
  const [isOpen, setIsOpen] = useState(false);

  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { handleLeaveRoom, handleTerminateRoom } = useRoomActions();

  const openDialog = useCallback(() => setIsOpen(true), []);
  const closeDialog = useCallback(() => setIsOpen(false), []);

  // Expose openDialog and closeDialog to the parent component
  useImperativeHandle(ref, () => ({
    openDialog,
    closeDialog,
  }));

  if (isDesktop) {
    return (
      <Dialog
        aria-label="Leave sanctum dialog"
        onOpenChange={setIsOpen}
        open={isOpen}
      >
        <DialogContent className="border-[#D4AF37]/40 bg-[#0B0D12] text-[#F4EFE6] shadow-[0_16px_50px_rgba(0,0,0,0.85)] max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-['Cinzel',serif] text-base font-bold text-[#F0CE68]">
              {DEFAULT_TITLE}
            </DialogTitle>
            <DialogDescription className="text-[#E6DEC8]/80 text-xs leading-relaxed">
              {DEFAULT_DESCRIPTION}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-[#D4AF37]/20 pt-4">
            <Button
              aria-label="Terminate room immediately"
              className="border border-red-500/40 text-red-400 hover:bg-red-500/10 text-xs"
              onClick={handleTerminateRoom}
              variant="outline"
            >
              Dissolve Sanctum
            </Button>
            <div className="flex flex-wrap justify-end gap-2">
              <DialogClose asChild>
                <Button aria-label="Cancel leaving room" className="border border-[#D4AF37]/30 bg-[#121620] text-[#E6DEC8] hover:bg-[#D4AF37]/15 text-xs">
                  Stay in Sanctum
                </Button>
              </DialogClose>
              <Button
                aria-label="Confirm leaving room"
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                onClick={handleLeaveRoom}
              >
                Depart
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer onOpenChange={setIsOpen} open={isOpen}>
      <DrawerContent aria-label="Leave room drawer" role="alertdialog">
        <DrawerHeader>
          <DrawerTitle>{DEFAULT_TITLE}</DrawerTitle>
          <DrawerDescription>{DEFAULT_DESCRIPTION}</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <Button
            aria-label="Confirm leaving room"
            onClick={handleLeaveRoom}
            variant="destructive"
          >
            Leave
          </Button>
          <Button
            aria-label="Terminate room immediately"
            onClick={handleTerminateRoom}
            variant="outline"
          >
            Terminate Room
          </Button>
          <DrawerClose asChild>
            <Button
              aria-label="Cancel leaving room"
              onClick={closeDialog}
              variant="secondary"
            >
              Cancel
            </Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
});

LeaveDialog.displayName = "LeaveDialog";

export { LeaveDialog, type LeaveDialogRef };
