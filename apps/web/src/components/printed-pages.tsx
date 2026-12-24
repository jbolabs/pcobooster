import { useEffect, useEffectEvent } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Pages only paper sees. They open the print dialog as soon as they mount, so render this once
 * its data is loaded, and unmount it on `onPrinted`.
 */
export const PrintedPages = ({
  children,
  onPrinted,
}: {
  children: ReactNode;
  onPrinted: () => void;
}) => {
  const handlePrinted = useEffectEvent(onPrinted);
  useEffect(() => {
    const root = document.documentElement;
    // Paper is white, so the pages take the light theme whatever the screen wears.
    const wasDark = root.classList.contains("dark");
    const finish = () => {
      root.classList.toggle("dark", wasDark);
      handlePrinted();
    };
    root.classList.remove("dark");
    window.addEventListener("afterprint", finish, { once: true });
    // A task later, so an effect React mounts twice in development still prints once.
    const printing = window.setTimeout(() => {
      window.print();
    }, 0);
    return () => {
      window.clearTimeout(printing);
      window.removeEventListener("afterprint", finish);
      root.classList.toggle("dark", wasDark);
    };
  }, []);
  return createPortal(
    <div data-print-only className="hidden print:block">
      {children}
    </div>,
    document.body
  );
};
