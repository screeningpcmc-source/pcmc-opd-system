import { toJpeg } from 'html-to-image';

export function downloadJpegDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.download =
    filename.endsWith('.jpeg') || filename.endsWith('.jpg') ? filename : `${filename}.jpeg`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function waitForLayoutAndFonts(): Promise<void> {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    }
  } catch {
    // ignore font readiness errors
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

export interface CaptureJpegOptions {
  /** Applies temporary LINE-readable typography & spacing overrides during .jpeg capture only */
  lineMode?: boolean;
  /** Optional explicit capture width override in CSS px */
  targetWidth?: number;
  quality?: number;
  pixelRatio?: number;
}

export async function captureElementAsJpegDataUrl(
  element: HTMLElement,
  options: CaptureJpegOptions = {}
): Promise<string> {
  const { lineMode = true, targetWidth, quality = 0.93, pixelRatio = 2 } = options;

  const prevAttr = element.getAttribute('data-jpeg-line-mode');
  const prevWidth = element.style.width;
  const prevMaxWidth = element.style.maxWidth;

  if (lineMode) {
    element.setAttribute('data-jpeg-line-mode', 'true');
  }
  if (targetWidth && targetWidth > 0) {
    element.style.width = `${targetWidth}px`;
    element.style.maxWidth = `${targetWidth}px`;
  }

  const scrollContainers: Array<{ el: HTMLElement; prevOverflowX: string; prevOverflow: string }> =
    [];
  const collectScrollable = (el: HTMLElement) => {
    const cs = window.getComputedStyle(el);
    if (
      cs.overflowX === 'auto' ||
      cs.overflowX === 'scroll' ||
      el.classList.contains('overflow-x-auto') ||
      el.classList.contains('print-fit-container')
    ) {
      scrollContainers.push({
        el,
        prevOverflowX: el.style.overflowX,
        prevOverflow: el.style.overflow,
      });
      el.style.overflowX = 'visible';
      el.style.overflow = 'visible';
    }
  };
  collectScrollable(element);
  element
    .querySelectorAll<HTMLElement>('.overflow-x-auto, .print-fit-container')
    .forEach(collectScrollable);

  try {
    await waitForLayoutAndFonts();

    const captureWidth = targetWidth
      ? Math.max(targetWidth, element.scrollWidth)
      : Math.max(element.scrollWidth, element.clientWidth);
    const captureHeight = Math.max(element.scrollHeight, element.clientHeight);
    const safePixelRatio =
      captureHeight * pixelRatio > 14000 ? 1.5 : pixelRatio;

    const baseOptions = {
      backgroundColor: '#ffffff',
      pixelRatio: safePixelRatio,
      quality,
      width: captureWidth,
      height: captureHeight,
      style: {
        margin: '0',
        overflow: 'visible',
      },
      filter: (node: HTMLElement) => {
        if (node instanceof HTMLElement && node.classList.contains('no-print')) {
          return false;
        }
        return true;
      },
    };

    try {
      return await toJpeg(element, baseOptions);
    } catch {
      return await toJpeg(element, {
        ...baseOptions,
        skipFonts: true,
      });
    }
  } finally {
    scrollContainers.forEach(({ el, prevOverflowX, prevOverflow }) => {
      el.style.overflowX = prevOverflowX;
      el.style.overflow = prevOverflow;
    });
    if (targetWidth && targetWidth > 0) {
      element.style.width = prevWidth;
      element.style.maxWidth = prevMaxWidth;
    }
    if (lineMode) {
      if (prevAttr === null) {
        element.removeAttribute('data-jpeg-line-mode');
      } else {
        element.setAttribute('data-jpeg-line-mode', prevAttr);
      }
    }
  }
}

export async function exportElementAsJpeg(
  element: HTMLElement,
  filename: string,
  options: CaptureJpegOptions = {}
): Promise<void> {
  const dataUrl = await captureElementAsJpegDataUrl(element, options);
  downloadJpegDataUrl(dataUrl, filename);
}

/**
 * Renders a self-contained offscreen DOM element (built purely for LINE mobile JPEG export)
 * without disturbing on-screen layout or A4 print/PDF markup.
 */
export async function renderOffscreenNodeAsJpegDataUrl(
  buildNode: () => HTMLElement,
  widthPx = 940,
  quality = 0.92
): Promise<string> {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.width = `${widthPx}px`;
  host.style.backgroundColor = '#ffffff';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';

  const content = buildNode();
  host.appendChild(content);
  document.body.appendChild(host);

  try {
    await waitForLayoutAndFonts();
    const captureWidth = Math.max(widthPx, host.scrollWidth);
    const captureHeight = Math.max(host.scrollHeight, host.clientHeight);
    const pixelRatio = captureHeight * 2 > 14000 ? 1.5 : 2;

    const baseOptions = {
      backgroundColor: '#ffffff',
      pixelRatio,
      quality,
      width: captureWidth,
      height: captureHeight,
      style: {
        position: 'static',
        left: '0',
        top: '0',
        margin: '0',
        overflow: 'visible',
      },
    };

    try {
      return await toJpeg(host, baseOptions);
    } catch {
      return await toJpeg(host, {
        ...baseOptions,
        skipFonts: true,
      });
    }
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}
