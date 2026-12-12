import { notFound } from "next/navigation";
import { playerCatalog } from "@/src/data/players/catalog";
import { resolveCatalogPlayer } from "@/src/lib/players/generation";
import { PlayerProfile } from "@/src/components/player-profile";
export function generateStaticParams() { return playerCatalog.map((p) => ({ id: p.id })); }
export default async function ProfilePage({ params }: PageProps<"/hra/hraci/[id]">) {
  const { id } = await params;
  if (!resolveCatalogPlayer(id)) notFound();
  return <PlayerProfile playerId={id} />;
}
