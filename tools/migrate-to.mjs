// Переливка базы в другой проект Supabase.
//
// Повод: 13 октября старый проект ушёл в ограничение по размеру и закрылся по
// API (402 на всё). Данные при этом целы и читаются через коннектор Supabase,
// который ходит мимо REST. Этот инструмент — вторая половина переезда: он
// берёт уже выгруженное и кладёт в новый проект.
//
// Почему не одним куском: выгрузка идёт через коннектор (инструментом, не
// кодом), поэтому она сохраняет JSON-файлы на диск, а дальше работает этот
// скрипт. Разделение заодно даёт точку возврата: если заливка сорвётся,
// выгрузку не надо повторять.
//
// Запуск:
//   node tools/migrate-to.mjs --dir=<папка с json> --url=<https://xxx.supabase.co> --key=<service_role>
//   node tools/migrate-to.mjs ... --dry   — только посчитать, ничего не писать
//
// Ключ берётся из аргумента или из переменной TARGET_SERVICE_KEY. В файлы
// проекта он не пишется никогда.

import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
    process.argv.slice(2).map((a) => {
        const [k, ...rest] = a.replace(/^--/, '').split('=');
        return [k, rest.length ? rest.join('=') : true];
    }),
);

const DIR = args.dir;
const URL_ = (args.url ?? process.env.TARGET_SUPABASE_URL ?? '').replace(/\/+$/, '');
const KEY = args.key ?? process.env.TARGET_SERVICE_KEY;
const DRY = Boolean(args.dry);

if (!DIR || !URL_ || !KEY) {
    console.error('нужно: --dir=<папка> --url=<адрес проекта> --key=<service_role>');
    process.exit(1);
}

//порядок важен: сначала то, на что ссылаются, потом ссылающиеся.
//participants и meeting_group_members держат внешний ключ на meetings,
//meeting_group_members — ещё и на meeting_groups
const ORDER = [
    { table: 'meetings', conflict: 'owner_email,recording_id' },
    { table: 'participants', conflict: 'meeting_id,identity' },
    { table: 'custom_columns', conflict: 'id' },
    { table: 'fathom_accounts', conflict: 'user_email' },
    { table: 'meeting_groups', conflict: 'id' },
    { table: 'meeting_group_members', conflict: 'group_id,meeting_id' },
    { table: 'sync_runs', conflict: 'id' },
];

//по сколько строк за запрос. встречи тяжёлые из-за расшифровок (в среднем
//30 КБ, максимум 300), поэтому для них пачка меньше — иначе тело запроса
//вырастает до мегабайтов и обрывается на полпути
const BATCH = { meetings: 25, participants: 500, default: 200 };

async function send(table, rows, conflict) {
    const res = await fetch(`${URL_}/rest/v1/${table}?on_conflict=${encodeURIComponent(conflict)}`, {
        method: 'POST',
        headers: {
            apikey: KEY,
            Authorization: `Bearer ${KEY}`,
            'content-type': 'application/json',
            //merge-duplicates — повторный запуск обновляет строку, а не падает
            //и не плодит копию. значит скрипт можно гонять сколько угодно раз
            Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(rows),
    });

    if (!res.ok) {
        const body = (await res.text()).slice(0, 400);
        throw new Error(`${table}: HTTP ${res.status} — ${body}`);
    }
}

let grandTotal = 0;

for (const { table, conflict } of ORDER) {
    const file = path.join(DIR, `${table}.json`);
    if (!fs.existsSync(file)) {
        console.log(`${table.padEnd(22)} файла нет, пропускаю`);
        continue;
    }

    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(rows) || rows.length === 0) {
        console.log(`${table.padEnd(22)} пусто`);
        continue;
    }

    //search_doc считается базой сама (generated always) и в запись не идёт:
    //попытка записать её — ошибка postgres, а не предупреждение
    const clean = rows.map(({ search_doc, ...rest }) => rest);

    const size = BATCH[table] ?? BATCH.default;
    let done = 0;

    for (let i = 0; i < clean.length; i += size) {
        const chunk = clean.slice(i, i + size);
        if (!DRY) await send(table, chunk, conflict);
        done += chunk.length;
        process.stdout.write(`\r${table.padEnd(22)} ${done} / ${clean.length}`);
    }

    process.stdout.write('\n');
    grandTotal += done;
}

console.log(`\n${DRY ? 'посчитано (ничего не записано)' : 'записано'}: ${grandTotal} строк`);
