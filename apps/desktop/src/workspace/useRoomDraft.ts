import { useState } from "react";
import { type RoomConfig, defaultRoom } from "../../../../packages/document";

export function useRoomDraft() {
  const [roomEditId, setRoomEditId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{
    id: string;
    value: string;
  } | null>(null);
  const [room, setRoom] = useState<RoomConfig>(defaultRoom);
  return {
    roomEditId,
    setRoomEditId,
    activeRoomId,
    setActiveRoomId,
    renaming,
    setRenaming,
    room,
    setRoom,
  };
}
export type RoomDraft = ReturnType<typeof useRoomDraft>;
