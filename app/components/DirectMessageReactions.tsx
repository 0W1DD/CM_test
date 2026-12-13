import { Smile } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AVAILABLE_REACTIONS, pickerOpensBelow } from "~/lib/reactions";

interface Reaction {
  emoji: string;
  count: number;
  profiles: Array<{
    id: string;
    name: string;
    username: string;
    profile_picture_url: string | null;
  }>;
}

interface DirectMessageReactionsProps {
  reactions: Reaction[];
  currentProfileId?: string;
  onAddReaction: (emoji: string) => Promise<void>;
  onRemoveReaction: (emoji: string) => Promise<void>;
  isFromMe?: boolean;
}

export function DirectMessageReactions({
  reactions,
  currentProfileId,
  onAddReaction,
  onRemoveReaction,
  isFromMe = false,
}: DirectMessageReactionsProps) {
  const [openReactionSelector, setOpenReactionSelector] = useState(false);
  const [openBelow, setOpenBelow] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Bring the opened picker fully into view inside the message list.
  useEffect(() => {
    if (openReactionSelector) {
      pickerRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [openReactionSelector]);

  // Close reaction selector when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        openReactionSelector &&
        event.target instanceof Element &&
        !event.target.closest(".reaction-selector")
      ) {
        setOpenReactionSelector(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openReactionSelector]);

  const handleReactionClick = async (emoji: string) => {
    await onAddReaction(emoji);
    setOpenReactionSelector(false);
  };

  return (
    <>
      {/* Existing reactions display */}
      {reactions.map((reaction) => {
        const hasCurrentUserReaction =
          currentProfileId &&
          reaction.profiles.some((profile) => profile.id === currentProfileId);
        const userNames = reaction.profiles
          .map((p) => `${p.name} (@${p.username})`)
          .join(", ");

        return (
          <button
            type="button"
            key={reaction.emoji}
            onClick={() => {
              if (hasCurrentUserReaction) {
                onRemoveReaction(reaction.emoji);
              } else {
                handleReactionClick(reaction.emoji);
              }
            }}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors ${
              hasCurrentUserReaction
                ? "bg-primary/15 border-primary/30 text-primary hover:bg-primary/25"
                : "bg-card border-border text-foreground hover:bg-accent"
            }`}
            title={userNames}
          >
            <span>{reaction.emoji}</span>
            <span className="font-medium">{reaction.count}</span>
          </button>
        );
      })}

      {/* Add reaction button */}
      {currentProfileId && (
        <div className="relative reaction-selector inline-flex">
          <button
            type="button"
            onClick={(event) => {
              setOpenBelow(pickerOpensBelow(event.currentTarget));
              setOpenReactionSelector(!openReactionSelector);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent border border-border rounded-full transition-colors"
          >
            <Smile className="h-3 w-3" />
          </button>

          {openReactionSelector && (
            <div
              ref={pickerRef}
              className={`absolute ${openBelow ? "top-full mt-2" : "bottom-full mb-2"} bg-popover border-[1.5px] border-[var(--frame)] p-2 grid grid-cols-7 gap-1 w-max max-h-56 overflow-y-auto z-10 ${
                isFromMe ? "right-0" : "left-0"
              }`}
            >
              {AVAILABLE_REACTIONS.map(({ emoji, label }) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => handleReactionClick(emoji)}
                  className="hover:bg-accent p-1 rounded text-lg transition-colors"
                  title={label}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
