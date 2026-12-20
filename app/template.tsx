// Re-mounts on every navigation, giving a subtle page transition.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-fadeUp">{children}</div>;
}
