const paths = {
  ticket:
    '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 2v2m0 4v2"/>',
  capsule:
    '<g transform="rotate(42 12 12)"><rect x="6.5" y="2" width="11" height="20" rx="5.5"/><path d="M7 12h10"/></g>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  reset: '<path d="M4 5v5h5M4 10a8 8 0 1 1 1 8"/>',
  run: '<path d="m4 7 4 3 3-4 2 3-1 3 3 2 5 1q2 1 1 4H4q-2 0-2-2l2-10Zm9 4-2 2m5 0-2 2M3 16q8 3 18 1"/>',
  book: '<path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  mail: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  leaf: '<path d="M4 19Q1 5 20 3q2 16-13 15m-3 3L15 9"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: paths[name] }}
    />
  );
}

// 霜：封印中の本文の「気配」だけを見せる。行数はヒント券で分かった文字数に連動する
export function Frost({ lines = 4, density = 'sealed' }) {
  return (
    <div className={`frost frost-${density}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <i
          key={index}
          style={{
            width: `${index === lines - 1 ? 38 + ((lines * 7) % 30) : 82 + ((index * 13) % 18)}%`,
          }}
        />
      ))}
    </div>
  );
}
