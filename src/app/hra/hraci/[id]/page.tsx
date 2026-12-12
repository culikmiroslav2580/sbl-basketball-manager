import { notFound } from "next/navigation";
import { playerCatalog } from "@/src/data/players/catalog";
import { resolveCatalogPlayer } from "@/src/lib/players/generation";
import { PlayerProfile } from "@/src/components/player-profile";
export function generateStaticParams() { return playerCatalog.map((p) => ({ id: p.id })); }
export default async function ProfilePage({ params }: PageProps<"/hra/hraci/[id]">) {
  const rawId = (await params).id;
  const id = rawId.replace(/%3a/ig, ":");
  if (!resolveCatalogPlayer(id) && !/^youth1:[a-f0-9]{24}:[a-z0-9-]+:[0-9]{4}:[0-9]{1,2}$/.test(id)) notFound();
  return <PlayerProfile playerId={id} />;
}
