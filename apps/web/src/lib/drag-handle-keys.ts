/** For `DndContext`'s `accessibility`, in place of dnd-kit's own keys, which are off here. */
export const dragHandleAccessibility = {
  screenReaderInstructions: { draggable: "Press an arrow key to move it." },
};

/** Whether a key press belongs to a focused grip instead of the page. */
export const isOnDragHandle = (event: Event): boolean =>
  event.target instanceof Element &&
  event.target.closest("[data-slot=drag-handle]") !== null;
