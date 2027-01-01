"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import DeleteButton from "@/components/admin/DeleteButton";
import { ADMIN_API_URL } from "@/lib/backend";
import { addSiteMinderRoomName, changeSiteMinderRoomName } from "@/lib/siteMinderClient";
import type { SiteMinderRoomTypeMapping } from "@/lib/types";

type RoomType = { id: string; name: string };

const FIELD = "w-full h-10 bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm placeholder:text-cream/40 focus:outline-none focus:border-coral";

function RoomTypeOptions({ rooms }: { rooms: RoomType[] }) {
  return rooms.map((r) => (
    <option key={r.id} value={r.id}>
      {r.name}
    </option>
  ));
}

function Row({ mapping, rooms, onChanged, onDeleted }: { mapping: SiteMinderRoomTypeMapping; rooms: RoomType[]; onChanged: (m: SiteMinderRoomTypeMapping) => void; onDeleted: () => void }) {
  const [roomId, setRoomId] = useState(mapping.roomId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    const result = await changeSiteMinderRoomName(mapping, roomId);
    setSaving(false);
    if (result.ok) onChanged(result.data);
    else setError(result.error);
  }

  return (
    <li className="px-4 py-3 grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem] items-center">
      <p className="text-cream break-words">{mapping.siteMinderRoomType}</p>
      <select value={roomId} onChange={(e) => setRoomId(e.target.value)} aria-label={`Room type for ${mapping.siteMinderRoomType}`} className={FIELD}>
        <RoomTypeOptions rooms={rooms} />
      </select>
      <div className="flex items-center gap-4 sm:justify-end">
        {roomId !== mapping.roomId ? (
          <button type="button" onClick={save} disabled={saving} className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-1.5 text-sm font-medium disabled:opacity-60">
            {saving ? "Saving…" : "Save"}
          </button>
        ) : (
          <DeleteButton
            url={`${ADMIN_API_URL}/integrations/siteminder/room-type-mappings/${mapping.id}`}
            confirmText={`Delete the name "${mapping.siteMinderRoomType}"? Reservations with it will be refused, unless a room type here has this name. Bookings already imported stay as they are.`}
            onDeleted={onDeleted}
          />
        )}
      </div>
      {error && (
        <p className="sm:col-span-3 text-sm text-coral" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

// Extra names the import knows a room type by. The import program turns SiteMinder's own room description into one of a
// few fixed names (sunset, tools/siteminder-agent/src/roomTypeMap.js) and the server looks that name up here first, then
// among the room types; so this is for a room type that was renamed, not for SiteMinder's raw descriptions.
export default function SiteMinderRoomNames({ initialMappings, rooms }: { initialMappings: SiteMinderRoomTypeMapping[]; rooms: RoomType[] }) {
  const router = useRouter();
  const [mappings, setMappings] = useState(initialMappings);
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    const result = await addSiteMinderRoomName(name, roomId);
    setAdding(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMappings((all) => [...all, result.data].sort((a, b) => a.siteMinderRoomType.localeCompare(b.siteMinderRoomType)));
    setName("");
    setRoomId("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {mappings.length === 0 ? (
        <p className="text-sm text-cream/60">No extra names. Every room type is found by its own name.</p>
      ) : (
        <ul className="rounded-xl border border-cream/10 divide-y divide-cream/10">
          {mappings.map((m) => (
            <Row
              key={m.id}
              mapping={m}
              rooms={rooms}
              onChanged={(saved) => setMappings((all) => all.map((x) => (x.id === saved.id ? saved : x)))}
              onDeleted={() => setMappings((all) => all.filter((x) => x.id !== m.id))}
            />
          ))}
        </ul>
      )}

      <form onSubmit={add} className="rounded-xl border border-cream/10 bg-ink2/40 p-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end">
        <label className="block">
          <span className="eyebrow text-cream/60 block mb-1">Name the import uses</span>
          <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. the old name of the room type" className={FIELD} />
        </label>
        <label className="block">
          <span className="eyebrow text-cream/60 block mb-1">Room type here</span>
          <select required value={roomId} onChange={(e) => setRoomId(e.target.value)} className={FIELD}>
            <option value="">Choose…</option>
            <RoomTypeOptions rooms={rooms} />
          </select>
        </label>
        <button type="submit" disabled={adding} className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60 justify-self-start">
          {adding ? "Adding…" : "Add"}
        </button>
        {error && (
          <p className="sm:col-span-3 text-sm text-coral" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
