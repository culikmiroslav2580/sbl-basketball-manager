import { notFound } from "next/navigation";
import { playerCatalog } from "@/src/data/players/catalog";
import { PlayerProfile } from "@/src/components/player-profile";
export function generateStaticParams() { return playerCatalog.map((p) => ({ id: p.id })); }
export default async function ProfilePage({ params }: PageProps<"/hra/hraci/[id]">) {
  const { id } = await params;
  if (!playerCatalog.some((p) => p.id === id)) notFound();
  return <PlayerProfile playerId={id} />;
}
