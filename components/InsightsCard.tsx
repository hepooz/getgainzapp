"use client";

import Link from "next/link";
import type { Flag, FlagKind } from "@/lib/insights";
import { Icon, type IconName } from "./Icon";

const ICON: Record<FlagKind, IconName> = {
  below: "alert",
  above: "alert",
  imbalance: "scale",
  plateau: "flat",
  regression: "down",
};

const LABEL: Record<FlagKind, string> = {
  below: "Low volume",
  above: "High volume",
  imbalance: "Imbalance",
  plateau: "Plateau",
  regression: "Regression",
};

export function flagHref(f: Flag): string {
  if (f.exercise) return `/progress?exercise=${encodeURIComponent(f.exercise)}`;
  return `/progress?muscle=${encodeURIComponent(f.muscle ?? "")}#volume`;
}

/** Up to three flags, worst first. Each opens the exercise's chart or the muscle's volume. */
export function InsightsCard({ flags, total }: { flags: Flag[]; total: number }) {
  return (
    <div className="card insights">
      <div className="row between">
        <span className="eyebrow">Insights</span>
        {total > flags.length && (
          <Link href="/progress#volume" className="muted small">
            {total - flags.length} more
          </Link>
        )}
      </div>
      {flags.length === 0 ? (
        <p className="muted small" style={{ marginTop: 6 }}>
          Nothing to flag. Lifts are moving and last week&apos;s volume was on target.
        </p>
      ) : (
        flags.map((f) => (
          <Link key={f.id} href={flagHref(f)} className={`flag ${f.kind}`}>
            <span className="flag-icon">
              <Icon name={ICON[f.kind]} size={18} />
            </span>
            <span className="grow">
              <span className="flag-kind">{LABEL[f.kind]}</span>
              <span className="flag-title">{f.title}</span>
              <span className="muted small">{f.detail}</span>
            </span>
            <Icon name="chevron" size={16} />
          </Link>
        ))
      )}
    </div>
  );
}
