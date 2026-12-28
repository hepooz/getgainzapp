"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useAppData } from "@/lib/store";
import { RoutineEditor } from "@/components/RoutineEditor";

export default function EditRoutinePage() {
  const { id } = useParams<{ id: string }>();
  const data = useAppData();
  if (!data) return null;
  const routine = data.routines.find((r) => r.id === id);
  if (!routine) return <p>Routine not found. <Link href="/">Back</Link></p>;
  // Keyed so switching routines starts a fresh draft.
  return <RoutineEditor key={routine.id} routine={routine} />;
}
