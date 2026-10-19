'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from './lang-context';
import styles from './nameless-filter.module.css';

//Переключатель «аудиозаписи».
//
//В базе теперь два разных вида строк. Встречи приносит синхронизация: у них
//есть участники, конспект Fathom и расшифровка. Записи приносит человек: у них
//есть файл и больше поначалу ничего. Смешивать их в одном списке — значит
//каждый раз глазами отделять одно от другого, а сортировка по дате ставит
//свежую заметку между вчерашними планёрками.
//
//Поэтому две секции и одна кнопка, как у архива: не фильтр «чего не хватает»,
//а другой список. Счётчик рядом нужен, чтобы записи было видно даже когда
//смотришь встречи, — иначе загруженный файл выглядит пропавшим.
export default function SourceFilter({ count = 0 }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const T = useT();
    const on = searchParams.get('recordings') === '1';

    //пока записей нет — кнопки тоже нет: предлагать пустой раздел незачем
    if (!count && !on) return null;

    function toggle() {
        const next = new URLSearchParams(searchParams.toString());
        if (on) next.delete('recordings');
        else next.set('recordings', '1');
        router.push(next.toString() ? `/?${next.toString()}` : '/');
    }

    return (
        <button type="button" onClick={toggle} data-active={on} className={styles.btn}>
            {T('recordings.button')}
            {count > 0 && <span className={styles.count}>{count}</span>}
        </button>
    );
}
