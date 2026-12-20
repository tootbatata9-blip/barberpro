import { useState } from 'react';
import { Lock, User, Eye, EyeOff, LogIn } from 'lucide-react';
import { SalonSettings } from '../types';
import { useI18n } from '../i18n';

interface Props {
  settings: SalonSettings;
  login: (username: string, password: string) => boolean;
}

export default function Login({ settings, login }: Props) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!username.trim() || !password) {
      setError(t('login_error_required'));
      setShake(true);
      setTimeout(() => setShake(false), 400);
      return;
    }
    const ok = login(username, password);
    if (!ok) {
      setError(t('login_error_invalid'));
      setShake(true);
      setTimeout(() => setShake(false), 400);
      setPassword('');
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-app)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className={shake ? 'login-shake' : ''}
        style={{
          width: 380,
          maxWidth: '90vw',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 20,
          padding: '36px 32px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 16,
              overflow: 'hidden',
              background: settings.logo ? 'var(--bg-input)' : 'linear-gradient(135deg, var(--accent), var(--accent-hover))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              fontWeight: 900,
              color: 'var(--accent-contrast)',
              margin: '0 auto 14px',
            }}
          >
            {settings.logo ? <img src={settings.logo} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (settings.logoText || '✂')}
          </div>
          <div style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-primary)' }}>{settings.nom}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{t('login_subtitle')}</div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>
            {t('login_username')}
          </label>
          <div style={{ position: 'relative' }}>
            <User size={16} style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
            <input
              type="text"
              autoFocus
              value={username}
              onChange={e => { setUsername(e.target.value); setError(''); }}
              placeholder={t('login_username_placeholder')}
              style={{ width: '100%', height: 44, paddingInlineStart: 38 }}
            />
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>
            {t('login_password')}
          </label>
          <div style={{ position: 'relative' }}>
            <Lock size={16} style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => { setPassword(e.target.value); setError(''); }}
              placeholder={t('login_password_placeholder')}
              style={{ width: '100%', height: 44, paddingInlineStart: 38, paddingInlineEnd: 38 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(s => !s)}
              style={{ position: 'absolute', insetInlineEnd: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--placeholder-color)', display: 'flex' }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {error && (
          <div style={{ background: '#ef444415', border: '1px solid #ef444440', color: '#ef4444', borderRadius: 10, padding: '10px 14px', fontSize: 13, marginBottom: 16, textAlign: 'center' }}>
            {error}
          </div>
        )}

        <button type="submit" className="btn-gold" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46 }}>
          <LogIn size={16} /> {t('login_submit')}
        </button>
      </form>
    </div>
  );
}
