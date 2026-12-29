'use client';

import Image from 'next/image';
import { useRef, useState, type MouseEvent } from 'react';
import { Icon } from './Icon';
import { messages } from '@/lib/messages';
import { formatNumber } from '@/lib/format';
import styles from './ProductGallery.module.css';

interface GalleryImage {
  url: string;
  alt: string;
}

/** Product images with thumbnail navigation and a native, keyboard-dismissible zoom dialog. */
export function ProductGallery({ images, name }: { images: readonly GalleryImage[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (images.length === 0) {
    return (
      <div className={`${styles.main} ${styles.empty}`} aria-hidden="true">
        <Icon name="image" className={styles.placeholder} />
      </div>
    );
  }

  const image = images[index] ?? images[0];
  const alt = image.alt.trim() || name;
  const selectImage = (next: number) => setIndex((next + images.length) % images.length);
  const closeZoom = () => dialogRef.current?.close();
  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) closeZoom();
  };

  return (
    <div className={styles.gallery}>
      <div className={styles.mainFrame}>
        <button
          type="button"
          className={styles.main}
          aria-label={`${messages.galleryZoom}: ${alt}`}
          onClick={() => {
            dialogRef.current?.showModal();
            setZoomOpen(true);
          }}
        >
          <Image
            key={image.url}
            src={image.url}
            alt={alt}
            width={720}
            height={720}
            sizes="(min-width: 1024px) 45vw, 100vw"
            priority={index === 0}
            fetchPriority={index === 0 ? 'high' : undefined}
          />
        </button>
        {images.length > 1 && (
          <>
            <span className={styles.position} aria-live="polite">
              {messages.slideOf(formatNumber(index + 1), formatNumber(images.length))}
            </span>
            <button type="button" className={`${styles.nav} ${styles.previous}`} aria-label={messages.heroPrev} onClick={() => selectImage(index - 1)}>
              <Icon name="chevron-start" />
            </button>
            <button type="button" className={`${styles.nav} ${styles.next}`} aria-label={messages.heroNext} onClick={() => selectImage(index + 1)}>
              <Icon name="chevron-end" />
            </button>
          </>
        )}
      </div>

      {images.length > 1 && (
        <ul className={styles.thumbs} aria-label={name}>
          {images.map((item, imageIndex) => (
            <li key={item.url}>
              <button
                type="button"
                className={styles.thumb}
                aria-label={messages.gallerySelect(formatNumber(imageIndex + 1))}
                aria-pressed={index === imageIndex}
                onClick={() => selectImage(imageIndex)}
              >
                <Image src={item.url} alt="" width={160} height={160} sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog ref={dialogRef} className={styles.dialog} aria-label={name} onClose={() => setZoomOpen(false)} onClick={onDialogClick}>
        {zoomOpen && (
          <div className={styles.dialogContent}>
            <div className={styles.dialogHeader}>
              <p>{name}</p>
              <button type="button" className={styles.dialogButton} aria-label={messages.close} onClick={closeZoom}>
                <Icon name="x" />
              </button>
            </div>
            <div className={styles.zoomImage}>
              <Image src={image.url} alt={alt} fill sizes="90vw" />
            </div>
            {images.length > 1 && (
              <div className={styles.dialogControls}>
                <button type="button" className={styles.dialogButton} aria-label={messages.heroPrev} onClick={() => selectImage(index - 1)}>
                  <Icon name="chevron-start" />
                </button>
                <span aria-live="polite">{messages.slideOf(formatNumber(index + 1), formatNumber(images.length))}</span>
                <button type="button" className={styles.dialogButton} aria-label={messages.heroNext} onClick={() => selectImage(index + 1)}>
                  <Icon name="chevron-end" />
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
