import { SRC } from '@/content/sources';

/** Small citation chips that link to the primary source. */
export function Cite({ ids, className = '' }: { ids?: string[]; className?: string }) {
  if (!ids?.length) return null;
  return (
    <span className={`inline-flex flex-wrap gap-1 align-middle ${className}`}>
      {ids.map((id) => {
        const s = SRC[id];
        if (!s) return null;
        return (
          <a
            key={id}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            title={s.label + (s.note ? ` (${s.note})` : '')}
            className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {shortLabel(id, s.label)}
            {s.note && <span aria-hidden className="ml-0.5 text-amber-600">*</span>}
          </a>
        );
      })}
    </span>
  );
}

function shortLabel(id: string, label: string) {
  const u = label.match(/^USPSTF (\d{4})( draft)?:/);
  if (u) return `USPSTF ${u[1]}${u[2] ?? ''}`;
  if (id.startsWith('lbl-')) return label.replace(/ \(.*?\)/g, '').replace(/ FDA label.*| label.*/, '') + ' label';
  const m = label.match(/^([^:]+):/);
  const head = m ? m[1] : label;
  return head.length > 26 ? head.slice(0, 24) + '…' : head;
}
