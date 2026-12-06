/** Mello's name with its arc mark: a doorway, or an envelope's open flap, depending on who's looking. */
export default function Wordmark({ className = "", href = "/" }: { className?: string; href?: string }) {
  return (
    <a href={href} className={`inline-flex items-center gap-2 leading-none ${className}`} aria-label="Mello home">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="text-accent">
        <path fill="currentColor" d="M2.5 21.5V12a9.5 9.5 0 0 1 19 0v9.5h-6V12a3.5 3.5 0 0 0-7 0v9.5z" />
      </svg>
      <span className="serif text-[1.65rem] tracking-[-0.01em]">Mello</span>
    </a>
  );
}
