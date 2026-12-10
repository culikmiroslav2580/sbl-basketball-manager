import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CLUB_CONTENT, facilityBySlug } from "@/src/data/club-content";
import { CLUB_UPGRADES } from "@/src/data/club-upgrades";
import { ClubFacilityScreen } from "@/src/components/club-facility-screen";

export function generateStaticParams() {
  return Object.values(CLUB_CONTENT).map(area => ({ oblast: area.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ oblast: string }> }): Promise<Metadata> {
  const id = facilityBySlug((await params).oblast);
  return { title: `${CLUB_UPGRADES.find(area => area.id === id)?.name ?? "Klub"} | SBL Manager` };
}
export default async function FacilityPage({ params }: { params: Promise<{ oblast: string }> }) {
  const id = facilityBySlug((await params).oblast);
  if (!id) notFound();
  return <ClubFacilityScreen area={id} />;
}
