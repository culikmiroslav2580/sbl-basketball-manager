"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { TrainingScreen } from "@/src/components/training-screen";

export default function TrainingPage() {
  return <CareerScreen active="training">{career => <TrainingScreen key={career.careerId} career={career} />}</CareerScreen>;
}
