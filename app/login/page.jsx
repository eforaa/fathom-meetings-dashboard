import { Suspense } from 'react';
import LoginForm from './login-form';
import styles from './login.module.css';


export default function LoginPage() {
  return (
    <div>
      <Suspense fallback={<div className={styles.card} />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
