//Голосовые записи, которые человек приносит сам.
//
//База была про встречи из Fathom: их забирает синхронизация по ключу, человек
//туда не кладёт ничего. Теперь рядом живут записи, принесённые руками —
//голосовая заметка, диктовка, надиктованный протокол. Расшифровывает их ИИ,
//лежат они в той же таблице встреч.
//
//Почему в той же таблице. Отдельная таблица выглядит чище ровно до момента,
//когда выясняется, что поиск, разбор, группы, свои колонки и все инструменты
//коннектора написаны под meetings и покрыты тестами именно там. Запись
//отличается от встречи двумя вещами: у неё нет участников и есть файл. Ради
//этого дублировать половину приложения незачем.
//
//Здесь только правила — без базы и без сети, чтобы их можно было проверить.

//Расширения, которые считаем звуком. Список намеренно закрытый: принимать
//«всё, что похоже на аудио» значит однажды принять .exe с подменённым типом.
const AUDIO = {
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/opus',
    webm: 'audio/webm',
    aac: 'audio/aac',
    flac: 'audio/flac',
};

//Потолок одного файла. 200 МБ — это примерно три часа записи в обычном
//качестве; всё, что длиннее, почти наверняка попало сюда по ошибке. Файл идёт
//мимо нашего сервера, прямо в хранилище, поэтому лимит тела запроса Vercel
//здесь ни при чём — ограничение нужно, чтобы хранилище не набивали видео.
export const MAX_BYTES = 200 * 1024 * 1024;

//расширение с конца имени, в нижнем регистре; null, если это не звук
export function audioKind(filename) {
    if (typeof filename !== 'string') return null;

    const dot = filename.lastIndexOf('.');
    if (dot < 0 || dot === filename.length - 1) return null;

    const ext = filename.slice(dot + 1).toLowerCase();
    return AUDIO[ext] ? { ext, contentType: AUDIO[ext] } : null;
}

//проверка ДО выдачи разрешения на загрузку: дальше файл уже не наш
export function checkUpload({ filename, size } = {}) {
    if (!filename) return { ok: false, error: 'Нет имени файла' };

    const kind = audioKind(filename);
    if (!kind) {
        return { ok: false, error: `Это не звуковой файл. Принимаются: ${Object.keys(AUDIO).join(', ')}` };
    }

    const bytes = Number(size);
    if (!Number.isFinite(bytes) || bytes <= 0) return { ok: false, error: 'Файл пустой' };

    if (bytes > MAX_BYTES) {
        return { ok: false, error: `Файл больше ${Math.round(MAX_BYTES / 1024 / 1024)} МБ` };
    }

    return { ok: true, ...kind };
}

//Путь в хранилище: папка владельца, затем идентификатор и расширение.
//
//Имя файла в путь НЕ попадает. Оно приходит из браузера и может содержать
//слеши, обход каталога, управляющие символы и чужой алфавит — а путь потом
//участвует в проверке «чей это файл».
export function storagePath(ownerEmail, filename, id) {
    const kind = audioKind(filename);
    const ext = kind ? kind.ext : 'bin';

    return `${ownerEmail}/${id}.${ext}`;
}

//Этот ли владелец хозяин пути.
//
//Браузер сообщает путь сам — значит может сообщить чужой. Без этой проверки
//человек прицепил бы к своей записи файл другого владельца и прочитал бы его
//через свою же карточку.
export function ownsPath(ownerEmail, path) {
    if (!ownerEmail || typeof path !== 'string' || !path) return false;
    if (path.includes('..')) return false;

    const slash = path.indexOf('/');
    if (slash <= 0) return false;

    //сравнение по всей первой части, а не по началу строки: иначе
    //«sofiia@example.com.evil@example.com/...» прошло бы как своё
    return path.slice(0, slash) === ownerEmail;
}

//Идентификатор записи в таблице встреч.
//
//Колонка recording_id пришла из Fathom и хранит номер записи. У принесённого
//файла такого номера нет, поэтому берём собственный ключ с явной пометкой
//источника — по строке сразу видно, откуда она, и столкнуться с номером Fathom
//такой ключ не может.
export function recordingIdFor(key) {
    return `upload:${key}`;
}

//Запись это или встреча.
//
//Одна строчка, но живёт отдельной функцией намеренно: по ней ищется каждое
//место, где список делится надвое, и правило не расползается по компонентам.
//Проверка строгая: отсутствие поля — это «не запись», а не «неизвестно».
export function isRecording(meeting) {
    return meeting?.source === 'upload';
}

//название из имени файла: без расширения, без лишних пробелов
function titleFrom(filename) {
    const dot = filename.lastIndexOf('.');
    const bare = dot > 0 ? filename.slice(0, dot) : filename;
    const clean = bare.replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').trim();

    //файл может называться одним расширением («.m4a») — тогда имени нет вовсе
    return clean || 'Запись без названия';
}

//Строка для таблицы встреч.
//
//Расшифровки ещё нет: она появится отдельным шагом, и до тех пор запись видна
//в списке с пометкой «ожидает расшифровки». Пустая строка, а не null — так же,
//как у встречи, которую Fathom отдал раньше, чем успел расшифровать.
export function rowForUpload({
    ownerEmail,
    filename,
    path,
    bytes,
    durationSeconds = null,
    recordedAt = null,
} = {}) {
    const seconds = Number.isFinite(Number(durationSeconds)) && durationSeconds !== null
        ? Number(durationSeconds)
        : null;

    const at = recordedAt ?? new Date().toISOString();

    return {
        owner_email: ownerEmail,
        recording_id: recordingIdFor(path),
        source: 'upload',
        title: titleFrom(filename ?? ''),
        date: at,
        start_time: at,
        end_time: null,
        duration_seconds: seconds,
        duration_minutes: seconds === null ? null : Math.round(seconds / 60),
        audio_path: path,
        audio_bytes: Number(bytes) || null,
        raw_transcript: '',
        transcription_status: 'pending',
        //разбор — отдельная работа, и её ещё не было. «null» здесь означает
        //«никто не просил», ровно как у встреч: см. db/analysis-status.sql
        analysis_status: null,
    };
}
