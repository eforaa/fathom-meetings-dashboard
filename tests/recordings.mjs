// Загрузка голосовых записей: правила, которые должны работать без базы.
//
// Зачем это вообще. База была про встречи из Fathom — её забирает синхронизация
// по ключу, и человек туда ничего не кладёт. Теперь сюда добавляются записи,
// которые человек приносит сам: голосовая заметка, диктовка, что угодно
// звучащее. Разобрать их должен ИИ, а лежать они будут рядом со встречами.
//
// Два решения, которые определяют всё остальное:
//
// 1. Запись — это строка в той же таблице meetings с пометкой источника.
//    Соблазн завести отдельную таблицу большой, но тогда пришлось бы заново
//    написать поиск, разбор, группы, свои колонки и все инструменты
//    коннектора. В таблице встреч всё это уже работает и уже покрыто тестами.
//    Запись отличается от встречи только тем, что у неё нет участников и есть
//    файл.
//
// 2. Файл НЕ проходит через наш сервер. У функции Vercel тело запроса
//    ограничено примерно четырьмя с половиной мегабайтами, а запись на двадцать
//    минут весит больше. Поэтому браузер грузит файл прямо в хранилище по
//    разрешению, которое выдал сервер, а потом сообщает серверу путь. Отсюда
//    главная проверка ниже: присланный путь нельзя принимать на веру.
process.env.SUPABASE_URL = 'http://dummy';
process.env.SUPABASE_SERVICE_KEY = 'dummy';

import { readFileSync } from 'node:fs';
import { check, isTrue, done } from './_check.mjs';

const {
    MAX_BYTES,
    isRecording,
    audioKind,
    checkUpload,
    storagePath,
    ownsPath,
    recordingIdFor,
    rowForUpload,
} = await import('../lib/recordings.js');

const OWNER = 'sofiia@example.com';

// --- что считаем звуком ------------------------------------------------------

for (const name of ['memo.m4a', 'MEMO.M4A', 'заметка.mp3', 'dictation.wav', 'voice.ogg', 'rec.webm', 'talk.aac', 'x.flac']) {
    isTrue(`${name} — звук`, audioKind(name) !== null);
}

for (const name of ['notes.txt', 'photo.jpg', 'video.mov', 'archive.zip', 'script.mjs', 'noextension']) {
    check(`${name} — не звук`, audioKind(name), null);
}

isTrue(
    'расширение берётся с конца, а не из середины имени',
    audioKind('report.mp3.txt') === null,
);

// --- проверка перед выдачей разрешения ---------------------------------------

{
    const ok = checkUpload({ filename: 'memo.m4a', size: 5_000_000 });
    check('обычная заметка проходит', ok.ok, true);
}

{
    const bad = checkUpload({ filename: 'memo.m4a', size: MAX_BYTES + 1 });
    check('слишком большой файл не проходит', bad.ok, false);
    isTrue('и в ответе назван предел', /МБ|MB/.test(bad.error));
}

{
    const bad = checkUpload({ filename: 'memo.m4a', size: 0 });
    check('пустой файл не проходит', bad.ok, false);
}

{
    const bad = checkUpload({ filename: 'notes.txt', size: 1000 });
    check('не звук не проходит', bad.ok, false);
}

{
    const bad = checkUpload({ filename: '', size: 1000 });
    check('без имени не проходит', bad.ok, false);
}

// --- путь в хранилище --------------------------------------------------------

{
    const path = storagePath(OWNER, 'memo.m4a', 'abc123');
    isTrue('путь начинается с владельца', path.startsWith(`${OWNER}/`));
    isTrue('в пути есть идентификатор', path.includes('abc123'));
    isTrue('расширение сохранено', path.endsWith('.m4a'));
}

{
    //имя файла в путь не попадает: оно приходит из браузера и может содержать
    //что угодно — слеши, точки, обход каталога
    const path = storagePath(OWNER, '../../etc/passwd.mp3', 'id1');
    isTrue('обход каталога не попадает в путь', !path.includes('..'));
    isTrue('чужих слешей в пути нет', path.split('/').length === 2);
}

// --- ЧЕЙ ЭТО ПУТЬ: главная проверка ------------------------------------------
//
// Браузер присылает путь сам, и ничто не мешает прислать чужой. Без этой
// проверки человек мог бы прицепить к своей записи файл другого владельца.

{
    isTrue('свой путь принимается', ownsPath(OWNER, `${OWNER}/abc.m4a`));
    isTrue('чужой путь отвергается', !ownsPath(OWNER, 'other@example.com/abc.m4a'));
    isTrue('обход каталога отвергается', !ownsPath(OWNER, `${OWNER}/../other@example.com/abc.m4a`));
    isTrue('пустой путь отвергается', !ownsPath(OWNER, ''));
    isTrue('путь без владельца отвергается', !ownsPath(OWNER, 'abc.m4a'));
    isTrue(
        'похожая почта не считается своей',
        !ownsPath(OWNER, `${OWNER}.evil@example.com/abc.m4a`),
    );
}

// --- строка для базы ---------------------------------------------------------

{
    const row = rowForUpload({
        ownerEmail: OWNER,
        filename: 'Планёрка 14 октября.m4a',
        path: `${OWNER}/id1.m4a`,
        bytes: 1234,
        durationSeconds: 125,
        recordedAt: '2026-10-18T09:00:00.000Z',
    });

    check('владелец на месте', row.owner_email, OWNER);
    check('источник помечен', row.source, 'upload');
    check('название берётся из имени файла, без расширения', row.title, 'Планёрка 14 октября');
    check('путь к файлу сохранён', row.audio_path, `${OWNER}/id1.m4a`);
    check('расшифровки ещё нет', row.raw_transcript, '');
    check('она помечена как ожидающая', row.transcription_status, 'pending');
    check('длительность в минутах округлена', row.duration_minutes, 2);
    check('длительность в секундах как есть', row.duration_seconds, 125);
    check('дата записи — дата встречи', row.date, '2026-10-18T09:00:00.000Z');

    isTrue('идентификатор записи помечен как загрузка', row.recording_id.startsWith('upload:'));
    isTrue(
        'разбор не помечен выполненным — его ещё не было',
        row.analysis_status === null,
    );
}

{
    //длительность не всегда известна: браузер её не всегда отдаёт
    const row = rowForUpload({
        ownerEmail: OWNER,
        filename: 'memo.m4a',
        path: `${OWNER}/id2.m4a`,
        bytes: 10,
    });

    check('без длительности — null, а не ноль', row.duration_seconds, null);
    check('и в минутах тоже null', row.duration_minutes, null);
    isTrue('дата всё равно есть', typeof row.date === 'string' && row.date.length > 0);
}

{
    const row = rowForUpload({
        ownerEmail: OWNER,
        filename: '.m4a',
        path: `${OWNER}/id3.m4a`,
        bytes: 10,
    });

    isTrue('имя из одного расширения не даёт пустое название', row.title.length > 0);
}

// --- идентификатор -----------------------------------------------------------

{
    const a = recordingIdFor('abc');
    const b = recordingIdFor('abc');
    check('один и тот же ключ даёт один и тот же идентификатор', a, b);
    isTrue('разные ключи дают разные', recordingIdFor('abc') !== recordingIdFor('xyz'));
}

// --- что считается записью ---------------------------------------------------

isTrue('строка с источником upload — запись', isRecording({ source: 'upload' }));
isTrue('строка из Fathom — не запись', !isRecording({ source: 'fathom' }));
isTrue('строка без источника — не запись', !isRecording({}));
isTrue('null не роняет проверку', !isRecording(null));

// --- колонка источника должна доезжать до списка -----------------------------
//
// Повод настоящий и дорогой. Список запрашивает НЕ все колонки, а
// перечисленные поимённо. Если source туда не попадёт, у каждой строки он
// окажется undefined, секция «Аудиозаписи» будет всегда пустой, а выглядеть
// это будет как «записи не сохраняются». Ровно так однажды сломались конспекты:
// их не было в выборке, и фильтр «без конспекта» считал пустыми все встречи.

{
    const queries = readFileSync('lib/queries.js', 'utf8');
    const list = queries.slice(
        queries.indexOf('const LIST_COLUMNS = ['),
        queries.indexOf('].join'),
    );

    isTrue('source есть в выборке списка', /'source'/.test(list));
    isTrue('состояние расшифровки тоже', /'transcription_status'/.test(list));
}

done();
