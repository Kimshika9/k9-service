'use client';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { OrbitControls } from './orbit/scene';

export default function HeroScene({ pause, play }: { pause: string; play: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setAvailable(true); observer.disconnect(); }
    });
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!available || paused) return;
    let disposed = false;
    let scene: OrbitControls | null = null;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const update = () => {
      const section = stage.current?.closest('section');
      if (section) scene?.heroProgress(-section.getBoundingClientRect().top / section.clientHeight);
    };
    async function enable() {
      scene?.dispose();
      scene = null;
      setReady(false);
      if (media.matches || connection?.saveData) return;
      const node = canvas.current, label = marker.current;
      if (!node || !label) return;
      try {
        const { createOrbit } = await import('./orbit/scene');
        if (disposed || media.matches) return;
        scene = createOrbit(node, label, () => {}, () => {}, () => setReady(false), true);
        setReady(Boolean(scene));
        update();
      } catch { if (!disposed) setReady(false); }
    }
    const timer = window.setTimeout(() => void enable(), 120);
    media.addEventListener('change', enable);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      disposed = true;
      clearTimeout(timer);
      media.removeEventListener('change', enable);
      window.removeEventListener('scroll', update);
      scene?.dispose();
    };
  }, [available, paused]);

  return <div className="shop-scene" ref={stage}>
    {/* The existing K9 poster renders before the scene loads and when motion is unavailable. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/brand/void.webp" width={840} height={629} alt="" fetchPriority="high"/>
    <canvas ref={canvas} aria-hidden="true" className={ready && !paused ? 'visible' : ''}/>
    <div ref={marker} hidden/>
    {(ready || paused) && <button type="button" className="shop-motion" aria-pressed={paused} aria-label={paused ? play : pause} onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={16}/> : <Pause size={16}/>}
    </button>}
  </div>;
}
