'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from './lang-context';
import styles from './search-box.module.css';

//global search over titles, summaries, transcripts and participants.
//submits to ?q= (server does the actual DB search); Escape / empty clears it.
export default function SearchBox() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const T = useT();
  const [value, setValue] = useState(searchParams.get('q') ?? '');

  function submit(next) {
    const params = new URLSearchParams(searchParams.toString());
    const q = next.trim();
    if (q) params.set('q', q);
    else params.delete('q');
    router.push(params.toString() ? `/?${params.toString()}` : '/');
  }

  return (
    <div className={styles.search}>
    <svg className={styles.icon} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" /></svg>
    <input
      type="search"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') submit(value);
        if (event.key === 'Escape') {
          setValue('');
          submit('');
        }
      }}
      //"/" from anywhere on the page puts the cursor here
      data-search-box=""
      placeholder={T('search.placeholder')}
      //the shortcuts have to be written down somewhere or nobody finds them
      title={T('search.hint')}
      aria-label={T('search.placeholder')}
      className={styles.input}
    />
    <kbd className={styles.shortcut} aria-hidden="true">/</kbd>
    </div>
  );
}
