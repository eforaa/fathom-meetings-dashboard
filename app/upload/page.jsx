import Link from 'next/link';
import UploadForm from './upload-form';
import { getLang } from '@/lib/i18n/server';
import { t } from '@/lib/i18n';
import styles from './upload.module.css';

export const dynamic = 'force-dynamic';

//Экран на один экран: выбрать звуковой файл и отправить.
//
//Вход сюда закрыт тем же middleware, что и остальные страницы, поэтому
//проверять пользователя здесь второй раз незачем — а вот маршрут /api/recordings
//проверяет, потому что к нему можно постучаться и мимо интерфейса.
//
//Подписи приходят с сервера готовой строкой: клиентский компонент не должен
//тянуть за собой весь словарь трёх языков ради шести фраз.
export default async function UploadPage() {
  const lang = await getLang();

  const labels = {
    pick: t(lang, 'upload.pick'),
    send: t(lang, 'upload.send'),
    sending: t(lang, 'upload.sending'),
    done: t(lang, 'upload.done'),
    failed: t(lang, 'upload.failed'),
    formats: t(lang, 'upload.formats'),
  };

  return (
    <main className={styles.page}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Link href="/" className={styles.back}>
          {t(lang, 'upload.back')}
        </Link>

      </div>

      <h1 className={styles.title}>{t(lang, 'upload.title')}</h1>
      <p className={styles.lede}>{t(lang, 'upload.lede')}</p>

      <UploadForm labels={labels} />
      <Link href="/?recordings=1" className={styles.recordingsLink}>{t(lang, 'recordings.button')} →</Link>
    </main>
  );
}
