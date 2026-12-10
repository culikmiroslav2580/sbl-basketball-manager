"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { HealthScreen } from "@/src/components/health-screen";

export default function HealthPage() {
  return <CareerScreen active="health">{career => <HealthScreen career={career} />}</CareerScreen>;
}
