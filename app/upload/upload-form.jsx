'use client';

import { useRef, useState } from 'react';
import styles from './upload.module.css';

//Длительность записи.
//
//Её знает только браузер — сервер файл не видит, он идёт мимо него. Поэтому
//читаем здесь и передаём вместе с подтверждением. Если браузер не справился
//(бывает с некоторыми контейнерами), возвращаем null: пустая длительность
//честнее выдуманной, и в списке она просто не показывается.
function durationOf(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const audio = new Audio();

        const finish = (value) => {
            URL.revokeObjectURL(url);
            resolve(value);
        };

        audio.addEventListener('loadedmetadata', () => {
            const seconds = audio.duration;
            finish(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null);
        });
        audio.addEventListener('error', () => finish(null));

        //не ждём вечно: битый или незнакомый файл не должен вешать загрузку
        setTimeout(() => finish(null), 5000);

        audio.src = url;
    });
}

export default function UploadForm({ labels }) {
    const [file, setFile] = useState(null);
    const [state, setState] = useState('idle');
    const [error, setError] = useState('');
    const input = useRef(null);

    async function send() {
        if (!file) return;

        setState('sending');
        setError('');

        try {
            //шаг первый: спрашиваем разрешение. сервер проверяет тип и размер
            //ДО того, как файл куда-то поедет
            const ticketRes = await fetch('/api/recordings', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ step: 'ticket', filename: file.name, size: file.size }),
            });
            const ticket = await ticketRes.json();
            if (!ticketRes.ok) throw new Error(ticket.error ?? labels.failed);

            //шаг второй: файл едет прямо в хранилище, мимо нашего сервера.
            //у функции Vercel тело ограничено ~4,5 МБ, а запись бывает больше
            const put = await fetch(ticket.url, {
                method: 'PUT',
                headers: { 'content-type': ticket.contentType },
                body: file,
            });
            if (!put.ok) throw new Error(labels.failed);

            //шаг третий: говорим серверу, что файл на месте. путь он проверит
            //сам — присланному на слово тут не верят
            const seconds = await durationOf(file);
            const doneRes = await fetch('/api/recordings', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    step: 'confirm',
                    path: ticket.path,
                    filename: file.name,
                    size: file.size,
                    durationSeconds: seconds,
                }),
            });
            const done = await doneRes.json();
            if (!doneRes.ok) throw new Error(done.error ?? labels.failed);

            setState('done');
            setFile(null);
            if (input.current) input.current.value = '';
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : String(caught));
            setState('failed');
        }
    }

    const busy = state === 'sending';

    return (
        <div className={styles.card}>
            <label className={styles.picker}>
                <input
                    ref={input}
                    type="file"
                    accept="audio/*,.m4a,.mp3,.wav,.ogg,.opus,.webm,.aac,.flac"
                    disabled={busy}
                    onChange={(event) => {
                        setFile(event.target.files?.[0] ?? null);
                        setState('idle');
                        setError('');
                    }}
                />
                <span className={styles.pickerLabel}>{labels.pick}</span>
            </label>

            {file ? (
                <p className={styles.chosen}>
                    {file.name}
                    <span className={styles.size}>
                        {' · '}
                        {(file.size / 1024 / 1024).toFixed(1)} МБ
                    </span>
                </p>
            ) : null}

            <button
                type="button"
                className={styles.send}
                disabled={!file || busy}
                onClick={send}
            >
                {busy ? labels.sending : labels.send}
            </button>

            {state === 'done' ? <p className={styles.done}>{labels.done}</p> : null}
            {state === 'failed' ? (
                <p className={styles.error}>
                    {labels.failed}: {error}
                </p>
            ) : null}

            <p className={styles.formats}>{labels.formats}</p>
        </div>
    );
}
