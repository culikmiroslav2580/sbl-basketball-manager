"use client";

import { CareerScreen } from "@/src/components/career-screen";
import { CoachingStaffScreen } from "@/src/components/coaching-staff-screen";

export default function CoachingStaffPage() {
  return <CareerScreen active="staff">{career => <CoachingStaffScreen key={career.careerId} career={career} />}</CareerScreen>;
}
