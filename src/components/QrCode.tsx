import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCode({
  text,
  size = 200,
  className,
}: {
  text: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSrc(null);
    QRCode.toDataURL(text, {
      width: Math.max(240, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#14130F', light: '#FFFDF7' },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [text, size]);

  if (!src) {
    return (
      <div
        className={`qr-placeholder ${className ?? ''}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt="QR code to join this board"
      className={`qr-image ${className ?? ''}`}
    />
  );
}
