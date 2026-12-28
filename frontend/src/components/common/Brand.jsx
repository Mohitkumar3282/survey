export default function Brand({ light, compact }) {
  return (
    <span className="flex items-center gap-2 font-bold">
      <img src="/icon.svg" alt="" className="size-9 shrink-0" />
      <span className={`leading-tight whitespace-nowrap ${compact ? 'sr-only' : ''} ${light ? 'text-white' : 'text-secondary'}`}>
        Vyapar Connect <span className="text-accent">India</span>
      </span>
    </span>
  );
}
