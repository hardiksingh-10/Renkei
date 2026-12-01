/**
 * Share button component that provides room sharing functionality.
 * Features:
 * - Share dialog trigger
 * - Accessible tooltip
 * - Room ID handling
 *
 * By Kunal Das
 */

import { Share } from "lucide-react";
import { useRef } from "react";
import { ShareDialog, type ShareDialogRef } from "@/components/share-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface RoomProps {
  roomId: string;
}

const ShareButton = ({ roomId }: RoomProps) => {
  const shareDialogRef = useRef<ShareDialogRef>(null);

  const handleButtonClick = () => {
    shareDialogRef.current?.openDialog();
  };

  return (
    <>
      <Dialog>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-expanded="false"
              aria-haspopup="dialog"
              aria-label="Share this coding sanctum"
              className="h-7 px-2.5 rounded border border-[#D4AF37]/35 bg-[#121620] text-xs font-['Cinzel',serif] font-bold text-[#F0CE68] hover:bg-[#D4AF37]/20 transition flex items-center gap-1.5 shadow-xs"
              onClick={handleButtonClick}
              size="sm"
              variant="ghost"
            >
              <Share aria-hidden="true" className="size-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">SHARE</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent role="tooltip" sideOffset={8}>
            <p>Share this room with others</p>
          </TooltipContent>
        </Tooltip>
      </Dialog>
      <ShareDialog
        aria-label="Share room options"
        ref={shareDialogRef}
        roomId={roomId}
      />
    </>
  );
};

export { ShareButton };
