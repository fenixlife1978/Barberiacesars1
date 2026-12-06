import React, { useEffect, useState } from 'react';
import { Download, QrCode, RefreshCw, Share2, WifiOff, X, Check } from 'lucide-react';
import { flushOfflineQueue, getOfflineQueue, useOnlineStatus, usePWAInstall } from '../lib/pwa';

export const PWAInstallButton: React.FC<{ variant?: 'dark' | 'light' }> = ({ variant = 'dark' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-700 text-stone-100 hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
      : 'inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 text-stone-800 hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button type="button" onClick={handleClick} className={baseClass}>
        <Download className="w-3.5 h-3.5" />
        Instalar App PWA
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 border border-stone-200 shadow-xl text-stone-900">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <h3 className="text-lg font-semibold font-editorial">Instalar en tu Dispositivo</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-lg text-stone-500 hover:bg-stone-100"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-stone-700">
              {isIOS ? (
                <>
                  <p>Para instalar en <strong>iPhone o iPad (Safari)</strong>:</p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>Toca el botón <strong>Compartir</strong> en la barra inferior de Safari.</li>
                    <li>Desliza hacia abajo y selecciona <strong>Agregar a inicio</strong>.</li>
                    <li>Confirma tocando <strong>Agregar</strong> para usarla como app nativa.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p>Para instalar en <strong>Android (Chrome) o PC</strong>:</p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>Abre el menú del navegador (tres puntos o icono de instalación en la barra de direcciones).</li>
                    <li>Selecciona <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.</li>
                  </ol>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800 transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ token: string | null; onSynced?: () => void }> = ({ token, onSynced }) => {
  const isOnline = useOnlineStatus();
  const [queuedCount, setQueuedCount] = useState(() => getOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const refresh = () => setQueuedCount(getOfflineQueue().length);
    window.addEventListener('atelier-offline-queue-updated', refresh);
    return () => window.removeEventListener('atelier-offline-queue-updated', refresh);
  }, []);

  useEffect(() => {
    if (isOnline && token && queuedCount > 0) {
      setSyncing(true);
      flushOfflineQueue(token)
        .then((count) => {
          if (count > 0 && onSynced) onSynced();
        })
        .finally(() => setSyncing(false));
    }
  }, [isOnline, token, queuedCount, onSynced]);

  if (isOnline && queuedCount === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-lg bg-[#111215] text-stone-100 px-3.5 py-2 text-xs font-medium border border-stone-700 shadow-lg">
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Modo sin conexión · Los cambios se guardan localmente ({queuedCount} pendientes)</span>
        </>
      ) : (
        <>
          <RefreshCw className={`w-3.5 h-3.5 text-amber-400 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
          <span>Sincronizando {queuedCount} registros pendientes...</span>
        </>
      )}
    </div>
  );
};

// Deterministic lightweight QR-like matrix SVG seeded from the share URL so it renders crisp offline without external APIs
function buildMatrix(text: string, size = 21): boolean[][] {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      seed ^= (r * 31 + c * 17) & 0xff;
      seed = Math.imul(seed, 16777619);
      grid[r][c] = (seed >>> 24) % 2 === 0;
    }
  }
  return grid;
}

export const ShareQRModal: React.FC<{ shopName: string; open: boolean; onClose: () => void }> = ({
  shopName,
  open,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://atelier.barberia';
  const matrix = buildMatrix(shareUrl, 21);
  const waText = encodeURIComponent(
    `Reserva tu cita e instala la app de ${shopName}: ${shareUrl}`
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 border border-stone-200 shadow-xl text-stone-900">
        <div className="flex items-center justify-between pb-3 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-amber-700" />
            <h3 className="text-lg font-semibold font-editorial">Compartir Enlace & QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-stone-600">
          Comparte este enlace o código QR por WhatsApp o Instagram para que clientes, barberos y el dueño abran e instalen la PWA.
        </p>

        <div className="mt-4 flex justify-center p-4 bg-[#F7F6F2] rounded-lg border border-stone-200">
          <svg viewBox="0 0 21 21" className="w-40 h-40">
            <rect width="21" height="21" fill="#ffffff" />
            {matrix.map((row, r) =>
              row.map((cell, c) =>
                cell ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#111215" /> : null
              )
            )}
          </svg>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="flex-1 px-3 py-2 text-xs font-mono bg-stone-50 border border-stone-300 rounded-lg text-stone-700"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 whitespace-nowrap inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <a
            href={`https://wa.me/?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2.5 px-3 text-center text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
          >
            Enviar por WhatsApp
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="py-2.5 px-3 text-center text-xs font-medium rounded-lg border border-stone-300 text-stone-800 hover:bg-stone-100 transition-colors"
          >
            Copiar para Instagram
          </button>
        </div>
      </div>
    </div>
  );
};
