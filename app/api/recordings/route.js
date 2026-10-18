import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClientForServer } from '@/lib/supabase-auth';
import { db } from '@/lib/supabase';
import { readJson } from '@/lib/http';
import { rateLimit, WRITE } from '@/lib/rate-limit';
import { checkUpload, storagePath, ownsPath, rowForUpload } from '@/lib/recordings';

//always run, never cache
export const dynamic = 'force-dynamic';

const BUCKET = 'recordings';

//сколько живёт разрешение на загрузку. десяти минут хватает и на часовую
//запись по медленному каналу, и мало для того, чтобы ссылку куда-то унесли
const TICKET_TTL_SECONDS = 600;

async function currentEmail() {
    const supabase = createClientForServer(await cookies());
    const {
        data: { user },
    } = await supabase.auth.getUser();

    return user?.email ?? null;
}

//Шаг первый: разрешение на загрузку.
//
//Файл НЕ проходит через наш сервер. У функции Vercel тело запроса ограничено
//примерно четырьмя с половиной мегабайтами, а запись на двадцать минут весит
//больше — поэтому браузер грузит файл прямо в хранилище, а сервер только
//говорит, куда именно и подписывает это право.
async function ticket(email, body) {
    const verdict = checkUpload({ filename: body.filename, size: body.size });
    if (!verdict.ok) {
        return NextResponse.json({ error: verdict.error }, { status: 400 });
    }

    //бакет приватный: доступ только сервисным ключом. ошибку «уже существует»
    //глотаем — это нормальный ход при повторной загрузке
    await db.storage.createBucket(BUCKET, { public: false }).catch(() => {});

    const key = crypto.randomUUID();
    const path = storagePath(email, body.filename, key);

    const { data, error } = await db.storage
        .from(BUCKET)
        .createSignedUploadUrl(path);

    if (error) {
        console.error('recordings: ticket failed —', error.message);
        return NextResponse.json({ error: 'Не удалось подготовить загрузку' }, { status: 502 });
    }

    return NextResponse.json({
        ok: true,
        path,
        token: data.token,
        url: data.signedUrl,
        contentType: verdict.contentType,
        expiresIn: TICKET_TTL_SECONDS,
    });
}

//Шаг второй: подтверждение.
//
//Браузер сообщает, что файл загружен, и называет путь. Путь принимать на веру
//нельзя: его прислал браузер, и там может оказаться чужая папка. Поэтому
//сначала проверяем владельца, потом — что файл действительно существует.
async function confirm(email, body) {
    const path = typeof body.path === 'string' ? body.path : '';

    if (!ownsPath(email, path)) {
        //намеренно тот же ответ, что и на «файла нет»: по разнице в ответах
        //чужие пути можно было бы перебирать
        return NextResponse.json({ error: 'Файл не найден' }, { status: 404 });
    }

    //файл должен существовать: иначе в базе появится строка с пустотой внутри
    const folder = path.slice(0, path.indexOf('/'));
    const name = path.slice(path.indexOf('/') + 1);
    const { data: found } = await db.storage.from(BUCKET).list(folder, { search: name });

    const file = (found ?? []).find((f) => f.name === name);
    if (!file) {
        return NextResponse.json({ error: 'Файл не найден' }, { status: 404 });
    }

    const row = rowForUpload({
        ownerEmail: email,
        filename: body.filename ?? name,
        path,
        bytes: file.metadata?.size ?? body.size,
        durationSeconds: body.durationSeconds ?? null,
        recordedAt: body.recordedAt ?? null,
    });

    const { data: saved, error } = await db
        .from('meetings')
        .upsert(row, { onConflict: 'owner_email,recording_id', ignoreDuplicates: false })
        .select('id')
        .maybeSingle();

    if (error) {
        console.error('recordings: save failed —', error.message);
        return NextResponse.json({ error: 'Не удалось сохранить запись' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: saved?.id ?? null, path });
}

export async function POST(request) {
    const email = await currentEmail();
    if (!email) {
        return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }

    const tooMany = rateLimit(request, { bucket: 'recordings', identity: email, ...WRITE });
    if (tooMany) return tooMany;

    const body = await readJson(request);
    if (body instanceof Response) return body;

    if (body.step === 'ticket') return ticket(email, body);
    if (body.step === 'confirm') return confirm(email, body);

    return NextResponse.json({ error: 'Unknown step' }, { status: 400 });
}
