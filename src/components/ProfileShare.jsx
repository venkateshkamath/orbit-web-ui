import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';
import './EventShare.css';

const API_BASE = (import.meta.env.VITE_ORBIT_API_URL || 'https://api.joinorbit.org').replace(
  /\/$/,
  '',
);
const PLAY_STORE_URL =
  import.meta.env.VITE_PLAY_STORE_URL ||
  'https://play.google.com/store/apps/details?id=org.orbit.app';
const APP_STORE_URL =
  import.meta.env.VITE_APP_STORE_URL ||
  import.meta.env.VITE_ORBIT_APP_STORE_URL ||
  'https://apps.apple.com/app/id6804702684';

const FALLBACK = {
  title: 'ORBIT — Find people nearby',
  description: 'Open this profile in ORBIT. Get the app to connect.',
  image: '/orbit-hero.png',
};

function pickString(...candidates) {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return '';
}

export default function ProfileShare() {
  const { id } = useParams();
  const [meta, setMeta] = useState(FALLBACK);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/users/${encodeURIComponent(id)}/share/`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('share fetch failed');
        const data = await res.json();
        if (cancelled) return;
        setMeta({
          title:
            pickString(data.title, data.display_name, data.name, data.username) ||
            FALLBACK.title,
          description:
            pickString(
              data.description,
              data.bio,
              data.username && `@${data.username} on ORBIT`,
            ) || FALLBACK.description,
          image:
            pickString(data.image_url, data.image, data.avatar, data.og_image) ||
            FALLBACK.image,
        });
      } catch {
        if (!cancelled) setMeta(FALLBACK);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (id) load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const encodedId = encodeURIComponent(id || '');
  const appHref = `orbit://user/${encodedId}`;
  const androidHref =
    `intent://user/${encodedId}#Intent;scheme=orbit;package=org.orbit.app;` +
    `S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;
  const openHref =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '')
      ? androidHref
      : appHref;

  useEffect(() => {
    if (typeof window === 'undefined' || !id) return undefined;
    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    if (isAndroid) {
      window.location.replace(androidHref);
      return undefined;
    }
    if (!isIOS) return undefined;

    let timer = null;
    const cancel = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancel();
    });
    window.addEventListener('pagehide', cancel);
    window.addEventListener('blur', cancel);
    window.location.href = appHref;
    timer = setTimeout(() => {
      timer = null;
      if (!document.hidden && document.hasFocus()) window.location.replace(APP_STORE_URL);
    }, 2000);
    return () => {
      cancel();
      window.removeEventListener('pagehide', cancel);
      window.removeEventListener('blur', cancel);
    };
  }, [androidHref, appHref, id]);

  return (
    <div className="event-share-wrapper">
      <header className="event-share-header container">
        <Link to="/" className="event-share-logo">
          ORBIT
        </Link>
        <ThemeToggle />
      </header>

      <div className="event-share-container">
        <div className="event-share-gradient gradient-1" />
        <div className="event-share-gradient gradient-2" />

        <article className="event-share-card">
          <img
            className="event-share-cover"
            src={meta.image}
            alt=""
            onError={(e) => {
              e.currentTarget.src = FALLBACK.image;
            }}
          />
          <div className="event-share-body">
            <p className="event-share-brand">ORBIT</p>
            <h1 className="event-share-title">{loading ? 'Loading profile…' : meta.title}</h1>
            <p className="event-share-text">{meta.description}</p>
            <div className="event-share-actions">
              <a
                className="event-share-btn event-share-btn--primary"
                href={openHref}
                data-android-href={androidHref}
              >
                Open in Orbit
              </a>
              <a
                className="event-share-btn event-share-btn--secondary"
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Get it on Google Play
              </a>
              {APP_STORE_URL ? (
                <a
                  className="event-share-btn event-share-btn--secondary"
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Download on the App Store
                </a>
              ) : null}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
