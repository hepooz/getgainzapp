"use client";

import { useRouter } from "next/navigation";
import { actions } from "@/lib/store";
import { Welcome } from "@/components/Welcome";

export default function WelcomePage() {
  const router = useRouter();
  return (
    <Welcome
      startLabel="Back to training"
      onStart={() => {
        actions.updateSettings({ welcomeSeen: true });
        router.push("/");
      }}
    />
  );
}
