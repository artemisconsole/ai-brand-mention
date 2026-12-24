"use client";

import { useEffect } from "react";

/** How far a page's text may shrink before the page is left to run on to a second sheet. */
const SMALLEST = 0.88;

/**
 * Makes each A4 page fit one sheet: a page that is slightly too long gets slightly smaller text. Returns the numbers
 * of the pages that are still too long.
 */
export function fitPages(root: ParentNode): number[] {
  const long: number[] = [];
  root.querySelectorAll<HTMLElement>(".proposal-root .page").forEach((page, i) => {
    const sheet = (page.offsetWidth * 297) / 210 + 1;
    let fit = 1;
    page.removeAttribute("data-fit");
    while (page.offsetHeight > sheet && fit > SMALLEST) {
      fit = Math.round((fit - 0.01) * 100) / 100;
      page.style.setProperty("--fit", String(fit));
      page.setAttribute("data-fit", "");
    }
    if (page.offsetHeight > sheet) {
      page.removeAttribute("data-fit");
      long.push(i + 1);
    }
  });
  return long;
}

/** Runs fitPages once the pages and their fonts are there, and again whenever they are drawn anew. */
export function FitPages() {
  useEffect(() => {
    let live = true;
    fitPages(document);
    void document.fonts.ready.then(() => live && fitPages(document));
    return () => {
      live = false;
    };
  });
  return null;
}
