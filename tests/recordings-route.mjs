// ADVERSARIAL: маршрут загрузки записей против недоброжелательного ввода.
//
// Опасное место здесь одно, и оно не очевидно. Файл грузится браузером прямо в
// хранилище, минуя сервер, и браузер же потом СООБЩАЕТ серверу путь. Значит
// путь — это ввод от недоверенной стороны. Если принять его на веру, человек
// пришлёт чужую папку и прицепит к своей карточке чужую запись — чужой голос,
// который он затем прочитает через собственный интерфейс.
//
// Поэтому главная проверка ниже: подтверждение с чужим путём не должно дойти
// до базы. И отвечать оно обязано ровно тем же, чем на несуществующий файл —
// иначе по разнице ответов чужие пути можно перебирать.
process.env.SUPABASE_URL = 'http://dummy';
process.env.SUPABASE_SERVICE_KEY = 'dummy';

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('./tests/_route-loader.mjs', pathToFileURL('./').href);

import { check, isTrue, done } from './_check.mjs';
const { mock } = await import('./_route-mocks.mjs');
const { _reset } = await import('../lib/rate-limit.js');

const post = (await import('../app/api/recordings/route.js')).POST;

const OWNER = 'owner@x.io';
const req = (body) => new Request('http://test/api/recordings', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
});

const before = () => {
    mock.reset();
    _reset();
    mock.user = { email: OWNER };
};

// --- без входа ничего не происходит -----------------------------------------

{
    before();
    mock.user = null;

    const res = await post(req({ step: 'ticket', filename: 'memo.m4a', size: 100 }));

    check('не вошёл — 401', res.status, 401);
    check('и база не тронута', mock.calls.length, 0);
}

// --- чужой путь: главная проверка --------------------------------------------

{
    before();

    const res = await post(req({
        step: 'confirm',
        path: 'victim@x.io/secret.m4a',
        filename: 'secret.m4a',
    }));

    check('чужой путь — 404', res.status, 404);
    check('и до базы он не доходит', mock.calls.length, 0);

    const body = await res.json();
    check(
        'ответ такой же, как на несуществующий файл — иначе пути можно перебирать',
        body.error,
        'Файл не найден',
    );
}

{
    before();

    const res = await post(req({
        step: 'confirm',
        path: `${OWNER}/../victim@x.io/secret.m4a`,
        filename: 'secret.m4a',
    }));

    check('обход каталога — 404', res.status, 404);
    check('и тоже не доходит до базы', mock.calls.length, 0);
}

{
    before();

    //почта-приставка: «owner@x.io.evil@x.io» начинается с чужой почты, и
    //проверка «начинается с» пропустила бы это
    const res = await post(req({
        step: 'confirm',
        path: `${OWNER}.evil@x.io/secret.m4a`,
        filename: 'secret.m4a',
    }));

    check('похожая почта — 404', res.status, 404);
    check('и не доходит до базы', mock.calls.length, 0);
}

// --- что отвергается до хранилища --------------------------------------------

{
    before();
    const res = await post(req({ step: 'ticket', filename: 'notes.txt', size: 100 }));

    check('не звук — 400', res.status, 400);
    check('и хранилище не трогаем', mock.calls.length, 0);
}

{
    before();
    const res = await post(req({ step: 'ticket', filename: 'memo.m4a', size: 0 }));

    check('пустой файл — 400', res.status, 400);
}

{
    before();
    const res = await post(req({
        step: 'ticket',
        filename: 'memo.m4a',
        size: 400 * 1024 * 1024,
    }));

    check('слишком большой — 400', res.status, 400);
    isTrue('и названы мегабайты', /МБ/.test((await res.json()).error));
}

{
    before();
    const res = await post(req({ step: 'выдумка', filename: 'memo.m4a' }));

    check('неизвестный шаг — 400', res.status, 400);
    check('и база не тронута', mock.calls.length, 0);
}

{
    before();
    const res = await post(req({ step: 'confirm' }));

    check('подтверждение без пути — 404', res.status, 404);
    check('и база не тронута', mock.calls.length, 0);
}

done();
