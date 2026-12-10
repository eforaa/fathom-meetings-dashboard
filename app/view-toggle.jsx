'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from './lang-context';
import styles from './view-toggle.module.css';

//Переключатель «таблица ⇄ карточки». Режим живёт в ?view (пусто = таблица),
//как и остальное состояние списка, — поэтому вид делится ссылкой и попадает
//в сохранённые виды заодно со всем прочим.
export default function ViewToggle() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const T = useT();
    const cards = searchParams.get('view') === 'cards';

    function set(mode) {
        const next = new URLSearchParams(searchParams.toString());
        if (mode === 'cards') next.set('view', 'cards');
        else next.delete('view');
        router.push(next.toString() ? `/?${next.toString()}` : '/');
    }

    return (
        <span className={styles.box} role="group" aria-label={T('view.toggle')}>
            <button
                type="button"
                className={styles.btn}
                data-active={!cards}
                aria-pressed={!cards}
                aria-label={T('view.table')}
                title={T('view.table')}
                onClick={() => set('table')}
            >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></svg>
            </button>
            <button
                type="button"
                className={styles.btn}
                data-active={cards}
                aria-pressed={cards}
                aria-label={T('view.cards')}
                title={T('view.cards')}
                onClick={() => set('cards')}
            >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
            </button>
        </span>
    );
}
