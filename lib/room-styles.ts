// The 12 interior styles the tool offers. `id` is the exact value POST
// /api/render validates against (backend/render.mjs STYLES) — never rename one
// side without the other. Each style carries the three paint-chip bands
// (wall, wood, textile) the style picker draws in code.

export type RoomStyle = {
  id: string;
  label: string;
  wall: string;
  wood: string;
  textile: string;
};

export const ROOM_STYLES: RoomStyle[] = [
  { id: "Minimalist", label: "Minimalist", wall: "#edebe6", wood: "#d8d4cb", textile: "#b3afa5" },
  { id: "Scandinavian", label: "Scandinavian", wall: "#f1eee7", wood: "#e3d3b8", textile: "#a8b5a2" },
  { id: "Industrial", label: "Industrial", wall: "#5a554e", wood: "#6e5a4a", textile: "#3e3b37" },
  { id: "Japandi", label: "Japandi", wall: "#e5dfd3", wood: "#8b6f4e", textile: "#5f6b5b" },
  { id: "Mid-century modern", label: "Mid-century modern", wall: "#e8ddc9", wood: "#7a4a2b", textile: "#3d6b5c" },
  { id: "Bohemian", label: "Bohemian", wall: "#e9d9c6", wood: "#8b5e3c", textile: "#c07856" },
  { id: "Coastal", label: "Coastal", wall: "#dce8ea", wood: "#c9b99a", textile: "#6e93a8" },
  { id: "Farmhouse", label: "Farmhouse", wall: "#efe9df", wood: "#a9836a", textile: "#77835f" },
  { id: "Art deco", label: "Art deco", wall: "#24443e", wood: "#b08d46", textile: "#7c3548" },
  { id: "Wabi-sabi", label: "Wabi-sabi", wall: "#e2dcd2", wood: "#9c8e7e", textile: "#7b8577" },
  { id: "Maximalist", label: "Maximalist", wall: "#34558b", wood: "#9c4a3c", textile: "#c9a227" },
  { id: "Rustic", label: "Rustic", wall: "#d7c6b2", wood: "#8a6647", textile: "#5c6b52" },
];

export const styleById = (id: string) => ROOM_STYLES.find((s) => s.id === id);
