"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { AcademyScreen } from "@/src/components/academy-screen";

export default function AcademyPage() {
  return <CareerScreen active="academy">{career => <AcademyScreen key={career.careerId} career={career} />}</CareerScreen>;
}
