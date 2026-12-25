import { useEffect, useRef, useState } from "react";

/** Whether an element has scrolled into view yet, and the ref to put on it. */
export const useBeenOnScreen = <Shown extends Element>() => {
  const ref = useRef<Shown>(null);
  const [beenOnScreen, setBeenOnScreen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) {
        observer.disconnect();
        setBeenOnScreen(true);
      }
    });
    if (element !== null) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, []);
  return { ref, beenOnScreen };
};
