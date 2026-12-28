import { Icon, type IconName } from "./Icon";

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "edit", title: "Quick logging", text: "Track sets, reps and weight as you train, with no fuss." },
  { icon: "dumbbell", title: "Your own routines", text: "Build them from the exercise library, or let the coach help you finish one." },
  { icon: "book", title: "Exercise demos", text: "Every move has a demo, so you know what you're doing." },
  { icon: "spark", title: "AI coach", text: "Ask about form, swaps or what to do next, all based on your history." },
  { icon: "chart", title: "Progress charts", text: "See your lifts climb over time, one exercise at a time." },
  { icon: "user", title: "Works everywhere", text: "Sign in with your email and your data follows you to any device." },
];

const STEPS: { title: string; text: string }[] = [
  {
    title: "Add it to your home screen",
    text: "In your browser's share menu, tap Add to Home Screen so Get Gainz opens like an app.",
  },
  {
    title: "Make a routine",
    text: "On the Train tab, create a routine by picking exercises. You can edit or delete it any time.",
  },
  { title: "Train", text: "Start a routine at the gym, log each set, then tap Finish." },
  { title: "Watch yourself grow", text: "Check your charts to see your progress, and ask the coach when you're stuck." },
];

/**
 * What Get Gainz is and how to use it. Shown once on first open (onStart dismisses it for good),
 * and any time from Training goals via /welcome.
 */
export function Welcome({ onStart, startLabel = "Let's go" }: { onStart: () => void; startLabel?: string }) {
  return (
    <div className="stack welcome">
      <div className="card hero">
        <span className="eyebrow">Welcome to</span>
        <h1>Get Gainz</h1>
        <p>Your gym log with a built-in coach.</p>
      </div>

      <h2>Why use it</h2>
      <div className="stack">
        {FEATURES.map((f) => (
          <div className="row welcome-item" key={f.title}>
            <div className="ex-avatar"><Icon name={f.icon} size={20} /></div>
            <div className="grow">
              <h3>{f.title}</h3>
              <p className="muted small">{f.text}</p>
            </div>
          </div>
        ))}
      </div>

      <h2>How to use it</h2>
      <ol className="stack welcome-steps">
        {STEPS.map((s, i) => (
          <li className="row welcome-item" key={s.title}>
            <span className="welcome-num">{i + 1}</span>
            <div className="grow">
              <h3>{s.title}</h3>
              <p className="muted small">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <button className="primary block" style={{ marginTop: 24 }} onClick={onStart}>
        {startLabel}
      </button>
    </div>
  );
}
