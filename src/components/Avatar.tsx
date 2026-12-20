import { useEffect, useState } from 'react';

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const segmenter =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
      : null;
  const words = cleaned.split(/[\s/_-]+/).filter(Boolean);
  const firstGrapheme = (word: string): string => {
    if (segmenter) {
      const iter = segmenter.segment(word)[Symbol.iterator]();
      const first = iter.next();
      return first.done ? '' : first.value.segment;
    }
    return Array.from(word)[0] || '';
  };

  if (words.length >= 2) {
    return `${firstGrapheme(words[0])}${firstGrapheme(words[words.length - 1])}`.toUpperCase();
  }
  const single = words[0] || cleaned;
  return firstGrapheme(single).toUpperCase() || '?';
}

export function Avatar({
  src,
  alt,
  className = 'h-6 w-6',
  textClassName = 'text-[10px]',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        aria-label={alt}
        role="img"
        className={`inline-flex items-center justify-center bg-[#F4F0E6] text-[#111111] font-mono font-extrabold border-2 border-[#111111] shrink-0 select-none leading-none ${className} ${textClassName}`}
      >
        {getInitials(alt)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover border-2 border-[#111111] shrink-0 ${className}`}
    />
  );
}
